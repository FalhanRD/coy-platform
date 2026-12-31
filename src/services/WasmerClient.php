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
        if ($val !== false && trim((string) $val) !== '') return (string) $val;
        if (isset($_ENV[$key]) && is_string($_ENV[$key]) && trim($_ENV[$key]) !== '') return $_ENV[$key];
        if (isset($_SERVER[$key]) && is_string($_SERVER[$key]) && trim($_SERVER[$key]) !== '') return $_SERVER[$key];
        if (function_exists('env')) {
            $commonVal = (string) env($key);
            if (trim($commonVal) !== '') return $commonVal;
        }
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
        foreach (['COY_WASMER_TOKEN', 'WASMER_API_TOKEN', 'WASMER_TOKEN'] as $k) {
            $tok = trim(self::env($k));
            if ($tok !== '') return $tok;
        }
        return '';
    }

    public static function endpoint(): string
    {
        $url = trim(self::env('COY_WASMER_GRAPHQL_URL') ?: self::env('WASMER_GRAPHQL_URL'));
        return $url !== '' ? $url : self::DEFAULT_URL;
    }

    public static function appName(): string
    {
        $name = trim(self::env('COY_WASMER_APP') ?: self::env('WASMER_APP_NAME'));
        return $name !== '' ? $name : self::DEFAULT_APP;
    }

    public static function appOwner(): string
    {
        return trim(self::env('COY_WASMER_OWNER') ?: self::env('WASMER_APP_OWNER'));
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

    /** Ambil ringkasan app, deployment, dan metrik resource real dari Wasmer GraphQL API. */
    public static function fetchStatus(string $range = '24h'): array
    {
        $allowedRanges = [
            '24h' => ['interval' => '-24 hours', 'grouping' => 'BY_HOUR', 'label' => 'Last 24 hours'],
            '7d'  => ['interval' => '-7 days',   'grouping' => 'BY_DAY',  'label' => 'Last 7 days'],
            '30d' => ['interval' => '-30 days',  'grouping' => 'BY_DAY',  'label' => 'Last 30 days'],
        ];
        if (!isset($allowedRanges[$range])) {
            $range = '24h';
        }
        $metaRange = $allowedRanges[$range];

        if (!self::isConfigured()) {
            return [
                'ok' => false,
                'configured' => false,
                'range' => $range,
                'range_label' => $metaRange['label'],
                'debug_keys' => [
                    'coy_token' => self::env('COY_WASMER_TOKEN') !== '',
                    'getenv' => getenv('WASMER_API_TOKEN') !== false && getenv('WASMER_API_TOKEN') !== '',
                    'env' => !empty($_ENV['WASMER_API_TOKEN']),
                    'server' => !empty($_SERVER['WASMER_API_TOKEN']),
                    'alias_token' => self::env('WASMER_TOKEN') !== '',
                ],
                'message' => 'Tambahkan COY_WASMER_TOKEN (dan COY_WASMER_OWNER) di Environment Variables Wasmer untuk melihat status & metrik server live.',
            ];
        }

        $owner = self::appOwner();
        $appName = self::appName();

        if ($owner === '') {
            $viewerRes = self::query('query { viewer { username } }');
            if (!$viewerRes['ok']) {
                return $viewerRes + ['range' => $range, 'range_label' => $metaRange['label']];
            }
            $owner = (string) ($viewerRes['data']['viewer']['username'] ?? '');
        }

        if ($owner === '') {
            return ['ok' => false, 'configured' => true, 'range' => $range, 'range_label' => $metaRange['label'], 'message' => 'Owner app Wasmer tidak ditemukan. Set WASMER_APP_OWNER di environment variables.'];
        }

        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $startAt = $now->modify($metaRange['interval'])->format('c');
        $endAt = $now->format('c');

        $gql = 'query($owner: String!, $name: String!, $startAt: DateTime!, $endAt: DateTime!, $groupedBy: MetricGrouping!) {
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
                groupedMetrics(startAt: $startAt, endAt: $endAt, groupedBy: $groupedBy) {
                    startAt
                    endAt
                    totals {
                        requests {
                            totalRequests
                            cachedRequests
                            percentageCached
                            http2xx
                            http3xx
                            http4xx
                            http5xx
                            uniqueUsers
                            dataServedBytes
                        }
                        workloads {
                            workloads
                            wallCpuTimeMillis
                            realCpuTimeMillis
                            memoryGigabyteHours
                            networkIngressBytes
                            networkEgressBytes
                        }
                    }
                    grouped {
                        groupedAt
                        requests {
                            totalRequests
                            cachedRequests
                            http2xx
                            http3xx
                            http4xx
                            http5xx
                            uniqueUsers
                            dataServedBytes
                        }
                        workloads {
                            workloads
                            wallCpuTimeMillis
                            realCpuTimeMillis
                            memoryGigabyteHours
                            networkIngressBytes
                            networkEgressBytes
                        }
                    }
                }
            }
        }';

        $res = self::query($gql, [
            'owner' => $owner,
            'name' => $appName,
            'startAt' => $startAt,
            'endAt' => $endAt,
            'groupedBy' => $metaRange['grouping'],
        ]);
        if (!$res['ok']) {
            return $res + ['range' => $range, 'range_label' => $metaRange['label']];
        }
        $app = $res['data']['getDeployApp'] ?? null;
        if (!is_array($app)) {
            return ['ok' => false, 'configured' => true, 'range' => $range, 'range_label' => $metaRange['label'], 'message' => "App \"$owner/$appName\" tidak ditemukan di Wasmer."];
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

        $gm = is_array($app['groupedMetrics'] ?? null) ? $app['groupedMetrics'] : [];
        $reqTotals = is_array($gm['totals']['requests'] ?? null) ? $gm['totals']['requests'] : [];
        $wlTotals = is_array($gm['totals']['workloads'] ?? null) ? $gm['totals']['workloads'] : [];

        $series = [];
        foreach (($gm['grouped'] ?? []) as $pt) {
            if (!is_array($pt)) continue;
            $pReq = is_array($pt['requests'] ?? null) ? $pt['requests'] : [];
            $pWl = is_array($pt['workloads'] ?? null) ? $pt['workloads'] : [];
            $series[] = [
                'at' => (string) ($pt['groupedAt'] ?? ''),
                'requests' => (int) ($pReq['totalRequests'] ?? 0),
                'cached' => (int) ($pReq['cachedRequests'] ?? 0),
                'http_2xx' => (int) ($pReq['http2xx'] ?? 0),
                'http_3xx' => (int) ($pReq['http3xx'] ?? 0),
                'http_4xx' => (int) ($pReq['http4xx'] ?? 0),
                'http_5xx' => (int) ($pReq['http5xx'] ?? 0),
                'unique_users' => (int) ($pReq['uniqueUsers'] ?? 0),
                'data_served_bytes' => (int) ($pReq['dataServedBytes'] ?? 0),
                'workloads' => (int) ($pWl['workloads'] ?? 0),
                'cpu_ms' => (int) ($pWl['realCpuTimeMillis'] ?? 0),
                'wall_cpu_ms' => (int) ($pWl['wallCpuTimeMillis'] ?? 0),
                'memory_gbh' => (float) ($pWl['memoryGigabyteHours'] ?? 0.0),
                'ingress_bytes' => (int) ($pWl['networkIngressBytes'] ?? 0),
                'egress_bytes' => (int) ($pWl['networkEgressBytes'] ?? 0),
            ];
        }

        return [
            'ok' => true,
            'configured' => true,
            'range' => $range,
            'range_label' => $metaRange['label'],
            'grouping' => $metaRange['grouping'],
            'owner' => $owner,
            'name' => (string) ($app['name'] ?? $appName),
            'url' => (string) ($app['url'] ?? ''),
            'updated_at' => (string) ($app['updatedAt'] ?? ''),
            'created_at' => (string) ($app['createdAt'] ?? ''),
            'active_version' => (string) ($app['activeVersion']['version'] ?? '—'),
            'versions' => $versions,
            'metrics' => [
                'start_at' => (string) ($gm['startAt'] ?? $startAt),
                'end_at' => (string) ($gm['endAt'] ?? $endAt),
                'requests' => [
                    'total' => (int) ($reqTotals['totalRequests'] ?? 0),
                    'cached' => (int) ($reqTotals['cachedRequests'] ?? 0),
                    'cached_pct' => (float) ($reqTotals['percentageCached'] ?? 0.0),
                    'http_2xx' => (int) ($reqTotals['http2xx'] ?? 0),
                    'http_3xx' => (int) ($reqTotals['http3xx'] ?? 0),
                    'http_4xx' => (int) ($reqTotals['http4xx'] ?? 0),
                    'http_5xx' => (int) ($reqTotals['http5xx'] ?? 0),
                    'unique_users' => (int) ($reqTotals['uniqueUsers'] ?? 0),
                    'data_served_bytes' => (int) ($reqTotals['dataServedBytes'] ?? 0),
                ],
                'workloads' => [
                    'count' => (int) ($wlTotals['workloads'] ?? 0),
                    'wall_cpu_ms' => (int) ($wlTotals['wallCpuTimeMillis'] ?? 0),
                    'real_cpu_ms' => (int) ($wlTotals['realCpuTimeMillis'] ?? 0),
                    'memory_gbh' => (float) ($wlTotals['memoryGigabyteHours'] ?? 0.0),
                    'ingress_bytes' => (int) ($wlTotals['networkIngressBytes'] ?? 0),
                    'egress_bytes' => (int) ($wlTotals['networkEgressBytes'] ?? 0),
                ],
                'series' => $series,
            ],
        ];
    }
}
