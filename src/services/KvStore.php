<?php
declare(strict_types=1);

/**
 * COY — Abstraction Key-Value store persisten (Upstash Redis REST API) dengan fallback otomatis ke file lokal.
 * Tidak ada kredensial yang di-hardcode: cukup set environment variable berikut di Wasmer / .env:
 *   - UPSTASH_REDIS_REST_URL
 *   - UPSTASH_REDIS_REST_TOKEN
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

final class KvStore
{
    private static string $lastError = '';

    private static function env(string $key): string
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

    public static function restUrl(): string
    {
        return rtrim(trim(self::env('UPSTASH_REDIS_REST_URL')), '/');
    }

    public static function restToken(): string
    {
        return trim(self::env('UPSTASH_REDIS_REST_TOKEN'));
    }

    public static function isRemote(): bool
    {
        return self::restUrl() !== '' && self::restToken() !== '';
    }

    public static function lastError(): string
    {
        return self::$lastError;
    }

    public static function status(): array
    {
        return [
            'mode' => self::isRemote() ? 'upstash' : 'local',
            'label' => self::isRemote() ? 'Upstash Redis (Persisten)' : 'File Lokal (Ephemeral di Wasmer)',
            'configured' => self::isRemote(),
            'last_error' => self::$lastError,
        ];
    }

    /** Kirim perintah Redis via REST API (POST array JSON). */
    public static function command(array $args): mixed
    {
        $url = self::restUrl();
        $token = self::restToken();
        if ($url === '' || $token === '') {
            return null;
        }
        $body = json_encode(array_values($args), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $headers = [
            'Authorization: Bearer ' . $token,
            'Content-Type: application/json',
        ];

        try {
            if (function_exists('curl_init')) {
                $ch = curl_init($url);
                curl_setopt_array($ch, [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => $body,
                    CURLOPT_HTTPHEADER => $headers,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 5,
                    CURLOPT_CONNECTTIMEOUT => 3,
                ]);
                $raw = curl_exec($ch);
                $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $err = curl_error($ch);
                curl_close($ch);
                if ($raw === false || $code >= 400) {
                    self::$lastError = $err !== '' ? $err : "HTTP $code dari Upstash";
                    return null;
                }
            } else {
                $ctx = stream_context_create([
                    'http' => [
                        'method' => 'POST',
                        'header' => implode("\r\n", $headers),
                        'content' => $body,
                        'timeout' => 5,
                        'ignore_errors' => true,
                    ],
                ]);
                $raw = @file_get_contents($url, false, $ctx);
                if ($raw === false) {
                    self::$lastError = 'Koneksi ke Upstash gagal';
                    return null;
                }
                preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m);
                $code = (int) ($m[1] ?? 0);
                if ($code >= 400) {
                    self::$lastError = "HTTP $code dari Upstash";
                    return null;
                }
            }
            $data = json_decode((string) $raw, true);
            if (!is_array($data) || array_key_exists('error', $data)) {
                self::$lastError = is_array($data) ? (string) ($data['error'] ?? 'Error Upstash') : 'Respons Upstash tidak valid';
                return null;
            }
            self::$lastError = '';
            return $data['result'] ?? null;
        } catch (Throwable $e) {
            self::$lastError = $e->getMessage();
            return null;
        }
    }

    public static function getJson(string $key): ?array
    {
        if (!self::isRemote()) return null;
        $res = self::command(['GET', $key]);
        if (!is_string($res) || $res === '') return null;
        $decoded = json_decode($res, true);
        return is_array($decoded) ? $decoded : null;
    }

    public static function setJson(string $key, array $value): bool
    {
        if (!self::isRemote()) return false;
        $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) return false;
        $res = self::command(['SET', $key, $json]);
        return $res === 'OK';
    }

    public static function del(string $key): bool
    {
        if (!self::isRemote()) return false;
        return self::command(['DEL', $key]) !== null;
    }
}
