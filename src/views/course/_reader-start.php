<?php
/**
 * Kerangka pembaca materi bersama (Programming & Discrete): Samsung Edge Handle, sidebar Daftar Modul
 * (push-layout di desktop, drawer di mobile; sisi kiri/kanan mengikuti posisi handle), search bar,
 * breadcrumb, Mode Fokus, area artikel full-width, navigasi sebelumnya/selanjutnya.
 * Variabel: $readerKind ('programming'|'discrete'), $readerNoun ('Modul'|'Topik').
 * Pasangkan dengan _reader-end.php. Konten di antaranya masuk ke slot ".rd-extra" (di bawah kotak materi).
 */
$noun = (string) $readerNoun;
$nounLower = strtolower($noun);
?>
<div class="rd" data-reader="<?= htmlspecialchars((string) $readerKind, ENT_QUOTES, 'UTF-8') ?>" data-side="left">
  <!-- Samsung Edge Handle: klik untuk membuka Daftar <?= $noun ?>, geser naik-turun atau ke tepi kiri/kanan -->
  <button type="button" class="rd-edge" data-rd="edge" title="Buka daftar <?= $nounLower ?> · geser untuk memindahkan" aria-label="Buka daftar <?= $nounLower ?>" aria-expanded="false">
    <span class="rd-edge-pill" aria-hidden="true"></span>
  </button>

  <div class="rd-backdrop" data-rd="close-drawer" aria-hidden="true"></div>

  <aside class="rd-sidebar" aria-label="Daftar <?= $noun ?>" aria-hidden="true">
    <div class="rd-side-head">
      <strong class="rd-side-title">Daftar <?= $noun ?></strong>
      <button type="button" class="rd-iconbtn rd-iconbtn-flat" data-rd="close-sidebar" title="Tutup daftar <?= $nounLower ?>" aria-label="Tutup daftar <?= $nounLower ?>"><i data-lucide="panel-left-close" class="w-4 h-4"></i></button>
    </div>
    <!-- Mobile: search bar dipindah ke dalam drawer -->
    <div class="rd-side-search">
      <label class="rd-search">
        <i data-lucide="search" class="w-3.5 h-3.5"></i>
        <input type="search" data-rd="search" placeholder="Cari <?= $nounLower ?>…" aria-label="Cari <?= $nounLower ?>" autocomplete="off">
      </label>
    </div>
    <div class="rd-nav" data-rd="nav"></div>
  </aside>

  <section class="rd-main" data-rd="workspace">
    <!-- Desktop: search bar penuh di atas area kerja -->
    <label class="rd-search rd-topsearch">
      <i data-lucide="search" class="w-4 h-4"></i>
      <input type="search" data-rd="search" placeholder="Cari <?= $nounLower ?>…" aria-label="Cari <?= $nounLower ?>" autocomplete="off">
    </label>

    <div class="rd-topbar">
      <nav class="rd-crumbs" aria-label="Breadcrumb"></nav>
      <span class="rd-spacer"></span>
      <button type="button" class="rd-modbar" data-rd="toggle-sidebar" title="Buka daftar <?= $nounLower ?>" aria-label="Buka daftar <?= $nounLower ?>">
        <i data-lucide="list-tree" class="w-4 h-4"></i><span data-rd-text="modbar">—</span>
      </button>
      <button type="button" class="rd-zen" data-rd="zen" title="Mode Fokus (Esc untuk keluar)" aria-pressed="false"><i data-lucide="maximize-2" class="w-3.5 h-3.5"></i><span>Mode Fokus</span></button>
    </div>

    <article class="rd-article">
      <div class="rd-content" aria-live="polite"></div>
      <nav class="rd-pager" aria-label="Navigasi <?= $nounLower ?>"></nav>
    </article>

    <div class="rd-extra">
