<?php
declare(strict_types=1);

/** POST /api/ai: proxy ke penyedia LLM memakai API key milik pengguna (tidak disimpan di server). */
require_once __DIR__ . '/_common.php';
require_once COY_ROOT . '/src/services/SiteConfig.php';

if (!SiteConfig::isSiteOnline()) {
    apiBoot(['POST'], false);
    respond(503, ['status' => 'error', 'message' => 'Situs sedang dalam mode pemeliharaan.']);
}
if (!SiteConfig::isFeatureEnabled('ai_tutor')) {
    apiBoot(['POST'], false);
    respond(503, ['status' => 'error', 'message' => 'AI Tutor sedang dinonaktifkan sementara oleh admin.']);
}
// test
function httpPostJson(string $url, array $headers, string $body): array {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40]);
        $result = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error  = curl_error($ch);
        curl_close($ch);
        if ($result === false) throw new RuntimeException($error ?: 'Koneksi ke layanan AI gagal');
        return [$status, (string)$result];
    }
    $context = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'timeout' => 40, 'ignore_errors' => true]]);
    $result = @file_get_contents($url, false, $context);
    if ($result === false) throw new RuntimeException('Koneksi ke layanan AI gagal');
    preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $match);
    return [(int)($match[1] ?? 0), $result];
}


const AI_PROVIDERS = [
    'gemini'   => 'gemini-2.5-flash',
    'openai'   => 'gpt-4o-mini',
    'claude'   => 'claude-sonnet-5-5',
    'deepseek' => 'deepseek-flash',
    'custom'   => 'default',
];

function aiNormalizeCustomUrl(string $raw): string {
    $url = trim($raw);
    if ($url === '') sysError('Endpoint URL custom belum diisi.');
    if (!preg_match('#^https?://#i', $url)) sysError('Endpoint URL harus diawali http:// atau https://.');
    $parts = parse_url($url);
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    $host = strtolower((string)($parts['host'] ?? ''));
    if (!in_array($scheme, ['http', 'https'], true) || $host === '') {
        sysError('Format Endpoint URL tidak valid.');
    }
    // Blokir target lokal/privat agar server tidak disalahgunakan sebagai SSRF proxy.
    if ($host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        sysError('Endpoint URL tidak boleh mengarah ke host lokal/privat.');
    }
    $resolvedIp = filter_var($host, FILTER_VALIDATE_IP) ? $host : gethostbyname($host);
    if (filter_var($resolvedIp, FILTER_VALIDATE_IP)) {
        if (!filter_var($resolvedIp, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            sysError('Endpoint URL tidak boleh mengarah ke alamat IP privat atau reserved.');
        }
    }
    // Jika pengguna memasukkan base URL (mis. /v1 atau /v1/api/), otomatis arahkan ke /chat/completions
    $path = rtrim((string)($parts['path'] ?? ''), '/');
    if (!preg_match('#/(chat/completions|completions|messages|responses|generatecontent)$#i', $path)) {
        $base = rtrim($url, '/');
        $query = '';
        if (($pos = strpos($base, '?')) !== false) {
            $query = substr($base, $pos);
            $base = rtrim(substr($base, 0, $pos), '/');
        }
        $url = $base . '/chat/completions' . $query;
    }
    return $url;
}

function aiNormalize(array $messages): array {
    $out = [];
    foreach (array_slice($messages, -12) as $m) {
        $text = cutText((string)($m['text'] ?? ''), 0, 30000);
        if ($text === '') continue;
        $role = ($m['role'] ?? '') === 'user' ? 'user' : 'assistant';
        $last = count($out) - 1;
        if ($last >= 0 && $out[$last]['role'] === $role) { $out[$last]['text'] .= "\n\n" . $text; continue; }
        $out[] = ['role' => $role, 'text' => $text];
    }
    while ($out && $out[0]['role'] !== 'user') array_shift($out);
    while ($out && $out[count($out) - 1]['role'] !== 'user') array_pop($out);
    return $out;
}

function aiBuildRequest(string $provider, string $model, string $key, string $system, array $messages, string $customUrl = ''): array {
    $headers = ['Content-Type: application/json'];
    if ($provider === 'gemini') {
        $headers[] = 'x-goog-api-key: ' . $key;
        $payload = ['contents' => array_map(
            fn($m) => ['role' => $m['role'] === 'user' ? 'user' : 'model', 'parts' => [['text' => $m['text']]]],
            $messages
        )];
        if ($system !== '') $payload['systemInstruction'] = ['parts' => [['text' => $system]]];
        return ['https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent', $headers, $payload];
    }
    if ($provider === 'claude') {
        $headers[] = 'x-api-key: ' . $key;
        $headers[] = 'anthropic-version: 2023-06-01';
        $payload = [
            'model'      => $model,
            'max_tokens' => 8192, // cukup untuk bank soal JSON Kuis CBT yang panjang
            'messages'   => array_map(fn($m) => ['role' => $m['role'], 'content' => $m['text']], $messages),
        ];
        if ($system !== '') $payload['system'] = $system;
        return ['https://api.anthropic.com/v1/messages', $headers, $payload];
    }
    if ($key !== '') {
        $headers[] = 'Authorization: Bearer ' . $key;
    }
    $chat = $system !== '' ? [['role' => 'system', 'content' => $system]] : [];
    foreach ($messages as $m) $chat[] = ['role' => $m['role'], 'content' => $m['text']];
    if ($provider === 'custom') {
        $url = aiNormalizeCustomUrl($customUrl);
        $payload = ['model' => $model, 'messages' => $chat];
        return [$url, $headers, $payload];
    }
    $url = $provider === 'openai' ? 'https://api.openai.com/v1/chat/completions' : 'https://api.deepseek.com/chat/completions';
    $payload = ['model' => $model, 'messages' => $chat];
    if ($provider === 'deepseek') $payload['max_tokens'] = 8192; // default DeepSeek hanya 4096: bank soal JSON bisa terpotong
    return [$url, $headers, $payload];
}

function aiExtractText(string $provider, array $data): string {
    $text = '';
    if ($provider === 'gemini') {
        foreach ($data['candidates'][0]['content']['parts'] ?? [] as $part) $text .= (string)($part['text'] ?? '');
    } elseif ($provider === 'claude') {
        foreach ($data['content'] ?? [] as $block) {
            if (($block['type'] ?? '') === 'text') $text .= (string)($block['text'] ?? '');
        }
    } else {
        $content = $data['choices'][0]['message']['content'] ?? null;
        if (is_string($content)) {
            $text = $content;
        } elseif (is_array($content)) {
            foreach ($content as $part) {
                if (is_array($part) && isset($part['text'])) $text .= (string)$part['text'];
                elseif (is_string($part)) $text .= $part;
            }
        }
        if ($text === '' && $provider === 'custom') {
            // Fallback format respons alternatif (OpenAI legacy, Anthropic, Gemini, atau JSON sederhana)
            if (is_string($data['choices'][0]['text'] ?? null)) {
                $text = $data['choices'][0]['text'];
            } elseif (is_array($data['content'] ?? null)) {
                foreach ($data['content'] as $block) {
                    if (is_array($block) && ($block['type'] ?? '') === 'text') $text .= (string)($block['text'] ?? '');
                }
            } elseif (is_array($data['candidates'][0]['content']['parts'] ?? null)) {
                foreach ($data['candidates'][0]['content']['parts'] as $part) $text .= (string)($part['text'] ?? '');
            } elseif (is_string($data['output_text'] ?? null)) {
                $text = $data['output_text'];
            } elseif (is_string($data['reply'] ?? null)) {
                $text = $data['reply'];
            } elseif (is_string($data['response'] ?? null)) {
                $text = $data['response'];
            } elseif (is_string($data['output'] ?? null)) {
                $text = $data['output'];
            } elseif (is_string($data['text'] ?? null)) {
                $text = $data['text'];
            } elseif (is_string($data['message'] ?? null)) {
                $text = $data['message'];
            }
        }
    }
    return $text;
}

function aiExtractUsage(string $provider, array $data): ?array {
    if ($provider === 'gemini') {
        $usage = $data['usageMetadata'] ?? null;
        if (!is_array($usage) || !isset($usage['promptTokenCount'])) return null;
        $input = $usage['promptTokenCount'];
        $output = (int)($usage['candidatesTokenCount'] ?? 0) + (int)($usage['thoughtsTokenCount'] ?? 0);
    } else {
        $usage = $data['usage'] ?? null;
        if (!is_array($usage)) return null;
        $input = $provider === 'claude' ? ($usage['input_tokens'] ?? null) : ($usage['prompt_tokens'] ?? null);
        $output = $provider === 'claude' ? ($usage['output_tokens'] ?? 0) : ($usage['completion_tokens'] ?? 0);
    }
    if (!is_numeric($input) || !is_numeric($output)) return null;
    return ['input' => (int)$input, 'output' => (int)$output];
}

function aiProxy(array $req): void {
    $provider = (string)($req['provider'] ?? '');
    if (!isset(AI_PROVIDERS[$provider])) sysError('Provider AI tidak dikenal.');

    $key = trim((string)($req['key'] ?? ''));
    if ($provider !== 'custom') {
        if ($key === '') sysError('API key belum diisi. Isi lewat panel AI Tutor > Pengaturan API.');
        if (!preg_match('/^[\x21-\x7E]{8,512}$/', $key)) sysError('Format API key tidak valid.');
    } elseif ($key !== '' && !preg_match('/^[\x21-\x7E]{4,512}$/', $key)) {
        sysError('Format API key tidak valid.');
    }

    $model = trim((string)($req['model'] ?? '')) ?: AI_PROVIDERS[$provider];
    $modelPattern = $provider === 'custom'
        ? '/^[A-Za-z0-9][A-Za-z0-9._:\/\-]{0,149}$/'
        : '/^[A-Za-z0-9][A-Za-z0-9._:\-]{0,99}$/';
    if (!preg_match($modelPattern, $model)) sysError('Nama model tidak valid.');

    $customUrl = trim((string)($req['endpoint'] ?? ''));
    $system    = cutText((string)($req['system'] ?? ''), 0, 20000);
    $messages  = aiNormalize(is_array($req['messages'] ?? null) ? $req['messages'] : []);
    if (!$messages) respond(400, ['status' => 'error', 'message' => 'Pesan kosong.']);

    [$url, $headers, $payload] = aiBuildRequest($provider, $model, $key, $system, $messages, $customUrl);
    try {
        [$status, $body] = httpPostJson($url, $headers, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
    } catch (Throwable $e) {
        sysError($e->getMessage());
    }
    $data = json_decode($body, true);
    if (!is_array($data)) $data = [];
    if ($status >= 400) {
        $error = $data['error'] ?? null;
        $message = is_array($error) ? (string)($error['message'] ?? '') : (string)$error;
        sysError($message !== '' ? $message : "Layanan AI mengembalikan HTTP $status");
    }
    $text = aiExtractText($provider, $data);
    respond(200, [
        'status' => 'ok',
        'text'   => $text !== '' ? $text : '(respons kosong)',
        'usage'  => aiExtractUsage($provider, $data),
    ]);
}


apiBoot(['POST']);
@set_time_limit(90);
aiProxy(readJsonBody());
