'use strict';

/**
 * COY — Flexing & Recent Activity (Beta)
 *  1) Auto-tracking waktu belajar aktif per detik (hanya saat tab terlihat) -> localStorage
 *  2) Study Activity Heatmap (6 bulan) + tooltip hover/klik/tap
 *  3) Recent Activity (dicatat dari modul yang dibuka & kuis CBT)
 *  4) Study COY Studio: generator Flex Card (canvas 1080px, lokal)
 *
 * Dimuat SEBELUM app.js. Memakai helper global app.js (icons, toast, navigate, CoySettings) hanya saat dipanggil.
 * Saat fitur dimatikan di Settings: timer dihentikan, data di memori dilepas, dan grid/daftar dikosongkan dari DOM.
 */
const CoyFlex = (() => {
  const K_DAYS = 'coy_study_secs';        // { 'YYYY-MM-DD': detik }
  const K_HOURS = 'coy_study_hours';      // [24 detik per jam]
  const K_SUBJ = 'coy_study_subjects';    // { subject: detik }
  const K_QUIZ = 'coy_flex_quiz';         // { n, sum }
  const K_ACT = 'coy_recent_activity';    // [{ title, subject, category, badge, href, at }]
  const K_EXP = 'coy_recent_expanded';
  const WINDOW_DAYS = 182;                // "6 bulan"
  const MAX_ACT = 8;
  const FLUSH_MS = 15000;

  const $ = id => document.getElementById(id);
  const ls = {
    get(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v === null || v === undefined ? fallback : v; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = msg => { if (typeof toast === 'function') toast(msg); };
  const paintIcons = () => { if (typeof icons === 'function') icons(); };
  const n0 = v => Number(v).toLocaleString('en-US');

  let enabled = true;
  let loaded = false;
  let days = {}, hours = [], subjects = {}, quiz = { n: 0, sum: 0 }, activity = [];
  let timer = null, dirty = false, lastFlush = 0, curKey = '', view = '', lastSubject = '';
  let expanded = ls.get(K_EXP, true) !== false;
  let tipTimer = 0;

  // ====================================================================
  // Data
  // ====================================================================
  const pad2 = n => String(n).padStart(2, '0');
  const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const parseKey = key => { const p = key.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const level = mins => (mins <= 0 ? 0 : mins < 15 ? 1 : mins < 30 ? 2 : mins < 60 ? 3 : 4);
  const minsOf = key => Math.floor((days[key] || 0) / 60);

  function load() {
    if (loaded) return;
    const raw = ls.get(K_DAYS, {});
    days = {};
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 400);
    if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(k => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && parseKey(k) >= cutoff && Number(raw[k]) > 0) days[k] = Math.min(86400, Number(raw[k])); });
    }
    const h = ls.get(K_HOURS, []);
    hours = Array.from({ length: 24 }, (_, i) => Math.max(0, Number(Array.isArray(h) ? h[i] : 0) || 0));
    const sb = ls.get(K_SUBJ, {});
    subjects = sb && typeof sb === 'object' ? sb : {};
    const q = ls.get(K_QUIZ, { n: 0, sum: 0 });
    quiz = { n: Number(q.n) || 0, sum: Number(q.sum) || 0 };
    const a = ls.get(K_ACT, []);
    activity = Array.isArray(a) ? a.filter(x => x && x.title).slice(0, MAX_ACT) : [];
    curKey = dateKey();
    loaded = true;
  }

  function flush() {
    if (!loaded || !dirty) return;
    ls.set(K_DAYS, days); ls.set(K_HOURS, hours); ls.set(K_SUBJ, subjects);
    dirty = false; lastFlush = Date.now();
  }

  function release() {
    days = {}; hours = []; subjects = {}; activity = []; quiz = { n: 0, sum: 0 };
    loaded = false; dirty = false;
  }

  function stats() {
    const now = new Date();
    const todayKey = dateKey(now);
    const todaySecs = days[todayKey] || 0;
    const cutoff = new Date(now); cutoff.setHours(0, 0, 0, 0); cutoff.setDate(cutoff.getDate() - (WINDOW_DAYS - 1));
    let total6 = 0, active6 = 0, totalMonth = 0, activeMonth = 0;
    Object.keys(days).forEach(k => {
      const d = parseKey(k); const m = Math.floor(days[k] / 60);
      if (d >= cutoff && d <= now) { total6 += m; if (m >= 1) active6++; }
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d <= now) { totalMonth += m; if (m >= 1) activeMonth++; }
    });
    let streak = 0;
    const c = new Date(now);
    if (minsOf(todayKey) < 1) c.setDate(c.getDate() - 1);
    while (minsOf(dateKey(c)) >= 1) { streak++; c.setDate(c.getDate() - 1); }
    return { todayMins: Math.floor(todaySecs / 60), remSecs: todaySecs % 60, total6, active6, totalMonth, activeMonth, streak };
  }

  function topSubject() {
    const e = Object.entries(subjects).sort((a, b) => b[1] - a[1])[0];
    if (e) return e[0];
    const c = {};
    activity.filter(a => a.category === 'Study Mode').forEach(a => { c[a.subject] = (c[a.subject] || 0) + 1; });
    const f = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return f ? f[0] : '—';
  }

  function peakWindow() {
    if (!hours.length || hours.every(v => v === 0)) return '—';
    let best = 0, bestAt = 0;
    for (let s = 0; s < 24; s++) {
      const sum = hours[s] + hours[(s + 1) % 24] + hours[(s + 2) % 24];
      if (sum > best) { best = sum; bestAt = s; }
    }
    return `${pad2(bestAt)}:00 – ${pad2((bestAt + 3) % 24)}:00`;
  }

  const quizLine = () => (quiz.n ? `${quiz.n} Completed • ${Math.round(quiz.sum / quiz.n)}% Avg` : 'Belum ada kuis selesai');

  // ====================================================================
  // Heatmap
  // ====================================================================
  const fullDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  function renderHeatmaps() {
    const grids = document.querySelectorAll('.coy-heatmap-grid');
    if (!grids.length || !enabled || !loaded) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayKey = dateKey(today);
    const start = new Date(today);
    start.setDate(start.getDate() - (WINDOW_DAYS - 1));
    start.setDate(start.getDate() - start.getDay()); // mulai hari Minggu

    grids.forEach(grid => {
      const frag = document.createDocumentFragment();
      const monthFrag = document.createDocumentFragment();
      const cursor = new Date(start);
      let col = 0, lastMonth = -1;
      while (cursor <= today) {
        const key = dateKey(cursor);
        const secs = days[key] || 0;
        const cell = document.createElement('div');
        cell.className = 'coy-cell' + (key === todayKey ? ' is-today' : '');
        cell.dataset.k = key;
        cell.dataset.level = String(level(Math.floor(secs / 60)));
        if (cursor.getDay() === 0) {
          if (cursor.getMonth() !== lastMonth && (cursor.getDate() <= 7 || col === 0)) {
            if (!(col === 0 && cursor.getDate() > 20)) {
              const lbl = document.createElement('span');
              lbl.textContent = cursor.toLocaleDateString('en-US', { month: 'short' });
              lbl.style.left = `calc(var(--flx-step, 17px) * ${col})`;
              monthFrag.appendChild(lbl);
            }
            lastMonth = cursor.getMonth();
          }
          col++;
        }
        frag.appendChild(cell);
        cursor.setDate(cursor.getDate() + 1);
      }
      grid.replaceChildren(frag);
      const months = grid.parentElement && grid.parentElement.querySelector('.heatmap-months');
      if (months) months.replaceChildren(monthFrag);
      const box = grid.closest('.heatmap-scroll-box');
      if (box) box.scrollLeft = box.scrollWidth;
    });
    updateNumbers();
  }

  function clearHeatmaps() {
    document.querySelectorAll('.coy-heatmap-grid').forEach(g => g.replaceChildren());
    document.querySelectorAll('.heatmap-months').forEach(g => g.replaceChildren());
    document.querySelectorAll('.recent-activity-list').forEach(l => l.replaceChildren());
    hideTip();
  }

  function updateNumbers() {
    const s = stats();
    const set = (sel, text) => document.querySelectorAll(sel).forEach(el => { el.textContent = text; });
    set('.flex-today-mins', s.todayMins);
    set('.flex-today-secs', `${s.remSecs}s`);
    set('.flex-streak-days', s.streak);
    set('.flex-total-mins', n0(s.total6));
  }

  function paintToday() {
    const key = dateKey();
    const lv = String(level(minsOf(key)));
    document.querySelectorAll('.coy-heatmap-grid .coy-cell.is-today').forEach(c => { c.dataset.level = lv; });
  }

  // ---- Tooltip: hover (mouse) + klik/tap (layar sentuh) ----
  function tipEl() { return $('coyHeatmapTooltip'); }
  function hideTip() {
    clearTimeout(tipTimer);
    const tip = tipEl();
    if (tip) { tip.classList.remove('show'); tip.setAttribute('aria-hidden', 'true'); }
    document.querySelectorAll('.coy-cell.is-selected').forEach(c => c.classList.remove('is-selected'));
  }
  function showTip(cell, pinned) {
    const tip = tipEl();
    if (!tip || !cell.dataset.k) return;
    clearTimeout(tipTimer);
    document.querySelectorAll('.coy-cell.is-selected').forEach(c => { if (c !== cell) c.classList.remove('is-selected'); });
    const key = cell.dataset.k;
    const secs = days[key] || 0;
    const mins = Math.floor(secs / 60);
    tip.querySelector('.coy-tip-date').textContent = fullDate(parseKey(key));
    tip.querySelector('.coy-tip-val').textContent = mins >= 1 ? `${mins} ${mins === 1 ? 'min' : 'mins'} active` : secs > 0 ? 'Less than 1 min active' : 'No study activity';
    tip.classList.add('show');
    tip.setAttribute('aria-hidden', 'false');
    const r = cell.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const above = r.top - h - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${above >= 8 ? above : r.bottom + 8}px`;
    if (pinned) {
      cell.classList.add('is-selected');
      tipTimer = setTimeout(hideTip, 2600);
    }
  }

  function bindHeatmap() {
    const sel = '.coy-heatmap-grid .coy-cell';
    document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const c = e.target.closest && e.target.closest(sel); if (c) showTip(c, false); } });
    document.addEventListener('pointerout', e => { if (e.pointerType === 'mouse') { const c = e.target.closest && e.target.closest(sel); if (c && !c.classList.contains('is-selected')) hideTip(); } });
    document.addEventListener('click', e => {
      const c = e.target.closest && e.target.closest(sel);
      if (c) { e.stopPropagation(); showTip(c, true); return; }
      hideTip();
    });
    document.addEventListener('scroll', hideTip, { capture: true, passive: true });
  }

  // ====================================================================
  // Timer
  // ====================================================================
  function tick() {
    if (!enabled || !loaded || document.visibilityState !== 'visible') return;
    const now = new Date();
    const key = dateKey(now);
    if (key !== curKey) { curKey = key; renderHeatmaps(); }
    const before = minsOf(key);
    days[key] = Math.min(86400, (days[key] || 0) + 1);
    hours[now.getHours()] += 1;
    if (view === 'course' && lastSubject) subjects[lastSubject] = (subjects[lastSubject] || 0) + 1;
    dirty = true;
    updateNumbers();
    if (minsOf(key) !== before) {
      paintToday();
      renderRecent();
      if (!$('studio-modal').hidden) drawCard();
    }
    if (Date.now() - lastFlush > FLUSH_MS) flush();
  }
  function startTimer() { if (!timer) timer = setInterval(tick, 1000); }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  // ====================================================================
  // Recent Activity
  // ====================================================================
  const CAT = { 'Study Mode': 'study', 'Quiz Mode': 'quiz', 'AI Tutor': 'ai' };
  function rel(at) {
    const s = Math.max(0, (Date.now() - at) / 1000);
    if (s < 60) return 'Baru saja';
    if (s < 3600) return `${Math.floor(s / 60)}m lalu`;
    if (s < 86400) return `${Math.floor(s / 3600)}j lalu`;
    const d = Math.floor(s / 86400);
    return d === 1 ? 'Kemarin' : `${d} hari lalu`;
  }

  function renderRecent() {
    if (!enabled || !loaded) return;
    const total = activity.length;
    document.querySelectorAll('.recent-count-badge').forEach(b => { b.textContent = `${total} sesi`; });
    document.querySelectorAll('.recent-expand-label').forEach(l => { l.textContent = expanded ? 'Collapse' : `Expand (${total})`; });
    document.querySelectorAll('[data-flex="toggle-recent"]').forEach(b => b.setAttribute('aria-expanded', String(expanded)));
    const shown = expanded ? activity : activity.slice(0, 3);
    const html = shown.length
      ? shown.map(a => `<li><button type="button" class="recent-row" data-href="${esc(a.href || '/course')}">
          <span class="recent-main"><span class="recent-title">${esc(a.title)}</span><span class="recent-meta">${esc(a.subject)} &middot; ${esc(rel(a.at))}</span></span>
          <span class="recent-badge" data-cat="${CAT[a.category] || 'study'}">${esc(a.badge || a.category)}</span></button></li>`).join('')
      : '<li class="recent-empty">Belum ada aktivitas. Buka sebuah modul atau mulai kuis CBT, lalu riwayatnya muncul di sini.</li>';
    document.querySelectorAll('.recent-activity-list').forEach(list => { list.innerHTML = html; });
  }

  function logActivity(item) {
    if (!enabled || !loaded || !item || !item.title) return;
    const now = Date.now();
    const same = activity.findIndex(a => a.title === item.title && a.category === item.category);
    if (same === 0 && now - activity[0].at < 5 * 60000) { activity[0].at = now; }
    else {
      if (same > 0) activity.splice(same, 1);
      activity.unshift({ title: String(item.title).slice(0, 90), subject: String(item.subject || '').slice(0, 60), category: item.category || 'Study Mode', badge: item.badge || '', href: item.href || '', at: now });
      activity = activity.slice(0, MAX_ACT);
    }
    if (item.category === 'Study Mode' && item.subject) lastSubject = item.subject;
    ls.set(K_ACT, activity);
    renderRecent();
  }

  function recordQuiz({ title, percent, href }) {
    if (!enabled || !loaded) return;
    if (typeof percent === 'number') { quiz.n += 1; quiz.sum += percent; ls.set(K_QUIZ, quiz); }
    logActivity({ title: title || 'Kuis CBT', subject: 'CBT Quiz', category: 'Quiz Mode', badge: typeof percent === 'number' ? `Score ${percent}%` : 'Selesai', href: href || '/mode-kuis' });
  }

  // ====================================================================
  // Study COY Studio
  // ====================================================================
  const STATS = [
    { id: 'minutes', label: 'Total Minutes', icon: 'clock', active: true },
    { id: 'today', label: 'Active Today', icon: 'calendar-check', active: false },
    { id: 'streak', label: 'Daily Streak', icon: 'flame', active: true },
    { id: 'subject', label: 'Top Subject', icon: 'book-open', active: true },
    { id: 'quizzes', label: 'CBT Quizzes', icon: 'check-square', active: true },
    { id: 'hours', label: 'Peak Window', icon: 'sun', active: false },
    { id: 'quote', label: 'Study Quote', icon: 'quote', active: true }
  ];
  const QUOTES = [
    { text: 'Consistency beats intensity when building deep mastery.', cite: '(Clear 2018)' },
    { text: 'Small daily focus blocks compound into extraordinary results.', cite: '(Newport 2016)' },
    { text: 'Live as if you were to die tomorrow. Learn as if you were to live forever.', cite: '(Gandhi 1931)' },
    { text: 'An investment in knowledge always pays the best interest.', cite: '(Franklin 1758)' },
    { text: 'Discipline is choosing what you want most over what you want now.', cite: '(Study COY)' },
    { text: 'We are what we repeatedly do. Excellence is not an act, but a habit.', cite: '(Durant 1926)' }
  ];
  const MOODS = [
    { id: 'mint', name: 'COY Mint', primary: '#10b981', secondary: '#34d399', softBg: '#e6f9f0', darkBg: '#062c22', grad: 'linear-gradient(135deg, #10b981, #34d399)' },
    { id: 'indigo', name: 'Electric Indigo', primary: '#6366f1', secondary: '#818cf8', softBg: '#eef2ff', darkBg: '#1e1b4b', grad: 'linear-gradient(135deg, #4f46e5, #818cf8)' },
    { id: 'rose', name: 'Rose Quartz', primary: '#f43f5e', secondary: '#fb7185', softBg: '#fff1f2', darkBg: '#3b0d1f', grad: 'linear-gradient(135deg, #e11d48, #fb7185)' },
    { id: 'amber', name: 'Sunset Amber', primary: '#f97316', secondary: '#fb923c', softBg: '#fff7ed', darkBg: '#3a1c07', grad: 'linear-gradient(135deg, #ea580c, #fb923c)' },
    { id: 'violet', name: 'Cyber Violet', primary: '#8b5cf6', secondary: '#a78bfa', softBg: '#f5f3ff', darkBg: '#2e1065', grad: 'linear-gradient(135deg, #7c3aed, #a78bfa)' },
    { id: 'coral', name: 'Crimson Coral', primary: '#ef4444', secondary: '#f87171', softBg: '#fef2f2', darkBg: '#3b0d0d', grad: 'linear-gradient(135deg, #dc2626, #f87171)' },
    { id: 'cyan', name: 'Ocean Cyan', primary: '#0ea5e9', secondary: '#38bdf8', softBg: '#f0f9ff', darkBg: '#082f49', grad: 'linear-gradient(135deg, #0284c7, #38bdf8)' }
  ];
  const FONTS = [
    { id: 'auto', name: 'Auto', value: null, swatch: 'linear-gradient(135deg, #0f172a 50%, #ffffff 50%)' },
    { id: 'slate', name: 'Obsidian', value: '#0f172a', swatch: '#0f172a' },
    { id: 'white', name: 'Pure White', value: '#ffffff', swatch: '#ffffff' },
    { id: 'deepIndigo', name: 'Midnight Navy', value: '#1e1b4b', swatch: '#1e1b4b' },
    { id: 'warmCream', name: 'Warm Cream', value: '#fef3c7', swatch: '#fef3c7' },
    { id: 'crimsonDark', name: 'Velvet Wine', value: '#4c0519', swatch: '#4c0519' }
  ];
  const PRESETS = [
    { id: 'fresh-mint', name: 'Fresh Mint', theme: 'glassmorph', mood: 'mint', font: 'auto', bg: 'linear-gradient(135deg, #d1fae5, #ecfdf5)', dot: '#10b981', dark: false },
    { id: 'midnight-violet', name: 'Midnight Violet', theme: 'dark', mood: 'violet', font: 'white', bg: 'linear-gradient(135deg, #0f172a, #1e1b4b)', dot: '#8b5cf6', dark: true },
    { id: 'editorial-paper', name: 'Editorial Paper', theme: 'light', mood: 'indigo', font: 'slate', bg: 'linear-gradient(135deg, #ffffff, #f1f5f9)', dot: '#6366f1', dark: false },
    { id: 'golden-hour', name: 'Golden Hour', theme: 'blur', mood: 'amber', font: 'auto', bg: 'linear-gradient(135deg, #ffedd5, #fef3c7)', dot: '#f97316', dark: false },
    { id: 'ocean-sky', name: 'Ocean Sky', theme: 'glassmorph', mood: 'cyan', font: 'auto', bg: 'linear-gradient(135deg, #e0f2fe, #f0f9ff)', dot: '#0ea5e9', dark: false },
    { id: 'sakura-blush', name: 'Sakura Blush', theme: 'blur', mood: 'rose', font: 'auto', bg: 'linear-gradient(135deg, #ffe4e6, #fff1f2)', dot: '#f43f5e', dark: false },
    { id: 'obsidian-amber', name: 'Obsidian Amber', theme: 'dark', mood: 'amber', font: 'warmCream', bg: 'linear-gradient(135deg, #18181b, #27272a)', dot: '#fb923c', dark: true },
    { id: 'crimson-pulse', name: 'Crimson Pulse', theme: 'dark', mood: 'coral', font: 'white', bg: 'linear-gradient(135deg, #1f1216, #3b0d16)', dot: '#f87171', dark: true }
  ];
  const THEME_NAMES = { light: 'Light', dark: 'Dark', glassmorph: 'Glassmorph', blur: 'Blur' };
  const RATIOS = { '1:1': [1080, 1080, '1:1 Square'], '4:5': [1080, 1350, '4:5 Portrait'], '9:16': [1080, 1920, '9:16 Story'] };
  const st = {
    theme: 'glassmorph', ratio: '9:16', mood: 'mint', font: FONTS[0], customHex: '#10b981', preset: 'fresh-mint',
    quoteMode: 'preset', quoteIdx: 0, customText: '', customCite: '',
    bg: { img: null, dim: 45, blur: 4 }, themeOpen: true, presetsOpen: true
  };
  const compactMQ = matchMedia('(max-width: 767px)');
  let returnFocus = null;

  const statOn = id => STATS.find(s => s.id === id).active;
  const moodObj = () => MOODS.find(m => m.id === st.mood) || MOODS[0];

  // ---- Profil: dibaca langsung dari localStorage (diisi di /settings) ----
  const profCache = { raw: null, val: { username: '', avatar: '' } };
  function profile() {
    let raw = '';
    try { raw = localStorage.getItem('coy_profile') || ''; } catch { /* abaikan */ }
    if (raw !== profCache.raw) {
      profCache.raw = raw;
      try {
        const p = JSON.parse(raw || '{}');
        profCache.val = {
          username: String(p.username || '').replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 24),
          avatar: typeof p.avatar === 'string' && p.avatar.startsWith('data:image/') ? p.avatar : ''
        };
      } catch { profCache.val = { username: '', avatar: '' }; }
    }
    return profCache.val;
  }

  // ---- Utilitas warna ----
  const toRgb = hex => { const h = hex.replace('#', ''); const f = h.length === 3 ? h.replace(/./g, '$&$&') : h; return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16) || 0); };
  const rgba = (hex, a) => { const [r, g, b] = toRgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const mixc = (a, b, t) => { const x = toRgb(a), y = toRgb(b); return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join(''); };

  // ---- Kutipan: Auto Pool dan Custom benar-benar terpisah ----
  function activeQuote() {
    if (st.quoteMode === 'custom') {
      const text = st.customText.trim();
      if (!text) return null; // kutipan custom kosong: jangan campur dengan Auto Pool
      const cite = st.customCite.trim().replace(/^[\s(]+|[\s)]+$/g, ''); // hindari kurung ganda
      return { text, cite: cite ? `(${cite})` : '' };
    }
    return QUOTES[st.quoteIdx % QUOTES.length];
  }

  function rangeHint() {
    const now = new Date();
    if (!statOn('minutes') && statOn('today')) return `Bulan ini saja (${now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })})`;
    const from = new Date(now); from.setDate(from.getDate() - (WINDOW_DAYS - 1));
    const m = d => d.toLocaleDateString('en-US', { month: 'short' });
    return `6 bulan terakhir (${m(from)}–${m(now)})`;
  }

  // ---- Panel kontrol ----
  function renderControls() {
    const on = STATS.filter(s => s.active).length;
    $('studio-count').textContent = `Stats (${on}/${STATS.length})`;
    $('studio-range').textContent = rangeHint();
    $('studio-stats').replaceChildren(...STATS.map(stat => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stat-chip';
      b.setAttribute('aria-pressed', String(stat.active));
      b.innerHTML = `<i data-lucide="${stat.icon}" class="w-3.5 h-3.5"></i><span>${stat.label}</span>`;
      b.addEventListener('click', () => {
        if (stat.active && STATS.filter(s => s.active).length <= 1) { say('Minimal 1 statistik harus aktif pada kartu.'); return; }
        stat.active = !stat.active;
        renderControls(); drawCard();
      });
      return b;
    }));
    $('studio-quote-panel').classList.toggle('is-off', !statOn('quote'));

    const mood = moodObj();
    $('studio-moods').replaceChildren(...MOODS.map(m => {
      const b = document.createElement('button');
      b.type = 'button'; b.title = m.name; b.className = 'mood-swatch';
      b.setAttribute('aria-label', `Mood ${m.name}`);
      b.setAttribute('aria-pressed', String(st.mood === m.id));
      b.style.background = m.grad;
      b.addEventListener('click', () => { st.mood = m.id; st.preset = null; renderControls(); drawCard(); });
      return b;
    }));
    $('studio-mood-label').textContent = mood.name;
    $('studio-mood-label').style.color = mood.primary;

    const custom = st.font.id === 'custom';
    const swatches = FONTS.map(f => {
      const b = document.createElement('button');
      b.type = 'button'; b.title = f.name; b.className = 'font-swatch';
      b.setAttribute('aria-label', `Warna font ${f.name}`);
      b.setAttribute('aria-pressed', String(st.font.id === f.id));
      b.style.background = f.swatch;
      b.addEventListener('click', () => { st.font = f; st.preset = null; renderControls(); drawCard(); });
      return b;
    });
    const hex = document.createElement('label');
    hex.className = 'font-hex' + (custom ? ' is-on' : '');
    hex.title = 'Pilih warna Hex manual';
    hex.style.background = custom ? st.customHex : 'conic-gradient(from 0deg, #ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ef4444)';
    hex.innerHTML = `<span><i data-lucide="pipette" class="w-2.5 h-2.5"></i></span><input type="color" value="${st.customHex}" aria-label="Warna font kustom (Hex)">`;
    hex.querySelector('input').addEventListener('input', e => {
      st.customHex = e.target.value;
      st.font = { id: 'custom', name: e.target.value.toUpperCase(), value: e.target.value };
      st.preset = null;
      // perbarui label & swatch tanpa membangun ulang input (agar picker tetap terbuka)
      hex.classList.add('is-on'); hex.style.background = st.customHex;
      $('studio-font-label').textContent = `Custom (${st.customHex.toUpperCase()})`;
      document.querySelectorAll('#studio-fonts .font-swatch').forEach(x => x.setAttribute('aria-pressed', 'false'));
      syncPresetUI(); drawCard();
    });
    $('studio-fonts').replaceChildren(...swatches, hex);
    $('studio-font-label').textContent = custom ? `Custom (${st.customHex.toUpperCase()})` : st.font.name;

    renderPresets();
    syncPickers();
    paintIcons();
  }

  function renderPresets() {
    $('studio-presets').replaceChildren(...PRESETS.map(p => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'studio-preset'; b.dataset.preset = p.id;
      b.setAttribute('aria-pressed', String(st.preset === p.id));
      b.innerHTML = `<span class="studio-preset-mini${p.dark ? ' is-dark' : ''}" style="background:${p.bg}"><i style="background:${p.dot}"></i><span>13m</span></span><b>${esc(p.name)}</b>`;
      return b;
    }));
    syncPresetUI();
  }
  function syncPresetUI() {
    const cur = PRESETS.find(p => p.id === st.preset);
    $('studio-preset-badge').textContent = cur ? cur.name : 'Custom';
    document.querySelectorAll('#studio-presets [data-preset]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === st.preset)));
  }
  function applyPreset(id) {
    const p = PRESETS.find(x => x.id === id);
    if (!p) return;
    st.preset = p.id; st.theme = p.theme; st.mood = p.mood;
    st.font = FONTS.find(f => f.id === p.font) || FONTS[0];
    renderControls(); drawCard();
  }

  function syncQuoteUI() {
    const custom = st.quoteMode === 'custom';
    document.querySelectorAll('[data-quote-mode]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.quoteMode === st.quoteMode)));
    $('quote-preset-row').hidden = custom;   // Auto Pool: hanya kutipan acak + Next
    $('quote-custom-row').hidden = !custom;  // Custom: hanya dua input
    const q = QUOTES[st.quoteIdx % QUOTES.length];
    $('quote-preview').textContent = `“${q.text}” ${q.cite}`;
  }

  function syncPickers() {
    document.querySelectorAll('#studio-themes [data-theme]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.theme === st.theme)));
    document.querySelectorAll('#studio-ratios [data-ratio]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.ratio === st.ratio)));
    const [w, h, label] = RATIOS[st.ratio];
    $('studio-dim').textContent = `${label} • ${w}×${h}`;
    $('studio-theme-badge').textContent = THEME_NAMES[st.theme];
  }

  function syncPhotoUI() {
    const has = !!st.bg.img;
    $('bg-photo-controls').hidden = !has;
    $('bg-photo-remove').hidden = !has;
    $('bg-dim-label').textContent = `${st.bg.dim}%`;
    $('bg-blur-label').textContent = `${st.bg.blur}px`;
  }

  // ---- Accordion: Card Theme & Quick Presets (terbuka di desktop, terlipat di mobile) ----
  function accDefaults() { st.themeOpen = st.presetsOpen = !compactMQ.matches; }
  function syncAcc() {
    [['theme', st.themeOpen], ['presets', st.presetsOpen]].forEach(([key, open]) => {
      const box = $('acc-' + key), body = $('acc-' + key + '-body');
      box.classList.toggle('is-collapsed', !open);
      body.classList.toggle('collapsed', !open);
      const btn = box.querySelector('[data-acc-toggle]');
      btn.setAttribute('aria-expanded', String(open));
      btn.querySelector('.acc-label').textContent = open ? 'Sembunyikan' : 'Pilih';
    });
  }

  // ---- Avatar, foto latar & QR ----
  const avatar = { src: '', img: null };
  function avatarImage(src) {
    if (!src) { avatar.src = ''; avatar.img = null; return null; }
    if (avatar.src !== src) {
      avatar.src = src; avatar.img = null;
      const im = new Image();
      im.onload = () => { if (avatar.src === src) { avatar.img = im; drawCard(); } }; // redraw begitu foto siap
      im.onerror = () => { if (avatar.src === src) { avatar.img = null; drawCard(); } };
      im.src = src;
    }
    return avatar.img;
  }

  function loadBgPhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { say('Pilih file gambar (JPG, PNG, atau WebP).'); return; }
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const sc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)); // batasi memori
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * sc)); c.height = Math.max(1, Math.round(im.naturalHeight * sc));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      st.bg.img = c; syncPhotoUI(); drawCard(); say('Background foto diterapkan');
    };
    im.onerror = () => { URL.revokeObjectURL(url); say('Foto gagal dibaca. Coba file lain.'); };
    im.src = url;
  }
  function removeBgPhoto() {
    st.bg.img = null;
    $('bg-photo-input').value = '';
    syncPhotoUI(); drawCard(); say('Background foto dihapus');
  }

  const qr = { img: null, matrix: null, started: false };
  const QR_URL = 'https://tarocoy.my.id';
  function loadQR() {
    if (qr.started) return;
    qr.started = true;
    // 1) Aset QR proyek (public/assets/img/qr-coy.svg); 2) fallback: QR nyata dibuat lokal dari URL.
    const tryImg = (srcs, done) => {
      const src = srcs.shift();
      if (!src) { done(); return; }
      const im = new Image();
      im.onload = () => { qr.img = im; drawCard(); };
      im.onerror = () => tryImg(srcs, done);
      im.src = src;
    };
    tryImg(['/assets/img/qr-coy.svg', '/assets/img/qr-coy.png'], () => {
      const useLib = () => {
        try {
          const code = window.qrcode(0, 'M'); code.addData(QR_URL); code.make();
          const n = code.getModuleCount();
          qr.matrix = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => code.isDark(r, c)));
          drawCard();
        } catch { /* tetap pakai kotak penanda */ }
      };
      if (window.qrcode) { useLib(); return; }
      const urls = ['https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'];
      const next = () => {
        const url = urls.shift();
        if (!url) return;
        const s = document.createElement('script');
        s.src = url; s.async = true;
        s.onload = useLib; s.onerror = () => { s.remove(); next(); };
        document.head.appendChild(s);
      };
      next();
    });
  }

  // ---- Canvas ----
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function wrap(ctx, text, maxW) {
    const words = text.split(/\s+/); const lines = []; let line = '';
    words.forEach(w => {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawQR(ctx, x, y, size, border) {
    rr(ctx, x, y, size, size, 18); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = border; ctx.stroke();
    const pad = 9, inner = size - pad * 2;
    if (qr.img && qr.img.complete && qr.img.naturalWidth) { ctx.drawImage(qr.img, x + pad, y + pad, inner, inner); return; }
    if (qr.matrix) {
      const n = qr.matrix.length, m = inner / n;
      ctx.fillStyle = '#0f172a';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.matrix[r][c]) ctx.fillRect(x + pad + c * m, y + pad + r * m, Math.ceil(m), Math.ceil(m));
      return;
    }
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 16px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('QR', x + size / 2, y + size / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  /** Foto latar (cover) + blur + dim. Safari lama tanpa ctx.filter memakai blur downscale. */
  function drawPhotoBg(ctx, W, H) {
    const img = st.bg.img;
    const blurPx = st.bg.blur * 2; // slider dalam px layar, canvas 1080px
    const ratio = img.width / img.height, box = W / H;
    let dw = W, dh = H, dx = 0, dy = 0;
    if (ratio > box) { dw = H * ratio; dx = (W - dw) / 2; } else { dh = W / ratio; dy = (H - dh) / 2; }
    const m = blurPx * 2;
    if ('filter' in ctx) {
      ctx.save(); ctx.filter = `blur(${blurPx}px)`;
      ctx.drawImage(img, dx - m, dy - m, dw + m * 2, dh + m * 2);
      ctx.restore();
    } else if (blurPx > 0) {
      const f = Math.max(1, blurPx / 1.5);
      const small = document.createElement('canvas');
      small.width = Math.max(8, Math.round(W / f)); small.height = Math.max(8, Math.round(H / f));
      const sc = small.getContext('2d');
      sc.imageSmoothingQuality = 'high';
      sc.drawImage(img, dx / f, dy / f, dw / f, dh / f);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, W, H);
    } else {
      ctx.drawImage(img, dx, dy, dw, dh);
    }
    ctx.fillStyle = `rgba(15, 23, 42, ${st.bg.dim / 100})`;
    ctx.fillRect(0, 0, W, H);
  }

  function drawCard() {
    const canvas = $('studio-canvas');
    if (!canvas || $('studio-modal').hidden) return;
    const ctx = canvas.getContext('2d');
    const fmt = st.ratio;
    const [W, H] = RATIOS[fmt];
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const tall = fmt === '9:16';
    const mood = moodObj();
    const theme = st.theme;
    const hasPhoto = !!st.bg.img;
    const darkSurface = theme === 'dark' || hasPhoto;
    const FONT = 'Inter, system-ui, sans-serif';

    // Profil dibaca langsung dari localStorage; fallback monogram "CO"
    const prof = profile();
    const handle = '@' + (prof.username || 'coy_guest');
    const avImg = avatarImage(prof.avatar);

    // ---- Latar ----
    ctx.clearRect(0, 0, W, H);
    if (hasPhoto) {
      drawPhotoBg(ctx, W, H);
    } else if (theme === 'light') {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W * 0.85, H * 0.08, 40, W * 0.85, H * 0.08, W * 0.75);
      g.addColorStop(0, mood.softBg); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (theme === 'dark') {
      ctx.fillStyle = '#0b1015'; ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W * 0.2, H * 0.15, 30, W * 0.2, H * 0.15, W * 0.9);
      g.addColorStop(0, mood.darkBg); g.addColorStop(1, 'rgba(11,16,21,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (theme === 'glassmorph') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, mood.softBg); g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const o = ctx.createRadialGradient(W * 0.85, H * 0.82, 20, W * 0.85, H * 0.82, W * 0.7);
      o.addColorStop(0, rgba(mood.secondary, 0.25)); o.addColorStop(1, rgba(mood.secondary, 0));
      ctx.fillStyle = o; ctx.fillRect(0, 0, W, H);
    } else { // blur: cahaya ambient lembut mengikuti mood
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, W, H);
      const o1 = ctx.createRadialGradient(W * 0.25, H * 0.2, 20, W * 0.4, H * 0.35, W * 0.95);
      o1.addColorStop(0, mood.softBg); o1.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = o1; ctx.fillRect(0, 0, W, H);
      const o2 = ctx.createRadialGradient(W * 0.82, H * 0.78, 20, W * 0.82, H * 0.78, W * 0.75);
      o2.addColorStop(0, rgba(mood.secondary, 0.38)); o2.addColorStop(1, rgba(mood.secondary, 0));
      ctx.fillStyle = o2; ctx.fillRect(0, 0, W, H);
    }

    const pad = 56, cardX = pad, cardY = pad, cardW = W - pad * 2, cardH = H - pad * 2;
    rr(ctx, cardX, cardY, cardW, cardH, 44);
    if (hasPhoto) { ctx.fillStyle = 'rgba(15,23,42,0.42)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.stroke(); }
    else if (theme === 'dark') { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.stroke(); }
    else if (theme === 'glassmorph') { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke(); }
    else if (theme === 'blur') { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke(); }
    else { ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#e2e8f0'; ctx.stroke(); }

    // Palet teks: kontras otomatis (foto/dark = terang), kecuali pengguna memilih warna font sendiri
    const fv = st.font.value;
    const primary = fv || (darkSurface ? '#f8fafc' : '#0f172a');
    const sub = fv ? rgba(fv, 0.72) : darkSurface ? 'rgba(248,250,252,0.72)' : '#64748b';
    const accent = darkSurface ? mood.secondary : mood.primary;
    const tileBg = darkSurface ? 'rgba(255,255,255,0.07)' : theme === 'light' ? '#f8fafc' : 'rgba(255,255,255,0.65)';
    const tileBorder = darkSurface ? 'rgba(255,255,255,0.14)' : '#e2e8f0';
    const levels = darkSurface
      ? ['rgba(255,255,255,0.09)', mixc(mood.secondary, '#0f172a', 0.3), mixc(mood.secondary, '#0f172a', 0.55), mixc(mood.secondary, '#0f172a', 0.8), mood.secondary]
      : ['#ebedf0', mixc(mood.primary, '#ffffff', 0.28), mixc(mood.primary, '#ffffff', 0.5), mixc(mood.primary, '#ffffff', 0.78), mixc(mood.primary, '#000000', 0.82)];

    const innerX = cardX + 52, innerW = cardW - 104;
    let y = cardY + (tall ? 68 : 48);

    // ---- Header: avatar + @username (tanpa sub-label), badge kanan atas ----
    const badge = 72, midY = y + badge / 2;
    ctx.save();
    rr(ctx, innerX, y, badge, badge, 20); ctx.clip();
    if (avImg) ctx.drawImage(avImg, innerX, y, badge, badge);
    else {
      ctx.fillStyle = accent; ctx.fillRect(innerX, y, badge, badge);
      ctx.fillStyle = '#ffffff'; ctx.font = `800 30px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CO', innerX + badge / 2, midY + 1);
    }
    ctx.restore();
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillStyle = primary; ctx.font = `800 34px ${FONT}`;
    ctx.fillText(handle, innerX + badge + 22, midY, innerW - badge - 270);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent; ctx.font = `800 24px ${FONT}`; ctx.fillText('STUDY COY', innerX + innerW, midY - 13);
    ctx.fillStyle = sub; ctx.font = `700 17px ${FONT}`; ctx.fillText('ACTIVITY CARD', innerX + innerW, midY + 15);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    y += badge + (tall ? 54 : 34);

    // ---- Zona bawah (footer + kutipan) menentukan batas konten ----
    const q = statOn('quote') ? activeQuote() : null;
    const footH = 84, footY = cardY + cardH - 44 - footH;
    const quoteH = q ? (tall ? 114 : 84) : 0;
    const limit = footY - quoteH - 12;

    const s = stats();
    const showTotal = statOn('minutes'), showToday = statOn('today');
    const monthOnly = !showTotal && showToday;

    // ---- Hero ----
    if (showTotal || showToday) {
      const monthLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const val = n0(monthOnly ? s.totalMonth : s.total6);
      const unit = monthOnly ? 'MINS THIS MONTH' : 'MINUTES';
      const subLine = monthOnly ? `${monthLabel} • ${s.todayMins}m Active Today` : (showToday ? `Last 6 Months • ${s.todayMins}m Active Today` : `Last 6 Months • ${s.active6} Active Days`);
      const big = tall ? 92 : 68;
      ctx.fillStyle = primary; ctx.font = `800 ${big}px ${FONT}`;
      ctx.fillText(val, innerX, y + big * 0.82);
      const nw = ctx.measureText(val).width;
      ctx.fillStyle = accent; ctx.font = `800 ${tall ? 30 : 22}px ${FONT}`;
      ctx.fillText(unit, innerX + nw + 18, y + big * 0.82);
      ctx.fillStyle = sub; ctx.font = `500 ${tall ? 23 : 19}px ${FONT}`;
      ctx.fillText(subLine, innerX, y + big * 0.82 + 38);
      y += big * 0.82 + (tall ? 76 : 56);
    }

    // ---- Streak ----
    if (statOn('streak')) {
      const ph = tall ? 74 : 60;
      rr(ctx, innerX, y, innerW, ph, 20); ctx.fillStyle = tileBg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = tileBorder; ctx.stroke();
      ctx.fillStyle = accent; ctx.font = `800 ${tall ? 25 : 21}px ${FONT}`;
      ctx.fillText(`🔥  ${s.streak}-DAY STUDY STREAK`, innerX + 26, y + ph * 0.63);
      ctx.textAlign = 'right'; ctx.fillStyle = sub; ctx.font = `600 ${tall ? 20 : 17}px ${FONT}`;
      ctx.fillText(s.streak >= 7 ? 'Consistent Learner' : 'Keep Going', innerX + innerW - 26, y + ph * 0.63);
      ctx.textAlign = 'left';
      y += ph + (tall ? 42 : 26);
    }

    // ---- Heatmap: 6 bulan (kolom mingguan) atau bulan berjalan saja ----
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const legendH = 40;
    if (monthOnly) {
      const title = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();
      ctx.fillStyle = sub; ctx.font = `700 18px ${FONT}`; ctx.fillText(`${title} ACTIVITY`, innerX, y);
      y += 18;
      const year = today.getFullYear(), month = today.getMonth();
      const dim = new Date(year, month + 1, 0).getDate();
      const first = new Date(year, month, 1).getDay();
      const rows = Math.ceil((first + dim) / 7);
      const gap = 10;
      const byH = Math.floor((limit - y - legendH - (rows - 1) * gap) / rows);
      const cell = Math.max(20, Math.min(54, byH, Math.floor((innerW - gap * 6) / 7)));
      for (let d = 1; d <= dim; d++) {
        const slot = first + d - 1;
        const dt = new Date(year, month, d);
        const lv = dt <= today ? level(minsOf(dateKey(dt))) : 0;
        rr(ctx, innerX + (slot % 7) * (cell + gap), y + Math.floor(slot / 7) * (cell + gap), cell, cell, Math.round(cell * 0.2));
        ctx.fillStyle = levels[lv]; ctx.fill();
      }
      y += rows * cell + (rows - 1) * gap;
    } else {
      const start = new Date(today); start.setDate(start.getDate() - (WINDOW_DAYS - 1)); start.setDate(start.getDate() - start.getDay());
      const cols = Math.ceil(((today - start) / 86400000 + 1) / 7);
      const gap = 6;
      const cell = Math.floor((innerW - gap * (cols - 1)) / cols);
      ctx.fillStyle = sub; ctx.font = `600 18px ${FONT}`;
      let lastM = -1;
      for (let c = 0; c < cols; c++) {
        const d = new Date(start); d.setDate(d.getDate() + c * 7);
        if (d.getMonth() !== lastM && (d.getDate() <= 7 || c === 0) && !(c === 0 && d.getDate() > 20)) {
          ctx.fillText(d.toLocaleDateString('en-US', { month: 'short' }), innerX + c * (cell + gap), y); lastM = d.getMonth();
        }
      }
      y += 14;
      for (let c = 0; c < cols; c++) for (let r = 0; r < 7; r++) {
        const d = new Date(start); d.setDate(d.getDate() + c * 7 + r);
        if (d > today) continue;
        rr(ctx, innerX + c * (cell + gap), y + r * (cell + gap), cell, cell, Math.round(cell * 0.26));
        ctx.fillStyle = levels[level(minsOf(dateKey(d)))]; ctx.fill();
      }
      y += 7 * cell + 6 * gap;
    }
    y += 24;
    ctx.fillStyle = sub; ctx.font = `500 17px ${FONT}`; ctx.fillText('Less', innerX, y + 12);
    levels.forEach((col, i) => { rr(ctx, innerX + 52 + i * 24, y - 2, 16, 16, 4); ctx.fillStyle = col; ctx.fill(); });
    ctx.fillStyle = sub; ctx.fillText('More', innerX + 52 + 5 * 24 + 8, y + 12);
    y += tall ? 46 : 30;

    // ---- Kartu detail (hanya yang muat) ----
    const details = [];
    if (statOn('subject')) details.push(['TOP SUBJECT', topSubject()]);
    if (statOn('quizzes')) details.push(['CBT QUIZZES', quizLine()]);
    if (statOn('hours')) details.push(['PEAK STUDY WINDOW', peakWindow()]);
    const th = tall ? 88 : 74, tg = 14;
    details.forEach(([label, value]) => {
      if (y + th > limit) return;
      rr(ctx, innerX, y, innerW, th, 20); ctx.fillStyle = tileBg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = tileBorder; ctx.stroke();
      ctx.fillStyle = accent; ctx.font = `700 16px ${FONT}`; ctx.fillText(label, innerX + 24, y + 32);
      ctx.fillStyle = primary; ctx.font = `700 24px ${FONT}`; ctx.fillText(value, innerX + 24, y + 66, innerW - 48);
      y += th + tg;
    });

    // ---- Kutipan miring (hanya dari sumber tab aktif) ----
    if (q) {
      const fs = tall ? 21 : 17;
      ctx.font = `italic 500 ${fs}px ${FONT}`;
      const lines = wrap(ctx, `“${q.text}”`, innerW - 28).slice(0, 2);
      let qy = footY - quoteH + (tall ? 24 : 16);
      ctx.textAlign = 'center'; ctx.fillStyle = primary;
      lines.forEach(l => { ctx.fillText(l, innerX + innerW / 2, qy); qy += fs + 7; });
      if (q.cite) {
        ctx.fillStyle = accent; ctx.font = `italic 600 ${fs - 2}px ${FONT}`;
        ctx.fillText(q.cite, innerX + innerW / 2, qy + 2, innerW - 28);
      }
      ctx.textAlign = 'left';
    }

    // ---- Footer: STUDY COY + tarocoy.my.id + QR ----
    const qrSize = footH, qrGap = 16, leftW = innerW - qrSize - qrGap;
    rr(ctx, innerX, footY, leftW, footH, 22); ctx.fillStyle = tileBg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = tileBorder; ctx.stroke();
    ctx.fillStyle = primary; ctx.font = `800 22px ${FONT}`; ctx.fillText('STUDY COY', innerX + 24, footY + 36);
    ctx.fillStyle = accent; ctx.font = `700 19px ${FONT}`; ctx.fillText('tarocoy.my.id', innerX + 24, footY + 64);
    ctx.textAlign = 'right'; ctx.fillStyle = sub; ctx.font = `500 16px ${FONT}`; ctx.fillText('Scan to join', innerX + leftW - 20, footY + 48); ctx.textAlign = 'left';
    drawQR(ctx, innerX + leftW + qrGap, footY, qrSize, tileBorder);
  }

  // ---- Ekspor ----
  const blobOf = () => new Promise(res => $('studio-canvas').toBlob(res, 'image/png'));
  function savePng() {
    const a = document.createElement('a');
    a.download = `study-coy-${(profile().username || 'coy_guest')}-${st.ratio.replace(':', 'x')}.png`;
    a.href = $('studio-canvas').toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
    say('PNG Study COY disimpan');
  }
  async function copyPng() {
    try {
      const blob = await blobOf();
      if (navigator.clipboard && window.ClipboardItem && blob) { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); say('PNG berhasil disalin ke clipboard'); return; }
    } catch { /* jatuh ke unduhan */ }
    savePng();
  }
  async function postStory() {
    try {
      const blob = await blobOf();
      const file = new File([blob], 'study-coy-flex.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'Study COY', text: 'Progres belajarku di Study COY', files: [file] });
        return;
      }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    savePng();
    say('PNG diunduh — siap diposting ke Instagram Story, WhatsApp, atau X');
  }

  const redraw = () => { const m = $('studio-modal'); if (m && !m.hidden) drawCard(); };

  function openStudio() {
    if (!enabled) return;
    const modal = $('studio-modal');
    returnFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('studio-open');
    document.documentElement.style.overflow = 'hidden'; // kunci scroll halaman di belakang modal
    document.body.style.overflow = 'hidden';
    accDefaults();
    syncQuoteUI(); syncPhotoUI(); renderControls(); syncAcc();
    drawCard();
    loadQR();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    const x = modal.querySelector('[data-studio="close"]'); if (x) x.focus();
  }
  function closeStudio() {
    const modal = $('studio-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('studio-open');
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  }

  function bindStudio() {
    const modal = $('studio-modal');
    if (!modal) return;
    const actions = {
      close: closeStudio, copy: copyPng, save: savePng, share: postStory, 'remove-bg': removeBgPhoto,
      'next-quote': () => { st.quoteIdx = (st.quoteIdx + 1) % QUOTES.length; syncQuoteUI(); drawCard(); }
    };
    modal.addEventListener('click', e => {
      if (e.target === modal) { closeStudio(); return; }
      const a = e.target.closest('[data-studio]');
      if (a) { const fn = actions[a.dataset.studio]; if (fn) fn(); return; }
      const acc = e.target.closest('[data-acc-toggle]');
      if (acc) { const k = acc.dataset.accToggle; if (k === 'theme') st.themeOpen = !st.themeOpen; else st.presetsOpen = !st.presetsOpen; syncAcc(); return; }
      const qm = e.target.closest('[data-quote-mode]');
      if (qm) {
        st.quoteMode = qm.dataset.quoteMode;
        const stat = STATS.find(x => x.id === 'quote');
        if (!stat.active) { stat.active = true; renderControls(); }
        syncQuoteUI(); drawCard(); return;
      }
      const pr = e.target.closest('[data-preset]'); if (pr) { applyPreset(pr.dataset.preset); return; }
      const th = e.target.closest('[data-theme]'); if (th) { st.theme = th.dataset.theme; st.preset = null; syncPickers(); syncPresetUI(); drawCard(); return; }
      const ra = e.target.closest('[data-ratio]'); if (ra) { st.ratio = ra.dataset.ratio; syncPickers(); drawCard(); }
    });
    $('quote-text').addEventListener('input', e => { st.customText = e.target.value; drawCard(); });
    $('quote-cite').addEventListener('input', e => { st.customCite = e.target.value; drawCard(); });
    $('bg-photo-input').addEventListener('change', e => { loadBgPhoto(e.target.files && e.target.files[0]); e.target.value = ''; });
    $('bg-dim').addEventListener('input', e => { st.bg.dim = Number(e.target.value); syncPhotoUI(); drawCard(); });
    $('bg-blur').addEventListener('input', e => { st.bg.blur = Number(e.target.value); syncPhotoUI(); drawCard(); });
    modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeStudio(); return; }
      if (e.key !== 'Tab') return;
      const items = [...modal.querySelectorAll('button, input, label.font-hex')].filter(el => el.offsetParent !== null && !el.disabled && !el.closest('.collapsed'));
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeStudio(); });
    // Sinkron profil: redraw saat data profil berubah (Settings disimpan / tab lain)
    document.addEventListener('coy:profile', redraw);
    window.addEventListener('storage', e => { if (e.key === 'coy_profile') redraw(); });
    // Accordion mengikuti ukuran layar: terlipat di mobile, terbuka di desktop
    compactMQ.addEventListener('change', () => { accDefaults(); if (!modal.hidden) syncAcc(); });
  }

  // ====================================================================
  // Siklus hidup
  // ====================================================================
  function setEnabled(on, options = {}) {
    enabled = !!on;
    document.body.classList.toggle('flexing-disabled', !enabled);
    if (enabled) {
      load();
      renderHeatmaps();
      renderRecent();
      startTimer();
    } else {
      stopTimer();
      flush();
      closeStudio();
      clearHeatmaps();
      release();
    }
    if (!options.silent) paintIcons();
  }

  function init(on) {
    bindHeatmap();
    bindStudio();
    document.addEventListener('click', e => {
      const f = e.target.closest('[data-flex]');
      if (f) {
        if (f.dataset.flex === 'share') openStudio();
        else if (f.dataset.flex === 'toggle-recent') { expanded = !expanded; ls.set(K_EXP, expanded); renderRecent(); }
        return;
      }
      const row = e.target.closest('.recent-row');
      if (row && typeof navigate === 'function') navigate(row.dataset.href || '/course');
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    setEnabled(on, { silent: true });
  }

  return {
    init, setEnabled, logActivity, recordQuiz, openStudio, closeStudio,
    isEnabled: () => enabled,
    setView(v) {
      view = v;
      if (v !== 'flexing' && v !== 'home') hideTip();
      if (enabled && (v === 'flexing' || v === 'home')) requestAnimationFrame(() => document.querySelectorAll('.heatmap-scroll-box').forEach(b => { b.scrollLeft = b.scrollWidth; }));
    }
  };
})();
window.CoyFlex = CoyFlex;
