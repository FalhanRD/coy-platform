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
    courses:      { title: 'Course & Materi', sub: 'Kelola kartu kursus & edit isi asli setiap modul pembelajaran.' },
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

  const RANGE_LABEL = { today: 'Hari Ini', week: '7 Hari', months: '6 Bulan', all: 'Semua' };
  const MONTHS_KEY = 'coy_admin_custom_months';
  const loadSavedMonths = () => {
    try {
      const v = parseInt(localStorage.getItem(MONTHS_KEY) || '6', 10);
      if (Number.isFinite(v) && v >= 1 && v <= 36) return v;
    } catch {}
    return 6;
  };

  let state = {
    config: null,
    effectiveOnline: true,
    envMaintenance: false,
    visitorStats: null,
    analyticsRange: 'today',
    customMonths: loadSavedMonths(),
    chartGranularity: 'hourly',
    activeTab: 'overview',
    wasmerData: null,
    wasmerTab: 'requests',
    wasmerLiveTimer: null,
    courses: [],
    contentTracks: [],
    contentPath: '',
    contentObj: null,
    activeCourseId: '',
    activeTrackId: '',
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

  const TAB_KEY = 'coy_admin_active_tab';

  function resolveInitialTab() {
    const hashTab = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (hashTab && TAB_META[hashTab]) return hashTab;
    try {
      const saved = localStorage.getItem(TAB_KEY) || '';
      if (saved && TAB_META[saved]) return saved;
    } catch {}
    return 'overview';
  }

  function switchTab(tab, updateUrl = true) {
    if (!TAB_META[tab]) tab = 'overview';
    state.activeTab = tab;
    try { localStorage.setItem(TAB_KEY, tab); } catch {}
    if (updateUrl && location.hash !== '#' + tab) {
      history.replaceState(null, '', '#' + tab);
    }
    $('adm-page-title').textContent = TAB_META[tab].title;
    $('adm-page-sub').textContent = TAB_META[tab].sub;
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.tab === tab);
    });
    document.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tab;
    });
    // Sembunyikan filter rentang waktu pengunjung pada tab yang tidak memakainya
    const pillRow = document.querySelector('.adm-pills-row');
    if (pillRow) {
      pillRow.style.display = (tab === 'overview' || tab === 'analytics') ? '' : 'none';
    }
    if (tab === 'courses') {
      loadCourses();
      loadContentTracks();
    }
    if (tab === 'overview' && state.visitorStats) {
      requestAnimationFrame(() => renderAnalytics());
    }
    if (tab === 'diagnostics') {
      loadWasmer();
      loadCompiler();
      clearInterval(state.wasmerLiveTimer);
      state.wasmerLiveTimer = setInterval(() => {
        if (state.activeTab === 'diagnostics') {
          loadWasmer(true);
          loadCompiler();
        }
      }, 30000);
    } else if (state.wasmerLiveTimer) {
      clearInterval(state.wasmerLiveTimer);
      state.wasmerLiveTimer = null;
    }
    closeSidebar();
    icons();
  }

  function openSidebar() {
    $('adm-sidebar')?.classList.add('is-open');
    document.body.classList.add('adm-menu-open');
    if ($('adm-sidebar-backdrop')) $('adm-sidebar-backdrop').hidden = false;
  }
  function closeSidebar() {
    $('adm-sidebar')?.classList.remove('is-open');
    document.body.classList.remove('adm-menu-open');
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
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)));
    return (bytes / Math.pow(1024, i)).toFixed(i ? (bytes >= 1024 * 1024 * 100 ? 1 : 2) : 0) + ' ' + u[i];
  }

  function fmtCpu(ms) {
    const n = Number(ms || 0);
    if (n < 1000) return `${Math.round(n)} ms`;
    const sec = n / 1000;
    if (sec < 60) return `${sec.toFixed(sec >= 10 ? 1 : 2)} s`;
    const min = sec / 60;
    if (min < 60) return `${min.toFixed(1)} min`;
    return `${(min / 60).toFixed(2)} jam`;
  }

  function fmtMemGbh(gbh) {
    const n = Number(gbh || 0);
    if (n <= 0) return '0 GB·h';
    if (n < 0.01) return `${(n * 1024).toFixed(2)} MB·h`;
    return `${n.toFixed(n >= 10 ? 1 : 3)} GB·h`;
  }

  function attachInteractiveChart(container, cfg) {
    if (!container || !cfg || !cfg.count || cfg.count < 2) return;
    const svg = container.querySelector('svg');
    const tip = container.querySelector('.adm-float-tip');
    const layer = container.querySelector('.adm-hover-layer');
    const line = container.querySelector('.adm-crosshair');
    const dots = Array.from(container.querySelectorAll('.adm-hover-dot'));
    if (!svg || !tip || !layer || !line) return;

    let activeIdx = -1;
    let pinnedTouch = false;

    const showIndex = idx => {
      const i = Math.max(0, Math.min(cfg.count - 1, idx));
      if (i === activeIdx && tip.classList.contains('is-on')) return;
      activeIdx = i;

      const xSvg = cfg.padL + (i / (cfg.count - 1)) * cfg.chartW;
      line.setAttribute('x1', xSvg.toFixed(1));
      line.setAttribute('x2', xSvg.toFixed(1));

      dots.forEach((dot, dIdx) => {
        const pt = cfg.dotPoints[dIdx] && cfg.dotPoints[dIdx][i];
        if (pt) {
          dot.setAttribute('cx', pt.x.toFixed(1));
          dot.setAttribute('cy', pt.y.toFixed(1));
          dot.style.opacity = '1';
        } else {
          dot.style.opacity = '0';
        }
      });

      const info = cfg.getTooltip(i);
      tip.innerHTML = `<div class="adm-float-tip-head"><strong>${esc(info.title)}</strong>${info.sub ? `<small>${esc(info.sub)}</small>` : ''}</div>
        <div class="adm-float-tip-rows">${info.rows.map(r => `<div class="adm-float-tip-row">
          <span class="adm-float-tip-lbl"><i class="adm-dot" style="background:${r.color}"></i>${esc(r.label)}</span>
          <span class="adm-float-tip-val">${esc(r.value)}</span>
        </div>`).join('')}</div>`;
      tip.hidden = false;

      const boxW = container.clientWidth || cfg.W;
      const boxH = container.clientHeight || cfg.H;
      const tipW = tip.offsetWidth || 195;
      const tipH = tip.offsetHeight || 120;
      const pxX = (xSvg / cfg.W) * boxW;
      const placeLeft = pxX + tipW + 22 > boxW;
      const tx = Math.max(6, Math.min(boxW - tipW - 6, placeLeft ? (pxX - tipW - 14) : (pxX + 14)));

      const ys = cfg.dotPoints.map(arr => (arr && arr[i] ? arr[i].y : cfg.padT + cfg.chartH * 0.4));
      const minY = Math.min(...ys);
      const pxY = (minY / cfg.H) * boxH;
      const ty = Math.max(4, Math.min(boxH - tipH - 6, pxY - 12));

      tip.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      layer.classList.add('is-on');
      tip.classList.add('is-on');
    };

    const hide = () => {
      activeIdx = -1;
      pinnedTouch = false;
      layer.classList.remove('is-on');
      tip.classList.remove('is-on');
    };

    const idxFromClientX = clientX => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return 0;
      const svgX = ((clientX - rect.left) / rect.width) * cfg.W;
      const ratio = (svgX - cfg.padL) / cfg.chartW;
      return Math.round(Math.max(0, Math.min(1, ratio)) * (cfg.count - 1));
    };

    svg.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' && !pinnedTouch) return;
      showIndex(idxFromClientX(e.clientX));
    });
    svg.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') pinnedTouch = true;
      showIndex(idxFromClientX(e.clientX));
    });
    svg.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'touch') hide();
    });
    if (container._admOutsideTap) {
      document.removeEventListener('pointerdown', container._admOutsideTap);
    }
    container._admOutsideTap = e => {
      if (pinnedTouch && !container.contains(e.target)) hide();
    };
    document.addEventListener('pointerdown', container._admOutsideTap);
  }

  function renderWasmerSeriesChart(series, activeTab = 'requests', containerWidth = 1000, skipAnim = false) {
    if (!Array.isArray(series) || series.length < 2) {
      return { html: '', config: null };
    }
    const W = Math.max(480, Math.round(containerWidth || 1000));
    const H = 235;
    const padL = 56;
    const padR = 20;
    const padT = 18;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const baseY = padT + chartH;

    let title = 'Requests';
    let formatY = v => v >= 1000 ? (v / 1000).toFixed(1) + 'K' : String(Math.round(v));
    let curves = [];
    let barSeries = null;

    if (activeTab === 'requests') {
      title = 'Requests & Status Codes';
      curves = [
        { name: 'Total', color: '#34d399', grad: 'wmG1', values: series.map(p => Number(p.requests || 0)) },
        { name: '2xx', color: '#38bdf8', grad: 'wmG2', values: series.map(p => Number(p.http_2xx || 0)) },
        { name: '3xx/4xx', color: '#fbbf24', grad: 'wmG3', values: series.map(p => Number(p.http_3xx || 0) + Number(p.http_4xx || 0)) },
        { name: '5xx', color: '#f87171', grad: 'wmG4', values: series.map(p => Number(p.http_5xx || 0)) },
      ];
    } else if (activeTab === 'network') {
      title = 'Network Transfer (Ingress / Egress / Served)';
      formatY = v => fmtBytes(v);
      curves = [
        { name: 'Egress', color: '#fb7185', grad: 'wmG1', values: series.map(p => Number(p.egress_bytes || 0)) },
        { name: 'Ingress', color: '#a78bfa', grad: 'wmG2', values: series.map(p => Number(p.ingress_bytes || 0)) },
        { name: 'Served', color: '#fbbf24', grad: 'wmG3', values: series.map(p => Number(p.data_served_bytes || 0)) },
      ];
    } else if (activeTab === 'cpu') {
      title = 'Compute (CPU Time & Workloads)';
      formatY = v => fmtCpu(v);
      curves = [
        { name: 'CPU Time', color: '#38bdf8', grad: 'wmG1', values: series.map(p => Number(p.cpu_ms || 0)) },
      ];
      barSeries = { name: 'Workloads', color: 'rgba(52,211,153,0.32)', values: series.map(p => Number(p.workloads || 0)) };
    } else {
      title = 'Provisioned Memory (GB·h)';
      formatY = v => fmtMemGbh(v);
      curves = [
        { name: 'Memory', color: '#c9a7c7', grad: 'wmG1', values: series.map(p => Number(p.memory_gbh || 0)) },
      ];
    }

    const maxV = Math.max(0.0001, ...curves.flatMap(c => c.values));
    const maxBar = barSeries ? Math.max(1, ...barSeries.values) : 1;

    const gridSteps = [0, 0.25, 0.5, 0.75, 1];
    const gridLines = gridSteps.map(s => {
      const y = (padT + chartH * (1 - s)).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4"/>
              <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" fill="#8e8599" font-size="10">${esc(formatY(maxV * s))}</text>`;
    }).join('');

    const barMarkup = barSeries ? barSeries.values.map((v, i) => {
      if (v <= 0) return '';
      const x = padL + (i / (series.length - 1)) * chartW;
      const h = (v / maxBar) * chartH;
      const bw = Math.max(4, Math.min(18, (chartW / series.length) * 0.55));
      return `<rect class="adm-anim-bar" x="${(x - bw / 2).toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${barSeries.color}"/>`;
    }).join('') : '';

    const dotPoints = [];
    const curveMarkup = curves.map((c, cIdx) => {
      const pts = c.values.map((v, i) => ({
        x: padL + (i / (series.length - 1)) * chartW,
        y: padT + chartH - (v / maxV) * chartH,
      }));
      dotPoints.push(pts);
      const lineD = buildSmoothPath(pts);
      const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`;
      const delay = cIdx * 220;
      return `<path class="adm-anim-area" style="--adm-delay:${delay}ms" d="${areaD}" fill="url(#${c.grad})"/>
              <path class="adm-anim-line" style="--adm-delay:${delay}ms" pathLength="1" d="${lineD}" fill="none" stroke="${c.color}" stroke-width="2.2" stroke-linecap="round"/>`;
    }).join('');

    const hoverDots = curves.map(c =>
      `<circle class="adm-hover-dot" cx="${padL}" cy="${baseY}" r="4.8" fill="${c.color}" stroke="#14111a" stroke-width="2.2"/>`
    ).join('');

    const isHourly = (() => {
      if (series.length < 2 || !series[0].at || !series[1].at) return false;
      const diff = Math.abs(new Date(series[1].at).getTime() - new Date(series[0].at).getTime());
      return diff > 0 && diff < 20 * 3600 * 1000;
    })();

    const labelStep = Math.max(1, Math.floor(series.length / 8));
    const xLabels = series.map((p, i) => {
      if (i % labelStep !== 0 && i !== series.length - 1) return '';
      const x = (padL + (i / (series.length - 1)) * chartW).toFixed(1);
      const d = p.at ? new Date(p.at) : null;
      const lbl = d && !Number.isNaN(d.getTime())
        ? (isHourly
            ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
            : d.toLocaleDateString('id-ID', { month: 'short', day: 'numeric' }))
        : '';
      return `<text x="${x}" y="${H - 6}" text-anchor="middle" fill="#8e8599" font-size="10">${esc(lbl)}</text>`;
    }).join('');

    const legendHtml = curves.map(c => `<span><i class="adm-dot" style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')
      + (barSeries ? `<span><i class="adm-dot" style="background:#34d399"></i>${esc(barSeries.name)}</span>` : '');

    const html = `<div class="adm-wm-chart-wrap${skipAnim ? ' adm-no-anim' : ''}">
      <div class="adm-wm-chart-head">
        <strong>${esc(title)}</strong>
        <div class="adm-wm-legend">${legendHtml}</div>
      </div>
      <div class="adm-wm-chart" id="adm-wm-chart-host">
        <div class="adm-float-tip" hidden></div>
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" style="cursor:crosshair">
          <defs>
            ${curves.map(c => `<linearGradient id="${c.grad}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${c.color}" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="${c.color}" stop-opacity="0"/>
            </linearGradient>`).join('')}
          </defs>
          ${gridLines}
          ${barMarkup}
          ${curveMarkup}
          <g class="adm-hover-layer">
            <line class="adm-crosshair" x1="${padL}" y1="${padT}" x2="${padL}" y2="${baseY}"/>
            ${hoverDots}
          </g>
          ${xLabels}
        </svg>
      </div>
    </div>`;

    const fmtInt = n => Number(n || 0).toLocaleString('id-ID');
    const config = {
      W, H, padL, padT, chartW, chartH, count: series.length, dotPoints,
      getTooltip: i => {
        const p = series[i] || {};
        const d = p.at ? new Date(p.at) : null;
        const okDate = d && !Number.isNaN(d.getTime());
        const shortT = okDate
          ? (isHourly
              ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
              : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))
          : `Titik ${i + 1}`;
        const fullT = okDate
          ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
          : '';
        if (activeTab === 'requests') {
          return {
            title: shortT, sub: fullT,
            rows: [
              { color: '#3b82f6', label: 'Total', value: fmtInt(p.requests) },
              { color: '#a78bfa', label: 'Cached requests', value: fmtInt(p.cached) },
              { color: '#34d399', label: '2xx', value: fmtInt(p.http_2xx) },
              { color: '#38bdf8', label: '3xx', value: fmtInt(p.http_3xx) },
              { color: '#fbbf24', label: '4xx', value: fmtInt(p.http_4xx) },
              { color: '#f87171', label: '5xx', value: fmtInt(p.http_5xx) },
            ],
          };
        }
        if (activeTab === 'network') {
          return {
            title: shortT, sub: fullT,
            rows: [
              { color: '#fb7185', label: 'Egress', value: fmtBytes(p.egress_bytes) },
              { color: '#a78bfa', label: 'Ingress', value: fmtBytes(p.ingress_bytes) },
              { color: '#fbbf24', label: 'Served', value: fmtBytes(p.data_served_bytes) },
            ],
          };
        }
        if (activeTab === 'cpu') {
          return {
            title: shortT, sub: fullT,
            rows: [
              { color: '#38bdf8', label: 'CPU Time', value: fmtCpu(p.cpu_ms) },
              { color: '#c9a7c7', label: 'Wall Time', value: fmtCpu(p.wall_cpu_ms) },
              { color: '#34d399', label: 'Workloads', value: fmtInt(p.workloads) },
            ],
          };
        }
        return {
          title: shortT, sub: fullT,
          rows: [
            { color: '#c9a7c7', label: 'Memory', value: fmtMemGbh(p.memory_gbh) },
            { color: '#38bdf8', label: 'Unique users', value: fmtInt(p.unique_users) },
          ],
        };
      },
    };
    return { html, config };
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
    const W = Math.max(480, Math.round(host.clientWidth || 1000));
    const H = Math.max(185, Math.round(host.clientHeight || 240));
    const padL = 34;
    const padR = 18;
    const padT = 26;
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

    const seriesMarkup = series.map((s, sIdx) => {
      const lineD = buildSmoothPath(s.pts);
      const areaD = `${lineD} L ${s.pts[23].x.toFixed(1)} ${baseY} L ${s.pts[0].x.toFixed(1)} ${baseY} Z`;
      const delay = sIdx * 220;
      return `
        <path class="adm-anim-area" style="--adm-delay:${delay}ms" d="${areaD}" fill="url(#${s.grad})"/>
        <path class="adm-anim-line" style="--adm-delay:${delay}ms" pathLength="1" d="${lineD}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round"/>`;
    }).join('');

    const hoverDots = series.map(s =>
      `<circle class="adm-hover-dot" cx="${padL}" cy="${baseY}" r="4.8" fill="${s.color}" stroke="#14111a" stroke-width="2.2"/>`
    ).join('');

    const xLabels = [0, 3, 6, 9, 12, 15, 18, 21, 23].map(h => {
      const x = (padL + (h / 23) * chartW).toFixed(1);
      const isPk = peak.hour === h && peak.count > 0;
      return `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${isPk ? '#e9d5e8' : '#8e8599'}" font-size="10.5" font-weight="${isPk ? '700' : '500'}">${String(h).padStart(2, '0')}:00</text>`;
    }).join('');

    let peakMarkup = '';
    if (peak.hour >= 0 && peak.count > 0) {
      const px = padL + (peak.hour / 23) * chartW;
      peakMarkup = `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${baseY}" stroke="rgba(233,213,232,0.22)" stroke-dasharray="3 3"/>`;
    }

    host.innerHTML = `
      <div class="adm-float-tip" hidden></div>
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="3 kurva kunjungan per jam berdasarkan perangkat" style="cursor:crosshair">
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
        <g class="adm-hover-layer">
          <line class="adm-crosshair" x1="${padL}" y1="${padT}" x2="${padL}" y2="${baseY}"/>
          ${hoverDots}
        </g>
        ${xLabels}
      </svg>`;

    const todayStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    attachInteractiveChart(host, {
      W, H, padL, padT, chartW, chartH, count: 24,
      dotPoints: series.map(s => s.pts),
      getTooltip: h => {
        const hh = String(h).padStart(2, '0');
        const tot = Number(dArr[h] || 0) + Number(mArr[h] || 0) + Number(tArr[h] || 0);
        return {
          title: `${hh}:00 – ${hh}:59 WIB`,
          sub: todayStr,
          rows: [
            { color: '#e9d5e8', label: 'Total', value: tot.toLocaleString('id-ID') },
            { color: '#38bdf8', label: 'Desktop', value: Number(dArr[h] || 0).toLocaleString('id-ID') },
            { color: '#34d399', label: 'Mobile', value: Number(mArr[h] || 0).toLocaleString('id-ID') },
            { color: '#fbbf24', label: 'Tablet', value: Number(tArr[h] || 0).toLocaleString('id-ID') },
          ],
        };
      },
    });
  }

  function fmtMonthYm(ym, style = 'short') {
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
    if (!m) return String(ym || '');
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, 15, 12, 0, 0);
    if (Number.isNaN(dt.getTime())) return String(ym || '');
    if (style === 'long') return dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    if (style === 'compact') {
      const mon = dt.toLocaleDateString('id-ID', { month: 'short' });
      return `${mon} '${String(m[1]).slice(-2)}`;
    }
    return dt.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
  }

  function renderBucketAreaChart(bucketList, mode = 'daily') {
    const host = $('adm-area-chart');
    if (!host || !Array.isArray(bucketList) || bucketList.length < 2) return;
    const W = Math.max(480, Math.round(host.clientWidth || 1000));
    const H = Math.max(185, Math.round(host.clientHeight || 240));
    const padL = 34;
    const padR = 22;
    const padT = 26;
    const padB = 28;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const baseY = padT + chartH;
    const n = bucketList.length;

    const dArr = bucketList.map(d => Number(d.desktop || 0));
    const mArr = bucketList.map(d => Number(d.mobile || 0));
    const tArr = bucketList.map(d => Number(d.tablet || 0));
    const maxVal = Math.max(4, ...dArr, ...mArr, ...tArr);

    const toPts = arr => arr.map((v, i) => ({
      x: padL + (i / (n - 1)) * chartW,
      y: padT + chartH - (v / maxVal) * chartH,
      v,
    }));

    const series = [
      { key: 'desktop', color: '#38bdf8', grad: 'admGradDesk', pts: toPts(dArr) },
      { key: 'mobile',  color: '#34d399', grad: 'admGradMob',  pts: toPts(mArr) },
      { key: 'tablet',  color: '#fbbf24', grad: 'admGradTab',  pts: toPts(tArr) },
    ];

    const gridSteps = [0, 0.5, 1];
    const gridLines = gridSteps.map(s => {
      const y = (padT + chartH * (1 - s)).toFixed(1);
      const val = Math.round(maxVal * s);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4"/>
              <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" fill="#8e8599" font-size="10.5">${val}</text>`;
    }).join('');

    const seriesMarkup = series.map((s, sIdx) => {
      const lineD = buildSmoothPath(s.pts);
      const areaD = `${lineD} L ${s.pts[n - 1].x.toFixed(1)} ${baseY} L ${s.pts[0].x.toFixed(1)} ${baseY} Z`;
      const delay = sIdx * 220;
      return `
        <path class="adm-anim-area" style="--adm-delay:${delay}ms" d="${areaD}" fill="url(#${s.grad})"/>
        <path class="adm-anim-line" style="--adm-delay:${delay}ms" pathLength="1" d="${lineD}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round"/>`;
    }).join('');

    const hoverDots = series.map(s =>
      `<circle class="adm-hover-dot" cx="${padL}" cy="${baseY}" r="4.8" fill="${s.color}" stroke="#14111a" stroke-width="2.2"/>`
    ).join('');

    let peakIdx = -1;
    let peakViews = 0;
    bucketList.forEach((d, idx) => {
      const v = Number(d.views || 0) || (Number(d.desktop || 0) + Number(d.mobile || 0) + Number(d.tablet || 0));
      if (v > peakViews) { peakViews = v; peakIdx = idx; }
    });

    const maxTicks = mode === 'yearly' ? 10 : (mode === 'monthly' ? 9 : 8);
    const labelStep = n <= maxTicks ? 1 : Math.max(1, Math.ceil(n / maxTicks));
    const xLabels = bucketList.map((d, i) => {
      if (i % labelStep !== 0 && i !== n - 1) return '';
      const x = (padL + (i / (n - 1)) * chartW).toFixed(1);
      let lbl = '';
      if (mode === 'yearly') {
        lbl = String(d.year || '');
      } else if (mode === 'monthly') {
        lbl = fmtMonthYm(d.ym, n <= 7 ? 'short' : 'compact');
      } else {
        const dt = new Date((d.date || '') + 'T12:00:00+07:00');
        const ok = !Number.isNaN(dt.getTime());
        lbl = ok
          ? (n <= 7
              ? dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
              : dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }))
          : String(d.date || '');
      }
      const isPk = i === peakIdx && peakViews > 0;
      return `<text x="${x}" y="${H - 8}" text-anchor="middle" fill="${isPk ? '#e9d5e8' : '#8e8599'}" font-size="10.2" font-weight="${isPk ? '700' : '500'}">${esc(lbl)}</text>`;
    }).join('');

    let peakMarkup = '';
    if (peakIdx >= 0 && peakViews > 0) {
      const px = padL + (peakIdx / (n - 1)) * chartW;
      peakMarkup = `<line x1="${px.toFixed(1)}" y1="${padT}" x2="${px.toFixed(1)}" y2="${baseY}" stroke="rgba(233,213,232,0.22)" stroke-dasharray="3 3"/>`;
    }

    const ariaMap = {
      daily: 'Kurva kunjungan harian berdasarkan perangkat',
      monthly: 'Kurva kunjungan bulanan berdasarkan perangkat',
      yearly: 'Kurva kunjungan tahunan berdasarkan perangkat',
    };

    host.innerHTML = `
      <div class="adm-float-tip" hidden></div>
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${ariaMap[mode] || ariaMap.daily}" style="cursor:crosshair">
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
        <g class="adm-hover-layer">
          <line class="adm-crosshair" x1="${padL}" y1="${padT}" x2="${padL}" y2="${baseY}"/>
          ${hoverDots}
        </g>
        ${xLabels}
      </svg>`;

    attachInteractiveChart(host, {
      W, H, padL, padT, chartW, chartH, count: n,
      dotPoints: series.map(s => s.pts),
      getTooltip: i => {
        const d = bucketList[i] || {};
        let shortTitle = '';
        let fullSub = '';
        if (mode === 'yearly') {
          shortTitle = `Tahun ${d.year || ''}`;
          fullSub = `Rekap Januari – Desember ${d.year || ''}`;
        } else if (mode === 'monthly') {
          shortTitle = fmtMonthYm(d.ym, 'short');
          fullSub = fmtMonthYm(d.ym, 'long');
        } else {
          const dt = new Date((d.date || '') + 'T12:00:00+07:00');
          const ok = !Number.isNaN(dt.getTime());
          shortTitle = ok ? dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }) : (d.date || '');
          fullSub = ok ? dt.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
        }

        const rows = [
          { color: '#e9d5e8', label: 'Total Kunjungan', value: Number(d.views || 0).toLocaleString('id-ID') },
        ];
        if (mode !== 'daily' && d.uniques !== undefined) {
          rows.push({ color: '#f0abfc', label: 'Pengunjung Unik', value: Number(d.uniques || 0).toLocaleString('id-ID') });
        }
        rows.push(
          { color: '#38bdf8', label: 'Desktop', value: Number(d.desktop || 0).toLocaleString('id-ID') },
          { color: '#34d399', label: 'Mobile', value: Number(d.mobile || 0).toLocaleString('id-ID') },
          { color: '#fbbf24', label: 'Tablet', value: Number(d.tablet || 0).toLocaleString('id-ID') }
        );

        if (mode === 'yearly' && d.peak_month && Number(d.peak_month.views || 0) > 0) {
          rows.push({ color: '#f472b6', label: 'Bulan tersibuk', value: `${fmtMonthYm(d.peak_month.ym, 'short')} (${Number(d.peak_month.views).toLocaleString('id-ID')}x)` });
        } else if (mode === 'monthly' && d.peak_day && Number(d.peak_day.views || 0) > 0) {
          const pdt = new Date(d.peak_day.date + 'T12:00:00+07:00');
          const plbl = !Number.isNaN(pdt.getTime()) ? pdt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : d.peak_day.date;
          rows.push({ color: '#f472b6', label: 'Hari tersibuk', value: `${plbl} (${Number(d.peak_day.views).toLocaleString('id-ID')}x)` });
        }

        const ph = d.peak_hour || { hour: -1, count: 0 };
        if (ph.hour >= 0 && ph.count > 0) {
          const hs = String(ph.hour).padStart(2, '0') + ':00';
          const he = String((ph.hour + 1) % 24).padStart(2, '0') + ':00';
          rows.push({ color: '#c084fc', label: 'Jam ramai', value: `${hs}–${he} (${ph.count}x)` });
        }
        return { title: shortTitle, sub: fullSub, rows };
      },
    });
  }

  function renderDailyAreaChart(dailyList) {
    renderBucketAreaChart(dailyList, 'daily');
  }

  function renderMonthlyAreaChart(monthlyList) {
    renderBucketAreaChart(monthlyList, 'monthly');
  }

  function renderYearlyAreaChart(yearlyList) {
    renderBucketAreaChart(yearlyList, 'yearly');
  }

  function naturalGranularityForRange(range) {
    if (range === 'today') return 'hourly';
    if (range === 'week') return 'daily';
    if (range === 'months') return 'monthly';
    return 'yearly';
  }

  function allowedGranularitiesForRange(range, customMonths) {
    if (range === 'today') return ['hourly'];
    if (range === 'week') return ['daily', 'hourly'];
    if (range === 'months') {
      return customMonths >= 12 ? ['yearly', 'monthly', 'daily', 'hourly'] : ['monthly', 'daily', 'hourly'];
    }
    return ['yearly', 'monthly', 'daily', 'hourly'];
  }

  function computePeakFromHourly(arr) {
    let max = 0;
    let hour = -1;
    for (let h = 0; h < 24; h++) {
      const c = Number(arr[h] || 0);
      if (c > max) { max = c; hour = h; }
    }
    return { hour, count: max };
  }

  function syncMonthsPickerUI() {
    const m = Math.max(1, Math.min(36, Number(state.customMonths || 6)));
    state.customMonths = m;
    RANGE_LABEL.months = `${m} Bulan`;
    const lbl = $('adm-months-pill-lbl');
    if (lbl) lbl.textContent = `${m} Bulan`;
    const inp = $('adm-months-input');
    if (inp && Number(inp.value) !== m) inp.value = String(m);
    const picker = $('adm-months-picker');
    if (picker) {
      picker.hidden = state.analyticsRange !== 'months';
      picker.querySelectorAll('[data-mp-val]').forEach(ch => {
        ch.classList.toggle('is-active', Number(ch.dataset.mpVal) === m);
      });
    }
  }

  function renderAnalytics() {
    syncMonthsPickerUI();
    const s = state.visitorStats;
    if (!s) return;
    const range = state.analyticsRange;
    const mCount = state.customMonths;
    const allMonthly = (s.monthly && Array.isArray(s.monthly.history)) ? s.monthly.history : [];
    const allDaily = (s.daily && Array.isArray(s.daily.history)) ? s.daily.history : ((s.daily && s.daily.all) || []);
    const allYearly = (s.yearly && Array.isArray(s.yearly.history)) ? s.yearly.history : [];

    let views = 0;
    let uniques = 0;
    let dev = { desktop: 0, mobile: 0, tablet: 0 };
    let hourly = new Array(24).fill(0);
    let hourlyDev = { desktop: new Array(24).fill(0), mobile: new Array(24).fill(0), tablet: new Array(24).fill(0) };
    let peak = { hour: -1, count: 0 };

    if (range === 'months') {
      const sliceM = allMonthly.slice(-mCount);
      sliceM.forEach(mb => {
        views += Number(mb.views || 0);
        uniques += Number(mb.uniques || 0);
        dev.desktop += Number(mb.desktop || 0);
        dev.mobile += Number(mb.mobile || 0);
        dev.tablet += Number(mb.tablet || 0);
        const mh = Array.isArray(mb.hourly) ? mb.hourly : [];
        const mhd = mb.hourly_devices || {};
        for (let h = 0; h < 24; h++) {
          hourly[h] += Number(mh[h] || 0);
          hourlyDev.desktop[h] += Number((mhd.desktop && mhd.desktop[h]) || 0);
          hourlyDev.mobile[h] += Number((mhd.mobile && mhd.mobile[h]) || 0);
          hourlyDev.tablet[h] += Number((mhd.tablet && mhd.tablet[h]) || 0);
        }
      });
      peak = computePeakFromHourly(hourly);
    } else {
      views = range === 'today' ? s.today_views : (range === 'week' ? s.views_7d : s.total_views);
      uniques = range === 'today' ? s.today_uniques : (range === 'week' ? s.uniques_7d : s.total_uniques);
      dev = (s.devices && s.devices[range]) || { desktop: 0, mobile: 0, tablet: 0 };
      hourly = (s.hourly && s.hourly[range]) || new Array(24).fill(0);
      hourlyDev = (s.hourly_devices && s.hourly_devices[range]) || {
        desktop: new Array(24).fill(0),
        mobile: new Array(24).fill(0),
        tablet: new Array(24).fill(0),
      };
      peak = (s.peak && s.peak[range]) || { hour: -1, count: 0 };
    }

    const totalDev = (dev.desktop || 0) + (dev.mobile || 0) + (dev.tablet || 0);
    const pct = n => totalDev > 0 ? Math.round((n / totalDev) * 100) : 0;
    const rangeLabel = RANGE_LABEL[range] || 'Hari Ini';

    // Overview bento
    $('adm-ov-range-pill').textContent = rangeLabel;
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
    $('adm-kpi-views-sub').textContent = rangeLabel;
    $('adm-kpi-uniques').textContent = Number(uniques || 0).toLocaleString('id-ID');
    $('adm-kpi-uniques-sub').textContent = range === 'today' ? 'Perangkat unik hari ini' : 'Akumulasi perangkat unik';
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

    const maxVal = Math.max(1, ...hourly);
    const peakEl = $('adm-peak-badge');
    const titleEl = $('adm-chart-title');
    const granBox = $('adm-chart-gran');

    const allowedGrans = allowedGranularitiesForRange(range, mCount);
    let activeGran = allowedGrans.includes(state.chartGranularity) ? state.chartGranularity : naturalGranularityForRange(range);
    state.chartGranularity = activeGran;

    if (granBox) {
      granBox.hidden = allowedGrans.length <= 1;
      granBox.querySelectorAll('[data-gran]').forEach(b => {
        const g = b.dataset.gran;
        b.hidden = !allowedGrans.includes(g);
        b.classList.toggle('is-active', g === activeGran);
      });
    }

    if (activeGran === 'yearly') {
      let yearlyList = allYearly;
      if (range === 'months') {
        const byYr = new Map();
        allMonthly.slice(-mCount).forEach(mb => {
          const yr = String(mb.ym || '').slice(0, 4);
          if (!yr) return;
          if (!byYr.has(yr)) byYr.set(yr, { year: yr, views: 0, uniques: 0, desktop: 0, mobile: 0, tablet: 0, hourly: new Array(24).fill(0), peak_month: null });
          const cur = byYr.get(yr);
          cur.views += Number(mb.views || 0);
          cur.uniques += Number(mb.uniques || 0);
          cur.desktop += Number(mb.desktop || 0);
          cur.mobile += Number(mb.mobile || 0);
          cur.tablet += Number(mb.tablet || 0);
          if (Number(mb.views || 0) > 0 && (!cur.peak_month || Number(mb.views) > cur.peak_month.views)) {
            cur.peak_month = { ym: mb.ym, views: Number(mb.views) };
          }
          const mh = Array.isArray(mb.hourly) ? mb.hourly : [];
          for (let h = 0; h < 24; h++) cur.hourly[h] += Number(mh[h] || 0);
        });
        yearlyList = Array.from(byYr.values()).map(y => ({ ...y, peak_hour: computePeakFromHourly(y.hourly) }));
        if (yearlyList.length === 1) {
          const prevYr = String(Number(yearlyList[0].year) - 1);
          yearlyList.unshift({ year: prevYr, views: 0, uniques: 0, desktop: 0, mobile: 0, tablet: 0, peak_hour: { hour: -1, count: 0 }, peak_month: null });
        }
      }
      if (titleEl) {
        titleEl.textContent = range === 'all'
          ? 'Aktivitas Pengunjung Per Tahun (Semua Waktu)'
          : `Aktivitas Pengunjung Per Tahun · ${rangeLabel}`;
      }
      let bestYear = null;
      yearlyList.forEach(y => {
        if (!bestYear || Number(y.views || 0) > Number(bestYear.views || 0)) bestYear = y;
      });
      if (bestYear && Number(bestYear.views || 0) > 0) {
        peakEl.textContent = `Tahun tersibuk: ${bestYear.year} (${Number(bestYear.views).toLocaleString('id-ID')}x)`;
      } else {
        peakEl.textContent = 'Belum ada data';
      }
      renderYearlyAreaChart(yearlyList);
    } else if (activeGran === 'monthly') {
      const mSliceCount = range === 'months' ? Math.max(2, mCount) : Math.min(12, Math.max(6, allMonthly.length));
      const monthlyList = allMonthly.slice(-mSliceCount);
      if (titleEl) {
        titleEl.textContent = range === 'months'
          ? `Aktivitas Pengunjung ${mCount} Bulan Terakhir`
          : 'Aktivitas Pengunjung Per Bulan (12 Bulan Terakhir)';
      }
      let bestMonth = null;
      monthlyList.forEach(m => {
        if (!bestMonth || Number(m.views || 0) > Number(bestMonth.views || 0)) bestMonth = m;
      });
      if (bestMonth && Number(bestMonth.views || 0) > 0) {
        peakEl.textContent = `Bulan tersibuk: ${fmtMonthYm(bestMonth.ym, 'short')} (${Number(bestMonth.views).toLocaleString('id-ID')}x)`;
      } else {
        peakEl.textContent = 'Belum ada data';
      }
      renderMonthlyAreaChart(monthlyList);
    } else if (activeGran === 'daily') {
      const dailyList = range === 'week'
        ? ((s.daily && s.daily.week) || allDaily.slice(-7))
        : (range === 'months' ? allDaily.slice(-Math.min(allDaily.length, mCount * 30)) : allDaily);
      if (titleEl) {
        titleEl.textContent = range === 'week'
          ? 'Aktivitas Pengunjung 7 Hari Terakhir'
          : `Aktivitas Pengunjung Per Hari (${dailyList.length} Hari Terakhir)`;
      }
      let bestDay = null;
      dailyList.forEach(d => {
        if (!bestDay || Number(d.views || 0) > Number(bestDay.views || 0)) bestDay = d;
      });
      if (bestDay && Number(bestDay.views || 0) > 0) {
        const dt = new Date(bestDay.date + 'T12:00:00+07:00');
        const lbl = !Number.isNaN(dt.getTime())
          ? dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })
          : bestDay.date;
        peakEl.textContent = `Hari tersibuk: ${lbl} (${Number(bestDay.views).toLocaleString('id-ID')}x)`;
      } else {
        peakEl.textContent = 'Belum ada data';
      }
      renderDailyAreaChart(dailyList);
    } else {
      if (titleEl) {
        titleEl.textContent = range === 'today'
          ? 'Aktivitas Pengunjung Hari Ini (00–23 WIB)'
          : `Aktivitas Pengunjung Per Jam · ${rangeLabel} (00–23 WIB)`;
      }
      if (peak.hour >= 0 && peak.count > 0) {
        const hStart = String(peak.hour).padStart(2, '0') + ':00';
        const hEnd = String((peak.hour + 1) % 24).padStart(2, '0') + ':00';
        peakEl.textContent = `Paling ramai: ${hStart}–${hEnd} WIB (${peak.count}x)`;
      } else {
        peakEl.textContent = 'Belum ada data';
      }
      renderAreaChart(hourly, hourlyDev, peak);
    }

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
      { k: 'Wasmer API Token', v: d.wasmer_api_token ? 'Terpasang' : 'Belum terbaca', cls: d.wasmer_api_token ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Runner Lokal', v: toolList, cls: '' },
      { k: 'Konten', v: `${d.content?.courses ?? 0} kursus · ${d.content?.languages ?? 0} bahasa · ${d.content?.modules ?? 0} modul`, cls: '' },
      { k: 'Folder Storage', v: d.storage_writable ? 'Writable' : 'Read-only', cls: d.storage_writable ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Storage Analitik', v: stText, cls: st && st.mode === 'upstash' && st.writable ? 'adm-diag-ok' : '' },
      { k: 'Cache Rate Limit', v: `${d.ratelimit_usage?.files ?? 0} file (${fmtBytes(d.ratelimit_usage?.bytes ?? 0)})`, cls: '' },
      { k: 'Folder Temp', v: `${d.temp_usage?.files ?? 0} file (${fmtBytes(d.temp_usage?.bytes ?? 0)})`, cls: '' },
    ];
    dl.innerHTML = items.map(it => `<div class="adm-diag-item"><dt>${esc(it.k)}</dt><dd class="${esc(it.cls)}">${esc(it.v)}</dd></div>`).join('');
  }

  function paintWasmerBox(skipAnim = false) {
    const box = $('adm-wasmer-box');
    const w = state.wasmerData;
    if (!box || !w) return;
    const m = w.metrics || {};
    const rq = m.requests || {};
    const wl = m.workloads || {};
    const inB = Number(wl.ingress_bytes || 0);
    const outB = Number(wl.egress_bytes || 0);
    const totalNet = inB + outB;
    const active = state.wasmerTab || 'requests';

    const metricCards = `<div class="adm-wasmer-metrics">
      <button type="button" class="adm-wm-card${active === 'requests' ? ' is-active' : ''}" data-wm-tab="requests">
        <span>Total Requests</span>
        <strong>${Number(rq.total || 0).toLocaleString('id-ID')}</strong>
        <small>2xx: ${Number(rq.http_2xx || 0)} · 4xx: ${Number(rq.http_4xx || 0)} · 5xx: ${Number(rq.http_5xx || 0)}</small>
      </button>
      <button type="button" class="adm-wm-card${active === 'network' ? ' is-active' : ''}" data-wm-tab="network">
        <span>Network Transfer</span>
        <strong>${esc(fmtBytes(totalNet))}</strong>
        <small>In: ${esc(fmtBytes(inB))} · Out: ${esc(fmtBytes(outB))}</small>
      </button>
      <button type="button" class="adm-wm-card${active === 'cpu' ? ' is-active' : ''}" data-wm-tab="cpu">
        <span>CPU Time</span>
        <strong>${esc(fmtCpu(wl.real_cpu_ms || 0))}</strong>
        <small>Wall: ${esc(fmtCpu(wl.wall_cpu_ms || 0))} · ${Number(wl.count || 0)} wl</small>
      </button>
      <button type="button" class="adm-wm-card${active === 'memory' ? ' is-active' : ''}" data-wm-tab="memory">
        <span>Provisioned Memory</span>
        <strong>${esc(fmtMemGbh(wl.memory_gbh || 0))}</strong>
        <small>${Number(rq.unique_users || 0).toLocaleString('id-ID')} unique · ${Number(rq.cached_pct || 0).toFixed(1)}% cached</small>
      </button>
    </div>`;

    const boxW = Math.max(480, (box.clientWidth || 1000) - 32);
    const chartRes = renderWasmerSeriesChart(m.series || [], active, boxW, skipAnim);
    const chartHtml = chartRes.html;
    const fmtVer = v => { const s = String(v || '—').trim(); return s.startsWith('v') ? s : 'v' + s; };
    const versions = Array.isArray(w.versions) ? w.versions : [];
    const vList = versions.length
      ? `<div class="adm-top-list" style="margin-top:12px">${versions.map(v => `<span class="adm-page-chip">${esc(fmtVer(v.version || '?'))} <b>${esc(fmtDate(v.created_at))}</b></span>`).join('')}</div>`
      : '';
    const safeUrl = safeHttpUrl(w.url);
    const syncTime = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    box.innerHTML = `${metricCards}${chartHtml}<dl class="adm-diag">
      <div class="adm-diag-item"><dt>App</dt><dd class="adm-diag-ok">${esc(w.owner)}/${esc(w.name)}</dd></div>
      <div class="adm-diag-item"><dt>Versi Aktif</dt><dd>${esc(fmtVer(w.active_version))}</dd></div>
      <div class="adm-diag-item"><dt>Realtime Sync</dt><dd><span class="adm-wm-live"><i></i>Live · ${esc(syncTime)}</span></dd></div>
      <div class="adm-diag-item"><dt>URL Live</dt><dd>${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" style="color:var(--accent-strong);text-decoration:none">${esc(safeUrl)}</a>` : '—'}</dd></div>
    </dl>${vList}`;

    if (chartRes.config) {
      attachInteractiveChart($('adm-wm-chart-host'), chartRes.config);
    }

    box.querySelectorAll('[data-wm-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.wasmerTab = btn.dataset.wmTab || 'requests';
        paintWasmerBox(false);
      });
    });
  }

  async function loadWasmer(silent = false) {
    const box = $('adm-wasmer-box');
    if (!box) return;
    const range = $('adm-wasmer-range')?.value || '30d';
    if (!silent) box.innerHTML = '<span class="adm-muted">Menghubungi Wasmer GraphQL API…</span>';
    try {
      const res = await fetch('/api/admin?action=wasmer&range=' + encodeURIComponent(range), {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json().catch(() => ({ status: 'error', message: 'Respons server tidak valid.' }));
      if (res.status === 401) { showLogin(); throw new Error(data.message || 'Sesi berakhir.'); }
      if (!res.ok || data.status === 'error') throw new Error(data.message || 'Gagal mengambil data Wasmer.');
      const w = data.wasmer || {};
      if (!w.configured) {
        const dk = w.debug_keys || {};
        box.innerHTML = `<p class="adm-muted">${esc(w.message || 'COY_WASMER_TOKEN belum diisi.')}</p>
          <p class="adm-muted" style="margin-top:8px">Env var yang disarankan (bebas reserved prefix): <code>COY_WASMER_TOKEN</code> + <code>COY_WASMER_OWNER</code> (mis. <code>zcouriousel28</code>).</p>
          <p class="adm-muted" style="margin-top:6px">Cek runtime: COY_WASMER_TOKEN=<code>${dk.coy_token ? 'ada' : 'kosong'}</code> · WASMER_API_TOKEN(getenv/env/server)=<code>${dk.getenv ? '1' : '0'}/${dk.env ? '1' : '0'}/${dk.server ? '1' : '0'}</code></p>`;
        return;
      }
      if (!w.ok) {
        box.innerHTML = `<p class="adm-error" style="margin:0">${esc(w.message || 'Gagal mengambil data Wasmer.')}</p>`;
        return;
      }
      state.wasmerData = w;
      paintWasmerBox(silent);
    } catch (err) {
      if (!silent) box.innerHTML = `<p class="adm-error" style="margin:0">${esc(err.message)}</p>`;
    }
  }

  function renderCourses() {
    const list = $('adm-course-list');
    if (!list) return;
    if (!state.courses.length) {
      list.innerHTML = '<p class="adm-muted">Belum ada kursus. Klik <strong>Tambah Kursus</strong> untuk menambahkan.</p>';
      return;
    }
    list.innerHTML = state.courses.map((c, idx) => `
      <div class="adm-cm-card">
        <div>
          <div class="adm-cm-card-head">
            <span class="adm-cm-ico"><i data-lucide="${esc(c.icon || 'book-open')}"></i></span>
            ${c.hidden ? '<span class="adm-badge-err">Disembunyikan</span>' : '<span class="adm-badge-ok">Tampil</span>'}
          </div>
          <h4>${esc(c.title)}</h4>
          <p>${esc(c.category || 'Umum')} · ${esc(c.semester || '')} · ${esc(c.level || '')}</p>
          <p>${esc(c.description || '')}</p>
        </div>
        <div class="adm-cm-actions">
          ${(c.id === 'programming' || c.id === 'discrete') ? `<button type="button" class="adm-btn adm-btn-accent adm-btn-sm" data-c-open="${esc(c.id)}"><i data-lucide="folder-open"></i><span>Buka Materi</span></button>` : ''}
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-c-edit="${idx}">Edit Info</button>
          <button type="button" class="adm-btn adm-btn-ghost adm-btn-sm" data-c-toggle="${idx}">${c.hidden ? 'Tampilkan' : 'Sembunyikan'}</button>
          ${c.custom ? `<button type="button" class="adm-btn adm-btn-danger-soft adm-btn-sm" data-c-del="${idx}">Hapus</button>` : ''}
        </div>
      </div>`).join('');

    list.querySelectorAll('[data-c-open]').forEach(btn => {
      btn.addEventListener('click', () => enterCoursePage(btn.dataset.cOpen));
    });
    list.querySelectorAll('[data-c-toggle]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const i = Number(btn.dataset.cToggle);
        state.courses[i].hidden = !state.courses[i].hidden;
        await persistCourses();
      });
    });
    list.querySelectorAll('[data-c-edit]').forEach(btn => {
      btn.addEventListener('click', () => openCourseForm(Number(btn.dataset.cEdit)));
    });
    list.querySelectorAll('[data-c-del]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const i = Number(btn.dataset.cDel);
        if (!confirm(`Hapus kursus "${state.courses[i].title}"?`)) return;
        state.courses.splice(i, 1);
        await persistCourses();
      });
    });
    icons();
  }

  function showCourseHub() {
    state.activeCourseId = '';
    if ($('cm-hub-view')) $('cm-hub-view').hidden = false;
    if ($('cm-course-view')) $('cm-course-view').hidden = true;
  }

  async function enterCoursePage(courseId) {
    state.activeCourseId = courseId;
    if (!state.contentTracks.length) {
      await loadContentTracks();
    }
    const course = state.courses.find(c => c.id === courseId);
    $('cm-course-title').textContent = course ? course.title : courseId;
    $('cm-course-sub').textContent = course ? (course.description || 'Edit seluruh isi modul kursus ini.') : '';
    $('cm-hub-view').hidden = true;
    $('cm-course-view').hidden = false;

    const tabs = $('cm-track-tabs');
    if (courseId === 'discrete') {
      tabs.hidden = true;
      selectCourseTrack('discrete');
    } else {
      const progTracks = state.contentTracks.filter(t => t.id !== 'discrete');
      tabs.hidden = false;
      tabs.innerHTML = progTracks.map(t => `<button type="button" class="adm-pill" data-cm-track="${esc(t.id)}">${esc(t.label)} (${t.modules.length})</button>`).join('');
      tabs.querySelectorAll('[data-cm-track]').forEach(btn => {
        btn.addEventListener('click', () => selectCourseTrack(btn.dataset.cmTrack));
      });
      if (progTracks.length) selectCourseTrack(progTracks[0].id);
    }
    icons();
  }

  function selectCourseTrack(trackId) {
    state.activeTrackId = trackId;
    document.querySelectorAll('[data-cm-track]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.cmTrack === trackId);
    });
    const track = state.contentTracks.find(t => t.id === trackId);
    const modlist = $('cm-modlist');
    if (!modlist) return;
    const mods = track ? track.modules : [];
    modlist.innerHTML = mods.map((m, i) => `
      <button type="button" class="adm-cm-mod" data-cm-mod="${esc(m.path)}">
        <span>${i + 1}. ${esc(m.title)}</span>
        <small>${esc(m.level || '')}</small>
      </button>`).join('');
    modlist.querySelectorAll('[data-cm-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        modlist.querySelectorAll('.adm-cm-mod').forEach(b => b.classList.toggle('is-active', b === btn));
        loadContentModule(btn.dataset.cmMod);
      });
    });
    if (mods.length) {
      const firstBtn = modlist.querySelector('.adm-cm-mod');
      if (firstBtn) firstBtn.classList.add('is-active');
      loadContentModule(mods[0].path);
    }
  }

  function openCourseForm(idx = -1) {
    const form = $('adm-course-form');
    if (!form) return;
    const c = idx >= 0 ? state.courses[idx] : { id: '', title: '', category: 'Umum', semester: 'Semester 1', level: 'Dasar', route: '', icon: 'book-open', accent: 'emerald', highlights: [], description: '', hidden: false };
    $('cf-index').value = String(idx);
    $('cf-id').value = c.id || '';
    $('cf-id').readOnly = idx >= 0 && !c.custom;
    $('cf-title').value = c.title || '';
    $('cf-category').value = c.category || '';
    $('cf-semester').value = c.semester || '';
    $('cf-level').value = c.level || '';
    $('cf-route').value = c.route || '';
    $('cf-icon').value = c.icon || 'book-open';
    $('cf-accent').value = c.accent === 'teal' ? 'teal' : 'emerald';
    $('cf-highlights').value = Array.isArray(c.highlights) ? c.highlights.join(', ') : '';
    $('cf-desc').value = c.description || '';
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function loadCourses() {
    try {
      const data = await api('courses');
      state.courses = Array.isArray(data.courses) ? data.courses : [];
      renderCourses();
    } catch (err) {
      if ($('adm-course-list')) $('adm-course-list').innerHTML = `<p class="adm-error" style="margin:0">${esc(err.message)}</p>`;
    }
  }

  async function persistCourses() {
    try {
      const data = await api('save_courses', {
        method: 'POST',
        body: JSON.stringify({ courses: state.courses }),
      });
      state.courses = Array.isArray(data.courses) ? data.courses : state.courses;
      renderCourses();
      toast(data.message || 'Kursus disimpan.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadContentTracks() {
    try {
      const data = await api('content_list');
      state.contentTracks = Array.isArray(data.tracks) ? data.tracks : [];
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadContentModule(path) {
    if (!path) return;
    state.contentPath = path;
    const wrap = $('ce-editor-wrap');
    if (wrap) wrap.hidden = false;
    $('ce-err').hidden = true;
    try {
      const res = await fetch('/api/admin?action=content_get&path=' + encodeURIComponent(path), { credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok || data.status === 'error') throw new Error(data.message || 'Gagal memuat modul.');
      state.contentObj = data.content || {};
      const c = state.contentObj;
      $('ce-title').value = c.title || '';
      $('ce-level').value = c.level || '';
      $('ce-analogy').value = (c.concept && typeof c.concept.analogy === 'string') ? c.concept.analogy : '';
      $('ce-json').value = JSON.stringify(c, null, 2);
      const badge = $('ce-badge');
      if (badge) {
        badge.textContent = data.is_override ? 'Edited (Override)' : 'Default Repo';
        badge.style.color = data.is_override ? '#6ee7b7' : '';
      }
      icons();
    } catch (err) {
      $('ce-err').textContent = err.message;
      $('ce-err').hidden = false;
    }
  }

  function syncQuickFieldsToJson() {
    try {
      const obj = JSON.parse($('ce-json').value);
      obj.title = $('ce-title').value.trim();
      obj.level = $('ce-level').value.trim();
      if (!obj.concept || typeof obj.concept !== 'object') obj.concept = {};
      if ($('ce-analogy').value.trim() !== '' || obj.concept.analogy) {
        obj.concept.analogy = $('ce-analogy').value.trim();
      }
      $('ce-json').value = JSON.stringify(obj, null, 2);
      $('ce-err').hidden = true;
    } catch {}
  }

  async function saveContentModule() {
    $('ce-err').hidden = true;
    let parsed;
    try {
      parsed = JSON.parse($('ce-json').value);
    } catch (err) {
      $('ce-err').textContent = 'Format JSON belum valid: ' + err.message;
      $('ce-err').hidden = false;
      return;
    }
    try {
      const data = await api('content_save', {
        method: 'POST',
        body: JSON.stringify({ path: state.contentPath, content: parsed }),
      });
      toast(data.message, 'success');
      const badge = $('ce-badge');
      if (badge) { badge.textContent = 'Edited (Override)'; badge.style.color = '#6ee7b7'; }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function resetContentModule() {
    if (!state.contentPath || !confirm('Kembalikan modul ini ke isi bawaan repo?')) return;
    try {
      const data = await api('content_reset', {
        method: 'POST',
        body: JSON.stringify({ path: state.contentPath }),
      });
      toast(data.message, 'success');
      await loadContentModule(state.contentPath);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadCompiler() {
    const box = $('adm-compiler-box');
    if (!box) return;
    box.innerHTML = '<span class="adm-muted">Mengecek api.onlinecompiler.io…</span>';
    try {
      const data = await api('compiler');
      const c = data.compiler || {};
      const h = c.health || null;
      const u = c.usage || null;
      if (!h) {
        box.innerHTML = `<p class="adm-error" style="margin:0">OnlineCompiler tidak dapat dijangkau: ${esc(c.health_error || 'unknown')}</p>`;
        return;
      }
      const ch = h.checks || {};
      const okCls = v => v === 'ok' ? 'adm-diag-ok' : 'adm-diag-bad';
      const st = c.stats || null;
      let statsHtml = '';
      if (st) {
        const langColor = { java: '#f59e0b', cpp: '#38bdf8', python: '#34d399', sql: '#a78bfa', rust: '#f97316' };
        const langLabel = { java: 'Java', cpp: 'C++', python: 'Python', sql: 'SQL (SQLite)', rust: 'Rust' };
        const daily = Array.isArray(st.daily) ? st.daily : [];
        const maxD = Math.max(1, ...daily.map(d => (d.success || 0) + (d.error || 0)));
        const bars = daily.map((d, i) => {
          const tot = (d.success || 0) + (d.error || 0);
          const pct = tot > 0 ? Math.max(10, Math.round((tot / maxD) * 100)) : 4;
          const okP = tot > 0 ? (d.success / tot) * 100 : 0;
          const erP = tot > 0 ? (d.error / tot) * 100 : 0;
          const lbl = (i === 0 || i === 6 || i === daily.length - 1) ? d.label : '';
          return `<div class="adm-oc-bcol" title="${esc(d.date)} · Success: ${d.success}, Error: ${d.error}">
            <div class="adm-oc-btrack"><div class="adm-oc-bar" style="height:${pct}%">
              ${tot > 0 ? `<span class="adm-oc-ok" style="height:${okP}%"></span><span class="adm-oc-err" style="height:${erP}%"></span>` : ''}
            </div></div>
            <span class="adm-oc-blbl">${esc(lbl)}</span>
          </div>`;
        }).join('');

        const langs = Array.isArray(st.languages) ? st.languages : [];
        const langsHtml = langs.length
          ? langs.map(l => `<div class="adm-oc-lang-row">
              <div class="adm-oc-lang-top"><span><i class="adm-dot" style="background:${langColor[l.language] || '#c9a7c7'};margin-right:6px"></i>${esc(langLabel[l.language] || l.language.toUpperCase())}</span><span>${l.pct}%</span></div>
              <div class="adm-oc-track"><span class="adm-oc-fill" style="width:${l.pct}%;background:${langColor[l.language] || '#c9a7c7'}"></span></div>
            </div>`).join('')
          : '<p class="adm-muted">Belum ada eksekusi kode tercatat.</p>';

        const recent = Array.isArray(st.recent) ? st.recent : [];
        const recentHtml = recent.length
          ? `<div class="adm-oc-table-wrap"><table class="adm-oc-table">
              <thead><tr><th>Run</th><th>Language</th><th>Status</th><th>Time</th><th>Source</th><th>When</th></tr></thead>
              <tbody>${recent.map(r => `<tr>
                <td>#${Number(r.id || 0)}</td>
                <td><i class="adm-dot" style="background:${langColor[r.language] || '#c9a7c7'};margin-right:6px"></i>${esc(langLabel[r.language] || r.language)}</td>
                <td><span class="${r.status === 'success' ? 'adm-badge-ok' : 'adm-badge-err'}">${r.status === 'success' ? 'Success' : 'Error'}</span></td>
                <td>${Number(r.duration_ms || 0)} ms</td>
                <td>${esc(r.source || 'Terminal')}</td>
                <td class="adm-muted">${esc(fmtDate(r.at))}</td>
              </tr>`).join('')}</tbody>
            </table></div>`
          : '';

        statsHtml = `<div class="adm-wasmer-metrics" style="margin-top:14px">
          <div class="adm-wm-card" style="cursor:default"><span>Runs</span><strong>${Number(st.total_runs || 0).toLocaleString('id-ID')}</strong><small>Total eksekusi kode COY</small></div>
          <div class="adm-wm-card" style="cursor:default"><span>Success Rate</span><strong>${Number(st.success_rate || 0).toFixed(1)}%</strong><small>${Number(st.error_runs || 0)} errors</small></div>
          <div class="adm-wm-card" style="cursor:default"><span>Median Run Time</span><strong>${Number(st.median_ms || 0)} ms</strong><small>Rata-rata tengah durasi</small></div>
          <div class="adm-wm-card" style="cursor:default"><span>Sandbox Health</span><strong class="${okCls(h.status)}">${esc(String(h.status || '').toUpperCase())}</strong><small>Latency: ${esc(h.run_seconds != null ? h.run_seconds + ' s' : '—')}</small></div>
        </div>
        <div class="adm-oc-grid">
          <div class="adm-oc-panel">
            <div class="adm-wm-chart-head"><strong>Runs per day (14 hari)</strong><div class="adm-wm-legend"><span><i class="adm-dot" style="background:#e8774e"></i>Success</span><span><i class="adm-dot" style="background:#f43f5e"></i>Error</span></div></div>
            <div class="adm-oc-bars">${bars}</div>
          </div>
          <div class="adm-oc-panel">
            <strong style="font-size:13px">Languages</strong>
            <div class="adm-oc-lang">${langsHtml}</div>
          </div>
        </div>${recentHtml}`;
      }

      let usageHtml = '';
      if (u && typeof u.submissions !== 'undefined' && typeof u.monthly_limit !== 'undefined') {
        const used = Number(u.submissions || 0);
        const limit = Number(u.monthly_limit || 1);
        const pct = Math.min(100, Math.round((used / limit) * 100));
        usageHtml = `<div style="margin-top:12px">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
            <span>Kuota OnlineCompiler bulan ini</span>
            <strong>${used.toLocaleString('id-ID')} / ${limit.toLocaleString('id-ID')} (${pct}%)</strong>
          </div>
          <div class="adm-dev-bar" style="margin:0"><span class="adm-dev-seg adm-c-mob" style="width:${pct}%"></span></div>
        </div>`;
      }
      box.innerHTML = `<dl class="adm-diag">
        <div class="adm-diag-item"><dt>Status Global</dt><dd class="${okCls(h.status)}">${esc(String(h.status || '').toUpperCase())}</dd></div>
        <div class="adm-diag-item"><dt>Database / Queue / Sandbox</dt><dd class="${okCls(ch.sandbox)}">${esc(ch.database || '—')} · ${esc(ch.queue || '—')} · ${esc(ch.sandbox || '—')}</dd></div>
      </dl>${usageHtml}${statsHtml}`;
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
        switchTab(resolveInitialTab(), false);
        await loadStatus();
        toast('Berhasil masuk ke COY Control.', 'success');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
        const card = $('adm-login-view')?.querySelector('.adm-auth-card');
        if (card) {
          card.classList.remove('is-shake');
          void card.offsetWidth;
          card.classList.add('is-shake');
        }
        $('adm-password')?.select();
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
    $('adm-wasmer-range')?.addEventListener('change', loadWasmer);
    $('adm-compiler-refresh')?.addEventListener('click', loadCompiler);
    $('cm-back-btn')?.addEventListener('click', showCourseHub);
    $('cm-add-mod-btn')?.addEventListener('click', () => {
      const f = $('cm-add-mod-form');
      if (f) { f.hidden = !f.hidden; if (!f.hidden) $('nm-title')?.focus(); }
    });
    $('nm-cancel')?.addEventListener('click', () => { if ($('cm-add-mod-form')) $('cm-add-mod-form').hidden = true; });
    $('cm-add-mod-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const title = $('nm-title').value.trim();
      const level = $('nm-level').value;
      if (!title || !state.activeTrackId) return;
      try {
        const data = await api('content_add_module', {
          method: 'POST',
          body: JSON.stringify({ track_id: state.activeTrackId, title, level }),
        });
        toast(data.message, 'success');
        $('nm-title').value = '';
        $('cm-add-mod-form').hidden = true;
        await loadContentTracks();
        selectCourseTrack(state.activeTrackId);
        if (data.module && data.module.path) {
          const btn = document.querySelector(`[data-cm-mod="${data.module.path}"]`);
          if (btn) {
            document.querySelectorAll('.adm-cm-mod').forEach(b => b.classList.toggle('is-active', b === btn));
            btn.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          await loadContentModule(data.module.path);
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    ['ce-title', 'ce-level', 'ce-analogy'].forEach(id => $(id)?.addEventListener('input', syncQuickFieldsToJson));
    $('ce-format')?.addEventListener('click', () => {
      try {
        $('ce-json').value = JSON.stringify(JSON.parse($('ce-json').value), null, 2);
        $('ce-err').hidden = true;
      } catch (err) {
        $('ce-err').textContent = 'JSON tidak valid: ' + err.message;
        $('ce-err').hidden = false;
      }
    });
    $('ce-save')?.addEventListener('click', saveContentModule);
    $('ce-reset')?.addEventListener('click', resetContentModule);
    $('adm-course-add')?.addEventListener('click', () => openCourseForm(-1));
    $('cf-cancel')?.addEventListener('click', () => { if ($('adm-course-form')) $('adm-course-form').hidden = true; });
    $('adm-course-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const idx = Number($('cf-index').value);
      const id = $('cf-id').value.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '');
      const title = $('cf-title').value.trim();
      if (!id || !title) { toast('ID dan Judul kursus wajib diisi.', 'error'); return; }
      const item = {
        ...(idx >= 0 ? state.courses[idx] : { custom: true, type: 'custom', tracking: 'none', unitLabel: 'modul', hidden: false }),
        id,
        title,
        category: $('cf-category').value.trim(),
        semester: $('cf-semester').value.trim(),
        level: $('cf-level').value.trim(),
        route: $('cf-route').value.trim() || ('/course/' + id),
        icon: $('cf-icon').value.trim() || 'book-open',
        accent: $('cf-accent').value,
        highlights: $('cf-highlights').value.split(',').map(s => s.trim()).filter(Boolean),
        description: $('cf-desc').value.trim(),
      };
      if (idx >= 0) state.courses[idx] = item;
      else state.courses.push(item);
      $('adm-course-form').hidden = true;
      await persistCourses();
    });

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
        state.chartGranularity = naturalGranularityForRange(state.analyticsRange);
        document.querySelectorAll('[data-an-range]').forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        syncMonthsPickerUI();
        renderAnalytics();
      });
    });

    const applyCustomMonths = val => {
      const m = Math.max(1, Math.min(36, parseInt(String(val || '6'), 10) || 6));
      state.customMonths = m;
      try { localStorage.setItem(MONTHS_KEY, String(m)); } catch {}
      syncMonthsPickerUI();
      renderAnalytics();
    };

    document.querySelectorAll('[data-mp-val]').forEach(ch => {
      ch.addEventListener('click', () => applyCustomMonths(ch.dataset.mpVal));
    });

    $('adm-months-input')?.addEventListener('change', e => applyCustomMonths(e.target.value));
    $('adm-months-input')?.addEventListener('input', e => {
      const raw = parseInt(e.target.value, 10);
      if (Number.isFinite(raw) && raw >= 1 && raw <= 36) {
        applyCustomMonths(raw);
      }
    });

    document.querySelectorAll('[data-gran]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.chartGranularity = btn.dataset.gran || 'daily';
        renderAnalytics();
      });
    });

    syncMonthsPickerUI();
  }

  bindEvents();
  icons();
  if (body.dataset.configured === '1' && body.dataset.loggedIn === '1') {
    const initialTab = resolveInitialTab();
    switchTab(initialTab, false);
    loadStatus().catch(err => toast(err.message, 'error'));
  }
  window.addEventListener('hashchange', () => {
    const hashTab = String(location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (hashTab && TAB_META[hashTab] && hashTab !== state.activeTab) {
      switchTab(hashTab, false);
    }
  });
})();
