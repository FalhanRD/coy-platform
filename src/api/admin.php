<?php
declare(strict_types=1);

/**
 * COY Admin Control API (/api/admin)
 * Aksi:
 *   GET  ?action=status           -> status situs + diagnostik sistem (auth wajib)
 *   POST ?action=login            -> login session memakai COY_ADMIN_PASSWORD (atau COY_TOKEN)
 *   POST ?action=logout           -> hapus session admin
 *   POST ?action=toggle_site      -> ON/OFF cepat site_enabled
 *   POST ?action=save             -> simpan seluruh konfigurasi (maintenance, features, announcement)
 *   POST ?action=clear_ratelimit  -> hapus file hitungan rate limit lama
 *   POST ?action=clear_temp       -> bersihkan folder kerja storage/temp/
 */
require_once __DIR__ . '/_common.php';
require_once COY_ROOT . '/src/services/SiteConfig.php';
require_once COY_ROOT . '/src/services/CourseStore.php';
require_once COY_ROOT . '/src/services/VisitorTracker.php';
require_once COY_ROOT . '/src/services/WasmerClient.php';
require_once COY_ROOT . '/src/services/CompilerStats.php';
require_once COY_ROOT . '/src/services/LocalRunner.php';

function isAdminLoggedIn(): bool
{
    return SiteConfig::verifyAuthCookie();
}

function requireAdminAuth(): void
{
    if (SiteConfig::adminPassword() === '') {
        respond(503, [
            'status' => 'error',
            'code' => 'not_configured',
            'message' => 'Password admin belum dikonfigurasi. Set COY_ADMIN_PASSWORD di .env atau Environment Variables Wasmer.',
        ]);
    }
    if (!isAdminLoggedIn()) {
        respond(401, [
            'status' => 'error',
            'code' => 'unauthorized',
            'message' => 'Silakan login terlebih dahulu.',
        ]);
    }
}

function adminDirSize(string $dir): array
{
    if (!is_dir($dir)) {
        return ['files' => 0, 'bytes' => 0];
    }
    $files = 0;
    $bytes = 0;
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)
    );
    foreach ($it as $item) {
        if ($item->getFilename() === '.gitkeep') continue;
        if ($item->isFile()) {
            $files++;
            $bytes += $item->getSize();
        }
    }
    return ['files' => $files, 'bytes' => $bytes];
}

function adminClearDir(string $dir): int
{
    if (!is_dir($dir)) return 0;
    $removed = 0;
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($it as $item) {
        if ($item->getFilename() === '.gitkeep') continue;
        if ($item->isDir()) {
            if (@rmdir($item->getPathname())) $removed++;
        } else {
            if (@unlink($item->getPathname())) $removed++;
        }
    }
    return $removed;
}

function adminCountCourses(): array
{
    $catalogPath = COY_ROOT . '/storage/data/course/catalog.json';
    $catalog = is_file($catalogPath) ? (json_decode((string) file_get_contents($catalogPath), true) ?: []) : [];
    $counts = ['courses' => 0, 'languages' => 0, 'modules' => 0];
    foreach (($catalog['courses'] ?? []) as $c) {
        $counts['courses']++;
        if (($c['type'] ?? '') === 'languages') {
            foreach (($c['languages'] ?? []) as $lang) {
                $counts['languages']++;
                $idxPath = COY_ROOT . '/storage/data/' . ltrim((string) ($lang['index'] ?? ''), '/');
                if (is_file($idxPath)) {
                    $idx = json_decode((string) file_get_contents($idxPath), true) ?: [];
                    $counts['modules'] += count($idx['modules'] ?? []);
                }
            }
        } elseif (!empty($c['index'])) {
            $idxPath = COY_ROOT . '/storage/data/' . ltrim((string) $c['index'], '/');
            if (is_file($idxPath)) {
                $idx = json_decode((string) file_get_contents($idxPath), true) ?: [];
                $counts['modules'] += count($idx['modules'] ?? []);
            }
        }
    }
    return $counts;
}

$method = apiBoot(['GET', 'POST'], false);
$allowedActions = ['login', 'logout', 'status', 'toggle_site', 'save', 'clear_ratelimit', 'clear_temp', 'clear_analytics', 'wasmer', 'compiler', 'courses', 'save_courses', 'content_list', 'content_get', 'content_save', 'content_reset', 'content_add_module'];
$action = strtolower(trim((string) ($_GET['action'] ?? ($method === 'GET' ? 'status' : ''))));
if (!in_array($action, $allowedActions, true)) {
    respond(404, ['status' => 'error', 'message' => 'Aksi admin tidak dikenal.']);
}

// Proteksi CSRF tambahan pada request mutasi: jika Origin dikirim, harus cocok dengan Host.
if ($method === 'POST' && !empty($_SERVER['HTTP_ORIGIN'])) {
    $originHost = strtolower((string) parse_url((string) $_SERVER['HTTP_ORIGIN'], PHP_URL_HOST));
    $serverHost = strtolower((string) parse_url('http://' . (string) ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
    if ($originHost === '' || ($serverHost !== '' && $originHost !== $serverHost)) {
        respond(403, ['status' => 'error', 'message' => 'Origin permintaan tidak diizinkan.']);
    }
}

if ($action === 'login') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST untuk login.']);
    $configured = SiteConfig::adminPassword();
    if ($configured === '') {
        respond(503, [
            'status' => 'error',
            'code' => 'not_configured',
            'message' => 'Password admin belum dikonfigurasi. Tambahkan COY_ADMIN_PASSWORD di .env atau environment variables server.',
        ]);
    }
    rateLimit(COY_ROOT . '/storage/ratelimit/admin', 10, 60);
    $body = readJsonBody();
    $password = (string) ($body['password'] ?? '');
    if ($password === '' || !hash_equals($configured, $password)) {
        respond(401, ['status' => 'error', 'message' => 'Password admin salah.']);
    }
    SiteConfig::issueAuthCookie();
    respond(200, ['status' => 'ok', 'message' => 'Login berhasil.']);
}

if ($action === 'logout') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST untuk logout.']);
    SiteConfig::clearAuthCookie();
    respond(200, ['status' => 'ok', 'message' => 'Logout berhasil.']);
}

if ($action === 'status') {
    requireAdminAuth();
    $cfg = SiteConfig::load();
    $envOff = SiteConfig::envMaintenanceOverride();
    $tools = LocalRunner::tools();
    $hasCompilerKey = trim(SiteConfig::envValue('COMPILER_API_KEY')) !== '';
    $storageDir = COY_ROOT . '/storage';
    $tempDir = COY_ROOT . '/storage/temp';
    $rateDir = COY_ROOT . '/storage/ratelimit';

    respond(200, [
        'status' => 'ok',
        'config' => $cfg,
        'effective_online' => !$envOff && (bool) ($cfg['site_enabled'] ?? true),
        'env_maintenance' => $envOff,
        'visitor_stats' => VisitorTracker::summary(),
        'diagnostics' => [
            'php_version' => PHP_VERSION,
            'os' => PHP_OS_FAMILY,
            'server_time' => gmdate('c'),
            'host' => (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'),
            'compiler_api_key' => $hasCompilerKey,
            'wasmer_api_token' => WasmerClient::isConfigured(),
            'local_tools' => $tools,
            'storage_writable' => is_writable($storageDir),
            'temp_writable' => is_dir($tempDir) && is_writable($tempDir),
            'ratelimit_writable' => is_dir($rateDir) && is_writable($rateDir),
            'temp_usage' => adminDirSize($tempDir),
            'ratelimit_usage' => adminDirSize($rateDir),
            'content' => adminCountCourses(),
            'session_started_at' => time(),
        ],
    ]);
}

if ($action === 'toggle_site') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    $cfg = SiteConfig::load();
    $cfg['site_enabled'] = isset($body['enabled']) ? (bool) $body['enabled'] : !((bool) $cfg['site_enabled']);
    try {
        $saved = SiteConfig::save($cfg, 'admin');
    } catch (Throwable $e) {
        respond(500, ['status' => 'error', 'message' => $e->getMessage()]);
    }
    $envOff = SiteConfig::envMaintenanceOverride();
    respond(200, [
        'status' => 'ok',
        'config' => $saved,
        'effective_online' => !$envOff && (bool) $saved['site_enabled'],
        'env_maintenance' => $envOff,
        'message' => $saved['site_enabled']
            ? ($envOff ? 'Status panel diubah ke ON, tetapi SITE_MAINTENANCE=1 di environment masih aktif.' : 'Situs sekarang ONLINE.')
            : 'Situs sekarang OFFLINE (Mode Pemeliharaan).',
    ]);
}

if ($action === 'save') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    $current = SiteConfig::load();
    $merged = [
        'site_enabled' => array_key_exists('site_enabled', $body) ? (bool) $body['site_enabled'] : $current['site_enabled'],
        'maintenance_title' => $body['maintenance_title'] ?? $current['maintenance_title'],
        'maintenance_message' => $body['maintenance_message'] ?? $current['maintenance_message'],
        'maintenance_eta' => $body['maintenance_eta'] ?? $current['maintenance_eta'],
        'features' => array_merge($current['features'], is_array($body['features'] ?? null) ? $body['features'] : []),
        'announcement' => array_merge($current['announcement'], is_array($body['announcement'] ?? null) ? $body['announcement'] : []),
    ];
    try {
        $saved = SiteConfig::save($merged, 'admin');
    } catch (Throwable $e) {
        respond(500, ['status' => 'error', 'message' => $e->getMessage()]);
    }
    $envOff = SiteConfig::envMaintenanceOverride();
    respond(200, [
        'status' => 'ok',
        'config' => $saved,
        'effective_online' => !$envOff && (bool) $saved['site_enabled'],
        'env_maintenance' => $envOff,
        'message' => 'Pengaturan situs berhasil disimpan.',
    ]);
}

if ($action === 'clear_ratelimit') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $removed = adminClearDir(COY_ROOT . '/storage/ratelimit');
    respond(200, ['status' => 'ok', 'removed' => $removed, 'message' => "Berhasil membersihkan $removed file rate limit."]);
}

if ($action === 'clear_temp') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $removed = adminClearDir(COY_ROOT . '/storage/temp');
    respond(200, ['status' => 'ok', 'removed' => $removed, 'message' => "Berhasil membersihkan $removed item temp."]);
}

if ($action === 'clear_analytics') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    VisitorTracker::reset();
    respond(200, ['status' => 'ok', 'message' => 'Statistik pengunjung berhasil direset.']);
}

if ($action === 'wasmer') {
    requireAdminAuth();
    $range = strtolower(trim((string) ($_GET['range'] ?? '24h')));
    if (!in_array($range, ['24h', '7d', '30d'], true)) {
        $range = '24h';
    }
    respond(200, ['status' => 'ok', 'wasmer' => WasmerClient::fetchStatus($range)]);
}

if ($action === 'courses') {
    requireAdminAuth();
    $catalog = CourseStore::loadCatalog();
    respond(200, ['status' => 'ok', 'courses' => array_values($catalog['courses'] ?? [])]);
}

if ($action === 'save_courses') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    if (!isset($body['courses']) || !is_array($body['courses'])) {
        respond(400, ['status' => 'error', 'message' => 'Daftar kursus tidak valid.']);
    }
    try {
        $saved = CourseStore::saveCourses($body['courses']);
    } catch (Throwable $e) {
        respond(500, ['status' => 'error', 'message' => $e->getMessage()]);
    }
    respond(200, ['status' => 'ok', 'courses' => $saved, 'message' => 'Katalog kursus Mode Materi berhasil disimpan.']);
}

$validContentPath = static function (string $p): bool {
    return $p !== '' && strlen($p) <= 160
        && (bool) preg_match('#^(?:course/[a-z0-9][a-z0-9_\-]*(?:/[a-z0-9][a-z0-9_\-]*){0,3}\.json|demo-questions\.json)$#i', $p);
};

$contentTracks = [
    ['id' => 'java',     'label' => 'Java',               'index' => 'course/programming/java/index.json'],
    ['id' => 'python',   'label' => 'Python',             'index' => 'course/programming/python/index.json'],
    ['id' => 'cpp',      'label' => 'C++',                'index' => 'course/programming/cpp/index.json'],
    ['id' => 'sql',      'label' => 'SQL',                'index' => 'course/programming/sql/index.json'],
    ['id' => 'rust',     'label' => 'Rust',               'index' => 'course/programming/rust/index.json'],
    ['id' => 'discrete', 'label' => 'Matematika Diskrit', 'index' => 'course/discrete/index.json'],
];

$readContentJson = static function (string $p): array {
    if (KvStore::isRemote()) {
        $remote = KvStore::getJson('coy:content:' . $p);
        if (is_array($remote)) return [$remote, true];
    }
    $ovFile = COY_ROOT . '/storage/content-overrides/' . hash('sha256', $p) . '.json';
    if (is_file($ovFile)) {
        $local = json_decode((string) @file_get_contents($ovFile), true);
        if (is_array($local)) return [$local, true];
    }
    $full = COY_ROOT . '/storage/data/' . $p;
    $orig = is_file($full) ? (json_decode((string) file_get_contents($full), true) ?: []) : [];
    return [is_array($orig) ? $orig : [], false];
};

$writeContentJson = static function (string $p, array $data): void {
    if (KvStore::isRemote()) {
        if (!KvStore::setJson('coy:content:' . $p, $data)) {
            throw new RuntimeException('Gagal menyimpan ke Upstash Redis: ' . (KvStore::lastError() ?: 'error'));
        }
        return;
    }
    $dir = COY_ROOT . '/storage/content-overrides';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $ovFile = $dir . '/' . hash('sha256', $p) . '.json';
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (@file_put_contents($ovFile, $json) === false) {
        throw new RuntimeException('Gagal menyimpan override konten lokal.');
    }
};

if ($action === 'content_list') {
    requireAdminAuth();
    $out = [];
    foreach ($contentTracks as $tr) {
        [$idx] = $readContentJson($tr['index']);
        $baseDir = dirname($tr['index']);
        $mods = [];
        foreach (($idx['modules'] ?? []) as $m) {
            if (!is_array($m) || empty($m['file'])) continue;
            $mods[] = [
                'slug' => (string) ($m['slug'] ?? ''),
                'title' => (string) ($m['title'] ?? $m['slug'] ?? ''),
                'level' => (string) ($m['level'] ?? ''),
                'path' => $baseDir . '/' . ltrim((string) $m['file'], '/'),
            ];
        }
        $out[] = ['id' => $tr['id'], 'label' => $tr['label'], 'index_path' => $tr['index'], 'modules' => $mods];
    }
    respond(200, ['status' => 'ok', 'tracks' => $out]);
}

if ($action === 'content_add_module') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    $trackId = strtolower(trim((string) ($body['track_id'] ?? '')));
    $track = null;
    foreach ($contentTracks as $tr) {
        if ($tr['id'] === $trackId) { $track = $tr; break; }
    }
    if (!$track) respond(400, ['status' => 'error', 'message' => 'Bahasa/track tidak dikenal.']);

    $title = mb_substr(trim((string) ($body['title'] ?? '')), 0, 100);
    $rawSlug = strtolower(trim((string) ($body['slug'] ?? '')));
    if ($rawSlug === '') $rawSlug = $title;
    $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', $rawSlug), '-');
    $slug = mb_substr($slug, 0, 48);
    if ($title === '' || $slug === '') {
        respond(400, ['status' => 'error', 'message' => 'Judul dan slug modul wajib diisi.']);
    }

    $level = trim((string) ($body['level'] ?? 'Dasar'));
    if (!in_array($level, ['Dasar', 'Menengah', 'Lanjut'], true)) $level = 'Dasar';

    [$idx] = $readContentJson($track['index']);
    $modules = is_array($idx['modules'] ?? null) ? $idx['modules'] : [];
    foreach ($modules as $m) {
        if (($m['slug'] ?? '') === $slug) {
            respond(409, ['status' => 'error', 'message' => "Slug modul \"$slug\" sudah ada di track ini."]);
        }
    }

    $order = count($modules) + 1;
    $fileName = sprintf('%02d-%s.json', $order, $slug);
    $baseDir = dirname($track['index']);
    $modPath = $baseDir . '/' . $fileName;
    if (!$validContentPath($modPath)) {
        respond(400, ['status' => 'error', 'message' => 'Nama file modul tidak valid.']);
    }

    $newModuleData = [
        'schema' => 2,
        'slug' => $slug,
        'order' => $order,
        'title' => $title,
        'level' => $level,
        'group' => $level,
        'concept' => [
            'summary' => "Ringkasan materi **$title**. Edit lewat Editor Konten Modul.",
            'analogy' => 'Tambahkan analogi sederhana di sini.',
            'whenToUse' => ['Saat mempelajari konsep ' . $title . '.'],
        ],
        'anatomy' => ['title' => '', 'rows' => []],
        'examples' => [],
        'pitfalls' => [],
        'challenge' => ['title' => 'Mini Challenge: ' . $title, 'prompt' => 'Tulis latihan singkat di sini.', 'solution' => ''],
        'quiz' => [],
    ];

    $modules[] = [
        'slug' => $slug,
        'title' => $title,
        'level' => $level,
        'group' => $level,
        'file' => $fileName,
    ];
    $idx['modules'] = $modules;

    try {
        $writeContentJson($modPath, $newModuleData);
        $writeContentJson($track['index'], $idx);
    } catch (Throwable $e) {
        respond(500, ['status' => 'error', 'message' => $e->getMessage()]);
    }

    respond(200, [
        'status' => 'ok',
        'message' => "Modul \"$title\" berhasil ditambahkan!",
        'module' => ['slug' => $slug, 'title' => $title, 'level' => $level, 'path' => $modPath],
    ]);
}

if ($action === 'content_get') {
    requireAdminAuth();
    $p = trim((string) ($_GET['path'] ?? ''));
    if (!$validContentPath($p)) respond(400, ['status' => 'error', 'message' => 'Path konten tidak valid.']);
    $isOverride = false;
    $content = null;
    if (KvStore::isRemote()) {
        $remote = KvStore::getJson('coy:content:' . $p);
        if (is_array($remote)) { $content = $remote; $isOverride = true; }
    }
    if ($content === null) {
        $ovFile = COY_ROOT . '/storage/content-overrides/' . hash('sha256', $p) . '.json';
        if (is_file($ovFile)) {
            $local = json_decode((string) @file_get_contents($ovFile), true);
            if (is_array($local)) { $content = $local; $isOverride = true; }
        }
    }
    if ($content === null) {
        $full = COY_ROOT . '/storage/data/' . $p;
        if (!is_file($full)) respond(404, ['status' => 'error', 'message' => 'File modul tidak ditemukan.']);
        $content = json_decode((string) file_get_contents($full), true);
    }
    if (!is_array($content)) respond(500, ['status' => 'error', 'message' => 'JSON modul rusak.']);
    respond(200, ['status' => 'ok', 'path' => $p, 'is_override' => $isOverride, 'content' => $content]);
}

if ($action === 'content_save') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    $p = trim((string) ($body['path'] ?? ''));
    if (!$validContentPath($p)) respond(400, ['status' => 'error', 'message' => 'Path konten tidak valid.']);
    $content = $body['content'] ?? null;
    if (!is_array($content)) respond(400, ['status' => 'error', 'message' => 'Konten harus berupa objek JSON valid.']);
    if (KvStore::isRemote()) {
        if (!KvStore::setJson('coy:content:' . $p, $content)) {
            respond(500, ['status' => 'error', 'message' => 'Gagal menyimpan ke Upstash Redis: ' . (KvStore::lastError() ?: 'error')]);
        }
    } else {
        $dir = COY_ROOT . '/storage/content-overrides';
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        $ovFile = $dir . '/' . hash('sha256', $p) . '.json';
        $json = json_encode($content, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (@file_put_contents($ovFile, $json) === false) {
            respond(500, ['status' => 'error', 'message' => 'Gagal menyimpan override konten lokal.']);
        }
    }
    respond(200, ['status' => 'ok', 'path' => $p, 'is_override' => true, 'message' => 'Konten modul berhasil disimpan & langsung aktif!']);
}

if ($action === 'content_reset') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST.']);
    requireAdminAuth();
    $body = readJsonBody();
    $p = trim((string) ($body['path'] ?? ''));
    if (!$validContentPath($p)) respond(400, ['status' => 'error', 'message' => 'Path konten tidak valid.']);
    if (KvStore::isRemote()) {
        KvStore::del('coy:content:' . $p);
    }
    $ovFile = COY_ROOT . '/storage/content-overrides/' . hash('sha256', $p) . '.json';
    if (is_file($ovFile)) @unlink($ovFile);
    respond(200, ['status' => 'ok', 'path' => $p, 'message' => 'Konten modul dikembalikan ke versi bawaan repo.']);
}

if ($action === 'compiler') {
    requireAdminAuth();
    $httpGetJson = static function (string $url, array $headers = []): array {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 8,
                CURLOPT_CONNECTTIMEOUT => 4,
            ]);
            $raw = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($raw === false) return ['ok' => false, 'code' => 0, 'error' => $err ?: 'Koneksi gagal'];
            $data = json_decode((string) $raw, true);
            return ['ok' => $code >= 200 && $code < 300 && is_array($data), 'code' => $code, 'data' => is_array($data) ? $data : null];
        }
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'header' => implode("\r\n", $headers),
                'timeout' => 8,
                'ignore_errors' => true,
            ],
        ]);
        $raw = @file_get_contents($url, false, $ctx);
        if ($raw === false) return ['ok' => false, 'code' => 0, 'error' => 'Koneksi gagal'];
        preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m);
        $code = (int) ($m[1] ?? 0);
        $data = json_decode((string) $raw, true);
        return ['ok' => $code >= 200 && $code < 300 && is_array($data), 'code' => $code, 'data' => is_array($data) ? $data : null];
    };

    $healthRes = $httpGetJson('https://api.onlinecompiler.io/api/health/', ['Accept: application/json']);
    $apiKey = trim(SiteConfig::envValue('COMPILER_API_KEY'));
    $usage = null;
    if ($apiKey !== '') {
        $uRes = $httpGetJson('https://api.onlinecompiler.io/api/usage/', [
            'Accept: application/json',
            'Authorization: ' . $apiKey,
        ]);
        if ($uRes['ok'] && is_array($uRes['data'])) {
            $usage = $uRes['data'];
        }
    }

    respond(200, [
        'status' => 'ok',
        'compiler' => [
            'key_configured' => $apiKey !== '',
            'health' => $healthRes['ok'] ? $healthRes['data'] : null,
            'health_error' => $healthRes['ok'] ? '' : ($healthRes['error'] ?? ('HTTP ' . $healthRes['code'])),
            'usage' => $usage,
            'stats' => CompilerStats::summary(),
        ],
    ]);
}

respond(404, ['status' => 'error', 'message' => 'Aksi admin tidak dikenal.']);
