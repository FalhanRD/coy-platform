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
require_once COY_ROOT . '/src/services/VisitorTracker.php';
require_once COY_ROOT . '/src/services/WasmerClient.php';
require_once COY_ROOT . '/src/services/LocalRunner.php';

function adminSessionStart(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('COY_ADMIN_SESS');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'secure' => $isHttps,
        'samesite' => 'Lax',
    ]);
    @session_start();
}

function isAdminLoggedIn(): bool
{
    adminSessionStart();
    return !empty($_SESSION['coy_admin_auth']);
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
$allowedActions = ['login', 'logout', 'status', 'toggle_site', 'save', 'clear_ratelimit', 'clear_temp', 'clear_analytics', 'wasmer', 'compiler'];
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
    adminSessionStart();
    session_regenerate_id(true);
    $_SESSION['coy_admin_auth'] = true;
    $_SESSION['coy_admin_at'] = time();
    respond(200, ['status' => 'ok', 'message' => 'Login berhasil.']);
}

if ($action === 'logout') {
    if ($method !== 'POST') respond(405, ['status' => 'error', 'message' => 'Gunakan POST untuk logout.']);
    adminSessionStart();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    @session_destroy();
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
            'local_tools' => $tools,
            'storage_writable' => is_writable($storageDir),
            'temp_writable' => is_dir($tempDir) && is_writable($tempDir),
            'ratelimit_writable' => is_dir($rateDir) && is_writable($rateDir),
            'temp_usage' => adminDirSize($tempDir),
            'ratelimit_usage' => adminDirSize($rateDir),
            'content' => adminCountCourses(),
            'session_started_at' => (int) ($_SESSION['coy_admin_at'] ?? time()),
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
        ],
    ]);
}

respond(404, ['status' => 'error', 'message' => 'Aksi admin tidak dikenal.']);
