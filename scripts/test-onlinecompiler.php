<?php
declare(strict_types=1);

/**
 * Uji cepat ke OnlineCompiler ASLI memakai COMPILER_API_KEY dari .env (memakai 5 run kuota).
 * Jalankan dari akar proyek:  php scripts/test-onlinecompiler.php
 */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
define('COY_ROOT', dirname(__DIR__));
require COY_ROOT . '/src/api/_common.php';
require COY_ROOT . '/src/services/OnlineCompilerClient.php';

$module = static fn (string $f): array => json_decode((string) file_get_contents(COY_ROOT . "/storage/data/course/programming/$f"), true);
$lines = static fn (mixed $c): string => is_array($c) ? implode("\n", $c) : (string) $c;
$dml = $module('sql/06-dml.json');

$cases = [
    'python + stdin'            => ['python', 'print("Halo", input())', 'Budi', ''],
    'java + Scanner'            => ['java', 'public class Main { public static void main(String[] a) { System.out.println("Halo " + new java.util.Scanner(System.in).next()); } }', 'Budi', ''],
    'java, Main bukan di atas'  => ['java', $lines($module('java/14-poly.json')['examples'][0]['code']), '', ''],
    'cpp + stdin'               => ['cpp', "#include <iostream>\n#include <string>\nint main(){ std::string n; std::cin >> n; std::cout << \"Halo \" << n; }", 'Budi', ''],
    'sql (contoh materi DML)'   => ['sql', $lines($dml['examples'][1]['code']), '', (string) $dml['setup']],
];

$client = new OnlineCompilerClient(env('COMPILER_API_KEY'));
$failed = 0;
foreach ($cases as $name => [$lang, $code, $stdin, $setup]) {
    try {
        $r = $client->execute($lang, $code, $stdin, $setup);
        $run = $r['runs'][0] ?? ['status' => $r['status'], 'output' => '', 'error' => $r['message'] ?? ''];
    } catch (OnlineCompilerUnavailable $e) {
        $run = ['status' => 'unavailable', 'output' => '', 'error' => $e->getMessage()];
    }
    if ($run['status'] !== 'ok') $failed++;
    echo "== $name: {$run['status']}\n{$run['output']}\n" . ($run['error'] !== '' ? "[stderr] {$run['error']}\n" : '');
}
exit($failed ? 1 : 0);
