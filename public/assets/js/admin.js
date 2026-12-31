(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const body = document.body;
  const icons = () => window.lucide && lucide.createIcons();

  let state = {
    config: null,
    effectiveOnline: true,
    envMaintenance: false,
    visitorStats: null,
    analyticsRange: 'today',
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
    $('adm-logout').hidden = true;
  }

  function showDashboard() {
    $('adm-login-view').hidden = true;
    $('adm-dashboard').hidden = false;
    $('adm-logout').hidden = false;
  }

  function fmtDate(iso) {
    if (!iso) return 'Belum pernah';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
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

  function applyConfig(cfg, effectiveOnline, envMaintenance) {
    state.config = cfg;
    state.effectiveOnline = effectiveOnline;
    state.envMaintenance = envMaintenance;

    $('adm-env-alert').hidden = !envMaintenance;

    const powerCard = $('adm-power-card');
    const powerBtn = $('adm-power-btn');
    powerCard.classList.toggle('is-offline', !effectiveOnline);
    $('adm-status-label').textContent = effectiveOnline ? 'ONLINE' : (envMaintenance ? 'OFFLINE (ENV)' : 'OFFLINE');
    $('adm-power-title').textContent = effectiveOnline ? 'Situs Sedang Aktif & Dapat Diakses' : 'Situs Dalam Mode Pemeliharaan';
    $('adm-power-desc').textContent = effectiveOnline
      ? 'Pengunjung dapat membuka seluruh halaman dan API sesuai fitur yang diaktifkan.'
      : 'Pengunjung publik menerima halaman pemeliharaan (HTTP 503). Halaman /admin tetap dapat diakses.';
    $('adm-power-btn-label').textContent = cfg.site_enabled ? 'Matikan Situs' : 'Nyalakan Situs';
    powerBtn.disabled = false;
    $('adm-updated-at').textContent = fmtDate(cfg.updated_at);

    document.querySelectorAll('[data-feature]').forEach(btn => {
      const key = btn.dataset.feature;
      btn.setAttribute('aria-checked', cfg.features && cfg.features[key] ? 'true' : 'false');
    });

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

  function renderDiagnostics(d) {
    const dl = $('adm-diag');
    if (!dl || !d) return;
    const tools = d.local_tools || {};
    const toolList = Object.entries(tools).filter(([, ok]) => ok).map(([k]) => k.toUpperCase()).join(', ') || 'Tidak ada';
    const st = (state.visitorStats && state.visitorStats.storage) || null;
    const stText = st
      ? `${st.location}${st.file} · ${st.writable ? 'Writable' : 'Read-only'}`
      : '—';
    const items = [
      { k: 'PHP Runtime', v: d.php_version + ' (' + d.os + ')', cls: '' },
      { k: 'Compiler API Key', v: d.compiler_api_key ? 'Terpasang' : 'Belum diisi', cls: d.compiler_api_key ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Runner Lokal', v: toolList, cls: '' },
      { k: 'Konten', v: `${d.content?.courses ?? 0} kursus · ${d.content?.languages ?? 0} bahasa · ${d.content?.modules ?? 0} modul`, cls: '' },
      { k: 'Folder Storage', v: d.storage_writable ? 'Writable' : 'Read-only', cls: d.storage_writable ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Tracking File', v: stText, cls: st && st.writable ? 'adm-diag-ok' : 'adm-diag-bad' },
      { k: 'Cache Rate Limit', v: `${d.ratelimit_usage?.files ?? 0} file (${fmtBytes(d.ratelimit_usage?.bytes ?? 0)})`, cls: '' },
      { k: 'Folder Temp', v: `${d.temp_usage?.files ?? 0} file (${fmtBytes(d.temp_usage?.bytes ?? 0)})`, cls: '' },
    ];
    dl.innerHTML = items.map(it => `<div class="adm-diag-item"><dt>${it.k}</dt><dd class="${it.cls}">${it.v}</dd></div>`).join('');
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

    $('adm-an-tz').textContent = s.timezone || 'WIB (UTC+7)';
    $('adm-kpi-views').textContent = Number(views || 0).toLocaleString('id-ID');
    $('adm-kpi-views-sub').textContent = range === 'today' ? 'Hari ini' : (range === 'week' ? '7 hari terakhir' : 'Total tercatat');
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

    const chart = $('adm-hourly-chart');
    chart.innerHTML = hourly.map((val, h) => {
      const hh = String(h).padStart(2, '0');
      const isPeak = peak.hour === h && val > 0;
      const heightPct = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 4;
      const showLbl = h % 3 === 0 || isPeak || h === 23;
      return `
        <div class="adm-bar-col${isPeak ? ' is-peak' : ''}" title="${hh}:00 WIB — ${val} kunjungan">
          <span class="adm-bar-tip">${hh}:00 · ${val}</span>
          <div class="adm-bar-track">
            <div class="adm-bar${val > 0 ? ' has-data' : ''}${isPeak ? ' is-peak' : ''}" style="height:${heightPct}%"></div>
          </div>
          <span class="adm-bar-label">${showLbl ? hh : ''}</span>
        </div>`;
    }).join('');

    const pages = Array.isArray(s.top_pages) ? s.top_pages : [];
    const listEl = $('adm-top-pages-list');
    if (pages.length) {
      const labels = {
        home: 'Beranda',
        course: 'Mode Materi',
        'mode-kuis': 'Mode Kuis',
        quiz: 'Ujian CBT',
        flexing: 'Flexing',
        settings: 'Settings',
      };
      listEl.innerHTML = pages.map(p => `<span class="adm-page-chip">${labels[p.page] || p.page} <b>${p.views}</b></span>`).join('');
    } else {
      listEl.innerHTML = '<span class="adm-muted">Belum ada data kunjungan.</span>';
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

  function openConfirm() {
    $('adm-confirm').hidden = false;
    icons();
  }
  function closeConfirm() {
    $('adm-confirm').hidden = true;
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

  function bindEvents() {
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
        toast('Berhasil masuk ke Control Panel.', 'success');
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

    $('adm-power-btn')?.addEventListener('click', () => {
      if (!state.config) return;
      if (state.config.site_enabled) {
        openConfirm();
      } else {
        toggleSite(true);
      }
    });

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
        if (sw.id === 'adm-ann-enabled') renderAnnouncementPreview();
      });
    });

    $('adm-ann-type')?.addEventListener('change', renderAnnouncementPreview);
    $('adm-ann-msg')?.addEventListener('input', renderAnnouncementPreview);

    $('adm-save-btn')?.addEventListener('click', async () => {
      const btn = $('adm-save-btn');
      btn.disabled = true;
      try {
        const data = await api('save', {
          method: 'POST',
          body: JSON.stringify(collectForm()),
        });
        applyConfig(data.config, data.effective_online, data.env_maintenance);
        toast(data.message, 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    $('adm-refresh')?.addEventListener('click', async () => {
      try {
        await loadStatus();
        toast('Status diperbarui.');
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
