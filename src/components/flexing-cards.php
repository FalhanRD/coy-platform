<?php
/**
 * Kartu Flexing (dipakai di Beranda desktop dan halaman /flexing mobile).
 * Variabel: $flexPart = 'heat' | 'recent'.
 * Isi grid heatmap & daftar aktivitas dirender oleh flexing.js (CoyFlex) — dikosongkan saat fitur Flexing dimatikan.
 */
$flexPart = $flexPart ?? 'heat';
?>
<?php if ($flexPart === 'heat'): ?>
<div class="flx-head">
  <div class="min-w-0">
    <h2 class="flx-title">Study Activity</h2>
    <p class="flx-sub">Sesi belajar aktif membuat kotak semakin hijau</p>
  </div>
  <button type="button" class="flx-share" data-flex="share" aria-label="Buka Study COY Studio untuk membagikan kartu"><i data-lucide="share-2" class="w-3.5 h-3.5"></i><span>Share</span></button>
</div>

<div class="flx-stats">
  <div class="flx-stat"><div class="flx-stat-k">Today</div><div class="flx-stat-v"><span class="flex-today-mins">0</span><small>m</small><span class="flex-today-secs">0s</span></div></div>
  <div class="flx-stat"><div class="flx-stat-k">Streak</div><div class="flx-stat-v"><span class="flex-streak-days">0</span> <small>days</small></div></div>
  <div class="flx-stat"><div class="flx-stat-k">Total (6B)</div><div class="flx-stat-v"><span class="flex-total-mins">0</span><small>m</small></div></div>
</div>

<div class="flx-heat">
  <div class="flx-heat-body">
    <div class="heatmap-day-labels" aria-hidden="true"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>
    <div class="heatmap-scroll-box">
      <div class="heatmap-months" aria-hidden="true"></div>
      <div class="coy-heatmap-grid" role="grid" aria-label="Aktivitas belajar 6 bulan terakhir"></div>
    </div>
  </div>
  <div class="flx-heat-foot">
    <div class="flx-live"><span class="flx-dot" aria-hidden="true"></span><span>Auto-tracking aktif</span></div>
    <div class="flx-legend" aria-hidden="true"><span>Less</span><span class="coy-cell" data-level="0"></span><span class="coy-cell" data-level="1"></span><span class="coy-cell" data-level="2"></span><span class="coy-cell" data-level="3"></span><span class="coy-cell" data-level="4"></span><span>More</span></div>
  </div>
</div>
<?php else: ?>
<div class="flx-head flx-head-line">
  <div class="min-w-0">
    <h2 class="flx-title">Recent Activity</h2>
    <p class="flx-sub">Lanjutkan sesi belajar &amp; latihan CBT terakhirmu</p>
  </div>
  <div class="flx-recent-tools">
    <span class="recent-count-badge">0 sesi</span>
    <button type="button" class="flx-toggle" data-flex="toggle-recent" aria-expanded="true"><span class="recent-expand-label">Collapse</span><i data-lucide="chevron-up" class="w-3.5 h-3.5"></i></button>
  </div>
</div>
<ul class="recent-activity-list" aria-live="polite"></ul>
<?php endif; ?>
