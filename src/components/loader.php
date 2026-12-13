<?php /** COY Page-Load #03: Isometric Blueprint Wireframe Fill. Aktif sejak render pertama (is-active); ditutup oleh public/assets/js/loader.js. */ ?>
<div id="coy-pageloader" class="is-active" role="status" aria-live="polite" aria-label="memuat coy">
  <div class="coy-ring-shell">
    <svg class="coy-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(59, 194, 165, 0.16)" stroke-width="2.5" />
      <circle class="coy-arc-dash" cx="50" cy="50" r="46" fill="none" stroke="#3BC2A5" stroke-width="2.5" stroke-linecap="round" />
    </svg>
    <svg viewBox="24 44 360 322" width="41" height="41" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g fill="none" stroke-width="4" stroke-linejoin="round">
        <polygon class="coy-wire" points="90,108 180,72 320,128 230,164" stroke="#3BC2A5"/>
        <path class="coy-wire" d="M 60,120 L 145,154 L 145,256 L 60,290 Z M 86,162 L 118,175 L 118,235 L 86,248 Z" stroke="#1B8674"/>
        <polygon class="coy-wire" points="90,302 230,246 320,282 180,338" stroke="#0F6358"/>
        <polygon class="coy-wire" points="215,183 270,205 215,227 160,205" stroke="#C51E78"/>
      </g>
      <g class="coy-solid">
        <polygon points="90,108 180,72 320,128 230,164" fill="#3BC2A5"/>
        <path fill="#1B8674" fill-rule="evenodd" d="M 60,120 L 145,154 L 145,256 L 60,290 Z M 86,162 L 118,175 L 118,235 L 86,248 Z"/>
        <polygon points="90,302 230,246 320,282 180,338" fill="#0F6358"/>
        <polygon points="215,183 270,205 215,227 160,205" fill="#C51E78"/>
      </g>
    </svg>
  </div>
  <span id="coy-loader-label" class="coy-status-pill">memuat halaman...</span>
</div>
