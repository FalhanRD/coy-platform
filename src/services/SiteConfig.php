<?php
declare(strict_types=1);

/**
 * COY — Konfigurasi situs dinamis (ON/OFF manual, maintenance, feature flags, banner pengumuman).
 * Disimpan di storage/site-config.json. Dapat di-override lewat environment variable SITE_MAINTENANCE=1.
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once __DIR__ . '/KvStore.php';

final class SiteConfig
{
    public const FILE = COY_ROOT . '/storage/site-config.json';
    private const KV_KEY = 'coy:site_config';

    public static function defaults(): array
    {
        return [
            'site_enabled' => true,
            'maintenance_title' => 'Sedang Pemeliharaan',
            'maintenance_message' => 'COY sedang dinonaktifkan sementara untuk pembaruan atau perawatan. Silakan coba kembali beberapa saat lagi.',
            'maintenance_eta' => '',
            'features' => [
                'ai_tutor' => true,
                'runner' => true,
                'quiz_mode' => true,
                'course_mode' => true,
                'flexing' => true,
                'advanced_settings' => true,
            ],
            'announcement' => [
                'enabled' => false,
                'message' => '',
                'type' => 'info',
            ],
            'updated_at' => '',
            'updated_by' => '',
        ];
    }

    public static function envValue(string $key): string
    {
        static $file = null;
        $val = getenv($key);
        if ($val !== false && $val !== '') return (string) $val;
        if (isset($_ENV[$key]) && is_string($_ENV[$key]) && $_ENV[$key] !== '') return $_ENV[$key];
        if ($file === null) {
            $file = [];
            $path = COY_ROOT . '/.env';
            $lines = is_file($path) ? (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: []) : [];
            foreach ($lines as $n => $line) {
                if ($n === 0) $line = preg_replace('/^\xEF\xBB\xBF/', '', $line);
                $line = trim($line);
                if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
                if (str_starts_with($line, 'export ')) $line = ltrim(substr($line, 7));
                [$name, $v] = explode('=', $line, 2);
                $file[trim($name)] = trim($v, " \t\"'");
            }
        }
        return $file[$key] ?? '';
    }

    public static function adminPassword(): string
    {
        $pw = trim(self::envValue('COY_ADMIN_PASSWORD'));
        if ($pw !== '') return $pw;
        return trim(self::envValue('COY_TOKEN'));
    }

    public const COOKIE_NAME = 'COY_ADMIN_AUTH';
    private const SESSION_TTL = 86400; // 24 jam

    public static function isHttps(): bool
    {
        return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https');
    }

    public static function issueAuthCookie(): void
    {
        $pw = self::adminPassword();
        if ($pw === '') return;
        $exp = (string) (time() + self::SESSION_TTL);
        $sig = hash_hmac('sha256', $exp, $pw . '|coy-admin-v1');
        $val = $exp . '.' . $sig;
        setcookie(self::COOKIE_NAME, $val, [
            'expires' => 0, // session cookie: otomatis minta login ulang saat browser ditutup
            'path' => '/',
            'httponly' => true,
            'secure' => self::isHttps(),
            'samesite' => 'Lax',
        ]);
        $_COOKIE[self::COOKIE_NAME] = $val;
    }

    public static function clearAuthCookie(): void
    {
        setcookie(self::COOKIE_NAME, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'httponly' => true,
            'secure' => self::isHttps(),
            'samesite' => 'Lax',
        ]);
        unset($_COOKIE[self::COOKIE_NAME]);
    }

    public static function verifyAuthCookie(): bool
    {
        $pw = self::adminPassword();
        if ($pw === '') return false;
        $raw = (string) ($_COOKIE[self::COOKIE_NAME] ?? '');
        if ($raw === '' || !str_contains($raw, '.')) return false;
        [$exp, $sig] = explode('.', $raw, 2);
        if (!ctype_digit($exp) || (int) $exp < time()) return false;
        $expected = hash_hmac('sha256', $exp, $pw . '|coy-admin-v1');
        return hash_equals($expected, $sig);
    }

    public static function envMaintenanceOverride(): bool
    {
        $raw = strtolower(trim(self::envValue('SITE_MAINTENANCE')));
        return in_array($raw, ['1', 'true', 'on', 'yes'], true);
    }

    public static function load(): array
    {
        $defaults = self::defaults();
        if (KvStore::isRemote()) {
            $remote = KvStore::getJson(self::KV_KEY);
            if (is_array($remote)) {
                return self::normalize($remote);
            }
        }
        if (!is_file(self::FILE)) {
            return $defaults;
        }
        $raw = @file_get_contents(self::FILE);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($data)) {
            return $defaults;
        }
        return self::normalize($data);
    }

    public static function normalize(array $input): array
    {
        $defaults = self::defaults();
        $features = is_array($input['features'] ?? null) ? $input['features'] : [];
        $ann = is_array($input['announcement'] ?? null) ? $input['announcement'] : [];

        $type = strtolower((string) ($ann['type'] ?? $defaults['announcement']['type']));
        if (!in_array($type, ['info', 'warning', 'success'], true)) {
            $type = 'info';
        }

        $title = trim((string) ($input['maintenance_title'] ?? $defaults['maintenance_title']));
        $message = trim((string) ($input['maintenance_message'] ?? $defaults['maintenance_message']));
        $eta = trim((string) ($input['maintenance_eta'] ?? $defaults['maintenance_eta']));
        $annMsg = trim((string) ($ann['message'] ?? ''));

        return [
            'site_enabled' => isset($input['site_enabled']) ? (bool) $input['site_enabled'] : $defaults['site_enabled'],
            'maintenance_title' => mb_substr($title !== '' ? $title : $defaults['maintenance_title'], 0, 100),
            'maintenance_message' => mb_substr($message !== '' ? $message : $defaults['maintenance_message'], 0, 500),
            'maintenance_eta' => mb_substr($eta, 0, 80),
            'features' => [
                'ai_tutor' => isset($features['ai_tutor']) ? (bool) $features['ai_tutor'] : true,
                'runner' => isset($features['runner']) ? (bool) $features['runner'] : true,
                'quiz_mode' => isset($features['quiz_mode']) ? (bool) $features['quiz_mode'] : true,
                'course_mode' => isset($features['course_mode']) ? (bool) $features['course_mode'] : true,
                'flexing' => isset($features['flexing']) ? (bool) $features['flexing'] : true,
                'advanced_settings' => isset($features['advanced_settings']) ? (bool) $features['advanced_settings'] : true,
            ],
            'announcement' => [
                'enabled' => (bool) ($ann['enabled'] ?? false),
                'message' => mb_substr($annMsg, 0, 260),
                'type' => $type,
            ],
            'updated_at' => (string) ($input['updated_at'] ?? ''),
            'updated_by' => (string) ($input['updated_by'] ?? ''),
        ];
    }

    public static function save(array $config, string $updatedBy = 'admin'): array
    {
        $clean = self::normalize($config);
        $clean['updated_at'] = gmdate('c');
        $clean['updated_by'] = $updatedBy;

        if (KvStore::isRemote()) {
            if (KvStore::setJson(self::KV_KEY, $clean)) {
                return $clean;
            }
            throw new RuntimeException('Gagal menyimpan ke Upstash Redis: ' . (KvStore::lastError() ?: 'cek URL/Token.'));
        }

        $dir = dirname(self::FILE);
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        $json = json_encode($clean, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $tmp = self::FILE . '.tmp.' . bin2hex(random_bytes(4));
        if (@file_put_contents($tmp, $json, LOCK_EX) === false || !@rename($tmp, self::FILE)) {
            @unlink($tmp);
            if (@file_put_contents(self::FILE, $json) === false) {
                throw new RuntimeException('Gagal menyimpan storage/site-config.json. Pastikan folder storage/ bisa ditulis atau aktifkan Upstash Redis.');
            }
        }
        return $clean;
    }

    public static function isSiteOnline(): bool
    {
        if (self::envMaintenanceOverride()) {
            return false;
        }
        return (bool) (self::load()['site_enabled'] ?? true);
    }

    public static function isFeatureEnabled(string $name): bool
    {
        $cfg = self::load();
        return (bool) ($cfg['features'][$name] ?? true);
    }
}
