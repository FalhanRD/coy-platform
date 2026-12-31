<?php /** Beranda: workspace melebar penuh. Desktop: Generator CBT (kiri) + Study Activity (kanan), Recent Activity membentang di bawah. Mobile: hanya Generator. */ ?>
<section id="upload-screen" class="<?= $hiddenUnless('home') ?> home-page">
  <div id="home-grid" class="home-grid">

  <script>
console.log(`·········································································
:  ____ _____   __                                                      :
: / ___/ _ \\ \\ / /                                                      :
:| |  | | | \\ V /                                                       :
:| |__| |_| || |                                                        :
: \\____\\___/ |_|                    __  __   __                         :
: / ___| | ___  _ __   ___    ___  / _| \\ \\ / /_ _ _ __ ___ _   _ _   _ :
:| |   | |/ _ \\| '_ \\ / _ \\  / _ \\| |_   \\ V / _\` | '__/ __| | | | | | |:
:| |___| | (_) | | | |  __/ | (_) |  _|   | | (_| | |  \\__ \\ |_| | |_| |:
: \\____|_|\\___/|_| |_|\\___|  \\___/|_|     |_|\\__,_|_|  |___/\\__,_|\\__, |:
:                                                                 |___/ :
·········································································`);
  </script>

    <!-- Generator Kuis CBT COY -->
    <div id="home-gen" class="home-card home-gen">
    <header class="text-center mb-8">
      <h2 class="rise text-2xl md:text-3xl font-bold text-[#24292e] mb-2 tracking-tight" style="--d:0">Generator Kuis CBT COY</h2>
      <p class="rise text-[#586069] text-sm md:text-base" style="--d:1">Lempar file soal <strong>.json</strong> ke ring basket untuk memulai ujian, atau pakai soal demo.</p>
    </header>

    <div class="grid md:grid-cols-2 gap-8 md:gap-12 items-center">
      <div class="text-center">
        <div id="court" tabindex="0" role="button" aria-label="Pilih atau seret file soal .json ke ring basket"
                 class="rise relative mx-auto w-[320px] h-[250px] cursor-pointer select-none" style="--d:2">
              <svg class="absolute inset-0" viewBox="0 0 320 250" aria-hidden="true">
                <ellipse cx="160" cy="238" rx="115" ry="7" fill="#d9efe5"/>
                <rect x="100" y="8" width="120" height="78" rx="5" fill="#fff" stroke="#cbd5d1" stroke-width="3"/>
                <rect x="135" y="38" width="50" height="38" fill="none" stroke="#f97316" stroke-width="2.5"/>
                <rect x="150" y="86" width="20" height="14" fill="#9aa0a6"/>
                <path d="M112 104A48 10 0 0 1 208 104" fill="none" stroke="#c2410c" stroke-width="5" stroke-linecap="round"/>
              </svg>
              <div id="fileIco">
                <div class="bob w-11 h-[52px] bg-white border-2 border-[#00be82] rounded-md shadow flex flex-col items-center justify-center text-[#00be82]">
                  <i data-lucide="file-json" class="w-5 h-5"></i><span class="text-[9px] font-bold">.json</span>
                </div>
              </div>
              <svg class="absolute inset-0 pointer-events-none" viewBox="0 0 320 250" aria-hidden="true">
                <g id="net" stroke="#e5e7eb" stroke-width="1.6" fill="none" stroke-linecap="round"></g>
                <path d="M112 104A48 10 0 0 0 208 104" fill="none" stroke="#f97316" stroke-width="5" stroke-linecap="round"/>
              </svg>
            </div>
        <input type="file" id="file-input" accept=".json,application/json" class="hidden">
        <p id="file-name" class="rise text-xs text-[#586069] mt-1" style="--d:3">Klik atau seret file .json ke area ring</p>
        <button type="button" id="btn-upload" class="rise btn btn-solid mt-3 px-4 py-2 text-[13px]" style="--d:3"><i data-lucide="upload" class="w-4 h-4"></i>Upload File .json</button>
        <p id="upload-error" class="text-sm text-red-700 mt-2 hidden"></p>
      </div>

      <div class="grid gap-4 text-left">
        <div class="rise" style="--d:4">
          <span class="flex items-center gap-1 mb-2 text-xs font-semibold text-[#586069]"><i data-lucide="timer" class="w-3.5 h-3.5"></i>Durasi ujian</span>
          <div id="dur-pills" role="radiogroup" aria-label="Durasi ujian" class="flex flex-wrap gap-2">
            <button type="button" class="pill" role="radio" aria-checked="false" data-min="10">10 Menit</button>
            <button type="button" class="pill" role="radio" aria-checked="false" data-min="15">15 Menit</button>
            <button type="button" class="pill on" role="radio" aria-checked="true" data-min="30">30 Menit</button>
            <button type="button" class="pill" role="radio" aria-checked="false" data-min="custom">Custom</button>
          </div>
          <div id="dur-custom" class="hidden mt-3">
            <label class="block text-xs font-semibold text-[#586069]">Durasi custom (menit)
              <input id="dur" type="number" min="1" max="600" value="45" class="mt-1 w-full border border-[#c9ced3] rounded px-3 py-2 text-sm font-normal text-[#333]">
            </label>
          </div>
        </div>

        <button id="btn-demo" class="rise btn btn-solid w-full justify-center px-4 py-2.5 text-[13px]" style="--d:5"><i data-lucide="play" class="w-3.5 h-3.5"></i>Gunakan Soal Demo (Multi-Language)</button>

        <?php if (!isset($featAdvanced) || $featAdvanced): ?>
        <details class="rise adv" style="--d:6">
          <summary>⚙️ Pengaturan Lanjutan</summary>
          <div class="grid gap-3 mt-3">
            <label class="text-xs font-semibold text-[#586069]">URL Backend Compiler
              <input id="api-url" type="text" value="/api" placeholder="/api" autocomplete="off" class="mt-1 w-full border border-[#c9ced3] rounded px-2.5 py-1.5 text-sm font-normal text-[#333]">
              <span class="block mt-1 text-[11px] font-normal text-[#6a737d]">Default: <code>/api</code> (satu server dengan halaman ini). Ubah hanya jika backend di-host terpisah.</span>
            </label>
            <label class="text-xs font-semibold text-[#586069]">Token (opsional, jika server memakai COY_TOKEN)
              <input id="api-token" type="password" autocomplete="off" class="mt-1 w-full border border-[#c9ced3] rounded px-2.5 py-1.5 text-sm font-normal text-[#333]">
            </label>
            <p id="be-status" class="text-xs text-[#586069]"></p>
          </div>
        </details>
        <?php endif; ?>

        <div class="rise text-xs" style="--d:7">
          <a href="/api/content?path=demo-questions.json" download="template-soal-coy.json" class="text-[#00be82] hover:underline inline-flex items-center gap-1"><i data-lucide="download" class="w-3.5 h-3.5"></i>Unduh template soal .json</a>
        </div>
      </div>
    </div>
      </div>

    <!-- Study Activity Heatmap (desktop saja; mobile memakai halaman /flexing) -->
    <aside id="home-heat" class="home-card home-heat flexing-only" aria-label="Study Activity">
<?php $flexPart = 'heat'; include COY_ROOT . '/src/components/flexing-cards.php'; ?>
    </aside>

    <!-- Recent Activity: membentang penuh kiri-kanan -->
    <div id="home-recent" class="home-card home-recent flexing-only">
<?php $flexPart = 'recent'; include COY_ROOT . '/src/components/flexing-cards.php'; ?>
    </div>

  </div>
</section>

<?php /** Halaman khusus Flexing & Study Activity (mobile < 768px) */ ?>
<section id="view-flexing" class="<?= $hiddenUnless('flexing') ?> flexing-only home-page flexing-page" aria-labelledby="flx-page-title">
  <div class="flx-page-inner">
    <div class="flx-page-head">
      <div class="min-w-0">
        <h1 id="flx-page-title" class="flx-page-title">Flexing &amp; Study Activity</h1>
        <p class="flx-sub">Pantau konsistensi belajarmu &amp; bagikan Flex Card</p>
      </div>
    </div>
    <div class="home-card home-heat">
<?php $flexPart = 'heat'; include COY_ROOT . '/src/components/flexing-cards.php'; ?>
    </div>
    <div class="home-card home-recent">
<?php $flexPart = 'recent'; include COY_ROOT . '/src/components/flexing-cards.php'; ?>
    </div>
  </div>
</section>

<!-- Tooltip kotak heatmap (hover & tap) -->
<div id="coyHeatmapTooltip" class="coy-tip" role="tooltip" aria-hidden="true"><b class="coy-tip-date"></b><span class="coy-tip-val"></span></div>

<?php include COY_ROOT . '/src/components/study-studio.php'; ?>
