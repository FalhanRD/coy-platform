<?php
/**
 * Modal "Study COY Studio" (Flex Card Generator): Live Canvas 1080px (kiri) + panel kontrol (kanan).
 * Seluruh isi dirender lokal oleh flexing.js (CoyFlex) ke <canvas>; tidak ada upload ke server.
 * Urutan panel kontrol: Profil → Stats → Quote → Foto Latar → Card Theme (accordion) → Aspect Ratio
 *                      → Color Mood & Font Color → Quick Presets (accordion) → tombol aksi.
 */
?>
<div id="studio-modal" class="studio-modal" hidden>
    <input id="bg-photo-input" type="file" accept="iamge/" class="studio-file" tabindex="-1" aria-hidden="true">
  <div class="studio-card" role="dialog" aria-modal="true" aria-labelledby="studio-title">

    <div class="studio-head">
      <div class="flex items-center gap-2.5 min-w-0">
        <h3 id="studio-title" class="text-sm sm:text-base font-extrabold text-slate-900">Study COY Studio</h3>
        <span class="studio-badge">Flex Card</span>
      </div>
      <button type="button" class="studio-x" data-studio="close" aria-label="Tutup Studio"><i data-lucide="x" class="w-4 h-4"></i></button>
    </div>

    <div class="studio-body">
      <!-- Kiri: Live Canvas -->
      <div class="studio-stage">
        <div class="w-full flex items-center justify-between text-[11px] gap-2 mb-3">
          <span id="studio-dim" class="studio-chip">9:16 Story • 1080×1920</span>
          <span class="studio-chip text-emerald-700"><span class="flx-dot" aria-hidden="true"></span>Live Canvas</span>
        </div>
        <div class="studio-canvas-wrap"><canvas id="studio-canvas" width="1080" height="1920" aria-label="Pratinjau Flex Card"></canvas></div>
        <p class="text-[11px] text-slate-400 text-center mt-3">Dirender lokal di resolusi 1080px • Tanpa upload ke server</p>
      </div>

      <!-- Kanan: Panel kontrol -->
      <div class="studio-panel">

        <!-- 1. Profil tersinkron dari /settings -->
        <div class="studio-profile">
          <div class="flex items-center gap-3 min-w-0">
            <span class="coy-avatar coy-avatar-md" data-profile-avatar data-avatar-initials="CO" aria-hidden="true">CO</span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-sm font-bold text-slate-900 truncate" data-profile-name>@coy_guest</span>
                <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">Auto-fetched</span>
              </div>
              <p class="text-xs text-slate-500 truncate">Synced from /settings</p>
            </div>
          </div>
          <span id="studio-count" class="studio-chip shrink-0">Stats (5/7)</span>
        </div>

        <!-- 2. Stats -->
        <div>
          <div class="flex items-center justify-between mb-2.5 gap-2">
            <span class="studio-label">Stats to Display on Card</span>
            <span id="studio-range" class="text-[11px] font-medium text-slate-400 text-right"></span>
          </div>
          <div id="studio-stats" class="flex flex-wrap gap-2"></div>
        </div>

        <!-- 3. Study Quote: kontrol tampil sesuai tab aktif -->
        <div id="studio-quote-panel" class="studio-quote">
          <div class="flex items-center justify-between gap-2 mb-3">
            <span class="studio-label">Study Quote (Italic)</span>
            <div class="studio-seg" role="radiogroup" aria-label="Sumber kutipan">
              <button type="button" role="radio" aria-checked="true" data-quote-mode="preset">Auto Pool</button>
              <button type="button" role="radio" aria-checked="false" data-quote-mode="custom">Custom</button>
            </div>
          </div>
          <div id="quote-preset-row" class="studio-quote-row">
            <p id="quote-preview" class="flex-1 text-xs italic text-slate-600 min-w-0"></p>
            <button type="button" class="studio-mini" data-studio="next-quote"><i data-lucide="shuffle" class="w-3.5 h-3.5"></i><span>Next</span></button>
          </div>
          <div id="quote-custom-row" class="studio-quote-custom" hidden>
            <input id="quote-text" type="text" maxlength="110" placeholder="Tulis kutipan belajar singkat..." class="studio-input" autocomplete="off">
            <label class="studio-cite">
              <span aria-hidden="true">(</span>
              <input id="quote-cite" type="text" maxlength="32" placeholder="Nama, 2026" autocomplete="off" aria-label="Sitasi kutipan">
              <span aria-hidden="true">)</span>
            </label>
          </div>
        </div>

        <!-- 4. Custom Photo Background (ala Strava) -->
        <div class="studio-photo">
          <div class="flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-bold text-slate-800 truncate">Custom Photo Background</p>
              <p class="text-[11px] text-slate-500 truncate">Upload foto meja belajar / catatan ala Strava</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <label class="studio-mini cursor-pointer">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i><span>Upload Foto</span>
                <input id="bg-photo-input" type="file" accept="image/*" class="sr-only">
              </label>
              <button type="button" id="bg-photo-remove" class="studio-mini studio-mini-danger" data-studio="remove-bg" title="Hapus foto" aria-label="Hapus foto latar" hidden><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </div>
          </div>
          <div id="bg-photo-controls" class="studio-photo-controls" hidden>
            <label class="studio-range">
              <span class="studio-range-top"><span>Dim Overlay</span><b id="bg-dim-label">45%</b></span>
              <input id="bg-dim" type="range" min="10" max="85" value="45">
            </label>
            <label class="studio-range">
              <span class="studio-range-top"><span>Background Blur</span><b id="bg-blur-label">4px</b></span>
              <input id="bg-blur" type="range" min="0" max="16" value="4">
            </label>
          </div>
        </div>

        <!-- 5. Card Theme (accordion: terbuka di desktop, terlipat otomatis di mobile) -->
        <div class="studio-acc" id="acc-theme" data-acc="theme">
          <div class="studio-acc-head">
            <div class="flex items-center gap-2 min-w-0"><span class="studio-label">Card Theme</span><span id="studio-theme-badge" class="studio-pill">Glassmorph</span></div>
            <button type="button" class="studio-acc-btn" data-acc-toggle="theme" aria-expanded="true" aria-controls="acc-theme-body"><span class="acc-label">Sembunyikan</span><i data-lucide="chevron-up" class="w-3.5 h-3.5"></i></button>
          </div>
          <div id="acc-theme-body" class="accordion-content"><div class="accordion-inner">
            <div id="studio-themes" class="studio-theme-grid" role="radiogroup" aria-label="Tema kartu">
              <button type="button" role="radio" aria-checked="false" data-theme="light" class="studio-theme-btn"><b>Light</b><small>Clean COY white</small></button>
              <button type="button" role="radio" aria-checked="false" data-theme="dark" class="studio-theme-btn"><b>Dark</b><small>Sleek dark mode</small></button>
              <button type="button" role="radio" aria-checked="true" data-theme="glassmorph" class="studio-theme-btn"><b>Glassmorph</b><small>Frosted mint glass</small></button>
              <button type="button" role="radio" aria-checked="false" data-theme="blur" class="studio-theme-btn"><b>Blur</b><small>Soft ambient glow</small></button>
            </div>
          </div></div>
        </div>

        <!-- 6. Aspect Ratio -->
        <div>
          <span class="studio-label block mb-2">Aspect Ratio</span>
          <div id="studio-ratios" class="studio-ratios" role="radiogroup" aria-label="Rasio kartu">
            <button type="button" role="radio" aria-checked="false" data-ratio="1:1">1:1 Square</button>
            <button type="button" role="radio" aria-checked="false" data-ratio="4:5">4:5 Portrait</button>
            <button type="button" role="radio" aria-checked="true" data-ratio="9:16">9:16 IG Story</button>
          </div>
        </div>

        <!-- 7. Color Mood & Font Color (tetap vertikal di mobile) -->
        <div class="grid gap-3.5">
          <div>
            <div class="flex items-center justify-between mb-2"><span class="studio-label">Color Mood</span><span id="studio-mood-label" class="text-xs font-bold text-emerald-600">COY Mint</span></div>
            <div id="studio-moods" class="flex items-center gap-2.5 flex-wrap"></div>
          </div>
          <div>
            <div class="flex items-center justify-between mb-2"><span class="studio-label">Font Color</span><span id="studio-font-label" class="text-xs font-semibold text-slate-500">Auto</span></div>
            <div id="studio-fonts" class="flex items-center gap-2.5 flex-wrap"></div>
          </div>
        </div>

        <!-- 8. Quick Presets (accordion; di bawah, tepat di atas tombol aksi) -->
        <div class="studio-acc" id="acc-presets" data-acc="presets">
          <div class="studio-acc-head">
            <div class="flex items-center gap-2 min-w-0"><i data-lucide="sparkles" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i><span class="studio-label">Quick Presets</span><span id="studio-preset-badge" class="studio-pill studio-pill-green">Fresh Mint</span></div>
            <button type="button" class="studio-acc-btn" data-acc-toggle="presets" aria-expanded="true" aria-controls="acc-presets-body"><span class="acc-label">Sembunyikan</span><i data-lucide="chevron-up" class="w-3.5 h-3.5"></i></button>
          </div>
          <div id="acc-presets-body" class="accordion-content"><div class="accordion-inner">
            <div id="studio-presets" class="studio-preset-grid"></div>
          </div></div>
        </div>

        <!-- 9. Aksi -->
        <div class="studio-export-wrap">
          <div class="studio-export">
            <button type="button" class="studio-btn" data-studio="copy"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>Copy PNG</span></button>
            <button type="button" class="studio-btn studio-btn-green" data-studio="save"><i data-lucide="download" class="w-3.5 h-3.5"></i><span>Save PNG</span></button>
            <button type="button" class="studio-btn studio-btn-dark" data-studio="share"><i data-lucide="send" class="w-3.5 h-3.5"></i><span>Post Story</span></button>
          </div>
          <p class="studio-export-note">Siap dibagikan langsung ke <b>Instagram Story</b>, <b>WhatsApp</b>, &amp; <b>X</b></p>
        </div>
      </div>
    </div>
  </div>
</div>
