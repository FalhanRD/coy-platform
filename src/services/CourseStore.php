<?php
declare(strict_types=1);

/**
 * COY — Penyimpanan katalog kursus Mode Materi yang bisa diedit dari Panel Admin (/admin).
 * Menggunakan KvStore (Upstash Redis) jika dikonfigurasi agar permanen lintas restart Wasmer,
 * dengan fallback file lokal storage/course-catalog-override.json (tidak merusak catalog.json bawaan).
 */
if (!defined('COY_ROOT')) { http_response_code(403); exit; }

require_once __DIR__ . '/KvStore.php';

final class CourseStore
{
    public const BASE_FILE = COY_ROOT . '/storage/data/course/catalog.json';
    public const OVERRIDE_FILE = COY_ROOT . '/storage/course-catalog-override.json';
    private const KV_KEY = 'coy:course_catalog';

    public static function baseCatalog(): array
    {
        if (!is_file(self::BASE_FILE)) return ['version' => 2, 'courses' => []];
        $data = json_decode((string) file_get_contents(self::BASE_FILE), true);
        return is_array($data) ? $data : ['version' => 2, 'courses' => []];
    }

    public static function loadCatalog(): array
    {
        $base = self::baseCatalog();
        $override = null;
        if (KvStore::isRemote()) {
            $remote = KvStore::getJson(self::KV_KEY);
            if (is_array($remote) && isset($remote['courses']) && is_array($remote['courses'])) {
                $override = $remote;
            }
        }
        if ($override === null && is_file(self::OVERRIDE_FILE)) {
            $local = json_decode((string) @file_get_contents(self::OVERRIDE_FILE), true);
            if (is_array($local) && isset($local['courses']) && is_array($local['courses'])) {
                $override = $local;
            }
        }
        if ($override === null) {
            return $base;
        }
        return self::mergeWithBase($override, $base);
    }

    /**
     * Gabungkan override admin (Upstash / file lokal) dengan bahasa atau kursus bawaan baru
     * dari storage/data/course/catalog.json supaya update via Git langsung muncul tanpa hapus override.
     */
    private static function mergeWithBase(array $override, array $base): array
    {
        $baseById = [];
        foreach (($base['courses'] ?? []) as $bc) {
            if (is_array($bc) && !empty($bc['id'])) {
                $baseById[(string) $bc['id']] = $bc;
            }
        }

        $merged = [];
        $seenIds = [];
        foreach (($override['courses'] ?? []) as $oc) {
            if (!is_array($oc) || empty($oc['id'])) continue;
            $cid = (string) $oc['id'];
            $seenIds[$cid] = true;
            if (isset($baseById[$cid]) && is_array($baseById[$cid]['languages'] ?? null)) {
                $ovLangs = is_array($oc['languages'] ?? null) ? $oc['languages'] : [];
                $langSeen = [];
                foreach ($ovLangs as $ol) {
                    if (is_array($ol) && !empty($ol['id'])) {
                        $langSeen[(string) $ol['id']] = true;
                    }
                }
                $addedLang = false;
                foreach ($baseById[$cid]['languages'] as $bl) {
                    if (!is_array($bl) || empty($bl['id'])) continue;
                    $lid = (string) $bl['id'];
                    if (!isset($langSeen[$lid])) {
                        $ovLangs[] = $bl;
                        $langSeen[$lid] = true;
                        $addedLang = true;
                    }
                }
                $oc['languages'] = $ovLangs;
                if ($addedLang) {
                    $newCount = count($ovLangs);
                    if (isset($oc['highlights']) && is_array($oc['highlights'])) {
                        $oc['highlights'] = array_map(
                            static fn ($h) => preg_match('/^\d+\s+bahasa$/i', trim((string) $h)) ? ($newCount . ' bahasa') : $h,
                            $oc['highlights']
                        );
                    }
                }
            }
            $merged[] = $oc;
        }

        foreach (($base['courses'] ?? []) as $bc) {
            if (!is_array($bc) || empty($bc['id'])) continue;
            $cid = (string) $bc['id'];
            if (!isset($seenIds[$cid])) {
                $merged[] = $bc;
                $seenIds[$cid] = true;
            }
        }

        $override['courses'] = $merged;
        return $override;
    }

    public static function sanitizeCourse(array $raw, ?array $existing = null): ?array
    {
        $id = strtolower(trim((string) ($raw['id'] ?? ($existing['id'] ?? ''))));
        $id = preg_replace('/[^a-z0-9\-]/', '', $id) ?: '';
        $title = trim((string) ($raw['title'] ?? ($existing['title'] ?? '')));
        if ($id === '' || $title === '') return null;

        $accent = strtolower(trim((string) ($raw['accent'] ?? ($existing['accent'] ?? 'emerald'))));
        if (!in_array($accent, ['emerald', 'teal'], true)) $accent = 'emerald';

        $icon = preg_replace('/[^a-z0-9\-]/', '', strtolower(trim((string) ($raw['icon'] ?? ($existing['icon'] ?? 'book-open'))))) ?: 'book-open';

        $route = trim((string) ($raw['route'] ?? ($existing['route'] ?? ('/course/' . $id))));
        if ($route === '' || (!str_starts_with($route, '/') && !preg_match('#^https?://#i', $route))) {
            $route = '/course/' . $id;
        }

        $hlRaw = $raw['highlights'] ?? ($existing['highlights'] ?? []);
        if (is_string($hlRaw)) {
            $highlights = array_values(array_filter(array_map('trim', explode(',', $hlRaw)), static fn (string $s): bool => $s !== ''));
        } elseif (is_array($hlRaw)) {
            $highlights = array_values(array_filter(array_map(static fn ($v): string => trim((string) $v), $hlRaw), static fn (string $s): bool => $s !== ''));
        } else {
            $highlights = [];
        }
        $highlights = array_slice(array_map(static fn (string $s): string => mb_substr($s, 0, 40), $highlights), 0, 8);

        $base = is_array($existing) ? $existing : [
            'type' => 'custom',
            'tracking' => 'none',
            'unitLabel' => 'modul',
            'custom' => true,
        ];

        return array_merge($base, [
            'id' => mb_substr($id, 0, 40),
            'title' => mb_substr($title, 0, 90),
            'category' => mb_substr(trim((string) ($raw['category'] ?? ($base['category'] ?? 'Umum'))), 0, 50),
            'semester' => mb_substr(trim((string) ($raw['semester'] ?? ($base['semester'] ?? 'Semester 1'))), 0, 30),
            'level' => mb_substr(trim((string) ($raw['level'] ?? ($base['level'] ?? 'Dasar'))), 0, 30),
            'description' => mb_substr(trim((string) ($raw['description'] ?? ($base['description'] ?? ''))), 0, 400),
            'highlights' => $highlights,
            'icon' => $icon,
            'accent' => $accent,
            'route' => mb_substr($route, 0, 200),
            'hidden' => !empty($raw['hidden']),
        ]);
    }

    public static function saveCourses(array $incoming): array
    {
        $currentList = self::loadCatalog()['courses'] ?? [];
        $byId = [];
        foreach ($currentList as $c) {
            if (is_array($c) && !empty($c['id'])) {
                $byId[(string) $c['id']] = $c;
            }
        }

        $clean = [];
        $seen = [];
        foreach ($incoming as $item) {
            if (!is_array($item)) continue;
            $rawId = strtolower(trim((string) ($item['id'] ?? '')));
            $existing = $byId[$rawId] ?? null;
            $c = self::sanitizeCourse($item, $existing);
            if ($c === null || isset($seen[$c['id']])) continue;
            $seen[$c['id']] = true;
            $clean[] = $c;
        }

        $catalog = ['version' => 2, 'courses' => $clean, 'updated_at' => gmdate('c')];

        if (KvStore::isRemote()) {
            if (!KvStore::setJson(self::KV_KEY, $catalog)) {
                throw new RuntimeException('Gagal menyimpan kursus ke Upstash Redis: ' . (KvStore::lastError() ?: 'cek koneksi.'));
            }
            return $clean;
        }

        $dir = dirname(self::OVERRIDE_FILE);
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        $json = json_encode($catalog, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (@file_put_contents(self::OVERRIDE_FILE, $json) === false) {
            throw new RuntimeException('Gagal menyimpan katalog kursus lokal.');
        }
        return $clean;
    }
}
