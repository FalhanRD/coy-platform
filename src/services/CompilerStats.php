<?php
declare(strict_types=1);

/**
 * COY — Pelacak statistik eksekusi kode real (Terminal & Quiz Mode) via KvStore (Upstash Redis) / fallback JSON lokal.
 * Mencatat jumlah runs, success rate, median waktu eksekusi, runs per day, bahasa, dan 10 eksekusi terakhir.
 * Tidak menyimpan isi kode pengguna (hanya metadata eksekusi).
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once __DIR__ . '/KvStore.php';

final class CompilerStats
{
    public const FILE = COY_ROOT . '/storage/compiler-stats.json';
    private const KV_KEY = 'coy:compiler_stats';
    private const MAX_DAYS = 30;
    private const MAX_RECENT = 10;
    private const MAX_DURATIONS = 100;
    private const TIMEZONE = 'Asia/Jakarta';

    public static function defaults(): array
    {
        return [
            'version' => 1,
            'total_runs' => 0,
            'success_runs' => 0,
            'error_runs' => 0,
            'durations_ms' => [],
            'languages' => [],
            'days' => [],
            'recent' => [],
            'updated_at' => '',
        ];
    }

    private static function nowWib(): DateTimeImmutable
    {
        return new DateTimeImmutable('now', new DateTimeZone(self::TIMEZONE));
    }

    private static function load(): array
    {
        if (KvStore::isRemote()) {
            $remote = KvStore::getJson(self::KV_KEY);
            return is_array($remote) ? array_merge(self::defaults(), $remote) : self::defaults();
        }
        if (!is_file(self::FILE)) {
            return self::defaults();
        }
        $raw = @file_get_contents(self::FILE);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        return is_array($data) ? array_merge(self::defaults(), $data) : self::defaults();
    }

    private static function save(array $data): void
    {
        if (KvStore::isRemote()) {
            KvStore::setJson(self::KV_KEY, $data);
            return;
        }
        $dir = dirname(self::FILE);
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) return;
        $tmp = self::FILE . '.tmp.' . bin2hex(random_bytes(4));
        if (@file_put_contents($tmp, $json) !== false && @rename($tmp, self::FILE)) {
            return;
        }
        @unlink($tmp);
        @file_put_contents(self::FILE, $json);
    }

    public static function record(string $lang, string $status, int $durationMs, string $engine, string $source): void
    {
        try {
            $data = self::load();
            $now = self::nowWib();
            $date = $now->format('Y-m-d');
            $safeLang = preg_replace('/[^a-z0-9\-_]/', '', strtolower($lang)) ?: 'unknown';
            $isOk = ($status === 'ok');

            $data['total_runs'] = (int) ($data['total_runs'] ?? 0) + 1;
            if ($isOk) {
                $data['success_runs'] = (int) ($data['success_runs'] ?? 0) + 1;
            } else {
                $data['error_runs'] = (int) ($data['error_runs'] ?? 0) + 1;
            }

            if ($durationMs >= 0) {
                $durs = is_array($data['durations_ms'] ?? null) ? $data['durations_ms'] : [];
                $durs[] = $durationMs;
                if (count($durs) > self::MAX_DURATIONS) {
                    $durs = array_slice($durs, -self::MAX_DURATIONS);
                }
                $data['durations_ms'] = $durs;
            }

            $langs = is_array($data['languages'] ?? null) ? $data['languages'] : [];
            $langs[$safeLang] = (int) ($langs[$safeLang] ?? 0) + 1;
            $data['languages'] = $langs;

            $days = is_array($data['days'] ?? null) ? $data['days'] : [];
            if (!isset($days[$date]) || !is_array($days[$date])) {
                $days[$date] = ['success' => 0, 'error' => 0];
            }
            if ($isOk) $days[$date]['success']++;
            else $days[$date]['error']++;
            ksort($days);
            if (count($days) > self::MAX_DAYS) {
                $days = array_slice($days, -self::MAX_DAYS, null, true);
            }
            $data['days'] = $days;

            $recent = is_array($data['recent'] ?? null) ? $data['recent'] : [];
            array_unshift($recent, [
                'id' => (int) $data['total_runs'],
                'language' => $safeLang,
                'status' => $isOk ? 'success' : 'error',
                'duration_ms' => max(0, $durationMs),
                'engine' => preg_replace('/[^a-z0-9\-_]/', '', strtolower($engine)) ?: 'onlinecompiler',
                'source' => $source === 'terminal' ? 'Terminal' : 'Quiz Mode',
                'at' => $now->format('c'),
            ]);
            $data['recent'] = array_slice($recent, 0, self::MAX_RECENT);
            $data['updated_at'] = $now->format('c');

            self::save($data);
        } catch (Throwable $e) {
            error_log('COY CompilerStats: ' . $e->getMessage());
        }
    }

    public static function summary(): array
    {
        $data = self::load();
        $total = (int) ($data['total_runs'] ?? 0);
        $ok = (int) ($data['success_runs'] ?? 0);
        $err = (int) ($data['error_runs'] ?? 0);
        $rate = $total > 0 ? round(($ok / $total) * 100, 1) : 0.0;

        $durs = is_array($data['durations_ms'] ?? null) ? array_map('intval', $data['durations_ms']) : [];
        sort($durs);
        $medianMs = 0;
        if (count($durs) > 0) {
            $mid = intdiv(count($durs), 2);
            $medianMs = (count($durs) % 2 === 1) ? $durs[$mid] : intdiv($durs[$mid - 1] + $durs[$mid], 2);
        }

        $langsRaw = is_array($data['languages'] ?? null) ? $data['languages'] : [];
        arsort($langsRaw);
        $languages = [];
        foreach ($langsRaw as $name => $count) {
            $c = (int) $count;
            $languages[] = [
                'language' => (string) $name,
                'count' => $c,
                'pct' => $total > 0 ? (int) round(($c / $total) * 100) : 0,
            ];
        }

        $now = self::nowWib();
        $days = is_array($data['days'] ?? null) ? $data['days'] : [];
        $daily = [];
        for ($i = 13; $i >= 0; $i--) {
            $d = $now->modify("-{$i} days");
            $k = $d->format('Y-m-d');
            $daily[] = [
                'date' => $k,
                'label' => $d->format('d M'),
                'success' => (int) ($days[$k]['success'] ?? 0),
                'error' => (int) ($days[$k]['error'] ?? 0),
            ];
        }

        return [
            'total_runs' => $total,
            'success_runs' => $ok,
            'error_runs' => $err,
            'success_rate' => $rate,
            'median_ms' => $medianMs,
            'languages' => $languages,
            'daily' => $daily,
            'recent' => is_array($data['recent'] ?? null) ? $data['recent'] : [],
            'updated_at' => (string) ($data['updated_at'] ?? ''),
        ];
    }
}
