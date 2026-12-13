<?php
declare(strict_types=1);

/**
 * COY — front controller. Satu-satunya pintu masuk web (document root = folder public/).
 * Jalankan lokal:  php -S localhost:8000 -t public public/index.php
 */
define('COY_ROOT', dirname(__DIR__));

// Server bawaan PHP: biarkan file statis di public/ (css, js, gambar) dilayani langsung.
if (PHP_SAPI === 'cli-server') {
    $requested = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $file = realpath(__DIR__ . rawurldecode($requested));
    if ($requested !== '/' && $file !== false && is_file($file)
        && str_starts_with($file, __DIR__ . DIRECTORY_SEPARATOR)
        && !str_ends_with(strtolower($file), '.php')
        && !str_starts_with(basename($file), '.')) {
        return false;
    }
}

require COY_ROOT . '/src/routes.php';
coy_dispatch();
