<?php
declare(strict_types=1);

/**
 * GET  /api/health : status compiler lokal yang tersedia.
 * POST /api/run    : jalankan kode (java, python, cpp, sql).
 *
 * Dua jalur:
 *  - Terminal "Try it Yourself" (body memuat source: "terminal"): OnlineCompiler sebagai runner utama,
 *    LocalRunner hanya bila OnlineCompiler gagal secara sistem. Respons memuat "engine".
 *  - Selain itu (Quiz Mode): LocalRunner seperti sebelumnya.
 */
require_once __DIR__ . '/_common.php';
require_once COY_ROOT . '/src/services/LocalRunner.php';
require_once COY_ROOT . '/src/services/OnlineCompilerClient.php';

const LANGUAGES       = ['java', 'python', 'cpp', 'sql'];
const MAX_INPUTS      = 10;
const MAX_CODE        = 20000; // Quiz Mode
const QUIZ_RATE       = 40;    // permintaan per menit per IP, Quiz Mode
const TERMINAL_RATE   = 20;    // permintaan per menit per IP, Terminal

$method = apiBoot(['GET', 'POST']);
if (str_ends_with(strtok($_SERVER['REQUEST_URI'] ?? '', '?') ?: '', '/health') || $method === 'GET') {
    respond(200, [
        'status'    => 'ok',
        'platform'  => PHP_OS_FAMILY,
        'languages' => LANGUAGES,
        'tools'     => LocalRunner::tools(),
        'ai'        => ['providers' => ['gemini', 'openai', 'claude', 'deepseek']],
    ]);
}

@set_time_limit(120);
$req = readJsonBody();
$terminal = ($req['source'] ?? '') === 'terminal';

$lang = (string)($req['language'] ?? '');
$code = $req['code'] ?? null;
if (!in_array($lang, LANGUAGES, true)) respond(400, ['status' => 'error', 'message' => 'Bahasa tidak didukung.']);
if (!is_string($code) || trim($code) === '') respond(400, ['status' => 'error', 'message' => 'Kode kosong.']);
if ($terminal) validatePublicRequest($code);
elseif (strlen($code) > MAX_CODE) respond(400, ['status' => 'error', 'message' => 'Kode lebih dari ' . MAX_CODE . ' karakter.']);
if (strpos($code, "\0") !== false) respond(400, ['status' => 'error', 'message' => 'Kode mengandung karakter tidak valid.']);

$inputs = $req['inputs'] ?? [''];
if (!is_array($inputs) || !$inputs || count($inputs) > MAX_INPUTS) $inputs = [''];
$inputs = array_map(fn($v) => substr((string)$v, 0, 2000), array_values($inputs));
$setup  = (string)($req['setup'] ?? '');
$script = !empty($req['script']);

$storage = COY_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR;

if (!$terminal) {
    rateLimit($storage . 'temp' . DIRECTORY_SEPARATOR . 'ratelimit', QUIZ_RATE);
} else {
    rateLimit($storage . 'ratelimit', TERMINAL_RATE);
    if (strlen($setup) > 20000) sysError('Skrip setup tidak diizinkan.');
}

try {
    $client = new OnlineCompilerClient(env('COMPILER_API_KEY'));
    if ($terminal) {
        $result = $client->execute($lang, $code, $inputs[0], $setup);
    } else {
        $results = [];
        foreach ($inputs as $in) {
            $results[] = $client->execute($lang, $code, $in, $setup);
        }
        $result = $results[0] ?? [];
    }
    $engine = 'onlinecompiler';
} catch (OnlineCompilerUnavailable $e) {
    error_log('COY: fallback ke LocalRunner. ' . $e->getMessage());
    $result = LocalRunner::execute($lang, $code, $terminal ? [$inputs[0]] : $inputs, $setup, $script);
    $result['output'] = "[Alasan Fallback: " . $e->getMessage() . "]\n" . ($result['output'] ?? '');
    $engine = 'local_fallback';
}
respond(200, $result + ['engine' => $engine]);