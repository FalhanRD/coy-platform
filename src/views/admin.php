<?php
/**
 * Panel Kontrol Admin COY (/admin) — standalone agar tetap bisa diakses saat situs dimatikan (maintenance).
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
<link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0f172a">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="<?= $asset('assets/css/admin.css') ?>">
</head>
<body class="adm-body" data-configured="<?= $adminConfigured ? '1' : '0' ?>" data-logged-in="<?= $adminLoggedIn ? '1' : '0' ?>">

  <!-- Top Bar -->
  <header class="adm-topbar">
    <div class="adm-topbar-inner">
      <a href="/admin" class="adm-brand">
        <img src="/assets/img/favicon.svg" width="32" height="32" alt="COY">
        <div>
          <strong>COY Control Panel</strong>
          <span>Manajemen situs &amp; status live</span>
        </div>
      </a>
      <div class="adm-topbar-actions">
        <a href="/home" target="_blank" rel="noopener" class="adm-btn adm-btn-ghost">
          <i data-lucide="external-link"></i><span>Buka Situs</span>
        </a>
        <button type="button" id="adm-logout" class="adm-btn adm-btn-danger-soft" hidden>
          <i data-lucide="log-out"></i><span>Keluar</span>
        </button>
      </div>
    </div>
  </header>

  <main class="adm-main">

    <!-- 1. Setup Guide (jika COY_ADMIN_PASSWORD belum diisi) -->
    <section id="adm-setup" class="adm-auth-wrap" <?= $adminConfigured ? 'hidden' : '' ?>>
      <div class="adm-card adm-auth-card">
        <div class="adm-auth-ico adm-ico-warn"><i data-lucide="shield-alert"></i></div>
        <h1>Password Admin Belum Diatur</h1>
        <p class="adm-muted">Untuk keamanan, panel kontrol tidak memakai password default. Tambahkan environment variable berikut lalu muat ulang halaman ini:</p>
        <pre class="adm-code">COY_ADMIN_PASSWORD=password_kuat_kamu</pre>
        <ul class="adm-setup-list">
          <li><strong>Di lokal:</strong> taruh di file <code>.env</code> pada root proyek.</li>
          <li><strong>Di Wasmer:</strong> buka dashboard app &rarr; <em>Settings / Environment Variables</em> &rarr; tambahkan <code>COY_ADMIN_PASSWORD</code>.</li>
          <li><strong>Opsional (hard-off):</strong> set <code>SITE_MAINTENANCE=1</code> di Wasmer jika ingin mematikan situs secara permanen lintas redeploy.</li>
        </ul>
      </div>
    </section>

    <!-- 2. Login Form -->
    <section id="adm-login-view" class="adm-auth-wrap" <?= (!$adminConfigured || $adminLoggedIn) ? 'hidden' : '' ?>>
      <div class="adm-card adm-auth-card">
        <div class="adm-auth-ico"><i data-lucide="lock-keyhole"></i></div>
        <h1>Masuk ke Control Panel</h1>
        <p class="adm-muted">Masukkan <code>COY_ADMIN_PASSWORD</code> untuk mengatur status ON/OFF situs, fitur, dan banner pengumuman.</p>
        <form id="adm-login-form" class="adm-form" autocomplete="off">
          <label class="adm-label" for="adm-password">Password Admin</label>
          <div class="adm-pass-wrap">
            <input id="adm-password" type="password" class="adm-input" placeholder="••••••••••••" required autofocus>
            <button type="button" id="adm-pass-toggle" class="adm-icon-btn" aria-label="Tampilkan password"><i data-lucide="eye"></i></button>
          </div>
          <p id="adm-login-err" class="adm-error" hidden></p>
          <button type="submit" id="adm-login-btn" class="adm-btn adm-btn-primary adm-btn-full">
            <i data-lucide="log-in"></i><span>Masuk</span>
          </button>
        </form>
      </div>
    </section>

    <!-- 3. Dashboard Utama -->
    <section id="adm-dashboard" class="adm-dash" <?= $adminLoggedIn ? '' : 'hidden' ?>>

      <!-- Alert jika SITE_MAINTENANCE=1 aktif di env -->
      <div id="adm-env-alert" class="adm-alert" hidden>
        <i data-lucide="alert-triangle"></i>
        <div>
          <strong>Override Environment Aktif (<code>SITE_MAINTENANCE=1</code>)</strong>
          <p>Situs dipaksa OFFLINE dari environment variable server. Untuk menyalakan kembali sepenuhnya, ubah atau hapus <code>SITE_MAINTENANCE</code> di Wasmer / <code>.env</code>.</p>
        </div>
      </div>

      <!-- Hero: Saklar ON/OFF Situs -->
      <div id="adm-power-card" class="adm-card adm-power">
        <div class="adm-power-left">
          <div class="adm-status-pill" id="adm-status-pill">
            <span class="adm-status-dot"></span>
            <span id="adm-status-label">Memuat…</span>
          </div>
          <h2 id="adm-power-title">Status Situs COY</h2>
          <p id="adm-power-desc" class="adm-muted">Kontrol apakah pengunjung bisa mengakses platform secara normal atau melihat halaman pemeliharaan (HTTP 503).</p>
          <div class="adm-power-meta">
            <span><i data-lucide="clock"></i> Terakhir diubah: <strong id="adm-updated-at">—</strong></span>
          </div>
        </div>
        <div class="adm-power-right">
          <button type="button" id="adm-power-btn" class="adm-power-btn" disabled>
            <i data-lucide="power"></i>
            <span id="adm-power-btn-label">Memuat…</span>
          </button>
        </div>
      </div>

      <!-- Statistik Pengunjung & Grafik Per Jam -->
      <div class="adm-card adm-analytics">
        <div class="adm-card-head adm-analytics-head">
          <div>
            <h3>Statistik Pengunjung</h3>
            <p class="adm-muted">Distribusi perangkat (Mobile vs Desktop) dan jam aktif pengunjung dalam zona waktu <strong id="adm-an-tz">WIB (UTC+7)</strong>.</p>
          </div>
          <div class="adm-range-tabs" role="tablist" aria-label="Rentang waktu statistik">
            <button type="button" class="adm-range-btn is-active" role="tab" aria-selected="true" data-an-range="today">Hari Ini</button>
            <button type="button" class="adm-range-btn" role="tab" aria-selected="false" data-an-range="week">7 Hari</button>
            <button type="button" class="adm-range-btn" role="tab" aria-selected="false" data-an-range="all">Semua</button>
          </div>
        </div>

        <div class="adm-kpi-grid">
          <div class="adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="eye"></i> Kunjungan</span>
            <strong id="adm-kpi-views">0</strong>
            <small id="adm-kpi-views-sub">Hari ini</small>
          </div>
          <div class="adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="users"></i> Pengunjung Unik</span>
            <strong id="adm-kpi-uniques">0</strong>
            <small id="adm-kpi-uniques-sub">Estimasi harian</small>
          </div>
          <div class="adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="smartphone"></i> Mobile</span>
            <strong id="adm-kpi-mobile">0%</strong>
            <small id="adm-kpi-mobile-sub">0 kunjungan</small>
          </div>
          <div class="adm-kpi">
            <span class="adm-kpi-label"><i data-lucide="monitor"></i> Desktop</span>
            <strong id="adm-kpi-desktop">0%</strong>
            <small id="adm-kpi-desktop-sub">0 kunjungan</small>
          </div>
        </div>

        <!-- Proporsi Perangkat -->
        <div class="adm-dev-wrap">
          <div class="adm-dev-bar" aria-label="Proporsi perangkat pengunjung">
            <span id="adm-dev-desktop-bar" class="adm-dev-seg adm-dev-desktop" style="width:0%"></span>
            <span id="adm-dev-mobile-bar" class="adm-dev-seg adm-dev-mobile" style="width:0%"></span>
            <span id="adm-dev-tablet-bar" class="adm-dev-seg adm-dev-tablet" style="width:0%"></span>
          </div>
          <div class="adm-dev-legend">
            <span><i class="adm-dot adm-dev-desktop"></i>Desktop: <strong id="adm-leg-desktop">0</strong></span>
            <span><i class="adm-dot adm-dev-mobile"></i>Mobile: <strong id="adm-leg-mobile">0</strong></span>
            <span><i class="adm-dot adm-dev-tablet"></i>Tablet: <strong id="adm-leg-tablet">0</strong></span>
          </div>
        </div>

        <!-- Grafik Aktivitas Per Jam -->
        <div class="adm-chart-box">
          <div class="adm-chart-top">
            <div>
              <strong>Aktivitas Pengunjung Per Jam (00–23 WIB)</strong>
              <span id="adm-peak-badge" class="adm-peak-badge">Belum ada data</span>
            </div>
            <button type="button" id="adm-clear-analytics" class="adm-btn adm-btn-ghost adm-btn-xs">
              <i data-lucide="rotate-ccw"></i><span>Reset Statistik</span>
            </button>
          </div>
          <div id="adm-hourly-chart" class="adm-hourly-chart" role="img" aria-label="Grafik jumlah kunjungan per jam"></div>
        </div>

        <!-- Halaman Populer -->
        <div class="adm-top-pages">
          <span class="adm-top-label">Halaman Terpopuler:</span>
          <div id="adm-top-pages-list" class="adm-top-list">
            <span class="adm-muted">Belum ada data kunjungan.</span>
          </div>
        </div>
      </div>

      <!-- Grid Utama -->
      <div class="adm-grid">

        <!-- Kolom Kiri -->
        <div class="adm-col">

          <!-- Feature Toggles -->
          <div class="adm-card">
            <div class="adm-card-head">
              <div>
                <h3>Kontrol Fitur</h3>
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
            </div>
          </div>

          <!-- Pengumuman Global -->
          <div class="adm-card">
            <div class="adm-card-head">
              <div>
                <h3>Banner Pengumuman</h3>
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
              <textarea id="adm-ann-msg" class="adm-input adm-textarea" rows="2" maxlength="260" placeholder="Contoh: Maintenance terjadwal malam ini pukul 23.00 WIB."></textarea>
            </div>
            <div id="adm-ann-preview" class="adm-ann-preview" data-type="info" hidden></div>
          </div>

        </div>

        <!-- Kolom Kanan -->
        <div class="adm-col">

          <!-- Pesan Maintenance -->
          <div class="adm-card">
            <div class="adm-card-head">
              <div>
                <h3>Halaman Pemeliharaan</h3>
                <p class="adm-muted">Pesan yang tampil ke pengunjung ketika situs dalam mode OFFLINE.</p>
              </div>
              <i data-lucide="construction" class="adm-head-ico"></i>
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
          </div>

          <!-- Diagnostik Sistem -->
          <div class="adm-card">
            <div class="adm-card-head">
              <div>
                <h3>Diagnostik &amp; Aksi Cepat</h3>
                <p class="adm-muted">Ringkasan kondisi server saat ini.</p>
              </div>
              <button type="button" id="adm-refresh" class="adm-icon-btn" title="Muat ulang status" aria-label="Muat ulang status"><i data-lucide="refresh-cw"></i></button>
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

      <!-- Sticky Save Bar -->
      <div class="adm-savebar">
        <span class="adm-savebar-note"><i data-lucide="info"></i> Pada Wasmer, perubahan tersimpan di instance aktif. Gunakan <code>SITE_MAINTENANCE=1</code> untuk kunci permanen lintas redeploy.</span>
        <button type="button" id="adm-save-btn" class="adm-btn adm-btn-primary">
          <i data-lucide="save"></i><span>Simpan Perubahan</span>
        </button>
      </div>

    </section>
  </main>

  <!-- Modal Konfirmasi Matikan Situs -->
  <div id="adm-confirm" class="adm-modal" hidden>
    <div class="adm-modal-card" role="dialog" aria-modal="true" aria-labelledby="adm-confirm-title">
      <div class="adm-auth-ico adm-ico-danger"><i data-lucide="power-off"></i></div>
      <h3 id="adm-confirm-title">Matikan Situs Sekarang?</h3>
      <p class="adm-muted">Pengunjung publik akan langsung melihat halaman pemeliharaan (HTTP 503). Halaman <code>/admin</code> tetap bisa diakses agar kamu bisa menyalakannya kembali.</p>
      <div class="adm-modal-actions">
        <button type="button" class="adm-btn adm-btn-ghost" data-confirm="cancel">Batal</button>
        <button type="button" class="adm-btn adm-btn-danger" data-confirm="ok">Ya, Matikan Situs</button>
      </div>
    </div>
  </div>

  <!-- Toast -->
  <div id="adm-toast" class="adm-toast" role="status" aria-live="polite" hidden></div>

  <script src="https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js"></script>
  <script src="<?= $asset('assets/js/admin.js') ?>"></script>
</body>
</html>
