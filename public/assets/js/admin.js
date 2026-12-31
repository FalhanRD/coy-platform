(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const body = document.body;
  const icons = () => window.lucide && lucide.createIcons();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeHttpUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

  const TAB_META = {
    overview:     { title: 'Welcome, Admin', sub: 'Ringkasan performa situs & kontrol platform COY.' },
    analytics:    { title: 'Analytics', sub: 'Breakdown perangkat pengunjung, grafik per jam, dan halaman populer.' },
    features:     { title: 'Kontrol Fitur', sub: 'Aktifkan atau matikan modul COY secara terpisah.' },
    maintenance:  { title: 'Maintenance Mode', sub: 'Atur halaman pemeliharaan (HTTP 503) & saklar situs.' },
    announcement: { title: 'Pengumuman', sub: 'Tampilkan banner informasi global di bagian atas situs.' },
    diagnostics:  { title: 'Diagnostik Server', sub: 'Status runtime PHP, compiler, dan penyimpanan analitik.' },
  };

  const PAGE_META = {
    home:        { name: 'Beranda', route: '/home', icon: 'home' },
    course:      { name: 'Mode Materi', route: '/course', icon: 'book-open' },
    'mode-kuis': { name: 'Mode Kuis', route: '/mode-kuis', icon: 'clipboard-check' },
    quiz:        { name: 'Ujian CBT', route: '/quiz', icon: 'file-code-2' },
    flexing:     { name: 'Flexing', route: '/flexing', icon: 'flame' },
    settings:    { name: 'Settings', route: '/settings', icon: 'settings' },
  };

  const RANGE_LABEL = { today: 'Hari Ini', week: '7 Hari', all: 'Semua' };

  let state = {
    config: null,
    effectiveOnline: true,
    envMaintenance: false,
    visitorStats: null,
    analyticsRange: 'today',
    activeTab: 'overview',
  };
  let toastTimer = null;

  function toast(message, kind = 'info') {
    const el = $('adm-toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'adm-toast' + (kind === 'error' ? ' is-error' : kind === 'success' ? ' is-success' : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3400);
  }

  async function api(action, options = {}) {
    const res = await fetch('/api/admin?action=' + encodeURIComponent(action), {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({ status: 'error', message: 'Respons server tidak valid.' }));
    if (res.status === 401 && action !== 'login') {
      showLogin();
      throw new Error(data.message || 'Sesi berakhir. Silakan login ulang.');
    }
    if (!res.ok || data.status === 'error') {
      throw new Error(data.message || 'Permintaan gagal.');
    }
    return data;
  }

  function showLogin() {
    $('adm-login-view').hidden = false;
    $('adm-dashboard').hidden = true;
  }

  function showDashboard() {
    $('adm-login-view').hidden = true;
    $('adm-dashboard').hidden = false;
  }

  function switchTab(tab) {
    if (!TAB_META[tab]) tab = 'overview';
    state.activeTab = tab;
    $('adm-page-title').textContent = TAB_META[tab].title;
    $('adm-page-sub').textContent = TAB_META[tab].sub;
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tab;
    });
    if (tab === 'diagnostics') loadWasmer();
    closeSidebar();
    icons();
  }

  function openSidebar() {
    $('adm-sidebar')?.classList.add('is-open');
    if ($('adm-sidebar-backdrop')) $('adm-sidebar-backdrop').hidden = false;
  }
  function closeSidebar() {
    $('adm-sidebar')?.classList.remove('is-open');
    if ($('adm-sidebar-backdrop')) $('adm-sidebar-backdrop').hidden = true;
  }

  function fmtDate(iso) {
    if (!iso) return 'Belum diubah';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  }

  function fmtBytes(bytes) {
    if (!bytes) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return (bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
  }

  function renderAnnouncementPreview() {
    const enabled = $('adm-ann-enabled').getAttribute('aria-checked') === 'true';
    const type = $('adm-ann-type').value;
    const msg = $('adm-ann-msg').value.trim();
    const pv = $('adm-ann-preview');
    pv.dataset.type = type;
    if (enabled && msg) {
      pv.textContent = msg;
      pv.hidden = false;
    } else {
      pv.hidden = true;
    }
  }

  function syncQuickModuleCards() {
    document.querySelectorAll('[data-quick-feature]').forEach(card => {
      const key = card.dataset.quickFeature;
      const sw = document.querySelector(`[data-feature="${key}"]`);
      const on = sw ? sw.getAttribute('aria-checked') === 'true' : true;
      card.classList.toggle('is-off', !on);
      const badge = card.querySelector('.adm-mod-state');
      if (badge) badge.textContent = on ? 'ON' : 'OFF';
    });
  }

  function applyConfig(cfg, effectiveOnline, envMaintenance) {
    state.config = cfg;
    state.effectiveOnline = effectiveOnline;
    state.envMaintenance = envMaintenance;

    $('adm-env-alert').hidden = !envMaintenance;

    const statusChip = $('adm-status-pill');
    statusChip.classList.toggle('is-offline', !effectiveOnline);
    $('adm-status-label').textContent = effectiveOnline ? 'ONLINE' : (envMaintenance ? 'OFFLINE (ENV)' : 'OFFLINE');

    const powerCard = $('adm-power-card');
    powerCard.classList.toggle('is-offline', !effectiveOnline);
    $('adm-spot-eyebrow').textContent = effectiveOnline ? 'Server Live' : 'Maintenance Aktif';
    $('adm-power-title').textContent = effectiveOnline ? 'Situs Sedang Aktif' : 'Situs Dalam Pemeliharaan';
    $('adm-power-desc').textContent = effectiveOnline
      ? 'Pengunjung dapat mengakses platform sesuai modul yang diaktifkan.'
      : 'Pengunjung menerima halaman pemeliharaan (HTTP 503).';

    const powerBtn = $('adm-power-btn');
    powerBtn.disabled = false;
    powerBtn.classList.toggle('is-on', !!cfg.site_enabled);
    powerBtn.classList.toggle('is-off', !cfg.site_enabled);
    $('adm-power-btn-label').textContent = cfg.site_enabled ? 'Matikan Situs' : 'Nyalakan Situs';
    $('adm-power-btn-alt-label').textContent = cfg.site_enabled ? 'Matikan Situs' : 'Nyalakan Situs';
    $('adm-updated-at').textContent = fmtDate(cfg.updated_at);

    document.querySelectorAll('[data-feature]').forEach(btn => {
      const key = btn.dataset.feature;
      btn.setAttribute('aria-checked', cfg.features && cfg.features[key] ? 'true' : 'false');
    });
    syncQuickModuleCards();

    $('adm-m-title').value = cfg.maintenance_title || '';
    $('adm-m-msg').value = cfg.maintenance_message || '';
    $('adm-m-eta').value = cfg.maintenance_eta || '';

    const ann = cfg.announcement || {};
    $('adm-ann-enabled').setAttribute('aria-checked', ann.enabled ? 'true' : 'false');
    $('adm-ann-type').value = ann.type || 'info';
    $('adm-ann-msg').value = ann.message || '';
    renderAnnouncementPreview();
    icons();
  }

  function buildSmoothPath(pts) {
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }

  function renderAreaChart(hourly, hourlyDev, peak) {
    const host = $('adm-area-chart');
    if (!host) return;
    const W = 820;
    const H = 220;
    const padL = 34;
    const padR = 16;
    const padT = 32;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const baseY = padT + chartH;

    const dArr = (hourlyDev && hourlyDev.desktop) || new Array(24).fill(0);
    const mArr = (hourlyDev && hourlyDev.mobile) || new Array(24).fill(0);
    const tArr = (hourlyDev && hourlyDev.tablet) || new Array(24).fill(0);
    const maxVal = Math.max(4, ...dArr, ...mArr, ...tArr, ...hourly);

    const toPts = arr => arr.map((v, i) => ({
      x: padL + (i / 23) * chartW,
      y: padT + chartH - (v / maxVal) * chartH,
      v,
      h: i,
    }));

    const series = [
      { key: 'desktop', color: '#38bdf8', grad: 'admGradDesk', pts: toPts(dArr), opacity: 0.24 },
      { key: 'mobile',  color: '#34d399', grad: 'admGradMob',  pts: toPts(mArr), opacity: 0.26 },
      { key: 'tablet',  color: '#fbbf24', grad: 'admGradTab',  pts: toPts(tArr), opacity: 0.22 },
    ];

    const gridSteps = [0, 0.5, 1];
    const gridLines = gridSteps.map(s => {
      const y = (padT + chartH * (1 - s)).toFixed(1);
      const val = Math.round(maxVal * s);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4"/>
              <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" fill="#8e8599" font-size="10.5">${val}</text>`;
    }).join('');

    const seriesMarkup = series.map(s => {
      const lineD = buildSmoothPath(s.pts);
      const areaD = `${lineD} L ${s.pts[23].x.toFixed(1)} ${baseY} L ${s.pts[0].x.toFixed(1)} ${baseY} Z`;
      const dots = s.pts.filter(p => p.v > 0).map(p =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="${s.color}" stroke="#14111a" stroke-width="1.5"/>`
      ).join('');
      return `
        <path d="${areaD}" fill="url(#${s.grad})"/>
        <path d="${lineD}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round"/>
        ${dots}`;
    }).join('');

    const xLabels = [0, 3, 6, 9, 12, 15, 18, 21, 23].map(h => {
      const x = (padL + (h / 23) * chartW).toFixed(1);
      const isPk = peak.hour === h && peak.count > 0;
      return `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${isPk ? '#e9d5e8' : '#8e8599'}" font-size="10.5" font-weight="${isPk ? '700' : '500'}">${String(h).padStart(2, '0')}:00</text>`;
    }).join('');

    let peakMarkup = '';
    if (peak.hour >= 0 && peak.count > 0) {
      const px = padL + (peak.hour / 23) * chartW;
      peakMarkup = `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${baseY}" stroke="rgba(233,213,232,0.3)" stroke-dasharray="3 3"/>`;
    }

    const stepW = chartW / 23;
    const hitSlices = hourly.map((_, h) => {
      const cx = padL + h * stepW;
      return `<rect data-hour="${h}" x="${(cx - stepW / 2).toFixed(1)}" y="${padT}" width="${stepW.toFixed(1)}" height="${chartH}" fill="transparent" style="cursor:crosshair"/>`;
    }).join('');

    host.innerHTML = `
      <div id="adm-chart-tip" class="adm-chart-tip" hidden></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="3 kurva kunjungan per jam berdasarkan perangkat">
        <defs>
          <linearGradient id="admGradDesk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="admGradMob" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#34d399" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#34d399" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="admGradTab" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#fbbf24" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${peakMarkup}
        ${seriesMarkup}
        ${xLabels}
        ${hitSlices}
      </svg>`;

    const tip = $('adm-chart-tip');
    host.querySelectorAll('[data-hour]').forEach(rect => {
      rect.addEventListener('mouseenter', () => {
        const h = Number(rect.dataset.hour);
        const hh = String(h).padStart(2, '0');
        tip.innerHTML = `<b>${hh}:00</b>
          <span><i class="adm-dot adm-c-desk"></i>${dArr[h]}</span>
          <span><i class="adm-dot adm-c-mob"></i>${mArr[h]}</span>
          <span><i class="adm-dot adm-c-tab"></i>${tArr[h]}</span>`;
        tip.hidden = false;
      });
    });
    host.addEventListener('mouseleave', () => { if (tip) tip.hidden = true; });
  }

  function renderAnalytics() {
    const s = state.visitorStats;
    if (!s) return;
    const range = state.analyticsRange;
    const views = range === 'today' ? s.today_views : (range === 'week' ? s.views_7d : s.total_views);
    const uniques = range === 'today' ? s.today_uniques : (range === 'week' ? s.uniques_7d : s.total_uniques);
    const dev = (s.devices && s.devices[range]) || { desktop: 0, mobile: 0, tablet: 0 };
    const totalDev = (dev.desktop || 0) + (dev.mobile || 0) + (dev.tablet || 0);
    const pct = n => totalDev > 0 ? Math.round((n / totalDev) * 100) : 0;

    // Overview bento
    $('adm-ov-range-pill').textContent = RANGE_LABEL[range] || 'Hari Ini';
    $('adm-ov-views').textContent = Number(views || 0).toLocaleString('id-ID');
    $('adm-ov-uniques').textContent = Number(uniques || 0).toLocaleString('id-ID');
    const st = s.storage || null;
    $('adm-ov-storage-tag').textContent = st && st.mode === 'upstash' ? 'Upstash Redis' : 'Lokal';
    $('adm-dev-ratio-pill').textContent = `${pct(dev.mobile)}% Mobile`;
    $('adm-ov-desk-pct').textContent = `${pct(dev.desktop)}%`;
    $('adm-ov-mob-pct').textContent = `${pct(dev.mobile)}%`;
    $('adm-ov-tab-pct').textContent = `${pct(dev.tablet)}%`;

    // Analytics tab KPIs
    $('adm-an-tz').textContent = s.timezone || 'WIB (UTC+7)';
    $('adm-kpi-views').textContent = Number(views || 0).toLocaleString('id-ID');
    $('adm-kpi-views-sub').textContent = RANGE_LABEL[range] || 'Hari Ini';
    $('adm-kpi-uniques').textContent = Number(uniques || 0).toLocaleString('id-ID');
    $('adm-kpi-uniques-sub').textContent = range === 'today' ? 'Perangkat unik hari ini' : 'Akumulasi harian unik';
    $('adm-kpi-mobile').textContent = pct(dev.mobile) + '%';
    $('adm-kpi-mobile-sub').textContent = `${dev.mobile} kunjungan`;
    $('adm-kpi-desktop').textContent = pct(dev.desktop) + '%';
    $('adm-kpi-desktop-sub').textContent = `${dev.desktop} kunjungan`;

    const dPct = totalDev > 0 ? (dev.desktop / totalDev) * 100 : 0;
    const mPct = totalDev > 0 ? (dev.mobile / totalDev) * 100 : 0;
    const tPct = totalDev > 0 ? (dev.tablet / totalDev) * 100 : 0;
    $('adm-dev-desktop-bar').style.width = dPct.toFixed(1) + '%';
    $('adm-dev-mobile-bar').style.width = mPct.toFixed(1) + '%';
    $('adm-dev-tablet-bar').style.width = tPct.toFixed(1) + '%';
    $('adm-leg-desktop').textContent = `${dev.desktop} (${Math.round(dPct)}%)`;
    $('adm-leg-mobile').textContent = `${dev.mobile} (${Math.round(mPct)}%)`;
    $('adm-leg-tablet').textContent = `${dev.tablet} (${Math.round(tPct)}%)`;

    const hourly = (s.hourly && s.hourly[range]) || new Array(24).fill(0);
    const hourlyDev = (s.hourly_devices && s.hourly_devices[range]) || {
      desktop: new Array(24).fill(0),
      mobile: new Array(24).fill(0),
      tablet: new Array(24).fill(0),
    };
    const peak = (s.peak && s.peak[range]) || { hour: -1, count: 0 };
    const maxVal = Math.max(1, ...hourly);
    const peakEl = $('adm-peak-badge');
    if (peak.hour >= 0 && peak.count > 0) {
      const hStart = String(peak.hour).padStart(2, '0') + ':00';
      const hEnd = String((peak.hour + 1) % 24).padStart(2, '0') + ':00';
      peakEl.textContent = `Paling ramai: ${hStart}–${hEnd} WIB (${peak.count}x)`;
    } else {
      peakEl.textContent = 'Belum ada data';
    }

    renderAreaChart(hourly, hourlyDev, peak);

    const chart = $('adm-hourly-chart');
    chart.innerHTML = hourly.map((val, h) => {
      const hh = String(h).padStart(2, '0');
      const dV = hourlyDev.desktop[h] || 0;
      const mV = hourlyDev.mobile[h] || 0;
      const tV = hourlyDev.tablet[h] || 0;
      const totalH = dV + mV + tV || val;
      const isPeak = peak.hour === h && totalH > 0;
      const heightPct = totalH > 0 ? Math.max(10, Math.round((totalH / maxVal) * 100)) : 4;
      const showLbl = h % 3 === 0 || isPeak || h === 23;
      const segs = (dV + mV + tV) > 0
        ? `<span class="adm-bar-seg adm-c-desk" style="height:${(dV / (dV + mV + tV)) * 100}%"></span>
           <span class="adm-bar-seg adm-c-mob" style="height:${(mV / (dV + mV + tV)) * 100}%"></span>
           <span class="adm-bar-seg adm-c-tab" style="height:${(tV / (dV + mV + tV)) * 100}%"></span>`
        : '';
      return `
        <div class="adm-bar-col${isPeak ? ' is-peak' : ''}" title="${hh}:00 WIB — Desktop: ${dV}, Mobile: ${mV}, Tablet: ${tV}">
          <span class="adm-bar-tip">${hh}:00 · D:${dV} M:${mV} T:${tV}</span>
          <div class="adm-bar-track">
            <div class="adm-bar${isPeak ? ' is-peak' : ''}" style="height:${heightPct}%">${segs}</div>
          </div>
          <span class="adm-bar-label">${showLbl ? hh : ''}</span>
        </div>`;
    }).join('');

    const pages = Array.isArray(s.top_pages) ? s.top_pages : [];
    const totalPageViews = pages.reduce((n, p) => n + p.views, 0) || 1;
    const ovPages = $('adm-ov-pages');
    if (pages.length) {
      ovPages.innerHTML = pages.slice(0, 5).map(p => {
        const meta = PAGE_META[p.page] || { name: p.page, route: '/' + p.page, icon: 'file' };
        const share = Math.round((p.views / totalPageViews) * 100);
        return `
          <div class="adm-watch-row">
            <div class="adm-watch-left">
              <span class="adm-watch-ico"><i data-lucide="${esc(meta.icon)}"></i></span>
              <div><strong>${esc(meta.name)}</strong><small>${esc(meta.route)}</small></div>
            </div>
            <div class="adm-watch-right"><strong>${Number(p.views || 0)}</strong><small>${share}%</small></div>
          </div>`;
      }).join('');
      $('adm-top-pages-list').innerHTML = pages.map(p => {
        const meta = PAGE_META[p.page] || { name: p.page };
        return `<span class="adm-page-chip">${esc(meta.name)} <b>${Number(p.views || 0)}</b></span>`;
      }).join('');
    } else {
      ovPages.innerHTML = '<p class="adm-muted">Belum ada data kunjungan.</p>';
      $('adm-top-pages-list').innerHTML = '<span class="adm-muted">Belum ada data kunjungan.</span>';
    }
    icons();
  }

  function renderDiagnostics(d) {
    const dl = $('adm-diag');
    if (!dl || !d) return;
    const tools = d.local_tools || {};
    const toolList = Object.entries(tools).filter(([, ok]) => ok).map(([k]) => k.toUpperCase()).join(', ') || 'Tidak ada';
    const st = (state.visitorStats && state.visitorStats.storage) || null;
    const stText = st
      ? (st.mode === 'upstash'
        ? `Upstash Redis · ${st.writable ? 'Terhubung' : 'Error'}`
        : `${st.location}${st.file} (Lokal)`)
      : '—';
    const items = [
      { k: 'PHP Runtime', v: d.php_version + ' (' + d.os + ')', cls: '' },
      { k: 'Compiler API Key', v: d.compiler_api_key ? 'Terpasang' : 'Belum diisi', cls: d.compiler_api_key ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Runner Lokal', v: toolList, cls: '' },
      { k: 'Konten', v: `${d.content?.courses ?? 0} kursus · ${d.content?.languages ?? 0} bahasa · ${d.content?.modules ?? 0} modul`, cls: '' },
      { k: 'Folder Storage', v: d.storage_writable ? 'Writable' : 'Read-only', cls: d.storage_writable ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Storage Analitik', v: stText, cls: st && st.mode === 'upstash' && st.writable ? 'adm-diag-ok' : '' },
      { k: 'Cache Rate Limit', v: `${d.ratelimit_usage?.files ?? 0} file (${fmtBytes(d.ratelimit_usage?.bytes ?? 0)})`, cls: '' },
      { k: 'Folder Temp', v: `${d.temp_usage?.files ?? 0} file (${fmtBytes(d.temp_usage?.bytes ?? 0)})`, cls: '' },
    ];
    dl.innerHTML = items.map(it => `<div class="adm-diag-item"><dt>${esc(it.k)}</dt><dd class="${esc(it.cls)}">${esc(it.v)}</dd></div>`).join('');
  }

  async function loadWasmer() {
    const box = $('adm-wasmer-box');
    if (!box) return;
    box.innerHTML = '<span class="adm-muted">Menghubungi Wasmer GraphQL API…</span>';
    try {
      const data = await api('wasmer');
      const w = data.wasmer || {};
      if (!w.configured) {
        box.innerHTML = `<p class="adm-muted">${esc(w.message || 'WASMER_API_TOKEN belum diisi.')}</p>
          <p class="adm-muted" style="margin-top:8px">Env var yang dipakai: <code>WASMER_API_TOKEN</code> (wajib; alias <code>WASMER_TOKEN</code>), <code>WASMER_APP_OWNER</code> &amp; <code>WASMER_APP_NAME</code> (opsional).</p>`;
        return;
      }
      if (!w.ok) {
        box.innerHTML = `<p class="adm-error" style="margin:0">${esc(w.message || 'Gagal mengambil data Wasmer.')}</p>`;
        return;
      }
      const versions = Array.isArray(w.versions) ? w.versions : [];
      const vList = versions.length
        ? `<div class="adm-top-list" style="margin-top:12px">${versions.map(v => `<span class="adm-page-chip">v${esc(v.version || '?')} <b>${esc(fmtDate(v.created_at))}</b></span>`).join('')}</div>`
        : '';
      const safeUrl = safeHttpUrl(w.url);
      box.innerHTML = `<dl class="adm-diag">
        <div class="adm-diag-item"><dt>App</dt><dd class="adm-diag-ok">${esc(w.owner)}/${esc(w.name)}</dd></div>
        <div class="adm-diag-item"><dt>Versi Aktif</dt><dd>v${esc(w.active_version || '—')}</dd></div>
        <div class="adm-diag-item"><dt>Update Terakhir</dt><dd>${esc(fmtDate(w.updated_at))}</dd></div>
        <div class="adm-diag-item"><dt>URL Live</dt><dd>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" style="color:var(--accent-strong);text-decoration:none">${esc(safeUrl)}</a>` : '—'}</dd></div>
      </dl>${vList}`;
    } catch (err) {
      box.innerHTML = `<p class="adm-error" style="margin:0">${esc(err.message)}</p>`;
    }
  }

  async function loadStatus() {
    const data = await api('status');
    state.visitorStats = data.visitor_stats || null;
    applyConfig(data.config, data.effective_online, data.env_maintenance);
    renderAnalytics();
    renderDiagnostics(data.diagnostics);
  }

  async function toggleSite(targetState) {
    const btn = $('adm-power-btn');
    btn.disabled = true;
    try {
      const data = await api('toggle_site', {
        method: 'POST',
        body: JSON.stringify({ enabled: targetState }),
      });
      applyConfig(data.config, data.effective_online, data.env_maintenance);
      toast(data.message, data.env_maintenance && targetState ? 'info' : 'success');
    } catch (err) {
      btn.disabled = false;
      toast(err.message, 'error');
    }
  }

  function collectForm() {
    const features = {};
    document.querySelectorAll('[data-feature]').forEach(btn => {
      features[btn.dataset.feature] = btn.getAttribute('aria-checked') === 'true';
    });
    return {
      site_enabled: state.config ? Boolean(state.config.site_enabled) : true,
      maintenance_title: $('adm-m-title').value.trim(),
      maintenance_message: $('adm-m-msg').value.trim(),
      maintenance_eta: $('adm-m-eta').value.trim(),
      features,
      announcement: {
        enabled: $('adm-ann-enabled').getAttribute('aria-checked') === 'true',
        type: $('adm-ann-type').value,
        message: $('adm-ann-msg').value.trim(),
      },
    };
  }

  async function saveAllConfig() {
    try {
      const data = await api('save', {
        method: 'POST',
        body: JSON.stringify(collectForm()),
      });
      applyConfig(data.config, data.effective_online, data.env_maintenance);
      toast(data.message, 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openConfirm() { $('adm-confirm').hidden = false; icons(); }
  function closeConfirm() { $('adm-confirm').hidden = true; }

  function bindEvents() {
    $('adm-menu-btn')?.addEventListener('click', openSidebar);
    $('adm-sidebar-backdrop')?.addEventListener('click', closeSidebar);

    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-jump-tab]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.jumpTab));
    });

    $('adm-pass-toggle')?.addEventListener('click', () => {
      const inp = $('adm-password');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('adm-pass-toggle').innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}"></i>`;
      icons();
    });

    $('adm-login-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const errEl = $('adm-login-err');
      errEl.hidden = true;
      const btn = $('adm-login-btn');
      btn.disabled = true;
      try {
        await api('login', {
          method: 'POST',
          body: JSON.stringify({ password: $('adm-password').value }),
        });
        $('adm-password').value = '';
        showDashboard();
        await loadStatus();
        toast('Berhasil masuk ke COY Control.', 'success');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });

    $('adm-logout')?.addEventListener('click', async () => {
      try {
        await api('logout', { method: 'POST' });
      } finally {
        showLogin();
        toast('Berhasil keluar.');
      }
    });

    const handlePowerClick = () => {
      if (!state.config) return;
      if (state.config.site_enabled) openConfirm();
      else toggleSite(true);
    };
    $('adm-power-btn')?.addEventListener('click', handlePowerClick);
    $('adm-power-btn-alt')?.addEventListener('click', handlePowerClick);

    $('adm-confirm')?.addEventListener('click', e => {
      if (e.target === $('adm-confirm') || e.target.closest('[data-confirm="cancel"]')) {
        closeConfirm();
      } else if (e.target.closest('[data-confirm="ok"]')) {
        closeConfirm();
        toggleSite(false);
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('adm-confirm').hidden) closeConfirm();
    });

    document.querySelectorAll('.adm-switch').forEach(sw => {
      sw.addEventListener('click', () => {
        const next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        syncQuickModuleCards();
        if (sw.id === 'adm-ann-enabled') renderAnnouncementPreview();
      });
    });

    document.querySelectorAll('[data-quick-feature]').forEach(card => {
      card.addEventListener('click', () => {
        const key = card.dataset.quickFeature;
        const sw = document.querySelector(`[data-feature="${key}"]`);
        if (!sw) return;
        const next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        syncQuickModuleCards();
        toast(`${card.querySelector('strong')?.textContent || key} diubah ke ${next ? 'ON' : 'OFF'} (klik Simpan Pengaturan).`);
      });
    });

    $('adm-ann-type')?.addEventListener('change', renderAnnouncementPreview);
    $('adm-ann-msg')?.addEventListener('input', renderAnnouncementPreview);

    $('adm-save-btn-top')?.addEventListener('click', saveAllConfig);
    document.querySelectorAll('[data-save-config]').forEach(btn => btn.addEventListener('click', saveAllConfig));

    $('adm-wasmer-refresh')?.addEventListener('click', loadWasmer);

    $('adm-refresh')?.addEventListener('click', async () => {
      try {
        await loadStatus();
        toast('Data diperbarui.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('adm-clear-ratelimit')?.addEventListener('click', async () => {
      try {
        const data = await api('clear_ratelimit', { method: 'POST' });
        toast(data.message, 'success');
        await loadStatus();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('adm-clear-temp')?.addEventListener('click', async () => {
      try {
        const data = await api('clear_temp', { method: 'POST' });
        toast(data.message, 'success');
        await loadStatus();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('adm-clear-analytics')?.addEventListener('click', async () => {
      if (!confirm('Reset seluruh statistik pengunjung & grafik jam aktif?')) return;
      try {
        const data = await api('clear_analytics', { method: 'POST' });
        toast(data.message, 'success');
        await loadStatus();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.querySelectorAll('[data-an-range]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.analyticsRange = btn.dataset.anRange || 'today';
        document.querySelectorAll('[data-an-range]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderAnalytics();
      });
    });
  }

  bindEvents();
  icons();
  if (body.dataset.configured === '1' && body.dataset.loggedIn === '1') {
    loadStatus().catch(err => toast(err.message, 'error'));
  }
})();
