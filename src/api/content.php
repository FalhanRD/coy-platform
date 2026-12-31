<?php
declare(strict_types=1);

/**
 * GET /api/content?path=course/programming/java/index.json
 * Membaca JSON konten dari storage/data/ dengan whitelist path ketat (anti directory traversal).
 */
require_once __DIR__ . '/_common.php';
require_once COY_ROOT . '/src/services/KvStore.php';

apiBoot(['GET', 'HEAD'], false);

function contentFail(int $http, string $message): void {
    respond($http, ['status' => 'error', 'message' => $message]);
}

$path = $_GET['path'] ?? '';
if (!is_string($path) || $path === '' || strlen($path) > 160) contentFail(400, 'Parameter path tidak valid.');

// Whitelist: hanya .json dengan huruf/angka/-/_ dan "/" sebagai pemisah; tanpa "..", "//", atau titik tersembunyi.
if (!preg_match('#^(?:course/[a-z0-9][a-z0-9_\-]*(?:/[a-z0-9][a-z0-9_\-]*){0,3}\.json|demo-questions\.json)$#i', $path)) {
    contentFail(400, 'Path tidak diizinkan.');
}

// Cek override dari Admin Panel (Upstash Redis / file lokal) terlebih dahulu
$overrideKey = 'coy:content:' . $path;
$overrideJson = null;
if (KvStore::isRemote()) {
    $remote = KvStore::getJson($overrideKey);
    if (is_array($remote)) {
        $overrideJson = json_encode($remote, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
if ($overrideJson === null) {
    $ovFile = COY_ROOT . '/storage/content-overrides/' . hash('sha256', $path) . '.json';
    if (is_file($ovFile)) {
        $overrideJson = (string) @file_get_contents($ovFile);
    }
}
if (is_string($overrideJson) && $overrideJson !== '') {
    $etag = '"' . md5($overrideJson) . '"';
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-cache');
    header('ETag: ' . $etag);
    $clientEtag = preg_replace('/^W\//', '', trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')));
    $clientEtag = preg_replace('/-(gzip|br|deflate)"$/', '"', (string) $clientEtag);
    if ($clientEtag === $etag) { http_response_code(304); exit; }
    header('Content-Length: ' . strlen($overrideJson));
    echo $overrideJson;
    exit;
}

$root = realpath(COY_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'data');
$full = $root ? realpath($root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $path)) : false;
if ($root === false || $full === false || !str_starts_with($full, $root . DIRECTORY_SEPARATOR) || !is_file($full)) {
    contentFail(404, 'Konten tidak ditemukan.');
}

$etag = '"' . md5_file($full) . '"';
header('Content-Type: application/json; charset=utf-8');
// no-cache = boleh disimpan, tetapi SELALU divalidasi ulang lewat ETag (304 murah). Perubahan JSON terbaca tanpa menunggu max-age.
header('Cache-Control: no-cache');
header('ETag: ' . $etag);
// Toleran terhadap ETag yang diubah server/proxy saat kompresi (W/"..." atau "...-gzip").
$clientEtag = preg_replace('/^W\//', '', trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')));
$clientEtag = preg_replace('/-(gzip|br|deflate)"$/', '"', (string) $clientEtag);
if ($clientEtag === $etag) { http_response_code(304); exit; }
header('Content-Length: ' . filesize($full));
readfile($full);
