<?php
/**
 * Mode Materi: Dasar-Dasar Pemrograman.
 * Tahap 1 = pilihan bahasa (Grid/List + pencarian + filter + banner terakhir dibuka).
 * Tahap 2 = ruang belajar (kerangka pembaca bersama; konten diisi course/reader.js).
 * Variabel: $courses, $courseHidden, $progLang.
 */
$h = 'coy_h';
$prog = $courses['programming'] ?? ['title' => 'Dasar-Dasar Pemrograman', 'languages' => []];
?>
<div id="course-programming" class="<?= $courseHidden('programming') ?>" data-course-section="programming">

  <!-- Tahap 1: daftar bahasa -->
  <div id="prog-stage-langs" class="<?= $progLang === '' ? '' : 'hidden' ?>">
    <nav class="cm-crumbs in-left" aria-label="Breadcrumb">
      <a href="/course">Semua Kursus</a><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i><span aria-current="page"><?= $h($prog['title']) ?></span>
    </nav>

    <header class="ch-head ch-head-row in-left">
      <div>
        <p class="ch-eyebrow"><i data-lucide="<?= $h($prog['icon'] ?? 'code-xml') ?>" class="w-4 h-4"></i><?= $h($prog['category'] ?? 'Pemrograman') ?></p>
        <h1 class="ch-title"><?= $h($prog['title']) ?></h1>
        <p class="ch-sub">Pilih bahasa pemrograman yang ingin dipelajari.</p>
      </div>
      <div class="vs" role="group" aria-label="Tampilan daftar bahasa">
        <button type="button" class="vs-btn" data-view-mode="grid" title="Tampilan grid" aria-label="Tampilan grid" aria-pressed="true"><i data-lucide="layout-grid" class="w-4 h-4"></i></button>
        <button type="button" class="vs-btn" data-view-mode="list" title="Tampilan daftar" aria-label="Tampilan daftar" aria-pressed="false"><i data-lucide="list" class="w-4 h-4"></i></button>
      </div>
    </header>

    <a id="prog-last" class="last-banner in-left" href="/course/programming" hidden>
      <i data-lucide="history" class="w-4 h-4"></i>
      <span class="last-text"></span>
      <span class="last-go">Lanjutkan<i data-lucide="chevron-right" class="w-4 h-4"></i></span>
    </a>

    <div class="lang-tools in-left">
      <label class="lang-search">
        <i data-lucide="search" class="w-4 h-4"></i>
        <input id="prog-search" type="search" placeholder="Cari bahasa atau topik…" aria-label="Cari bahasa" autocomplete="off">
      </label>
      <div class="lang-filters" role="group" aria-label="Filter tingkat kesulitan">
        <button type="button" class="pill on" data-level-filter="all">Semua</button>
        <button type="button" class="pill" data-level-filter="Dasar">Dasar</button>
        <button type="button" class="pill" data-level-filter="Menengah">Menengah</button>
      </div>
    </div>

    <div id="prog-grid" class="lang-grid" data-view="grid">
<?php foreach (($prog['languages'] ?? []) as $lang): ?>
<?php
    $langId = preg_replace('/[^a-z0-9\-]/', '', strtolower((string) ($lang['id'] ?? '')));
    $langSvgFile = COY_ROOT . '/public/assets/img/lang/' . $langId . '.svg';
    $hasLangSvg = $langId !== '' && is_file($langSvgFile);
    $counts = $lang['levelCounts'] ?? [];
    $breakdown = [];
    foreach ($counts as $lv => $n) { $breakdown[] = $n . ' ' . $lv; }
?>
      <a class="lang-card in-right" href="/course/programming/<?= $h($lang['id']) ?>" data-lang="<?= $h($lang['id']) ?>"
         data-level="<?= $h($lang['level'] ?? 'Dasar') ?>"
         data-search="<?= $h(strtolower(($lang['label'] ?? '') . ' ' . ($lang['tagline'] ?? '') . ' ' . ($lang['description'] ?? ''))) ?>">
        <span class="lang-ico<?= $hasLangSvg ? ' lang-ico-brand' : '' ?>">
          <?php if ($hasLangSvg): ?>
          <img class="lang-svg" src="<?= $h('/assets/img/lang/' . $langId . '.svg?v=' . filemtime($langSvgFile)) ?>" alt="<?= $h($lang['label']) ?>" width="30" height="30">
          <?php else: ?>
          <i data-lucide="<?= $h($lang['icon'] ?? 'code') ?>" class="w-6 h-6"></i>
          <?php endif; ?>
        </span>
        <span class="lang-main">
          <span class="lang-name"><?= $h($lang['label']) ?></span>
          <span class="lang-tag"><?= $h($lang['tagline'] ?? '') ?></span>
          <span class="lang-desc"><?= $h($lang['description'] ?? '') ?></span>
        </span>
        <span class="lang-meta">
          <span class="lang-count"><?= (int) ($lang['units'] ?? 0) ?> modul</span>
          <span class="lang-level lang-level-<?= $h(strtolower((string) ($lang['level'] ?? 'dasar'))) ?>"><?= $h($lang['level'] ?? 'Dasar') ?></span>
          <span class="lang-break"><?= $h(implode(' · ', $breakdown)) ?></span>
        </span>
        <span class="lang-go">Mulai Belajar<i data-lucide="chevron-right" class="w-4 h-4"></i></span>
      </a>
<?php endforeach; ?>
    </div>
<?php if (empty($prog['languages'])): ?>
    <p class="ch-loading" data-prog-state="loading" role="status"><span class="spin"></span>Memuat daftar bahasa…</p>
    <p class="ch-empty" data-prog-state="empty" hidden>Daftar bahasa tidak ditemukan di <code>storage/data/course/catalog.json</code>.</p>
<?php endif; ?>
    <p id="prog-empty" class="ch-empty hidden">Tidak ada bahasa yang cocok dengan pencarian atau filter ini.</p>
  </div>

  <!-- Tahap 2: ruang belajar -->
  <div id="prog-stage-room" class="<?= $progLang === '' ? 'hidden' : '' ?>">
<?php
$readerKind = 'programming';
$readerNoun = 'Modul';
include __DIR__ . '/_reader-start.php';
include __DIR__ . '/_reader-end.php';
?>
  </div>
</div>
