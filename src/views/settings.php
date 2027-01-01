<?php
/**
 * Halaman Settings (/settings): profil pengguna (username + foto profil dengan crop) dan
 * tata letak navigasi utama khusus mobile. Semua data disimpan di browser (localStorage) oleh app.js (CoySettings).
 * Variabel: $hiddenUnless.
 */
?>
<section id="view-settings" class="<?= $hiddenUnless('settings') ?> st-page" aria-labelledby="st-title">
  <div class="st-back-row">
    <a href="/course" id="st-back" class="st-back"><i data-lucide="arrow-left" class="w-4 h-4"></i><span>Kembali ke Materi</span></a>
  </div>

  <div class="st-card">
    <header class="st-head">
      <h1 id="st-title" class="st-title">Settings &amp; Profil</h1>
      <p class="st-sub">Atur username profil, fitur Flexing, dan letak navigasi COY sesuai kenyamanan belajar Anda.</p>
    </header>

    <!-- 1. Profil Pengguna -->
    <section class="st-section" aria-labelledby="st-profile-h">
      <h2 id="st-profile-h" class="st-h">Identitas &amp; Profil Pengguna</h2>

      <div class="st-profile-row">
        <span id="st-avatar" class="coy-avatar coy-avatar-lg" data-profile-avatar aria-hidden="true">C</span>
        <div class="st-profile-main">
          <div class="coy-handle st-live-name is-guest" data-profile-name>@coy_guest</div>
          <p class="st-muted">Foto profil &amp; identitas akun</p>
          <div class="st-photo-actions">
            <label class="st-btn st-btn-ghost">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i><span>Pilih Foto</span>
              <input id="st-photo-input" type="file" accept="image/*" class="sr-only">
            </label>
            <button type="button" id="st-photo-reset" class="st-btn st-btn-text">Reset</button>
          </div>
        </div>
      </div>

      <div class="st-field">
        <label for="st-username" class="st-label">Username (@handle)</label>
        <div class="st-input-wrap">
          <span class="st-at" aria-hidden="true">@</span>
          <input id="st-username" type="text" class="st-input" placeholder="coy_guest" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="st-username-hint">
        </div>
        <p id="st-username-hint" class="st-hint">Huruf, angka, titik, atau garis bawah (maks. 24). Kosong = <span class="font-mono">@coy_guest</span>. Foto &amp; username tampil di navigasi dan Study COY Studio.</p>
      </div>
    </section>

    <!-- 2. Flexing & Recent Activity (Desktop & Mobile) -->
    <section class="st-section" aria-labelledby="st-flex-h">
      <div class="st-switch-row">
        <div class="min-w-0">
          <h2 id="st-flex-h" class="st-h st-h-inline">Flexing &amp; Recent Activity <span class="st-beta">Beta</span></h2>
          <p class="st-muted">Tampilkan Study Activity Heatmap, Recent Activity, dan Study COY Studio. Matikan untuk tampilan lebih ringan dan hemat memori (RAM): pelacakan waktu dihentikan dan grid heatmap dikosongkan dari halaman.</p>
        </div>
        <button type="button" id="st-flexing" class="st-switch" role="switch" aria-checked="true" aria-labelledby="st-flex-h"><span class="st-knob"></span></button>
      </div>
    </section>

    <!-- 3. Aplikasi Web / Install PWA (Beta) -->
    <section class="st-section" aria-labelledby="st-pwa-h">
      <div class="st-pwa-row">
        <div class="min-w-0">
          <h2 id="st-pwa-h" class="st-h st-h-inline">Aplikasi COY (PWA) <span class="st-beta">Beta</span></h2>
          <p id="st-pwa-note" class="st-muted">Pasang COY ke layar utama HP atau desktop biar buka materi lebih cepet dan bisa akses halaman offline cadangan.</p>
        </div>
        <div class="st-pwa-act">
          <button type="button" id="st-pwa-install" class="st-btn st-btn-ghost" hidden>
            <i data-lucide="download" class="w-3.5 h-3.5"></i><span>Install Aplikasi</span>
          </button>
          <span id="st-pwa-status" class="st-pwa-pill" hidden>Siap</span>
        </div>
      </div>
    </section>

    <!-- 3. Tata Letak Navigasi Utama (khusus mobile, 3 pilihan) -->
    <section class="st-section st-mobile-only md:hidden" aria-labelledby="st-nav-h">
      <h2 id="st-nav-h" class="st-h">Tata Letak Navigasi Utama (Mobile)</h2>
      <p class="st-muted">Pilih posisi bilah navigasi yang paling nyaman di layar HP Anda.</p>

      <div class="st-nav-grid grid grid-cols-3" role="radiogroup" aria-label="Tata letak navigasi utama">
        <button type="button" class="st-nav-opt" role="radio" aria-checked="true" data-nav-mode="hamburger">
          <span class="st-wire" aria-hidden="true">
            <span class="st-wire-top"><span class="st-wire-logo"></span><span class="st-wire-burger"><i></i><i></i></span></span>
            <span class="st-wire-lines"><i></i><i></i></span>
          </span>
          <span class="st-nav-name">Hamburger</span>
          <span class="st-nav-desc">Pojok atas</span>
        </button>
        <button type="button" class="st-nav-opt" role="radio" aria-checked="false" data-nav-mode="floating">
          <span class="st-wire st-wire-col" aria-hidden="true">
            <span class="st-wire-lines"><i></i><i></i></span>
            <span class="st-wire-dock"><i></i><b></b><i></i><i></i></span>
          </span>
          <span class="st-nav-name">Floating</span>
          <span class="st-nav-desc">Kapsul melayang</span>
        </button>
        <button type="button" class="st-nav-opt" role="radio" aria-checked="false" data-nav-mode="center-orb">
          <span class="st-wire st-wire-col st-wire-flush" aria-hidden="true">
            <span class="st-wire-lines"><i></i><i></i></span>
            <span class="st-wire-orbbar"><i></i><i></i><s></s><i></i><i></i></span>
          </span>
          <span class="st-nav-name">Center Orb</span>
          <span class="st-nav-desc">Home di tengah</span>
        </button>
      </div>

      <div id="st-hide-row" class="st-switch-row st-hide-row" hidden>
        <div class="min-w-0">
          <div class="st-label" id="st-hide-h" style="margin-bottom:2px">Sembunyikan Navigasi saat Scroll</div>
          <p class="st-muted">Bersembunyi otomatis setelah menggulir agak jauh ke bawah dan muncul kembali saat menggulir ke atas.</p>
        </div>
        <button type="button" id="st-hide-scroll" class="st-switch" role="switch" aria-checked="true" aria-labelledby="st-hide-h"><span class="st-knob"></span></button>
      </div>
    </section>

    <div class="st-actions">
      <button type="button" id="st-cancel" class="st-btn st-btn-muted">Batal</button>
      <button type="button" id="st-save" class="st-btn st-btn-solid"><i data-lucide="check" class="w-4 h-4"></i><span>Simpan Perubahan</span></button>
    </div>
  </div>

  <!-- Modal: Sesuaikan Foto Profil (drag-to-crop + zoom) -->
  <div id="crop-modal" class="crop-modal" hidden>
    <div class="crop-card" role="dialog" aria-modal="true" aria-labelledby="crop-title" aria-describedby="crop-desc">
      <div class="crop-head">
        <div>
          <h3 id="crop-title" class="crop-title">Sesuaikan Foto Profil</h3>
          <p id="crop-desc" class="st-muted">Geser foto dan atur zoom untuk memilih bagian yang ditampilkan.</p>
        </div>
        <button type="button" class="crop-x" data-crop="cancel" aria-label="Batal"><i data-lucide="x" class="w-4 h-4"></i></button>
      </div>

      <div id="crop-box" class="crop-box" tabindex="0" aria-label="Area foto. Geser dengan mouse, jari, atau tombol panah.">
        <img id="crop-img" alt="" draggable="false">
        <span class="crop-shade" aria-hidden="true"></span>
        <span class="crop-ring" aria-hidden="true"></span>
        <span class="crop-tip" aria-hidden="true"><i data-lucide="move" class="w-3 h-3"></i>Geser untuk atur posisi</span>
      </div>

      <div class="crop-zoom">
        <label for="crop-zoom" class="crop-zoom-label"><i data-lucide="zoom-in" class="w-3.5 h-3.5"></i>Zoom</label>
        <output id="crop-zoom-val" for="crop-zoom">100%</output>
        <input id="crop-zoom" type="range" min="1" max="3" step="0.05" value="1">
      </div>

      <div class="crop-actions">
        <button type="button" class="st-btn st-btn-muted" data-crop="cancel">Batal</button>
        <button type="button" class="st-btn st-btn-solid" data-crop="apply"><i data-lucide="check" class="w-4 h-4"></i>Terapkan Foto</button>
      </div>
    </div>
  </div>
</section>
