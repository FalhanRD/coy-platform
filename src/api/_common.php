<?php
declare(strict_types=1);

/**
 * COY API: fungsi bersama (env, respons JSON, CORS, token).
 * Termasuk validasi endpoint publik (method, asal request, ukuran payload) dan rate limit per IP.
 * File ini hanya boleh di-require lewat public/index.php (COY_ROOT harus terdefinisi).
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

const IS_WIN = PHP_OS_FAMILY === 'Windows';

// this must be in .env file
const ALLOWED_HOSTS  = ['tarocoy.my.id', 'www.tarocoy.my.id', 'localhost', '127.0.0.1'];
const MAX_CODE_BYTES = 15 * 1024;


// test
function env(string $key): string {
    static $file = null;
    $value = getenv($key);
    if ($value !== false && $value !== '') return (string)$value;
    if (isset($_ENV[$key]) && is_string($_ENV[$key]) && $_ENV[$key] !== '') return $_ENV[$key];
    if ($file === null) {
        $file = [];
        $path = COY_ROOT . DIRECTORY_SEPARATOR . '.env';
        $lines = is_file($path) ? (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [];
        foreach ($lines as $n => $line) {
            if ($n === 0) $line = preg_replace('/^\xEF\xBB\xBF/', '', $line);
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
            if (str_starts_with($line, 'export ')) $line = ltrim(substr($line, 7));
            [$name, $val] = explode('=', $line, 2);
            $file[trim($name)] = trim($val, " \t\"'");
        }
    }
    return $file[$key] ?? '';
}


function respond(int $http, array $data): void {
    http_response_code($http);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function sysError(string $msg): void { respond(200, ['status' => 'error', 'message' => $msg]); }

function cutText(string $text, int $start, int $length): string {
    return function_exists('mb_substr') ? mb_substr($text, $start, $length) : (string)substr($text, $start, $length);
}


/** Header CORS + JSON, penanganan OPTIONS, dan pengecekan token opsional (COY_TOKEN). */
function apiBoot(array $allowedMethods, bool $requireToken = true): string {
    $origin = env('ALLOWED_ORIGIN') ?: '*';
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: ' . implode(', ', $allowedMethods) . ', OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-COY-Token');
    header('Access-Control-Max-Age: 86400');
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'OPTIONS') { http_response_code(204); exit; }
    if (!in_array($method, $allowedMethods, true)) respond(405, ['status' => 'error', 'message' => 'Method tidak didukung.']);

    $token = env('COY_TOKEN');
    if ($requireToken && $token && !hash_equals($token, $_SERVER['HTTP_X_COY_TOKEN'] ?? '')) {
        respond(401, ['status' => 'error', 'message' => 'Token tidak valid.']);
    }
    return $method;
}

/** Body JSON dari request (atau 400). */
function readJsonBody(): array {
    $req = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($req)) respond(400, ['status' => 'error', 'message' => 'Body harus JSON.']);
    return $req;
}

/**
 * Validasi endpoint yang memakai kuota eksternal: wajib POST, Origin/Referer dari host yang diizinkan,
 * dan kode maksimal $maxBytes. Origin/Referer bisa dipalsukan klien non-browser; pembatas utamanya rate limit.
 */
function validatePublicRequest(string $code, int $maxBytes = MAX_CODE_BYTES): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') respond(405, ['status' => 'error', 'message' => 'Method tidak didukung.']);

    $source = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($source === '') $source = (string)($_SERVER['HTTP_REFERER'] ?? '');
    $host = strtolower((string)parse_url($source, PHP_URL_HOST));
    if (!in_array($host, ALLOWED_HOSTS, true)) respond(403, ['status' => 'error', 'message' => 'Asal permintaan tidak diizinkan.']);

    if (strlen($code) > $maxBytes) {
        respond(413, ['status' => 'error', 'message' => 'Kode melebihi batas ' . intdiv($maxBytes, 1024) . ' KB.']);
    }
}

/** Rate limit per IP (jendela geser) berbasis file di $dir. Membalas 429 bila melebihi batas. */
function rateLimit(string $dir, int $max, int $window = 60): void {
    if (!is_dir($dir)) @mkdir($dir, 0775, true);

    // Sesekali buang file IP yang sudah tidak aktif.
    if (random_int(1, 100) === 1) {
        foreach (glob($dir . DIRECTORY_SEPARATOR . '*.json') ?: [] as $old) {
            if (time() - (int)@filemtime($old) > $window) @unlink($old);
        }
    }

    $file = $dir . DIRECTORY_SEPARATOR . hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? 'x')) . '.json';
    $fh = @fopen($file, 'c+');
    if (!$fh) { error_log('COY: rate limit nonaktif, folder tidak bisa ditulis: ' . $dir); return; }
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh);
    $hits = array_values(array_filter(json_decode($raw ?: '[]', true) ?: [], fn($t) => is_int($t) && $t > time() - $window));
    $blocked = count($hits) >= $max;
    if (!$blocked) $hits[] = time();
    ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($hits));
    flock($fh, LOCK_UN); fclose($fh);
    if ($blocked) {
        header('Retry-After: ' . $window);
        respond(429, ['status' => 'error', 'message' => 'Terlalu banyak permintaan. Coba lagi dalam satu menit.']);
    }
}
