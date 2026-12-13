<?php
/**
 * Mode Materi: Course Hub (entrance bergaya Course Overview e-learning).
 * Variabel: $courses (katalog + jumlah unit), $courseHidden.
 */
$h = 'coy_h';
?>
<div id="course-hub" class="<?= $courseHidden('hub') ?>" data-course-section="hub">
  <header class="ch-head in-left">
    <p class="ch-eyebrow"><i data-lucide="book-open" class="w-4 h-4"></i>Mode Materi</p>
    <h1 class="ch-title">Kursus Saya</h1>
    <p class="ch-sub">Pilih kursus untuk mulai belajar. Preferensi tampilan dan posisi terakhir tersimpan di browser ini (<code>localStorage</code>).</p>
  </header>

  <div class="ch-grid">
<?php foreach ($courses as $course): ?>
<?php
    $id = (string) $course['id'];
    $accent = preg_match('/^[a-z]+$/', (string) ($course['accent'] ?? '')) ? (string) $course['accent'] : 'emerald';
    $mastery = ($course['tracking'] ?? '') === 'mastery';
?>
    <article class="ch-card ch-accent-<?= $h($accent) ?> in-right" data-course-card="<?= $h($id) ?>">
      <div class="ch-banner" aria-hidden="true">
        <svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" class="ch-banner-art">
          <polygon class="ch-poly ch-poly-a" points="-10,20 90,-10 150,60 60,110"/>
          <polygon class="ch-poly ch-poly-b" points="120,150 190,40 290,80 250,170"/>
          <polygon class="ch-poly ch-poly-c" points="260,-10 410,10 410,90 330,70"/>
          <polygon class="ch-poly ch-poly-d" points="330,150 380,95 420,130 420,160"/>
          <circle class="ch-dot" cx="52" cy="38" r="3"/><circle class="ch-dot" cx="228" cy="26" r="4"/><circle class="ch-dot" cx="352" cy="118" r="3"/>
        </svg>
        <span class="ch-banner-icon"><i data-lucide="<?= $h($course['icon'] ?? 'book-open') ?>" class="w-7 h-7"></i></span>
      </div>
      <div class="ch-body">
        <div class="ch-badges">
          <span class="ch-badge ch-badge-cat"><?= $h($course['category'] ?? '') ?></span>
          <span class="ch-badge"><?= $h($course['semester'] ?? '') ?></span>
          <?php if (!empty($course['level'])): ?><span class="ch-badge"><?= $h($course['level']) ?></span><?php endif; ?>
        </div>
        <h2 class="ch-card-title"><?= $h($course['title'] ?? $id) ?></h2>
        <p class="ch-desc"><?= $h($course['description'] ?? '') ?></p>
        <ul class="ch-meta">
          <li><i data-lucide="layers" class="w-3.5 h-3.5"></i><strong><?= (int) $course['units'] ?></strong> <?= $h($course['unitLabel'] ?? 'modul') ?></li>
<?php foreach (($course['highlights'] ?? []) as $item): ?>
          <li><i data-lucide="check" class="w-3.5 h-3.5"></i><?= $h($item) ?></li>
<?php endforeach; ?>
        </ul>
<?php if ($mastery): ?>
        <div class="ch-progress" data-course-progress="<?= $h($id) ?>" data-total="<?= (int) $course['units'] ?>">
          <div class="ch-progress-row"><span class="ch-progress-text">0 dari <?= (int) $course['units'] ?> <?= $h($course['unitLabel'] ?? 'topik') ?> dipahami</span><span class="ch-progress-pct">0%</span></div>
          <div class="ch-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Penguasaan <?= $h($course['title'] ?? $id) ?>"><div class="ch-progress-bar"></div></div>
        </div>
<?php else: ?>
        <p class="ch-last" data-course-last="<?= $h($id) ?>" hidden></p>
<?php endif; ?>
        <a class="btn btn-solid ch-open" href="<?= $h($course['route'] ?? ('/course/' . $id)) ?>" data-course-open="<?= $h($id) ?>"><i data-lucide="play" class="w-3.5 h-3.5"></i>Buka Kursus</a>
      </div>
    </article>
<?php endforeach; ?>
<?php if (!$courses): ?>
    <?php /* Katalog kosong/hilang saat halaman dibuat: klien memuat ulang katalog (manager.js hydrateHub); state kosong baru tampil setelah fetch selesai. */ ?>
    <p class="ch-loading" data-hub-state="loading" role="status"><span class="spin"></span>Memuat katalog kursus…</p>
    <p class="ch-empty" data-hub-state="empty" hidden>Katalog kursus tidak ditemukan di <code>storage/data/course/catalog.json</code>.</p>
<?php endif; ?>
  </div>
</div>
