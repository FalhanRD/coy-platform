<?php
declare(strict_types=1);

/**
 * COY — Klien Wasmer GraphQL API (read-only) untuk memantau status app & deployment di /admin.
 * Semua kredensial dibaca dari environment variable (tanpa hardcode):
 *   - WASMER_API_TOKEN   (wajib — personal access token Wasmer; alias: WASMER_TOKEN)
 *   - WASMER_APP_OWNER   (opsional — username/namespace pemilik app di Wasmer)
 *   - WASMER_APP_NAME    (opsional — default: 'coy-platform')
 *   - WASMER_GRAPHQL_URL (opsional — default: 'https://registry.wasmer.io/graphql')
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

final class WasmerClient
{
    private const DEFAULT_URL = 'https://registry.wasmer.io/graphql';
    private const DEFAULT_APP = 'coy-platform';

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

    public static function token(): string
    {
        $tok = trim(self::env('WASMER_API_TOKEN'));
        if ($tok !== '') return $tok;
        return trim(self::env('WASMER_TOKEN'));
    }

    public static function endpoint(): string
    {
        $url = trim(self::env('WASMER_GRAPHQL_URL'));
        return $url !== '' ? $url : self::DEFAULT_URL;
    }

    public static function appName(): string
    {
        $name = trim(self::env('WASMER_APP_NAME'));
        return $name !== '' ? $name : self::DEFAULT_APP;
    }

    public static function appOwner(): string
    {
        return trim(self::env('WASMER_APP_OWNER'));
    }

    public static function isConfigured(): bool
    {
        return self::token() !== '';
    }

    /** Kirim query GraphQL ke Wasmer API. */
    public static function query(string $graphql, array $variables = []): array
    {
        $token = self::token();
        if ($token === '') {
            return ['ok' => false, 'configured' => false, 'message' => 'WASMER_API_TOKEN belum diatur di environment variables.'];
        }
        $url = self::endpoint();
        $payload = json_encode(['query' => $graphql, 'variables' => $variables], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $headers = [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $token,
        ];

        try {
            if (function_exists('curl_init')) {
                $ch = curl_init($url);
                curl_setopt_array($ch, [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => $payload,
                    CURLOPT_HTTPHEADER => $headers,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 10,
                    CURLOPT_CONNECTTIMEOUT => 5,
                ]);
                $raw = curl_exec($ch);
                $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $err = curl_error($ch);
                curl_close($ch);
                if ($raw === false) {
                    return ['ok' => false, 'configured' => true, 'message' => $err ?: 'Gagal menghubungi Wasmer API.'];
                }
            } else {
                $ctx = stream_context_create([
                    'http' => [
                        'method' => 'POST',
                        'header' => implode("\r\n", $headers),
                        'content' => $payload,
                        'timeout' => 10,
                        'ignore_errors' => true,
                    ],
                ]);
                $raw = @file_get_contents($url, false, $ctx);
                if ($raw === false) {
                    return ['ok' => false, 'configured' => true, 'message' => 'Gagal menghubungi Wasmer API.'];
                }
                preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m);
                $code = (int) ($m[1] ?? 0);
            }

            $data = json_decode((string) $raw, true);
            if (!is_array($data)) {
                return ['ok' => false, 'configured' => true, 'message' => "Respons Wasmer tidak valid (HTTP $code)."];
            }
            if ($code >= 400 || !empty($data['errors'])) {
                $msg = (string) ($data['errors'][0]['message'] ?? "Wasmer API mengembalikan HTTP $code");
                return ['ok' => false, 'configured' => true, 'message' => $msg];
            }
            return ['ok' => true, 'configured' => true, 'data' => $data['data'] ?? []];
        } catch (Throwable $e) {
            return ['ok' => false, 'configured' => true, 'message' => $e->getMessage()];
        }
    }

    /** Ambil ringkasan app & deployment terbaru dari Wasmer. */
    public static function fetchStatus(): array
    {
        if (!self::isConfigured()) {
            return [
                'ok' => false,
                'configured' => false,
                'message' => 'Tambahkan WASMER_API_TOKEN di Environment Variables Wasmer (atau .env) untuk melihat status server live.',
            ];
        }

        $owner = self::appOwner();
        $appName = self::appName();

        if ($owner === '') {
            // Cari owner & app otomatis lewat viewer
            $viewerRes = self::query('query { viewer { username } }');
            if (!$viewerRes['ok']) {
                return $viewerRes;
            }
            $owner = (string) ($viewerRes['data']['viewer']['username'] ?? '');
        }

        if ($owner === '') {
            return ['ok' => false, 'configured' => true, 'message' => 'Owner app Wasmer tidak ditemukan. Set WASMER_APP_OWNER di environment variables.'];
        }

        $gql = 'query($owner: String!, $name: String!) {
            getDeployApp(owner: $owner, name: $name) {
                id
                name
                url
                updatedAt
                createdAt
                activeVersion {
                    id
                    version
                    createdAt
                    description
                }
                versions(first: 5) {
                    edges {
                        node {
                            id
                            version
                            createdAt
                            description
                        }
                    }
                }
            }
        }';

        $res = self::query($gql, ['owner' => $owner, 'name' => $appName]);
        if (!$res['ok']) {
            return $res;
        }
        $app = $res['data']['getDeployApp'] ?? null;
        if (!is_array($app)) {
            return ['ok' => false, 'configured' => true, 'message' => "App \"$owner/$appName\" tidak ditemukan di Wasmer."];
        }

        $versions = [];
        foreach (($app['versions']['edges'] ?? []) as $edge) {
            $node = $edge['node'] ?? null;
            if (!is_array($node)) continue;
            $versions[] = [
                'version' => (string) ($node['version'] ?? ''),
                'created_at' => (string) ($node['createdAt'] ?? ''),
                'description' => (string) ($node['description'] ?? ''),
            ];
        }

        return [
            'ok' => true,
            'configured' => true,
            'owner' => $owner,
            'name' => (string) ($app['name'] ?? $appName),
            'url' => (string) ($app['url'] ?? ''),
            'updated_at' => (string) ($app['updatedAt'] ?? ''),
            'created_at' => (string) ($app['createdAt'] ?? ''),
            'active_version' => (string) ($app['activeVersion']['version'] ?? '—'),
            'versions' => $versions,
        ];
    }
}
