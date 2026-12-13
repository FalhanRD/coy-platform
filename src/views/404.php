<?php
/**
 * Halaman 404 (hanya untuk rute yang benar-benar tidak ada). Status 404 dikirim router (coy_not_found) sebelum view ini
 * dirender; stylesheet 404.css dimuat di <head> oleh layout. Variabel: $requestedPath.
 * Desain: COY-404-NotFound-v2 (animasi dual-layer 3.1s + spring snap saat hover, ikon Lucide home).
 */
?>
<div class="coy-404-wrap">
  <div class="coy-404-grid" aria-hidden="true"></div>

  <div class="coy-404-content">
    <div class="coy-404-emblem" title="Hover to align COY core">
      <svg viewBox="24 44 360 322" width="132" height="118" style="overflow: visible;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="coyFacetShadow" x="-15%" y="-15%" width="135%" height="135%">
            <feDropShadow dx="0" dy="6" stdDeviation="4" flood-color="#0F172A" flood-opacity="0.11"/>
          </filter>
          <filter id="coyGemShadow" x="-20%" y="-20%" width="150%" height="150%">
            <feDropShadow dx="0" dy="5" stdDeviation="3.5" flood-color="#C51E78" flood-opacity="0.24"/>
          </filter>
        </defs>

        <!-- Top Teal Facet (#3BC2A5) -->
        <g class="coy-float-top">
          <g class="coy-snap-top" filter="url(#coyFacetShadow)">
            <polygon points="90,108 180,72 320,128 230,164" fill="#3BC2A5"/>
            <polyline points="90,108 180,72 320,128" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.5" stroke-linejoin="round"/>
          </g>
        </g>

        <!-- Left Spine Facet (#1B8674) -->
        <g class="coy-float-spine">
          <g class="coy-snap-spine" filter="url(#coyFacetShadow)">
            <path fill="#1B8674" fill-rule="evenodd" d="M 60,120 L 145,154 L 145,256 L 60,290 Z M 86,162 L 118,175 L 118,235 L 86,248 Z"/>
            <polyline points="60,290 60,120 145,154" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.4" stroke-linejoin="round"/>
          </g>
        </g>

        <!-- Bottom Deep-Teal Facet (#0F6358) -->
        <g class="coy-float-bot">
          <g class="coy-snap-bot" filter="url(#coyFacetShadow)">
            <polygon points="90,302 230,246 320,282 180,338" fill="#0F6358"/>
            <polyline points="90,302 230,246 320,282" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="1.4" stroke-linejoin="round"/>
          </g>
        </g>

        <!-- Dashed Target Slot -->
        <polygon class="coy-404-slot" points="215,183 270,205 215,227 160,205" fill="rgba(197,30,120,0.05)" stroke="#C51E78" stroke-width="1.75" stroke-dasharray="5 4" stroke-linejoin="round"/>

        <!-- Magenta Diamond (#C51E78) -->
        <g class="coy-float-gem">
          <g class="coy-snap-gem" filter="url(#coyGemShadow)">
            <polygon points="215,183 270,205 215,227 160,205" fill="#C51E78"/>
            <polyline points="160,205 215,183 270,205" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="1.4" stroke-linejoin="round"/>
          </g>
        </g>
      </svg>
    </div>

    <div class="coy-404-badge">
      <span class="coy-404-dot"></span>
      <span>ERROR 404</span>
    </div>

    <h1 class="coy-404-title">Page Not Found.</h1>

    <p class="coy-404-desc">
      Oops, the page or slug <code><?= htmlspecialchars((string) $requestedPath, ENT_QUOTES, 'UTF-8') ?></code> isn't available on COY. The link might be broken or expired—please check the address and try again!
    </p>

    <div class="coy-404-actions">
      <a href="/home" class="coy-404-btn-primary" data-loader-label="memuat beranda...">
        <i data-lucide="home" style="width:16px;height:16px;"></i>
        <span>Back to Home</span>
      </a>
    </div>
  </div>
</div>
