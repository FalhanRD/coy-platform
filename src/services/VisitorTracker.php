<?php
declare(strict_types=1);

/**
 * COY — Pelacak pengunjung ringan & ramah privasi (tanpa DB, tanpa simpan IP mentah).
 * Menyimpan agregasi perangkat (desktop/mobile/tablet), halaman populer, dan traffic per jam (WIB)
 * di storage/visitor-stats.json.
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once __DIR__ . '/KvStore.php';

final class VisitorTracker
{
    public const FILE = COY_ROOT . '/storage/visitor-stats.json';
    private const KV_KEY = 'coy:visitor_stats';
    private const MAX_DAYS = 30;
    private const MAX_SEEN_PER_DAY = 2000;
    private const TIMEZONE = 'Asia/Jakarta';
    private static string $lastError = '';
    private static ?string $activeFile = null;

    public static function storageFile(): string
    {
        if (self::$activeFile !== null) {
            return self::$activeFile;
        }
        $tmpDir = rtrim(sys_get_temp_dir(), '/\\');
        $fallback = $tmpDir !== '' ? ($tmpDir . DIRECTORY_SEPARATOR . 'coy-visitor-stats.json') : self::FILE;
        // Jika file utama ada, gunakan itu; jika tidak ada tapi fallback ada, gunakan fallback.
        if (is_file(self::FILE)) {
            self::$activeFile = self::FILE;
            return self::FILE;
        }
        if ($fallback !== self::FILE && is_file($fallback)) {
            self::$activeFile = $fallback;
            return $fallback;
        }
        // Jangan bergantung pada is_writable() karena pada Windows/WASI sering mengembalikan false keliru.
        self::$activeFile = self::FILE;
        return self::FILE;
    }

    private static function candidateFiles(): array
    {
        $list = [self::FILE];
        $tmpDir = rtrim(sys_get_temp_dir(), '/\\');
        if ($tmpDir !== '') {
            $fb = $tmpDir . DIRECTORY_SEPARATOR . 'coy-visitor-stats.json';
            if ($fb !== self::FILE) $list[] = $fb;
        }
        return $list;
    }

    public static function storageStatus(): array
    {
        if (KvStore::isRemote()) {
            return [
                'file' => self::KV_KEY,
                'location' => 'upstash:',
                'writable' => KvStore::lastError() === '',
                'exists' => true,
                'size' => 0,
                'mode' => 'upstash',
                'last_error' => KvStore::lastError(),
            ];
        }
        $file = self::storageFile();
        $exists = is_file($file);
        return [
            'file' => basename($file),
            'location' => ($file === self::FILE) ? 'storage/' : 'temp/',
            'writable' => $exists || self::$lastError === '',
            'exists' => $exists,
            'size' => $exists ? (int) @filesize($file) : 0,
            'mode' => 'local',
            'last_error' => self::$lastError,
        ];
    }

    public static function emptyHourly(): array
    {
        return array_fill(0, 24, 0);
    }

    public static function emptyHourlyDevices(): array
    {
        return [
            'desktop' => self::emptyHourly(),
            'mobile' => self::emptyHourly(),
            'tablet' => self::emptyHourly(),
        ];
    }

    private static function normHourly(mixed $arr): array
    {
        $vals = is_array($arr) ? array_values($arr) : [];
        return array_slice(array_pad(array_map('intval', $vals), 24, 0), 0, 24);
    }

    private static function normHourlyDevices(mixed $arr): array
    {
        $src = is_array($arr) ? $arr : [];
        return [
            'desktop' => self::normHourly($src['desktop'] ?? []),
            'mobile' => self::normHourly($src['mobile'] ?? []),
            'tablet' => self::normHourly($src['tablet'] ?? []),
        ];
    }

    public static function defaults(): array
    {
        return [
            'version' => 2,
            'total_views' => 0,
            'total_uniques' => 0,
            'devices' => ['desktop' => 0, 'mobile' => 0, 'tablet' => 0],
            'pages' => [],
            'hourly' => self::emptyHourly(),
            'hourly_devices' => self::emptyHourlyDevices(),
            'days' => [],
            'updated_at' => '',
        ];
    }

    public static function detectDevice(string $ua): string
    {
        $u = strtolower($ua);
        if ($u === '') return 'desktop';
        if (str_contains($u, 'ipad') || str_contains($u, 'tablet') || str_contains($u, 'playbook') || str_contains($u, 'silk')) {
            return 'tablet';
        }
        if (str_contains($u, 'android') && !str_contains($u, 'mobile')) {
            return 'tablet';
        }
        if (preg_match('/mobi|iphone|ipod|android|blackberry|opera mini|iemobile|wpdesktop/', $u)) {
            return 'mobile';
        }
        return 'desktop';
    }

    public static function isBot(string $ua): bool
    {
        if ($ua === '') return false;
        return (bool) preg_match('/bot|crawler|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|discordbot|curl\/|wget\/|python-requests|go-http-client|headlesschrome|lighthouse/i', $ua);
    }

    private static function nowWib(): DateTimeImmutable
    {
        return new DateTimeImmutable('now', new DateTimeZone(self::TIMEZONE));
    }

    private static function normalizeData(array $data): array
    {
        $devices = is_array($data['devices'] ?? null) ? $data['devices'] : [];

        return [
            'version' => 2,
            'total_views' => (int) ($data['total_views'] ?? 0),
            'total_uniques' => (int) ($data['total_uniques'] ?? 0),
            'devices' => [
                'desktop' => (int) ($devices['desktop'] ?? 0),
                'mobile' => (int) ($devices['mobile'] ?? 0),
                'tablet' => (int) ($devices['tablet'] ?? 0),
            ],
            'pages' => is_array($data['pages'] ?? null) ? array_map('intval', $data['pages']) : [],
            'hourly' => self::normHourly($data['hourly'] ?? []),
            'hourly_devices' => self::normHourlyDevices($data['hourly_devices'] ?? []),
            'days' => is_array($data['days'] ?? null) ? $data['days'] : [],
            'updated_at' => (string) ($data['updated_at'] ?? ''),
        ];
    }

    public static function load(): array
    {
        if (KvStore::isRemote()) {
            $remote = KvStore::getJson(self::KV_KEY);
            return is_array($remote) ? self::normalizeData($remote) : self::defaults();
        }
        $file = self::storageFile();
        if (!is_file($file)) {
            return self::defaults();
        }
        $raw = @file_get_contents($file);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($data)) {
            return self::defaults();
        }
        return self::normalizeData($data);
    }

    public static function record(string $page): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') return;
        $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
        if (self::isBot($ua)) return;

        $file = self::storageFile();
        $dir = dirname($file);
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        // Pada beberapa runtime (mis. Wasmer/WASI), flock() bisa tidak didukung.
        // Jika flock gagal/tidak tersedia, lanjutkan penulisan tanpa membatalkan tracking.
        $lockFile = $file . '.lock';
        $fh = @fopen($lockFile, 'c+');
        $locked = false;
        if ($fh) {
            $locked = @flock($fh, LOCK_EX | LOCK_NB);
        }

        try {
            $data = self::load();
            $now = self::nowWib();
            $date = $now->format('Y-m-d');
            $hour = (int) $now->format('G');
            $device = self::detectDevice($ua);
            $safePage = preg_replace('/[^a-z0-9\-]/', '', strtolower($page)) ?: 'home';

            $ip = (string) ($_SERVER['HTTP_CF_CONNECTING_IP']
                ?? $_SERVER['HTTP_X_FORWARDED_FOR']
                ?? $_SERVER['REMOTE_ADDR']
                ?? 'unknown');
            if (str_contains($ip, ',')) {
                $ip = trim(explode(',', $ip, 2)[0]);
            }
            $visitorHash = substr(hash('sha256', $date . '|' . $ip . '|' . $ua), 0, 16);

            if (!isset($data['days'][$date]) || !is_array($data['days'][$date])) {
                $data['days'][$date] = [
                    'views' => 0,
                    'uniques' => 0,
                    'devices' => ['desktop' => 0, 'mobile' => 0, 'tablet' => 0],
                    'hourly' => self::emptyHourly(),
                    'hourly_devices' => self::emptyHourlyDevices(),
                    'seen' => [],
                ];
            }

            $day = &$data['days'][$date];
            $day['hourly'] = self::normHourly($day['hourly'] ?? []);
            $day['hourly_devices'] = self::normHourlyDevices($day['hourly_devices'] ?? []);
            if (!is_array($day['devices'] ?? null)) $day['devices'] = ['desktop' => 0, 'mobile' => 0, 'tablet' => 0];
            if (!is_array($day['seen'] ?? null)) $day['seen'] = [];

            $data['total_views']++;
            $data['pages'][$safePage] = ($data['pages'][$safePage] ?? 0) + 1;
            $data['hourly'][$hour] = ($data['hourly'][$hour] ?? 0) + 1;

            $day['views'] = (int) ($day['views'] ?? 0) + 1;
            $day['hourly'][$hour] = (int) ($day['hourly'][$hour] ?? 0) + 1;

            // Hitung perangkat (Desktop/Mobile/Tablet) & kurva per perangkat per DEVICE unik per hari,
            // bukan per refresh / tiap kali buka halaman.
            if (!in_array($visitorHash, $day['seen'], true)) {
                $data['total_uniques']++;
                $day['uniques'] = (int) ($day['uniques'] ?? 0) + 1;
                $data['devices'][$device] = ($data['devices'][$device] ?? 0) + 1;
                $data['hourly_devices'][$device][$hour] = ($data['hourly_devices'][$device][$hour] ?? 0) + 1;
                $day['devices'][$device] = (int) ($day['devices'][$device] ?? 0) + 1;
                $day['hourly_devices'][$device][$hour] = ($day['hourly_devices'][$device][$hour] ?? 0) + 1;
                if (count($day['seen']) < self::MAX_SEEN_PER_DAY) {
                    $day['seen'][] = $visitorHash;
                }
            }
            unset($day);

            // Pangkas riwayat harian agar file tetap ringan (simpan MAX_DAYS terakhir)
            ksort($data['days']);
            if (count($data['days']) > self::MAX_DAYS) {
                $data['days'] = array_slice($data['days'], -self::MAX_DAYS, null, true);
            }
            // Bersihkan daftar hash seen pada hari-hari lama
            foreach ($data['days'] as $dKey => &$dVal) {
                if ($dKey !== $date) {
                    $dVal['seen'] = [];
                }
            }
            unset($dVal);

            $data['updated_at'] = $now->format('c');

            if (KvStore::isRemote()) {
                if (KvStore::setJson(self::KV_KEY, $data)) {
                    self::$lastError = '';
                } else {
                    self::$lastError = KvStore::lastError() ?: 'Gagal menyimpan statistik ke Upstash.';
                }
            } else {
                $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                if ($json !== false) {
                    $saved = false;
                    foreach (self::candidateFiles() as $target) {
                        $tDir = dirname($target);
                        if (!is_dir($tDir)) {
                            @mkdir($tDir, 0775, true);
                        }
                        $tmp = $target . '.tmp.' . bin2hex(random_bytes(4));
                        $written = @file_put_contents($tmp, $json);
                        if ($written !== false && @rename($tmp, $target)) {
                            self::$activeFile = $target;
                            self::$lastError = '';
                            $saved = true;
                            break;
                        }
                        @unlink($tmp);
                        if (@file_put_contents($target, $json) !== false) {
                            self::$activeFile = $target;
                            self::$lastError = '';
                            $saved = true;
                            break;
                        }
                    }
                    if (!$saved) {
                        self::$lastError = 'Gagal menulis file tracking (storage dan temp).';
                    }
                }
            }
        } catch (Throwable $e) {
            self::$lastError = $e->getMessage();
            error_log('COY VisitorTracker: ' . $e->getMessage());
        } finally {
            if ($fh) {
                if ($locked) @flock($fh, LOCK_UN);
                @fclose($fh);
            }
        }
    }

    public static function peakHour(array $hourly): array
    {
        $max = 0;
        $hour = -1;
        foreach ($hourly as $h => $count) {
            $c = (int) $count;
            if ($c > $max) {
                $max = $c;
                $hour = (int) $h;
            }
        }
        return ['hour' => $hour, 'count' => $max];
    }

    public static function summary(): array
    {
        $data = self::load();
        $now = self::nowWib();
        $todayKey = $now->format('Y-m-d');
        $days = $data['days'];

        $todayDay = is_array($days[$todayKey] ?? null) ? $days[$todayKey] : [];
        $hourlyToday = self::normHourly($todayDay['hourly'] ?? []);
        $hourlyDevToday = self::normHourlyDevices($todayDay['hourly_devices'] ?? []);
        $hourly7d = self::emptyHourly();
        $hourlyDev7d = self::emptyHourlyDevices();
        $views7d = 0;
        $uniques7d = 0;
        $devices7d = ['desktop' => 0, 'mobile' => 0, 'tablet' => 0];

        for ($i = 0; $i < 7; $i++) {
            $k = $now->modify("-{$i} days")->format('Y-m-d');
            if (!isset($days[$k]) || !is_array($days[$k])) continue;
            $d = $days[$k];
            $views7d += (int) ($d['views'] ?? 0);
            $uniques7d += (int) ($d['uniques'] ?? 0);
            foreach (['desktop', 'mobile', 'tablet'] as $dev) {
                $devices7d[$dev] += (int) ($d['devices'][$dev] ?? 0);
            }
            $dh = self::normHourly($d['hourly'] ?? []);
            $dhd = self::normHourlyDevices($d['hourly_devices'] ?? []);
            for ($h = 0; $h < 24; $h++) {
                $hourly7d[$h] += $dh[$h];
                $hourlyDev7d['desktop'][$h] += $dhd['desktop'][$h];
                $hourlyDev7d['mobile'][$h] += $dhd['mobile'][$h];
                $hourlyDev7d['tablet'][$h] += $dhd['tablet'][$h];
            }
        }

        $pages = $data['pages'];
        arsort($pages);
        $topPages = [];
        foreach (array_slice($pages, 0, 6, true) as $name => $count) {
            $topPages[] = ['page' => (string) $name, 'views' => (int) $count];
        }

        return [
            'timezone' => 'WIB (UTC+7)',
            'total_views' => (int) $data['total_views'],
            'total_uniques' => (int) $data['total_uniques'],
            'today_views' => (int) ($todayDay['views'] ?? 0),
            'today_uniques' => (int) ($todayDay['uniques'] ?? 0),
            'views_7d' => $views7d,
            'uniques_7d' => $uniques7d,
            'devices' => [
                'all' => $data['devices'],
                'today' => [
                    'desktop' => (int) ($todayDay['devices']['desktop'] ?? 0),
                    'mobile' => (int) ($todayDay['devices']['mobile'] ?? 0),
                    'tablet' => (int) ($todayDay['devices']['tablet'] ?? 0),
                ],
                'week' => $devices7d,
            ],
            'hourly' => [
                'today' => $hourlyToday,
                'week' => $hourly7d,
                'all' => $data['hourly'],
            ],
            'hourly_devices' => [
                'today' => $hourlyDevToday,
                'week' => $hourlyDev7d,
                'all' => $data['hourly_devices'],
            ],
            'peak' => [
                'today' => self::peakHour($hourlyToday),
                'week' => self::peakHour($hourly7d),
                'all' => self::peakHour($data['hourly']),
            ],
            'top_pages' => $topPages,
            'storage' => self::storageStatus(),
            'updated_at' => $data['updated_at'],
        ];
    }

    public static function reset(): bool
    {
        if (KvStore::isRemote()) {
            return KvStore::del(self::KV_KEY);
        }
        $file = self::storageFile();
        $ok = true;
        if (is_file($file)) {
            $ok = @unlink($file);
        }
        if ($file !== self::FILE && is_file(self::FILE)) {
            @unlink(self::FILE);
        }
        return $ok;
    }
}
