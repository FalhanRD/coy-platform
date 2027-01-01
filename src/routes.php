<?php
declare(strict_types=1);

/**
 * COY — pengatur route dinamis, endpoint API, dan renderer halaman (shell SPA).
 * Dipanggil oleh public/index.php. Folder src/ berada di luar document root.
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once COY_ROOT . '/src/services/SiteConfig.php';
require_once COY_ROOT . '/src/services/CourseStore.php';
require_once COY_ROOT . '/src/services/VisitorTracker.php';

const COY_API_FILES = ['run' => 'runner.php', 'health' => 'runner.php', 'ai' => 'ai.php', 'content' => 'content.php', 'admin' => 'admin.php'];
const COY_PAGE_TITLES = [
    'home'      => 'Beranda — COY',
    'flexing'   => 'Flexing & Study Activity — COY',
    'course'    => 'Mode Materi — COY',
    'mode-kuis' => 'Mode Kuis — COY',
    'quiz'      => 'Kuis — COY',
    'settings'  => 'Settings — COY',
];

function coy_json(string $relative): ?array {
    if (!preg_match('#^course/[a-z0-9_\-/]+\.json$#i', $relative) || str_contains($relative, '..')) return null;
    $full = COY_ROOT . '/storage/data/' . $relative;
    if (!is_file($full)) return null;
    $data = json_decode((string) file_get_contents($full), true);
    return is_array($data) ? $data : null;
}

function coy_h(mixed $value): string {
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function coy_asset(string $file): string {
    $full = COY_ROOT . '/public/' . $file;
    return '/' . $file . '?v=' . (is_file($full) ? filemtime($full) : '0');
}

/** Katalog kursus + jumlah modul + rentang level (mendukung override dari /admin via CourseStore). */
function coy_load_courses(): array {
    $catalog = CourseStore::loadCatalog();
    $courses = [];
    foreach (($catalog['courses'] ?? []) as $course) {
        if (!is_array($course) || empty($course['id']) || !empty($course['hidden'])) continue;
        $units = 0;
        if (($course['type'] ?? '') === 'languages') {
            foreach (($course['languages'] ?? []) as $i => $lang) {
                $index = coy_json((string) ($lang['index'] ?? '')) ?? [];
                $modules = $index['modules'] ?? [];
                $counts = [];
                foreach ($modules as $m) { $counts[$m['level'] ?? ''] = ($counts[$m['level'] ?? ''] ?? 0) + 1; }
                $course['languages'][$i]['units'] = count($modules);
                $course['languages'][$i]['levelCounts'] = $counts;
                $units += count($modules);
            }
        } elseif (!empty($course['index'])) {
            $units = count((coy_json((string) $course['index']) ?? [])['modules'] ?? []);
        }
        $course['units'] = $units;
        $courses[(string) $course['id']] = $course;
    }
    return $courses;
}

function coy_redirect(string $to): never {
    header('Location: ' . $to, true, 301);
    exit;
}

function coy_not_found(string $path): never {
    http_response_code(404);
    coy_render_shell('404', [
        'title' => 'Halaman tidak ditemukan — COY',
        'courses' => [],
        'courseView' => 'hub',
        'progLang' => '',
        'requestedPath' => $path,
    ]);
    exit;
}

function coy_dispatch(): void {
    $path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
    $parts = array_values(array_filter(explode('/', trim($path, '/')), static fn (string $s): bool => $s !== ''));
    $first = strtolower($parts[0] ?? '');

    // Dotfile (.env, .git, ...) dan folder internal tidak pernah dilayani.
    $hidden = array_filter($parts, static fn (string $s): bool => $s[0] === '.');
    if ($hidden || $first === 'src' || $first === 'storage') coy_not_found($path);

    // ---- API ----
    if ($first === 'api') {
        $name = strtolower($parts[1] ?? '');
        if (!isset(COY_API_FILES[$name]) || count($parts) > 2) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(404);
            echo json_encode(['status' => 'error', 'message' => 'Endpoint tidak ditemukan.']);
            return;
        }
        require COY_ROOT . '/src/api/' . COY_API_FILES[$name];
        return;
    }

    // ---- Panel Kontrol Admin (slug dapat diubah via env COY_ADMIN_PATH) ----
    $adminSlug = trim(strtolower(SiteConfig::envValue('COY_ADMIN_PATH')), "/ \t");
    if ($adminSlug === '' || !preg_match('/^[a-z0-9][a-z0-9\-_]{1,40}$/', $adminSlug)) {
        $adminSlug = 'admin';
    }
    if ($first === $adminSlug && count($parts) === 1) {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('X-Robots-Tag: noindex, nofollow');
        $adminConfigured = SiteConfig::adminPassword() !== '';
        $adminLoggedIn = $adminConfigured && SiteConfig::verifyAuthCookie();
        include COY_ROOT . '/src/views/admin.php';
        return;
    }

    // ---- Gerbang Maintenance (ON/OFF situs manual dari /admin atau SITE_MAINTENANCE=1) ----
    $siteConfig = SiteConfig::load();
    $siteOnline = !SiteConfig::envMaintenanceOverride() && (bool) ($siteConfig['site_enabled'] ?? true);
    if (!$siteOnline) {
        http_response_code(503);
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
        header('Retry-After: 300');
        header('X-Content-Type-Options: nosniff');
        include COY_ROOT . '/src/views/maintenance.php';
        return;
    }

    // ---- Alias rute lama ----
    if ($first === 'sillabus') coy_redirect('/course');
    if ($first === 'course') {
        $sub = strtolower($parts[1] ?? '');
        $alias = ['ddp' => 'programming', 'diskrit' => 'discrete'];
        if (isset($alias[$sub])) coy_redirect('/course/' . $alias[$sub] . (count($parts) > 2 ? '/' . implode('/', array_map('rawurlencode', array_slice($parts, 2))) : ''));
    }

    $page = match ($first) {
        '', 'home' => 'home',
        'course', 'mode-kuis', 'quiz', 'settings', 'flexing' => $first,
        default => '404',
    };
    // Batas segmen: /course/<kursus>/<bahasa>/<modul> = 4, /quiz/<slug> (atau /quiz/review) = 2, lainnya = 1.
    $maxParts = ['course' => 4, 'quiz' => 2][$page] ?? 1;
    if ($page === '404' || count($parts) > $maxParts) coy_not_found($path);

    $courses = [];
    $courseView = 'hub';
    $progLang = '';
    if ($page === 'course') {
        // Validitas rute ditentukan oleh rutenya, bukan oleh ada/tidaknya data: katalog hilang atau kosong tetap
        // menampilkan halaman dengan state kosong, bukan 404. Hanya rute yang memang tidak dikenal yang 404.
        $courses = coy_load_courses();
        $sub = strtolower($parts[1] ?? '');
        if ($sub === 'programming') {
            $courseView = 'programming';
            if (isset($parts[2])) {
                $progLang = strtolower($parts[2]);
                $ids = array_filter(array_map(static fn (array $l): string => (string) ($l['id'] ?? ''), $courses['programming']['languages'] ?? []));
                // Bahasa baru dianggap tidak ada bila daftar bahasa tersedia dan tidak memuatnya.
                if ($ids && !in_array($progLang, $ids, true)) coy_not_found($path);
            }
        } elseif ($sub === 'discrete') {
            $courseView = 'discrete';
        } elseif ($sub !== '') {
            coy_not_found($path);
        }
    }

    // Catat kunjungan halaman publik (non-API, non-admin, bukan halaman 404)
    if ($page !== '404') {
        VisitorTracker::record($page);
    }

    coy_render_shell($page, [
        'title' => COY_PAGE_TITLES[$page],
        'courses' => $courses,
        'courseView' => $courseView,
        'progLang' => $progLang,
        'requestedPath' => $path,
        'siteConfig' => $siteConfig,
    ]);
}

/** Merender kerangka HTML (head + navbar + semua view + footer + skrip). */
function coy_render_shell(string $page, array $ctx): void {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('X-Content-Type-Options: nosniff');

    $title = (string) $ctx['title'];
    $courses = $ctx['courses'];
    $courseView = $ctx['courseView'];
    $progLang = $ctx['progLang'];
    $requestedPath = $ctx['requestedPath'];
    $siteConfig = $ctx['siteConfig'] ?? SiteConfig::load();
    $siteFeatures = $siteConfig['features'] ?? [];
    $featAi = (bool) ($siteFeatures['ai_tutor'] ?? true);
    $featFlex = (bool) ($siteFeatures['flexing'] ?? true);
    $featCourse = (bool) ($siteFeatures['course_mode'] ?? true);
    $featQuiz = (bool) ($siteFeatures['quiz_mode'] ?? true);
    $featAdvanced = (bool) ($siteFeatures['advanced_settings'] ?? true);
    $ann = $siteConfig['announcement'] ?? [];
    $annEnabled = !empty($ann['enabled']) && trim((string) ($ann['message'] ?? '')) !== '';
    $annType = in_array($ann['type'] ?? 'info', ['info', 'warning', 'success'], true) ? $ann['type'] : 'info';
    $annMsg = (string) ($ann['message'] ?? '');
    $hiddenUnless = static fn (string $name): string => $page === $name ? '' : 'hidden';
    $courseHidden = static fn (string $name): string => $courseView === $name ? '' : 'hidden';
    $asset = 'coy_asset';
    $h = 'coy_h';
        $views = COY_ROOT . '/src/views/';
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= $h($title) ?></title>
<link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/img/favicon-32.png">
<link rel="alternate icon" href="/assets/img/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#7ACAB0">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="COY">

<?php
// Stylesheet CDN dimuat non-blocking agar loader sudah tampil pada render pertama (media=print lalu diaktifkan saat selesai).
$deferredCss = ['https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700&display=swap'];
// CodeMirror (CSS + JS) TIDAK dimuat di layout: app.js memuatnya lazy hanya saat editor kode dibutuhkan.
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://cdnjs.cloudflare.com" crossorigin>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="<?= $asset('assets/css/loader.css') ?>">
<?php foreach ($deferredCss as $href): ?>
<link rel="stylesheet" href="<?= $h($href) ?>" media="print" onload="this.media='all'">
<?php endforeach; ?>
<noscript>
<?php foreach ($deferredCss as $href): ?>
<link rel="stylesheet" href="<?= $h($href) ?>">
<?php endforeach; ?>
<style>body[data-boot] > * { visibility: visible !important; opacity: 1 !important; animation-play-state: running !important; } #coy-pageloader { display: none !important; }</style>
</noscript>
<link rel="stylesheet" href="<?= $asset('assets/css/global.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/home.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/quiz-mode.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/quiz-cbt.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/ai-tutor.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/course/hub.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/course/discrete-lab.css') ?>">
<link rel="stylesheet" href="<?= $asset('assets/css/settings.css') ?>">
<?php if ($page === '404'): ?>
<link rel="stylesheet" href="<?= $asset('assets/css/404.css') ?>">
<?php endif; ?>
</head>
<body class="min-h-screen flex flex-col<?= $featFlex ? '' : ' flexing-disabled' ?>" data-page="<?= $h($page) ?>" data-boot>
<?php if (!$featAi): ?>
<style>#btn-ai, #ai-panel { display: none !important; }</style>
<?php endif; ?>
<script>try {
  var m = localStorage.getItem('coy_nav_mode');
  if (m === 'bottom') m = 'floating'; // nilai lama
  if (m === 'floating') document.body.classList.add('nav-mode-floating');
  else if (m === 'center-orb') document.body.classList.add('nav-mode-orb');
  if (localStorage.getItem('coy_flexing') === '0') document.body.classList.add('flexing-disabled');
} catch (e) {}</script>

<?php include COY_ROOT . '/src/components/loader.php'; ?>

<?php include COY_ROOT . '/src/components/navbar.php'; ?>

<?php if ($annEnabled):
  $annStyle = match ($annType) {
      'warning' => 'background:#fffbeb;border-bottom:1px solid #fde68a;color:#92400e;',
      'success' => 'background:#ecfdf5;border-bottom:1px solid #a7f3d0;color:#065f46;',
      default   => 'background:#eff6ff;border-bottom:1px solid #bfdbfe;color:#1e40af;',
  };
?>
<div role="status" style="<?= $annStyle ?>padding:10px 16px;text-align:center;font-size:13px;font-weight:600;line-height:1.4;">
  <?= $h($annMsg) ?>
</div>
<?php endif; ?>

<main class="<?= $page === '404' ? 'flex-1 w-full' : 'flex-1 w-full pb-10' ?>">
<?php if ($page === '404'): ?>
<?php include $views . '404.php'; ?>
<?php else: ?>
<?php include $views . 'home.php'; /* Beranda + halaman Flexing (mobile) tampil melebar penuh */ ?>
<div class="coy-narrow w-full max-w-[1400px] mx-auto px-4">
<?php if ($page === 'course' && !$featCourse): ?>
<section class="py-16 text-center max-w-md mx-auto">
  <h2 class="text-xl font-bold text-slate-900 mb-2">Mode Materi Dinonaktifkan Sementara</h2>
  <p class="text-sm text-slate-600 mb-5">Admin sedang menonaktifkan fitur Mode Materi untuk sementara waktu.</p>
  <a href="/home" class="inline-flex items-center px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Kembali ke Beranda</a>
</section>
<?php else: ?>
<section id="view-course" class="<?= $hiddenUnless('course') ?> pt-5" data-course-view="<?= $h($courseView) ?>" data-prog-lang="<?= $h($progLang) ?>">
<?php
include $views . 'course/hub.php';
include $views . 'course/programming.php';
include $views . 'course/discrete.php';
?>
</section>
<?php endif; ?>
<?php if (in_array($page, ['mode-kuis', 'quiz'], true) && !$featQuiz): ?>
<section class="py-16 text-center max-w-md mx-auto">
  <h2 class="text-xl font-bold text-slate-900 mb-2">Mode Kuis Dinonaktifkan Sementara</h2>
  <p class="text-sm text-slate-600 mb-5">Admin sedang menonaktifkan fitur Mode Kuis untuk sementara waktu.</p>
  <a href="/home" class="inline-flex items-center px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Kembali ke Beranda</a>
</section>
<?php else: ?>
<?php
include $views . 'quiz-mode.php';
include $views . 'quiz.php';
?>
<?php endif; ?>
<?php
include $views . 'settings.php';
?>
</div>
<?php endif; ?>
</main>

<?php include COY_ROOT . '/src/components/footer.php'; ?>

<script src="<?= $asset('assets/js/loader.js') ?>"></script>
<script src="https://cdn.tailwindcss.com"></script>
<script src="https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js"></script>
<?php if ($page === '404'): ?>
<script src="<?= $asset('assets/js/error.js') ?>"></script>
<?php else: ?>
<script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify@3.1.6/dist/purify.min.js"></script>
<script src="<?= $asset('assets/js/markdown.js') ?>"></script>
<script src="<?= $asset('assets/js/flexing.js') ?>"></script>
<script src="<?= $asset('assets/js/app.js') ?>"></script>
<script src="<?= $asset('assets/js/ai-service.js') ?>"></script>
<script src="<?= $asset('assets/js/ai-tutor.js') ?>"></script>
<script src="<?= $asset('assets/js/quiz-review.js') ?>"></script>
<script src="<?= $asset('assets/js/course/reader.js') ?>"></script>
<script src="<?= $asset('assets/js/course/discrete-lab.js') ?>"></script>
<script src="<?= $asset('assets/js/course/manager.js') ?>"></script>
<?php endif; ?>
<script src="<?= $asset('assets/js/pwa.js') ?>" defer></script>
</body>
</html>
<?php
}
