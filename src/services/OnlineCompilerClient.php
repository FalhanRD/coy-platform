<?php
declare(strict_types=1);

if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once __DIR__ . '/LocalRunner.php';

final class OnlineCompilerUnavailable extends RuntimeException {}

final class OnlineCompilerClient
{
    private const ENDPOINT        = 'https://api.onlinecompiler.io/api/run-code-sync/';
    private const TIMEOUT         = 20;  // detik, timeout cURL
    private const CONNECT_TIMEOUT = 10;

    private const TIME_LIMIT      = 8;

    private const COMPILERS = [
        'java'   => 'openjdk-25',
        'python' => 'python-3.14',
        'cpp'    => 'g++-15',
        'sql'    => 'sqlite-3',
        'rust'   => 'rust-1.93',
    ];

    public function __construct(private string $apiKey, private string $endpoint = self::ENDPOINT) {}

    public function execute(string $lang, string $code, string $stdin = '', string $setup = ''): array
    {
        $key = trim($this->apiKey);
        if ($key === '' || strtolower($key) === 'xxx') throw new OnlineCompilerUnavailable('COMPILER_API_KEY belum diisi.');
        if (!function_exists('curl_init')) throw new OnlineCompilerUnavailable('Ekstensi cURL PHP tidak aktif.');

        $sqlOffset = 0;
        if ($lang === 'sql') [$code, $sqlOffset] = $this->buildSqlScript($code, $setup);
        elseif ($lang === 'java') $code = $this->addJavaLauncher($code);

        if ($stdin !== '' && !str_ends_with($stdin, "\n")) $stdin .= "\n";

        [$status, $body] = $this->post($key, [
            'compiler'   => self::COMPILERS[$lang],
            'code'       => $code,
            'input'      => $stdin,
            'time_limit' => self::TIME_LIMIT,
        ]);

        if (in_array($status, [401, 403, 429], true) || ($status >= 500 && $status <= 599)) {
            throw new OnlineCompilerUnavailable("OnlineCompiler menjawab HTTP $status.");
        }
        $data = json_decode($body, true);
        if ($status !== 200) {
            
            $detail = is_array($data) && is_string($data['error'] ?? null) ? ': ' . $data['error'] : '';
            return ['status' => 'error', 'message' => "Compiler menolak permintaan (HTTP $status)$detail"];
        }
        if (!is_array($data) || (!array_key_exists('output', $data) && !array_key_exists('error', $data))) {
            throw new OnlineCompilerUnavailable('Respons OnlineCompiler tidak valid.');
        }
        return $this->toPayload($data, $sqlOffset);
    }

    /** @return array{0:int,1:string} status HTTP dan body */
    private function post(string $key, array $payload): array
    {
        $ch = curl_init($this->endpoint);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
            CURLOPT_HTTPHEADER     => ['Authorization: ' . $key, 'Content-Type: application/json'], // tanpa "Bearer"
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => self::CONNECT_TIMEOUT,
            CURLOPT_TIMEOUT        => self::TIMEOUT,
        ]);
        $body   = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error  = curl_error($ch);
        unset($ch);
        if ($body === false) throw new OnlineCompilerUnavailable('cURL gagal: ' . $error);
        return [$status, (string) $body];
    }

    private function toPayload(array $data, int $sqlOffset): array
    {
        $text = static fn (mixed $v): string => rtrim(str_replace("\r\n", "\n", is_scalar($v) ? (string) $v : ''));
        $output = $text($data['output'] ?? '');
        $error  = $text($data['error'] ?? '');
        $exit   = (int) ($data['exit_code'] ?? (($data['status'] ?? '') === 'error' ? 1 : 0));

        if ($sqlOffset > 0) {
            
            $error = (string) preg_replace_callback('/\b(near line )(\d+)/',
                static fn (array $m): string => $m[1] . max(1, (int) $m[2] - $sqlOffset), $error);
        }

        $status = match (true) {
            $exit === 0   => 'ok',
            $exit === 124 => 'timeout',
            default       => 'runtime_error',
        };
        if ($status === 'timeout') {
            $error = trim($error . "\nTime limit exceeded (" . self::TIME_LIMIT . ' detik).');
        } elseif ($status !== 'ok' && $error === '') {
            $error = "Program berhenti dengan exit code $exit.";
        }
        if (!empty($data['truncated'])) $error = trim($error . "\n(output dipotong karena terlalu panjang)");

        return [
            'status'         => 'ok',
            'compiler_error' => '',
            'output'         => $output,
            'runs'           => [['status' => $status, 'output' => $output, 'error' => $error]],
        ];
    }

    /**
     * sqlite-3 hanya menerima satu script (dibaca CLI sqlite3): gabungkan setup modul + query pengguna,
     * dengan format output yang sama seperti LocalRunner (kolom dipisah " | ", NULL ditulis "NULL").
     *
     * @return array{0:string,1:int} script dan jumlah baris sebelum query pengguna
     */
    private function buildSqlScript(string $query, string $setup): array
    {
        $head = ".bail on\n.headers off\n.mode list\n.separator \" | \"\n.nullvalue NULL\n";
        if (trim($setup) !== '') $head .= rtrim($setup) . "\n;\n";

        $script = $head . rtrim($query) . "\n;\n";

        $statements = LocalRunner::splitSql($query);
        $last = $statements ? $statements[count($statements) - 1] : '';
        if (preg_match('/^(insert|update|delete|replace)\b/i', $last)) {
            $script .= "SELECT 'Perintah dijalankan. Baris terpengaruh: ' || changes();\n";
        } elseif (preg_match('/^(create|drop|alter)\b/i', $last)) {
            $script .= "SELECT 'Perintah dijalankan.';\n";
        }
        return [$script, substr_count($head, "\n")];
    }

    /**
     * OnlineCompiler menjalankan Java lewat source launcher
     */
    private function addJavaLauncher(string $code): string
    {
        $mask = (string) preg_replace_callback(
            '~//[^\n]*|/\*.*?\*/|"""(?:\\\\.|.)*?"""|"(?:\\\\.|[^"\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\n])*\'~s',
            static fn (array $m): string => (string) preg_replace('/[^\n]/', ' ', $m[0]),
            $code
        );
        $type = '~(?:\b(?:public|final|abstract|sealed|non-sealed|strictfp)\s+)*(?<![.@])\b(?:class|interface|record|enum)\s+([A-Za-z_]\w*)~';
        if (!preg_match_all($type, $mask, $m, PREG_OFFSET_CAPTURE)) return $code;

        // Hanya deklarasi top-level (kedalaman kurung kurawal 0).
        $top = [];
        foreach ($m[0] as $i => [, $pos]) {
            $before = substr($mask, 0, $pos);
            if (substr_count($before, '{') === substr_count($before, '}')) $top[] = [$m[1][$i][0], $pos];
        }
        if (count($top) < 2) return $code;

        $main = '~\bstatic\s+(?:final\s+)?void\s+main\s*\(\s*(?:final\s+)?String\b~';
        $first = substr($mask, $top[0][1], $top[1][1] - $top[0][1]);
        if (preg_match($main, $first)) return $code;

        foreach ($top as $i => [$name, $pos]) {
            $body = substr($mask, $pos, ($top[$i + 1][1] ?? strlen($mask)) - $pos);
            if ($name === 'Main' && preg_match($main, $body)) {
                $stub = 'final class CoyLaunch { public static void main(String[] a) throws Throwable { Main.main(a); } } ';
                return substr_replace($code, $stub, $top[0][1], 0);
            }
        }
        return $code;
    }
}
