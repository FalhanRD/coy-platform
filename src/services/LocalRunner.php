<?php
declare(strict_types=1);

/**
 * LocalRunner: eksekusi kode di server PHP ini (java, python, cpp, sql).
 * Dipakai untuk:
 *  - cadangan darurat Terminal "Try it Yourself" bila OnlineCompiler tidak bisa memproses request.
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

/** Menghentikan eksekusi lokal dengan status "error" (pesan sistem untuk pengguna). */
final class LocalRunnerHalt extends RuntimeException {}

final class LocalRunner
{
    private const MAX_OUT         = 65536;
    private const RUN_TIMEOUT     = 4;      
    private const COMPILE_TIMEOUT = 25;    
    private const STALE_AFTER     = 900;    

    private const SOURCE_BLOCKLIST = [
        'python' => [
            '/\b(?:import|from)\s+(?:os|subprocess|socket|shutil|ctypes|multiprocessing|signal|pathlib|importlib|pty|resource|http|urllib|ftplib|smtplib|telnetlib|requests|pickle|marshal|glob|tempfile|builtins|sysconfig|platform|webbrowser|asyncio|threading)\b/i' => 'modul sistem/jaringan (os, subprocess, socket, dll.)',
            '/__import__|__builtins__|__subclasses__|__globals__|\b(?:eval|exec|compile|breakpoint|open)\s*\(/' => 'eval/exec/open dan pengaksesan internal Python',
        ],
        'java' => [
            '/\b(?:Runtime\s*\.\s*getRuntime|ProcessBuilder|ProcessHandle|ClassLoader|URLClassLoader|SecurityManager)\b/' => 'eksekusi proses OS / class loader',
            '/\bSystem\s*\.\s*(?:load|loadLibrary|getenv|setProperty|setSecurityManager|setOut|setErr|setIn)\b/' => 'System.load/getenv/setProperty',
            '/\b(?:Class\s*\.\s*forName|java\s*\.\s*lang\s*\.\s*(?:reflect|invoke)|java\s*\.\s*net|java\s*\.\s*rmi|javax\s*\.\s*script|java\s*\.\s*sql|sun\s*\.\s*misc|jdk\s*\.\s*internal)\b/' => 'refleksi/jaringan',
            '/\b(?:FileReader|FileWriter|FileInputStream|FileOutputStream|RandomAccessFile|PrintWriter\s*\(\s*"|Socket|ServerSocket|HttpClient|HttpURLConnection)\b|\bnew\s+File\s*\(|\bFiles\s*\.|\bPaths\s*\.\s*get\b|\bPath\s*\.\s*of\b/' => 'akses file/jaringan',
        ],
        'cpp' => [
            '/\b(?:system|popen|pclose|fork|vfork|execl|execlp|execle|execv|execvp|execve|fopen|freopen|tmpfile|chdir|chmod|chown|kill|dlopen|syscall|ptrace|mmap|socket|connect|bind|listen|accept)\s*\(/' => 'system/popen/fork/exec/fopen dan sejenisnya',
            '/\b(?:ifstream|ofstream|fstream|filebuf|filesystem)\b/' => 'akses file (fstream/filesystem)',
            '/#\s*include\s*(?:"[^"]*"|<\s*(?:fstream|filesystem|unistd\.h|dlfcn\.h|signal\.h|csignal|pthread\.h|sys\/[^>]*|netinet\/[^>]*|arpa\/[^>]*|[^>]*\.\.[^>]*|\/[^>]*)\s*>)/' => '#include file/sistem yang tidak diizinkan',
            '/\b(?:__asm__|asm|__asm|__has_include|\.incbin)\b/' => 'inline assembly',
        ],
    ];

    /**
     * @param string[] $inputs satu stdin per run
     * @return array payload JSON: status, compiler_error/message, output, runs[]
     */
    public static function execute(string $lang, string $code, array $inputs, string $setup = '', bool $script = false): array
    {
        try {
            return self::dispatch($lang, $code, $inputs, $setup, $script);
        } catch (LocalRunnerHalt $e) {
            return ['status' => 'error', 'message' => $e->getMessage()];
        }
    }

    private static function halt(string $message): void
    {
        throw new LocalRunnerHalt($message);
    }

    private static function dispatch(string $lang, string $code, array $inputs, string $setup, bool $script): array
    {
        self::sweepTemp();
        if ($lang !== 'sql' && ($blocked = self::guardSource($lang, $code)) !== null) {
            return ['status' => 'compile_error', 'compiler_error' => $blocked, 'output' => '', 'runs' => []];
        }

        if ($lang === 'sql') return self::runSql($code, $setup, count($inputs), $script);

        $base = self::tempBase();
        $dir = $base . DIRECTORY_SEPARATOR . bin2hex(random_bytes(8));
        if (!@mkdir($dir, 0777)) self::halt('Folder temp tidak bisa ditulis.');
        register_shutdown_function([self::class, 'rrmdir'], $dir);

        $compile = null;
        $runCmd  = [];

        switch ($lang) {
            case 'python':
                $py = self::pythonCmd();
                if (!$py) self::halt('Python tidak ditemukan di PATH server.');
                file_put_contents("$dir/main.py", $code);
                $runCmd = self::limited(array_merge($py, ['-I', '-B', 'main.py']), true);
                break;

            case 'java':
                $javac = self::which('javac'); $java = self::which('java');
                if (!$javac || !$java) self::halt('JDK (javac/java) tidak ditemukan di PATH server.');
                $cls = 'Main';
                if (preg_match('/public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_]\w*)/', $code, $m)) $cls = $m[1];
                file_put_contents("$dir/$cls.java", $code);
                $compile = [$javac, '-encoding', 'UTF-8', '-J-Xmx256m', "$cls.java"];
                $runCmd  = self::limited([$java, '-Xmx128m', '-Xss512k', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-cp', '.', $cls], false);
                break;

            case 'cpp':
                $gpp = self::which('g++');
                if (!$gpp) self::halt('g++ tidak ditemukan di PATH server.');
                $exe = IS_WIN ? 'main.exe' : 'main';
                file_put_contents("$dir/main.cpp", $code);
                $compile = [$gpp, '-std=c++17', '-O1', '-o', $exe, 'main.cpp'];
                $runCmd  = self::limited([$dir . DIRECTORY_SEPARATOR . $exe], true);
                break;
        }

        if ($compile) {
            $c = self::run($compile, $dir, '', self::COMPILE_TIMEOUT);
            if ($c['sys'])     self::halt('Compiler gagal dijalankan: ' . $c['err']);
            if ($c['timeout']) self::halt('Kompilasi melebihi batas waktu server.');
            if ($c['exit'] !== 0) {
                $msg = self::cleanMsg($c['err'] !== '' ? $c['err'] : $c['out'], $dir);
                return ['status' => 'compile_error', 'compiler_error' => $msg ?: 'Kompilasi gagal.', 'output' => '', 'runs' => []];
            }
        }

        $runs = [];
        foreach ($inputs as $stdin) {
            $r = self::run($runCmd, $dir, $stdin . (str_ends_with($stdin, "\n") || $stdin === '' ? '' : "\n"), self::RUN_TIMEOUT);
            if ($r['sys']) self::halt('Program gagal dijalankan: ' . $r['err']);
            if (stripos($r['err'], 'Microsoft Store') !== false) self::halt('Python belum terpasang (alias Microsoft Store). Install Python dari python.org lalu nonaktifkan App execution alias.');

            $status = 'ok';
            if ($r['timeout']) $status = 'timeout';
            elseif ($r['exit'] !== 0) $status = 'runtime_error';
            $runs[] = [
                'status' => $status,
                'output' => rtrim(str_replace("\r\n", "\n", $r['out'])),
                'error'  => $status === 'timeout' ? 'Time limit exceeded (' . self::RUN_TIMEOUT . ' detik).' : self::cleanMsg($r['err'], $dir),
            ];
        }
        return ['status' => 'ok', 'compiler_error' => '', 'output' => $runs[0]['output'] ?? '', 'runs' => $runs];
    }

    private static function which(string $name): ?string {
        $exts = IS_WIN ? ['.exe', '.bat', '.cmd', ''] : [''];
        foreach (explode(PATH_SEPARATOR, (string)getenv('PATH')) as $d) {
            $d = trim($d, " \t\"");
            if ($d === '') continue;
            foreach ($exts as $e) {
                $p = rtrim($d, '/\\') . DIRECTORY_SEPARATOR . $name . $e;
                if (is_file($p) && (IS_WIN || is_executable($p))) return $p;
            }
        }
        return null;
    }

    private static function pythonCmd(): ?array {
        foreach (IS_WIN ? ['python', 'py'] : ['python3', 'python'] as $n) {
            $p = self::which($n);
            if ($p) return $n === 'py' ? [$p, '-3'] : [$p];
        }
        return null;
    }

    public static function tools(): array {
        return [
            'java'   => (bool)(self::which('javac') && self::which('java')),
            'python' => self::pythonCmd() !== null,
            'cpp'    => (bool)self::which('g++'),
            'sql'    => class_exists('SQLite3'),
        ];
    }

    public static function rrmdir(string $dir): void {
        if (!is_dir($dir)) return;
        foreach (scandir($dir) ?: [] as $f) {
            if ($f === '.' || $f === '..') continue;
            $p = "$dir/$f";
            is_dir($p) && !is_link($p) ? self::rrmdir($p) : @unlink($p);
        }
        @rmdir($dir);
    }

    private static function killTree($proc, int $pid): void {
        if (IS_WIN && $pid > 0) @exec('taskkill /F /T /PID ' . $pid . ' >NUL 2>&1');
        @proc_terminate($proc, 9);
    }

    private static function run(array $cmd, string $cwd, string $stdin, int $sec): array {
        $id   = bin2hex(random_bytes(4));
        $fin  = "$cwd/.in_$id";
        $fout = "$cwd/.out_$id";
        $ferr = "$cwd/.err_$id";
        file_put_contents($fin, $stdin);
        $spec = [0 => ['file', $fin, 'r'], 1 => ['file', $fout, 'w'], 2 => ['file', $ferr, 'w']];

        $env = IS_WIN ? null : ['PATH' => getenv('PATH') ?: '/usr/local/bin:/usr/bin:/bin', 'HOME' => $cwd, 'LANG' => 'C.UTF-8'];

        $proc = @proc_open($cmd, $spec, $pipes, $cwd, $env);
        if (!is_resource($proc)) {
            @unlink($fin); @unlink($fout); @unlink($ferr);
            return ['exit' => -1, 'out' => '', 'err' => 'Gagal menjalankan proses.', 'timeout' => false, 'sys' => true];
        }

        $start = microtime(true);
        $exit = -1; $timeout = false;
        while (true) {
            $st = proc_get_status($proc);
            if (!$st['running']) { $exit = (int)$st['exitcode']; break; }
            clearstatcache();
            $over = (microtime(true) - $start) > $sec;
            if ($over || (int)@filesize($fout) > self::MAX_OUT || (int)@filesize($ferr) > self::MAX_OUT) {
                self::killTree($proc, (int)$st['pid']);
                $timeout = $over;
                break;
            }
            usleep(20000);
        }
        proc_close($proc);

        $out = (string)@file_get_contents($fout, false, null, 0, self::MAX_OUT);
        $err = (string)@file_get_contents($ferr, false, null, 0, self::MAX_OUT);
        @unlink($fin); @unlink($fout); @unlink($ferr);
        return ['exit' => $exit, 'out' => $out, 'err' => $err, 'timeout' => $timeout, 'sys' => false];
    }

    private static function cleanMsg(string $s, string $dir): string {
        $s = str_replace(["\r\n", $dir . '/', $dir . '\\', $dir], ["\n", '', '', ''], $s);
        return cutText(trim($s), 0, 4000);
    }

    private static function limited(array $cmd, bool $mem): array {
        $prl = IS_WIN ? null : self::which('prlimit');
        if (!$prl) return $cmd;
        $a = [$prl, '--cpu=' . (self::RUN_TIMEOUT + 1), '--fsize=1048576'];
        if ($mem) { $a[] = '--as=536870912'; $a[] = '--nproc=64'; }
        return array_merge($a, $cmd);
    }

    public static function splitSql(string $sql): array {
        $parts = [];
        $buf = '';
        $quote = '';
        $len = strlen($sql);
        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            if ($quote !== '') {
                $buf .= $ch;
                if ($ch === $quote) {
                    if (($sql[$i + 1] ?? '') === $quote) { $buf .= $sql[++$i]; } else { $quote = ''; }
                }
                continue;
            }
            if ($ch === '-' && ($sql[$i + 1] ?? '') === '-') {
                while ($i < $len && $sql[$i] !== "\n") $i++;
                $buf .= "\n";
                continue;
            }
            if ($ch === '/' && ($sql[$i + 1] ?? '') === '*') {
                $end = strpos($sql, '*/', $i + 2);
                $i = $end === false ? $len : $end + 1;
                $buf .= ' ';
                continue;
            }
            if ($ch === "'" || $ch === '"') { $quote = $ch; $buf .= $ch; continue; }
            if ($ch === ';') {
                if (trim($buf) !== '') $parts[] = trim($buf);
                $buf = '';
                continue;
            }
            $buf .= $ch;
        }
        if (trim($buf) !== '') $parts[] = trim($buf);
        return $parts;
    }

    private static function sqlReject(string $message): array {
        return ['status' => 'compile_error', 'compiler_error' => $message, 'output' => '', 'runs' => []];
    }

    private static function runSql(string $query, string $setup, int $n, bool $script = false): array {
        $deny = '/\b(attach|detach|pragma|load_extension|vacuum|readfile|writefile)\b/i';
        $dml = '/^(insert|update|delete|replace|create|drop|alter)\b/i';
        if (preg_match($deny, $setup) || strlen($setup) > 20000) self::halt('Skrip setup tidak diizinkan.');

        $before = [];
        if ($script) {
            $statements = self::splitSql($query);
            if (!$statements || count($statements) > 20 || preg_match($deny, $query)) {
                return self::sqlReject('Skrip SQL kosong, lebih dari 20 perintah, atau memakai perintah yang tidak diizinkan.');
            }
            $final = array_pop($statements);
            foreach ($statements as $statement) {
                if (!preg_match($dml, $statement)) return self::sqlReject('Sebelum perintah terakhir hanya boleh INSERT, UPDATE, DELETE, CREATE, DROP, atau ALTER.');
            }
            if (!preg_match('/^(select|with)\b/i', $final) && !preg_match($dml, $final)) {
                return self::sqlReject('Perintah terakhir harus SELECT atau INSERT/UPDATE/DELETE.');
            }
            $before = $statements;
        } else {
            $final = rtrim(trim($query), "; \t\r\n");
            if (!preg_match('/^select\b/i', $final) || strpos($final, ';') !== false || preg_match($deny, $final)) {
                return self::sqlReject('Hanya satu perintah SELECT yang diizinkan.');
            }
        }
        if (!class_exists('SQLite3')) self::halt('Ekstensi SQLite3 belum aktif di PHP (aktifkan extension=sqlite3 di php.ini).');
        try {
            $db = new SQLite3(':memory:');
            $db->enableExceptions(true);
            if (trim($setup) !== '') $db->exec($setup);
            foreach ($before as $statement) $db->exec($statement);
            if (preg_match('/^(select|with)\b/i', $final)) {
                $res = $db->query($final);
                $lines = [];
                while (($row = $res->fetchArray(SQLITE3_NUM)) !== false) {
                    $lines[] = implode(' | ', array_map(fn($v) => $v === null ? 'NULL' : (string)$v, $row));
                    if (count($lines) >= 500) break;
                }
                $out = implode("\n", $lines);
            } else {
                $db->exec($final);
                $out = 'Perintah dijalankan. Baris terpengaruh: ' . $db->changes();
            }
            $run = ['status' => 'ok', 'output' => $out, 'error' => ''];
            return ['status' => 'ok', 'compiler_error' => '', 'output' => $out, 'runs' => array_fill(0, $n, $run)];
        } catch (Throwable $e) {
            return self::sqlReject('SQL error: ' . $e->getMessage());
        }
    }

    private static function guardSource(string $lang, string $code): ?string {
        foreach (self::SOURCE_BLOCKLIST[$lang] ?? [] as $pattern => $label) {
            if (preg_match($pattern, $code)) {
                return "Kode ditolak oleh penyaring keamanan: terdeteksi $label. Fitur ini tidak tersedia di runner COY.";
            }
        }
        return null;
    }

    private static function tempBase(): string {
        $base = COY_ROOT . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'temp';
        if (!is_dir($base)) @mkdir($base, 0777, true);
        return $base;
    }

    /** Hapus folder kerja basi yang tertinggal (mis. proses mati mendadak). */
    private static function sweepTemp(): void {
        $base = self::tempBase();
        $now = time();
        foreach (scandir($base) ?: [] as $name) {
            if ($name === '.' || $name === '..' || $name === '.gitkeep' || $name === 'ratelimit') continue;
            $path = $base . DIRECTORY_SEPARATOR . $name;
            if (is_dir($path) && !is_link($path) && $now - (int)@filemtime($path) > self::STALE_AFTER) self::rrmdir($path);
        }
    }
}
