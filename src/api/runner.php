<?php
declare(strict_types=1);

/**
 * GET  /api/health : status compiler yang tersedia.
 * POST /api/run    : jalankan kode (java, python, cpp, sql).
 *
 *  - sql               : LocalRunner (SQLite3 in-memory), untuk Terminal maupun Quiz.
 *  - java, python, cpp : OnlineCompiler untuk Terminal (source: "terminal", satu input) dan Quiz (semua input);
 *                        LocalRunner hanya bila OnlineCompiler gagal secara sistem.
 */
require_once __DIR__ . '/_common.php';
require_once COY_ROOT . '/src/services/SiteConfig.php';
require_once COY_ROOT . '/src/services/CompilerStats.php';
require_once COY_ROOT . '/src/services/LocalRunner.php';
require_once COY_ROOT . '/src/services/OnlineCompilerClient.php';

const LANGUAGES       = ['java', 'python', 'cpp', 'sql', 'rust'];
const MAX_INPUTS      = 10;
const MAX_CODE        = 20000; // Quiz Mode
const QUIZ_RATE       = 40;    // permintaan per menit per IP, Quiz Mode
const TERMINAL_RATE   = 20;    // permintaan per menit per IP, Terminal

/**
 * Quiz: satu panggilan OnlineCompiler per test case, disusun ke bentuk respons LocalRunner.
 * Berhenti pada run pertama yang tidak "ok".
 */
function runQuizOnline(OnlineCompilerClient $client, string $lang, string $code, array $inputs, string $setup): array
{
    $runs = [];
    foreach ($inputs as $input) {
        $one = $client->execute($lang, $code, $input, $setup);
        if ($one['status'] !== 'ok') return $one + ['engine' => 'onlinecompiler'];

        $run = $one['runs'][0];
        $runs[] = $run;
        if ($run['status'] === 'ok') continue;

        if ($run['output'] === '' && isCompileError($lang, $run['error'])) {
            return ['status' => 'compile_error', 'compiler_error' => $run['error'], 'output' => '', 'runs' => [], 'engine' => 'onlinecompiler'];
        }
        // Frontend memasangkan runs[] dengan test case menurut urutan; isi sisanya agar tidak terbaca "output kosong"
        // (yang bahkan dianggap lulus bila Expected kosong).
        $skipped = ['status' => 'runtime_error', 'output' => '', 'error' => 'Tidak dijalankan karena tes sebelumnya gagal.'];
        $runs = array_pad($runs, count($inputs), $skipped);
        break;
    }
    return ['status' => 'ok', 'compiler_error' => '', 'output' => $runs[0]['output'] ?? '', 'runs' => $runs, 'engine' => 'onlinecompiler'];
}

/** OnlineCompiler tidak membedakan gagal kompilasi dari runtime error, jadi dikenali dari pesannya. */
function isCompileError(string $lang, string $error): bool
{
    return match ($lang) {
        'java'  => str_contains($error, 'error: compilation failed'),
        'cpp'   => (bool) preg_match('/\.(?:cpp|cc|cxx|h):\d+:\d+: (?:fatal )?error:|ld returned \d+ exit status/', $error),
        default => false,
    };
}

$method = apiBoot(['GET', 'POST']);
$isHealth = str_ends_with(strtok($_SERVER['REQUEST_URI'] ?? '', '?') ?: '', '/health') || $method === 'GET';
if (!$isHealth) {
    if (!SiteConfig::isSiteOnline()) {
        respond(503, ['status' => 'error', 'message' => 'Situs sedang dalam mode pemeliharaan.']);
    }
    if (!SiteConfig::isFeatureEnabled('runner')) {
        respond(503, ['status' => 'error', 'message' => 'Code Runner sedang dinonaktifkan sementara oleh admin.']);
    }
}
if ($isHealth) {
    $tools = LocalRunner::tools();
    if (trim((string) env('COMPILER_API_KEY')) !== '') {
        $tools = array_merge($tools, ['java' => true, 'python' => true, 'cpp' => true, 'rust' => true]); // sql tetap dari LocalRunner
    }
    respond(200, [
        'status'    => 'ok',
        'platform'  => PHP_OS_FAMILY,
        'languages' => LANGUAGES,
        'tools'     => $tools,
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
if (!$terminal && strlen($code) > MAX_CODE) respond(400, ['status' => 'error', 'message' => 'Kode lebih dari ' . MAX_CODE . ' karakter.']);
// Quiz juga memakai kuota API, jadi Origin/Referer diperiksa untuk kedua mode.
validatePublicRequest($code, $terminal ? MAX_CODE_BYTES : 4 * MAX_CODE);
if (strpos($code, "\0") !== false) respond(400, ['status' => 'error', 'message' => 'Kode mengandung karakter tidak valid.']);

$inputs = $req['inputs'] ?? [''];
if (!is_array($inputs) || !$inputs || count($inputs) > MAX_INPUTS) $inputs = [''];
$inputs = array_map(fn($v) => substr((string)$v, 0, 2000), array_values($inputs));
$setup  = (string)($req['setup'] ?? '');
$script = !empty($req['script']);

$storage = COY_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR;

if ($terminal) rateLimit($storage . 'ratelimit', TERMINAL_RATE);
else rateLimit($storage . 'temp' . DIRECTORY_SEPARATOR . 'ratelimit', QUIZ_RATE);

if (strlen($setup) > 20000) sysError('Skrip setup tidak diizinkan.');
if ($terminal) $inputs = [$inputs[0]];

if ($lang === 'sql') {
    $t0 = microtime(true);
    $result = LocalRunner::execute($lang, $code, $inputs, $setup, $script);
    CompilerStats::record($lang, (string)($result['status'] ?? 'error'), (int)round((microtime(true) - $t0) * 1000), 'local', $terminal ? 'terminal' : 'quiz');
    respond(200, $terminal ? $result + ['engine' => 'local'] : $result);
}

$t0 = microtime(true);
try {
    $client = new OnlineCompilerClient((string) env('COMPILER_API_KEY'));
    $result = $terminal
        ? $client->execute($lang, $code, $inputs[0], $setup) + ['engine' => 'onlinecompiler']
        : runQuizOnline($client, $lang, $code, $inputs, $setup);
} catch (OnlineCompilerUnavailable $e) {
    error_log('COY: fallback ke LocalRunner. ' . $e->getMessage());
    $result = LocalRunner::execute($lang, $code, $inputs, $setup, $script) + ['engine' => 'local_fallback'];
}
CompilerStats::record($lang, (string)($result['status'] ?? 'error'), (int)round((microtime(true) - $t0) * 1000), (string)($result['engine'] ?? 'onlinecompiler'), $terminal ? 'terminal' : 'quiz');
respond(200, $result);