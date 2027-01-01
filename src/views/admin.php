<?php
/**
 * Panel Kontrol Admin COY (/admin) — Dark Bento Dashboard dengan sidebar multi-tab.
 * Variabel: $adminConfigured, $adminLoggedIn
 */
$asset = 'coy_asset';
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Control Panel — COY Admin</title>
<link rel="icon" type="image/svg+xml" href="<?= $asset('assets/img/admin-icon.svg') ?>">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0d0c11">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="<?= $asset('assets/css/admin.css') ?>">
</head>
<body class="adm-body" data-configured="<?= $adminConfigured ? '1' : '0' ?>" data-logged-in="<?= $adminLoggedIn ? '1' : '0' ?>">

  <!-- Ambient Glow Backdrop -->
  <div class="adm-ambient" aria-hidden="true"></div>

  <!-- 1. Setup Guide (jika COY_ADMIN_PASSWORD belum diisi) -->
  <section id="adm-setup" class="adm-auth-wrap" <?= $adminConfigured ? 'hidden' : '' ?>>
    <div class="adm-glass adm-auth-card">
      <div class="adm-auth-ico adm-ico-warn"><i data-lucide="shield-alert"></i></div>
      <h1>Password Admin Belum Diatur</h1>
      <p class="adm-muted">Untuk keamanan, panel kontrol tidak memakai password default. Tambahkan environment variable berikut lalu muat ulang halaman ini:</p>
      <pre class="adm-code">COY_ADMIN_PASSWORD=password_kuat_kamu</pre>
      <ul class="adm-setup-list">
        <li><strong>Di lokal:</strong> taruh di file <code>.env</code> pada root proyek.</li>
        <li><strong>Di Wasmer:</strong> buka dashboard app &rarr; <em>Settings / Environment Variables</em> &rarr; tambahkan <code>COY_ADMIN_PASSWORD</code>.</li>
        <li><strong>Opsional (hard-off):</strong> set <code>SITE_MAINTENANCE=1</code> di Wasmer jika ingin mematikan situs lintas redeploy.</li>
      </ul>
    </div>
  </section>

  <!-- 2. Login Form -->
  <section id="adm-login-view" class="adm-auth-wrap" <?= (!$adminConfigured || $adminLoggedIn) ? 'hidden' : '' ?>>
    <div class="adm-glass adm-auth-card">
      <div class="adm-login-brand">
        <img src="<?= $asset('assets/img/admin-icon.svg') ?>" width="36" height="36" alt="COY Control">
        <span>COY Control</span>
      </div>
      <h1>Masuk ke Dashboard</h1>
      <p class="adm-muted">Masukkan <code>COY_ADMIN_PASSWORD</code> untuk mengelola status situs, analitik, dan fitur.</p>
      <form id="adm-login-form" class="adm-form" autocomplete="off">
        <label class="adm-label" for="adm-password">Password Admin</label>
        <div class="adm-pass-wrap">
          <input id="adm-password" type="password" class="adm-input" placeholder="••••••••••••" required autofocus>
          <button type="button" id="adm-pass-toggle" class="adm-icon-btn" aria-label="Tampilkan password"><i data-lucide="eye"></i></button>
        </div>
        <p id="adm-login-err" class="adm-error" hidden></p>
        <button type="submit" id="adm-login-btn" class="adm-btn adm-btn-accent adm-btn-full">
          <i data-lucide="log-in"></i><span>Masuk</span>
        </button>
      </form>
    </div>
  </section>

  <!-- 3. Dashboard Shell (Sidebar + Content) -->
  <div id="adm-dashboard" class="adm-shell" <?= $adminLoggedIn ? '' : 'hidden' ?>>

    <!-- Left Sidebar -->
    <aside class="adm-sidebar" id="adm-sidebar">
      <a href="/admin" class="adm-brand">
        <img src="<?= $asset('assets/img/admin-icon.svg') ?>" width="32" height="32" alt="COY Control">
        <div>
          <strong>COY Control</strong>
          <span>Admin Console</span>
        </div>
      </a>

      <nav class="adm-nav" aria-label="Menu Admin">
        <button type="button" class="adm-nav-item is-active" data-tab="overview">
          <i data-lucide="layout-dashboard"></i><span>Dashboard</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="analytics">
          <i data-lucide="bar-chart-3"></i><span>Analytics</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="features">
          <i data-lucide="sliders-horizontal"></i><span>Kontrol Fitur</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="courses">
          <i data-lucide="book-open"></i><span>Course &amp; Materi</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="maintenance">
          <i data-lucide="construction"></i><span>Maintenance</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="announcement">
          <i data-lucide="megaphone"></i><span>Pengumuman</span>
        </button>
        <button type="button" class="adm-nav-item" data-tab="diagnostics">
          <i data-lucide="activity"></i><span>Diagnostik</span>
        </button>
      </nav>

      <div class="adm-sidebar-foot">
        <a href="/home" target="_blank" rel="noopener" class="adm-nav-item">
          <i data-lucide="external-link"></i><span>Buka Situs</span>
        </a>
        <button type="button" id="adm-logout" class="adm-nav-item adm-nav-danger">
          <i data-lucide="log-out"></i><span>Keluar</span>
        </button>
      </div>
    </aside>

    <!-- Main Area -->
    <div class="adm-workspace">

      <!-- Top Header -->
      <header class="adm-head">
        <div class="adm-head-left">
          <button type="button" id="adm-menu-btn" class="adm-icon-btn adm-mobile-menu" aria-label="Buka menu">
            <i data-lucide="menu"></i>
          </button>
          <div>
            <h1 id="adm-page-title">Welcome, Admin</h1>
            <p id="adm-page-sub" class="adm-muted">Ringkasan performa situs &amp; kontrol platform COY.</p>
          </div>
        </div>
        <div class="adm-head-right">
          <button type="button" id="adm-refresh" class="adm-icon-btn" title="Muat ulang data" aria-label="Muat ulang data">
            <i data-lucide="refresh-cw"></i>
          </button>
          <div class="adm-status-chip" id="adm-status-pill">
            <span class="adm-status-dot"></span>
            <span id="adm-status-label">Memuat…</span>
          </div>
          <div class="adm-user-chip">
            <span class="adm-user-avatar">A</span>
            <div>
              <strong>Admin</strong>
              <small id="adm-updated-at">—</small>
            </div>
          </div>
        </div>
      </header>

      <!-- Env Override Alert -->
      <div id="adm-env-alert" class="adm-alert" hidden>
        <i data-lucide="alert-triangle"></i>
        <div>
          <strong>Override Environment Aktif (<code>SITE_MAINTENANCE=1</code>)</strong>
          <p>Situs dipaksa OFFLINE dari environment variable server. Hapus atau ubah <code>SITE_MAINTENANCE</code> di Wasmer untuk menyalakan kembali.</p>
        </div>
      </div>

      <!-- Filter Pills Row -->
      <div class="adm-pills-row">
        <div class="adm-range-bar">
          <div class="adm-pill-group" role="tablist" aria-label="Rentang waktu statistik">
            <button type="button" class="adm-pill is-active" role="tab" aria-selected="true" data-an-range="today">Hari Ini</button>
            <button type="button" class="adm-pill" role="tab" aria-selected="false" data-an-range="week">7 Hari</button>
            <button type="button" class="adm-pill" role="tab" aria-selected="false" data-an-range="months" id="adm-pill-months"><span id="adm-months-pill-lbl">6 Bulan</span></button>
            <button type="button" class="adm-pill" role="tab" aria-selected="false" data-an-range="all">Semua</button>
          </div>
          <div class="adm-months-picker" id="adm-months-picker" hidden aria-label="Custom jumlah bulan terakhir">
            <div class="adm-mp-presets">
              <button type="button" class="adm-mp-chip" data-mp-val="3">3B</button>
              <button type="button" class="adm-mp-chip is-active" data-mp-val="6">6B</button>
              <button type="button" class="adm-mp-chip" data-mp-val="12">12B</button>
              <button type="button" class="adm-mp-chip" data-mp-val="24">24B</button>
            </div>
            <label class="adm-mp-custom" title="Ketik jumlah bulan terakhir (1–36)">
              <input type="number" id="adm-months-input" min="1" max="36" value="6" aria-label="Jumlah bulan terakhir">
              <span>bln</span>
            </label>
          </div>
        </div>
        <button type="button" id="adm-save-btn-top" class="adm-btn adm-btn-accent adm-btn-sm">
          <i data-lucide="save"></i><span>Simpan Pengaturan</span>
        </button>
      </div>

      <!-- ===== TAB: OVERVIEW (Bento Grid ala referensi) ===== -->
      <div class="adm-tab-panel" data-panel="overview">
        <div class="adm-bento-top">

          <!-- Kolom 1: Total Kunjungan + Site Power Card -->
          <div class="adm-bento-col">
            <div class="adm-glass adm-stat-hero">
              <div class="adm-card-top">
                <span class="adm-card-label">Total Kunjungan</span>
                <span class="adm-mini-pill" id="adm-ov-range-pill">Hari Ini</span>
              </div>
              <div class="adm-big-num" id="adm-ov-views">0</div>
              <div class="adm-sub-meta">
                <span><i data-lucide="users"></i> <b id="adm-ov-uniques">0</b> unik</span>
                <span class="adm-dot-sep">·</span>
                <span id="adm-ov-storage-tag">Lokal</span>
              </div>
            </div>

            <div class="adm-glass adm-spotlight" id="adm-power-card">
              <span class="adm-spot-eyebrow" id="adm-spot-eyebrow">Kontrol Server</span>
              <h3 id="adm-power-title">Situs Sedang Aktif</h3>
              <p id="adm-power-desc" class="adm-muted">Pengunjung dapat mengakses platform secara normal.</p>
              <button type="button" id="adm-power-btn" class="adm-btn adm-btn-glow adm-btn-full" disabled>
                <i data-lucide="power"></i>
                <span id="adm-power-btn-label">Memuat…</span>
              </button>
            </div>
          </div>

          <!-- Kolom 2: Watchlist-style Halaman Terpopuler -->
          <div class="adm-glass adm-watchlist">
            <div class="adm-card-top">
              <h3>Halaman Terpopuler</h3>
              <span class="adm-mini-pill" id="adm-dev-ratio-pill">0% Mobile</span>
            </div>
            <div class="adm-watch-list" id="adm-ov-pages">
              <p class="adm-muted">Belum ada data kunjungan.</p>
            </div>
          </div>

          <!-- Kolom 3: 2x2 Quick Feature Grid (ala My Portfolio) -->
          <div class="adm-glass adm-modules">
            <div class="adm-card-top">
              <h3>Modul Aktif</h3>
              <button type="button" class="adm-mini-btn" data-jump-tab="features">See all</button>
            </div>
            <div class="adm-mod-grid" id="adm-ov-modules">
              <button type="button" class="adm-mod-card" data-quick-feature="ai_tutor">
                <span class="adm-mod-top"><i data-lucide="sparkles"></i><b class="adm-mod-state">ON</b></span>
                <strong>AI Tutor</strong>
                <small>/api/ai</small>
              </button>
              <button type="button" class="adm-mod-card" data-quick-feature="runner">
                <span class="adm-mod-top"><i data-lucide="terminal"></i><b class="adm-mod-state">ON</b></span>
                <strong>Code Runner</strong>
                <small>/api/run</small>
              </button>
              <button type="button" class="adm-mod-card" data-quick-feature="quiz_mode">
                <span class="adm-mod-top"><i data-lucide="clipboard-check"></i><b class="adm-mod-state">ON</b></span>
                <strong>Mode Kuis</strong>
                <small>/quiz</small>
              </button>
              <button type="button" class="adm-mod-card" data-quick-feature="course_mode">
                <span class="adm-mod-top"><i data-lucide="book-open"></i><b class="adm-mod-state">ON</b></span>
                <strong>Mode Materi</strong>
                <small>/course</small>
              </button>
            </div>
          </div>

        </div>

        <!-- Full-Width Bottom Performance Chart (SVG Smooth Area Curve) -->
        <div class="adm-glass adm-chart-card">
          <div class="adm-card-top adm-chart-header">
            <div>
              <h3 id="adm-chart-title">Aktivitas Pengunjung Per Jam (00–23 WIB)</h3>
              <span id="adm-peak-badge" class="adm-peak-pill">Belum ada data</span>
              <div id="adm-chart-gran" class="adm-gran-tabs" role="tablist" aria-label="Mode Grafik" hidden>
                <button type="button" class="adm-gran-btn" data-gran="yearly">Per Tahun</button>
                <button type="button" class="adm-gran-btn" data-gran="monthly">Per Bulan</button>
                <button type="button" class="adm-gran-btn is-active" data-gran="daily">Per Hari</button>
                <button type="button" class="adm-gran-btn" data-gran="hourly">Per Jam</button>
              </div>
            </div>
            <div class="adm-chart-legend-inline">
              <span><i class="adm-dot adm-c-desk"></i>Desktop <b id="adm-ov-desk-pct">0%</b></span>
              <span><i class="adm-dot adm-c-mob"></i>Mobile <b id="adm-ov-mob-pct">0%</b></span>
              <span><i class="adm-dot adm-c-tab"></i>Tablet <b id="adm-ov-tab-pct">0%</b></span>
            </div>
          </div>
          <div class="adm-svg-wrap" id="adm-area-chart"></div>
        </div>
      </div>

      <!-- ===== TAB: ANALYTICS ===== -->
      <div class="adm-tab-panel" data-panel="analytics" hidden>
        <div class="adm-kpi-grid">
          <div class="adm-glass adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="eye"></i> Kunjungan</span>
            <strong id="adm-kpi-views">0</strong>
            <small id="adm-kpi-views-sub">Hari ini</small>
          </div>
          <div class="adm-glass adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="users"></i> Pengunjung Unik</span>
            <strong id="adm-kpi-uniques">0</strong>
            <small id="adm-kpi-uniques-sub">Estimasi harian</small>
          </div>
          <div class="adm-glass adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="smartphone"></i> Mobile</span>
            <strong id="adm-kpi-mobile">0%</strong>
            <small id="adm-kpi-mobile-sub">0 kunjungan</small>
          </div>
          <div class="adm-glass adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="monitor"></i> Desktop</span>
            <strong id="adm-kpi-desktop">0%</strong>
            <small id="adm-kpi-desktop-sub">0 kunjungan</small>
          </div>
        </div>

        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <h3>Proporsi Perangkat</h3>
            <span class="adm-mini-pill" id="adm-an-tz">WIB (UTC+7)</span>
          </div>
          <div class="adm-dev-bar">
            <span id="adm-dev-desktop-bar" class="adm-dev-seg adm-c-desk" style="width:0%"></span>
            <span id="adm-dev-mobile-bar" class="adm-dev-seg adm-c-mob" style="width:0%"></span>
            <span id="adm-dev-tablet-bar" class="adm-dev-seg adm-c-tab" style="width:0%"></span>
          </div>
          <div class="adm-dev-legend">
            <span><i class="adm-dot adm-c-desk"></i>Desktop: <strong id="adm-leg-desktop">0</strong></span>
            <span><i class="adm-dot adm-c-mob"></i>Mobile: <strong id="adm-leg-mobile">0</strong></span>
            <span><i class="adm-dot adm-c-tab"></i>Tablet: <strong id="adm-leg-tablet">0</strong></span>
          </div>
        </div>

        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <h3>Distribusi Kunjungan Per Jam</h3>
            <button type="button" id="adm-clear-analytics" class="adm-btn adm-btn-ghost adm-btn-sm">
              <i data-lucide="rotate-ccw"></i><span>Reset Statistik</span>
            </button>
          </div>
          <div id="adm-hourly-chart" class="adm-hourly-chart" role="img" aria-label="Grafik batang kunjungan per jam"></div>
        </div>

        <div class="adm-glass adm-card-pad">
          <h3 style="margin-bottom:12px">Halaman Terpopuler</h3>
          <div id="adm-top-pages-list" class="adm-top-list">
            <span class="adm-muted">Belum ada data kunjungan.</span>
          </div>
        </div>
      </div>

      <!-- ===== TAB: KONTROL FITUR ===== -->
      <div class="adm-tab-panel" data-panel="features" hidden>
        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Kontrol Fitur Platform</h3>
              <p class="adm-muted">Aktifkan atau matikan modul tertentu tanpa mematikan seluruh situs.</p>
            </div>
            <i data-lucide="sliders-horizontal" class="adm-head-ico"></i>
          </div>
          <div class="adm-toggle-list">
            <div class="adm-toggle-row">
              <div>
                <strong>AI Tutor</strong>
                <span>Tombol panel AI Tutor &amp; endpoint <code>/api/ai</code>.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="ai_tutor"><span class="adm-knob"></span></button>
            </div>
            <div class="adm-toggle-row">
              <div>
                <strong>Code Runner</strong>
                <span>Eksekusi kode Java, Python, C++, SQL di <code>/api/run</code>.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="runner"><span class="adm-knob"></span></button>
            </div>
            <div class="adm-toggle-row">
              <div>
                <strong>Mode Kuis CBT</strong>
                <span>Halaman <code>/mode-kuis</code> dan ujian <code>/quiz</code>.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="quiz_mode"><span class="adm-knob"></span></button>
            </div>
            <div class="adm-toggle-row">
              <div>
                <strong>Mode Materi</strong>
                <span>Halaman <code>/course</code>, Programming, dan Matematika Diskrit.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="course_mode"><span class="adm-knob"></span></button>
            </div>
            <div class="adm-toggle-row">
              <div>
                <strong>Flexing &amp; Study Activity</strong>
                <span>Heatmap, Recent Activity, dan Study COY Studio.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="flexing"><span class="adm-knob"></span></button>
            </div>
            <div class="adm-toggle-row">
              <div>
                <strong>Pengaturan Lanjutan (Beranda)</strong>
                <span>Bagian <code>⚙️ Pengaturan Lanjutan</code> (URL backend &amp; token) di Beranda.</span>
              </div>
              <button type="button" class="adm-switch" role="switch" aria-checked="true" data-feature="advanced_settings"><span class="adm-knob"></span></button>
            </div>
          </div>
          <div class="adm-panel-foot">
            <button type="button" class="adm-btn adm-btn-accent" data-save-config>
              <i data-lucide="save"></i><span>Simpan Perubahan</span>
            </button>
          </div>
        </div>
      </div>

      <!-- ===== TAB: COURSE & MATERI ===== -->
      <div class="adm-tab-panel" data-panel="courses" hidden>

        <!-- View 1: Daftar Semua Kursus -->
        <div id="cm-hub-view" class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Pilih Kursus untuk Diedit</h3>
              <p class="adm-muted">Klik salah satu kursus untuk masuk ke halaman penuh editor materinya, atau tambah kursus baru.</p>
            </div>
            <button type="button" id="adm-course-add" class="adm-btn adm-btn-accent adm-btn-sm">
              <i data-lucide="plus"></i><span>Tambah Kursus</span>
            </button>
          </div>
          <div id="adm-course-list" class="adm-cm-grid">
            <p class="adm-muted">Memuat daftar kursus…</p>
          </div>
          <form id="adm-course-form" class="adm-course-form" hidden>
            <input type="hidden" id="cf-index" value="-1">
            <div class="adm-diag">
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-id">ID / Slug</label><input id="cf-id" class="adm-input" placeholder="mis. jaringan" required></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-title">Judul Kursus</label><input id="cf-title" class="adm-input" placeholder="mis. Jaringan Komputer" required></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-category">Kategori</label><input id="cf-category" class="adm-input" placeholder="mis. Sistem & Jaringan"></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-semester">Semester</label><input id="cf-semester" class="adm-input" placeholder="mis. Semester 3"></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-level">Level</label><input id="cf-level" class="adm-input" placeholder="Dasar / Menengah / Lanjut"></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-route">URL / Route Tujuan</label><input id="cf-route" class="adm-input" placeholder="/course/jaringan atau https://..."></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-icon">Ikon (Lucide)</label><input id="cf-icon" class="adm-input" placeholder="book-open, cpu, database"></div>
              <div class="adm-field" style="margin:0"><label class="adm-label" for="cf-accent">Warna Kartu</label><select id="cf-accent" class="adm-input"><option value="emerald">Emerald</option><option value="teal">Teal</option></select></div>
            </div>
            <div class="adm-field"><label class="adm-label" for="cf-highlights">Highlights (pisahkan dengan koma)</label><input id="cf-highlights" class="adm-input" placeholder="mis. Modul PDF, Latihan Soal, Ringkasan"></div>
            <div class="adm-field"><label class="adm-label" for="cf-desc">Deskripsi</label><textarea id="cf-desc" class="adm-input adm-textarea" rows="2" placeholder="Penjelasan singkat kursus..."></textarea></div>
            <div class="adm-panel-foot">
              <button type="button" id="cf-cancel" class="adm-btn adm-btn-ghost">Batal</button>
              <button type="submit" class="adm-btn adm-btn-accent"><i data-lucide="save"></i><span>Simpan Kursus</span></button>
            </div>
          </form>
        </div>

        <!-- View 2: Full Dedicated Course Page -->
        <div id="cm-course-view" class="adm-glass adm-card-pad" hidden>
          <div class="adm-card-top">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
              <button type="button" id="cm-back-btn" class="adm-btn adm-btn-ghost adm-btn-sm">
                <i data-lucide="arrow-left"></i><span>Semua Kursus</span>
              </button>
              <div>
                <h3 id="cm-course-title">Nama Kursus</h3>
                <p id="cm-course-sub" class="adm-muted">Edit seluruh isi modul pada kursus ini.</p>
              </div>
            </div>
            <span id="ce-badge" class="adm-mini-pill">Default Repo</span>
          </div>

          <!-- Track switcher (tampil untuk Dasar-Dasar Pemrograman: Java/Python/C++/SQL) -->
          <div id="cm-track-tabs" class="adm-pill-group" style="margin-bottom:16px" hidden></div>

          <div class="adm-cm-workspace">
            <!-- Kiri: Daftar Modul + Tombol Tambah Modul -->
            <div style="display:grid;gap:10px;align-content:start">
              <button type="button" id="cm-add-mod-btn" class="adm-btn adm-btn-accent adm-btn-full">
                <i data-lucide="plus"></i><span>Tambah Modul</span>
              </button>
              <form id="cm-add-mod-form" class="adm-course-form" style="margin:0;padding:12px;border-radius:14px;background:rgba(12,10,16,0.55);border:1px solid var(--line-soft)" hidden>
                <div class="adm-field" style="margin:0 0 8px"><label class="adm-label" for="nm-title">Judul Modul</label><input id="nm-title" class="adm-input" placeholder="mis. Rekursi Dasar" required></div>
                <div class="adm-field" style="margin:0 0 8px"><label class="adm-label" for="nm-level">Level</label><select id="nm-level" class="adm-input"><option value="Dasar">Dasar</option><option value="Menengah">Menengah</option><option value="Lanjut">Lanjut</option></select></div>
                <div style="display:flex;gap:6px">
                  <button type="button" id="nm-cancel" class="adm-btn adm-btn-ghost adm-btn-sm" style="flex:1">Batal</button>
                  <button type="submit" class="adm-btn adm-btn-accent adm-btn-sm" style="flex:1">Buat</button>
                </div>
              </form>
              <div class="adm-cm-modlist" id="cm-modlist" role="list"></div>
            </div>

            <!-- Kanan: Editor Penuh -->
            <div id="ce-editor-wrap" class="adm-cm-editor">
              <div class="adm-diag" style="margin-bottom:12px">
                <div class="adm-field" style="margin:0">
                  <label class="adm-label" for="ce-title">Judul Modul</label>
                  <input id="ce-title" class="adm-input" placeholder="Judul modul">
                </div>
                <div class="adm-field" style="margin:0">
                  <label class="adm-label" for="ce-level">Level</label>
                  <input id="ce-level" class="adm-input" placeholder="Dasar / Menengah">
                </div>
              </div>
              <div class="adm-field">
                <label class="adm-label" for="ce-analogy">Analogi (Quick Edit)</label>
                <textarea id="ce-analogy" class="adm-input adm-textarea" rows="2" placeholder="Analogi sehari-hari..."></textarea>
              </div>
              <div class="adm-field">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;flex-wrap:wrap;gap:8px">
                  <label class="adm-label" for="ce-json" style="margin:0">Full JSON Modul (Edit Bebas Semua Bagian)</label>
                  <button type="button" id="ce-format" class="adm-btn adm-btn-ghost adm-btn-sm">Rapikan JSON</button>
                </div>
                <textarea id="ce-json" class="adm-input adm-textarea" rows="16" spellcheck="false" style="font-family:ui-monospace,Consolas,monospace;font-size:12px;line-height:1.45"></textarea>
                <p id="ce-err" class="adm-error" style="margin-top:8px" hidden></p>
              </div>
              <div class="adm-panel-foot">
                <button type="button" id="ce-reset" class="adm-btn adm-btn-danger-soft">
                  <i data-lucide="rotate-ccw"></i><span>Reset ke Default</span>
                </button>
                <button type="button" id="ce-save" class="adm-btn adm-btn-accent">
                  <i data-lucide="save"></i><span>Simpan Konten Modul</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== TAB: MAINTENANCE ===== -->
      <div class="adm-tab-panel" data-panel="maintenance" hidden>
        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Halaman Pemeliharaan (HTTP 503)</h3>
              <p class="adm-muted">Pesan yang tampil kepada pengunjung ketika situs dimatikan secara manual.</p>
            </div>
            <button type="button" id="adm-power-btn-alt" class="adm-btn adm-btn-danger-soft">
              <i data-lucide="power"></i><span id="adm-power-btn-alt-label">Matikan Situs</span>
            </button>
          </div>
          <div class="adm-field">
            <label class="adm-label" for="adm-m-title">Judul</label>
            <input id="adm-m-title" type="text" class="adm-input" maxlength="100" placeholder="Sedang Pemeliharaan">
          </div>
          <div class="adm-field">
            <label class="adm-label" for="adm-m-msg">Pesan</label>
            <textarea id="adm-m-msg" class="adm-input adm-textarea" rows="3" maxlength="500" placeholder="COY sedang istirahat sebentar untuk pembaruan..."></textarea>
          </div>
          <div class="adm-field">
            <label class="adm-label" for="adm-m-eta">Estimasi Kembali (opsional)</label>
            <input id="adm-m-eta" type="text" class="adm-input" maxlength="80" placeholder="Mis. Pukul 20.00 WIB">
          </div>
          <div class="adm-panel-foot">
            <span class="adm-muted">Gunakan <code>SITE_MAINTENANCE=1</code> di Wasmer jika ingin kunci permanen lintas redeploy.</span>
            <button type="button" class="adm-btn adm-btn-accent" data-save-config>
              <i data-lucide="save"></i><span>Simpan Perubahan</span>
            </button>
          </div>
        </div>
      </div>

      <!-- ===== TAB: PENGUMUMAN ===== -->
      <div class="adm-tab-panel" data-panel="announcement" hidden>
        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Banner Pengumuman Global</h3>
              <p class="adm-muted">Tampilkan pesan singkat di bagian atas halaman bagi semua pengunjung.</p>
            </div>
            <button type="button" id="adm-ann-enabled" class="adm-switch" role="switch" aria-checked="false" aria-label="Aktifkan banner pengumuman"><span class="adm-knob"></span></button>
          </div>
          <div class="adm-field">
            <label class="adm-label" for="adm-ann-type">Gaya Banner</label>
            <select id="adm-ann-type" class="adm-input">
              <option value="info">Info (Biru)</option>
              <option value="warning">Peringatan (Kuning)</option>
              <option value="success">Sukses (Hijau)</option>
            </select>
          </div>
          <div class="adm-field">
            <label class="adm-label" for="adm-ann-msg">Isi Pesan</label>
            <textarea id="adm-ann-msg" class="adm-input adm-textarea" rows="3" maxlength="260" placeholder="Contoh: Maintenance terjadwal malam ini pukul 23.00 WIB."></textarea>
          </div>
          <div id="adm-ann-preview" class="adm-ann-preview" data-type="info" hidden></div>
          <div class="adm-panel-foot">
            <button type="button" class="adm-btn adm-btn-accent" data-save-config>
              <i data-lucide="save"></i><span>Simpan Banner</span>
            </button>
          </div>
        </div>
      </div>

      <!-- ===== TAB: DIAGNOSTIK ===== -->
      <div class="adm-tab-panel" data-panel="diagnostics" hidden>
        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Status Server &amp; Resource Wasmer (GraphQL)</h3>
              <p class="adm-muted">Metrik CPU, Memory, Network, dan Requests asli dari <code>registry.wasmer.io/graphql</code>.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <select id="adm-wasmer-range" class="adm-select-sm" aria-label="Rentang waktu metrik Wasmer">
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
                <option value="30d" selected>Last 30 days</option>
              </select>
              <button type="button" id="adm-wasmer-refresh" class="adm-btn adm-btn-ghost adm-btn-sm">
                <i data-lucide="refresh-cw"></i><span>Cek Wasmer</span>
              </button>
            </div>
          </div>
          <div id="adm-wasmer-box" class="adm-muted">Klik <strong>Cek Wasmer</strong> atau buka tab ini setelah <code>WASMER_API_TOKEN</code> diatur di Environment Variables.</div>
        </div>

        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Status OnlineCompiler.io</h3>
              <p class="adm-muted">Status kesehatan sandbox &amp; kuota dari <code>api.onlinecompiler.io</code> (gratis, tanpa memotong kuota).</p>
            </div>
            <button type="button" id="adm-compiler-refresh" class="adm-btn adm-btn-ghost adm-btn-sm">
              <i data-lucide="refresh-cw"></i><span>Cek Compiler</span>
            </button>
          </div>
          <div id="adm-compiler-box" class="adm-muted">Memuat status OnlineCompiler.io…</div>
        </div>

        <div class="adm-glass adm-card-pad">
          <div class="adm-card-top">
            <div>
              <h3>Diagnostik Server</h3>
              <p class="adm-muted">Ringkasan runtime PHP, storage persisten, dan ketersediaan compiler.</p>
            </div>
            <i data-lucide="server" class="adm-head-ico"></i>
          </div>
          <dl id="adm-diag" class="adm-diag"></dl>
          <div class="adm-quick-actions">
            <button type="button" id="adm-clear-ratelimit" class="adm-btn adm-btn-ghost">
              <i data-lucide="shield-check"></i><span>Bersihkan Rate Limit</span>
            </button>
            <button type="button" id="adm-clear-temp" class="adm-btn adm-btn-ghost">
              <i data-lucide="trash-2"></i><span>Bersihkan Temp</span>
            </button>
          </div>
        </div>
      </div>

    </div>
  </div>

  <!-- Sidebar mobile overlay -->
  <div id="adm-sidebar-backdrop" class="adm-sidebar-backdrop" hidden></div>

  <!-- Modal Konfirmasi Matikan Situs -->
  <div id="adm-confirm" class="adm-modal" hidden>
    <div class="adm-glass adm-modal-card" role="dialog" aria-modal="true" aria-labelledby="adm-confirm-title">
      <div class="adm-auth-ico adm-ico-danger"><i data-lucide="power-off"></i></div>
      <h3 id="adm-confirm-title">Matikan Situs Sekarang?</h3>
      <p class="adm-muted">Pengunjung publik akan langsung melihat halaman pemeliharaan (HTTP 503). Halaman <code>/admin</code> tetap dapat diakses.</p>
      <div class="adm-modal-actions">
        <button type="button" class="adm-btn adm-btn-ghost" data-confirm="cancel">Batal</button>
        <button type="button" class="adm-btn adm-btn-danger" data-confirm="ok">Ya, Matikan</button>
      </div>
    </div>
  </div>

  <!-- Toast -->
  <div id="adm-toast" class="adm-toast" role="status" aria-live="polite" hidden></div>

  <script src="https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js"></script>
  <script src="<?= $asset('assets/js/admin.js') ?>"></script>
</body>
</html>
