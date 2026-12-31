'use strict';

/**
 * CourseManager: navigasi Mode Materi + pemuatan data lazy dari /api/content (cache memori terbatas: COY.fetchJson).
 *
 * Siklus tiap halaman data: loading (spinner + loader) -> rendered ATAU empty/error (dengan "Coba lagi").
 * Rute valid dengan JSON hilang/kosong tidak pernah 404; state kosong baru tampil setelah fetch selesai.
 *
 *   /course                                  Course Hub
 *   /course/programming                      daftar bahasa (Grid/List, pencarian, filter, terakhir dibuka)
 *   /course/programming/<bahasa>[/<modul>]   ruang belajar (CourseReader)
 *   /course/discrete[/<topik>]               Matematika Diskrit (DiscreteLab)
 *
 * index.json dimuat saat bahasa/kursus dibuka; file modul baru diambil ketika modulnya diklik.
 */
window.CourseManager = (() => {
  const CONTENT_URL = '/api/content?path=';
  const KEY_VIEW = 'coy_prog_view';
  const MASTERY_KEY = 'coy_course_discrete_mastered';
  const SECTIONS = { hub: 'course-hub', programming: 'course-programming', discrete: 'course-discrete' };

  let current = { section: '', lang: '', slug: '' };
  let token = 0;      // membatalkan pemuatan modul programming yang usang
  let hubToken = 0;   // membatalkan hidrasi hub/daftar bahasa yang usang
  let renderedKey = '';
  let listReady = false;
  let releaseLoad = null;

  // ----------------------------------------------------------------------
  // Data (lazy + cache terbatas di COY.fetchJson)
  // ----------------------------------------------------------------------
  const fetchJson = path => COY.fetchJson(CONTENT_URL + encodeURIComponent(path).replace(/%2F/g, '/'));
  const getCatalog = () => fetchJson('course/catalog.json');
  const dirOf = path => path.slice(0, path.lastIndexOf('/') + 1);

  /** index.json milik sebuah entri katalog (bahasa atau kursus). */
  const getIndex = entry => fetchJson(entry.index);
  /** File modul: relatif terhadap folder index.json. */
  const getModule = (entry, file) => fetchJson(dirOf(entry.index) + file);

  async function courseEntry(id) {
    const catalog = await getCatalog();
    return (catalog.courses || []).find(c => c.id === id);
  }

  const isMissing = error => !!error && error.status === 404;

  /** Loader untuk pemuatan data halaman: satu pemuatan aktif; pemuatan baru/keluar view melepas yang lama (tidak menggantung). */
  function beginLoad(label) {
    const previous = releaseLoad;
    const release = window.CoyLoader ? CoyLoader.hold(label) : () => {};
    releaseLoad = release;
    if (previous) previous();
    return () => { release(); if (releaseLoad === release) releaseLoad = null; };
  }

  /** Katalog + jumlah unit per kursus/bahasa (cerminan coy_load_courses di PHP). Gagal/kosong -> []. */
  async function loadCourses() {
    let catalog;
    try { catalog = await getCatalog(); } catch { return []; }
    const out = [];
    for (const raw of (catalog && catalog.courses) || []) {
      if (!raw || !raw.id) continue;
      const course = { ...raw };
      const modulesOf = async entry => { try { return ((await getIndex(entry)) || {}).modules || []; } catch { return []; } };
      if (course.type === 'languages') {
        course.languages = await Promise.all((course.languages || []).map(async lang => {
          const modules = await modulesOf(lang);
          const levelCounts = {};
          modules.forEach(m => { const level = m.level || ''; levelCounts[level] = (levelCounts[level] || 0) + 1; });
          return { ...lang, units: modules.length, levelCounts };
        }));
        course.units = course.languages.reduce((sum, l) => sum + l.units, 0);
      } else {
        course.units = course.index ? (await modulesOf(course)).length : 0;
      }
      out.push(course);
    }
    return out;
  }

  // ----------------------------------------------------------------------
  // Progres & terakhir dibuka
  // ----------------------------------------------------------------------
  const readList = key => { try { const list = JSON.parse(store.get(key) || '[]'); return Array.isArray(list) ? list : []; } catch { return []; } };

  function refreshHub() {
    document.querySelectorAll('[data-course-progress]').forEach(box => {
      const total = Number(box.dataset.total) || 0;
      const done = Math.min(readList(MASTERY_KEY).length, total);
      const pct = total ? Math.round((done / total) * 100) : 0;
      box.querySelector('.ch-progress-text').textContent = `${done} dari ${total} topik dipahami`;
      box.querySelector('.ch-progress-pct').textContent = pct + '%';
      const bar = box.querySelector('.ch-progress-bar');
      bar.style.width = pct + '%';
      bar.parentElement.setAttribute('aria-valuenow', String(pct));
    });
    const last = CourseReader.lastOpened();
    document.querySelectorAll('[data-course-last]').forEach(el => {
      const mine = last && last.course === el.dataset.courseLast;
      el.hidden = !mine;
      if (mine) el.textContent = `Terakhir dibuka: ${last.langLabel ? last.langLabel + ' — ' : ''}${last.title}`;
    });
    refreshLastBanner();
  }

  function refreshLastBanner() {
    const banner = document.getElementById('prog-last');
    if (!banner) return;
    const last = CourseReader.lastOpened();
    const valid = last && last.course === 'programming' && last.lang && last.slug;
    banner.hidden = !valid;
    if (!valid) return;
    banner.href = `/course/programming/${last.lang}/${last.slug}`;
    banner.querySelector('.last-text').textContent = `Terakhir dibuka: ${last.langLabel} — ${last.title}`;
  }

  // ----------------------------------------------------------------------
  // Daftar bahasa: Grid/List, pencarian, filter
  // ----------------------------------------------------------------------
  function applyListFilters() {
    const query = (document.getElementById('prog-search').value || '').trim().toLowerCase();
    const level = (document.querySelector('[data-level-filter].on') || {}).dataset?.levelFilter || 'all';
    let shown = 0;
    document.querySelectorAll('#prog-grid .lang-card').forEach(card => {
      const ok = (!query || card.dataset.search.includes(query)) && (level === 'all' || card.dataset.level === level);
      card.classList.toggle('hidden', !ok);
      if (ok) shown++;
    });
    document.getElementById('prog-empty').classList.toggle('hidden', shown > 0);
  }

  function setViewMode(mode) {
    const grid = document.getElementById('prog-grid');
    grid.dataset.view = mode;
    document.querySelectorAll('[data-view-mode]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.viewMode === mode)));
  }

  function initList() {
    if (listReady) return;
    listReady = true;
    setViewMode(store.get(KEY_VIEW) === 'list' ? 'list' : 'grid');
    document.querySelectorAll('[data-view-mode]').forEach(btn => btn.addEventListener('click', () => {
      store.set(KEY_VIEW, btn.dataset.viewMode);
      setViewMode(btn.dataset.viewMode);
    }));
    document.getElementById('prog-search').addEventListener('input', applyListFilters);
    document.querySelectorAll('[data-level-filter]').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('[data-level-filter]').forEach(b => b.classList.toggle('on', b === btn));
      applyListFilters();
    }));
  }

  // ----------------------------------------------------------------------
  // Hidrasi: hanya bila server tidak mengirim kartu (katalog hilang/kosong saat halaman dibuat)
  // ----------------------------------------------------------------------
  const setStates = (box, attr, state) => box.querySelectorAll(`[data-${attr}-state]`).forEach(el => { el.hidden = el.dataset[attr + 'State'] !== state; });

  const hubCardHtml = c => {
    const id = String(c.id);
    const accent = /^[a-z]+$/.test(c.accent || '') ? c.accent : 'emerald';
    const unitLabel = c.unitLabel || 'modul';
    const mastery = c.tracking === 'mastery';
    return `<article class="ch-card ch-accent-${esc(accent)} in-right" data-course-card="${esc(id)}">
      <div class="ch-banner" aria-hidden="true"><svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" class="ch-banner-art"><polygon class="ch-poly ch-poly-a" points="-10,20 90,-10 150,60 60,110"/><polygon class="ch-poly ch-poly-b" points="120,150 190,40 290,80 250,170"/><polygon class="ch-poly ch-poly-c" points="260,-10 410,10 410,90 330,70"/><polygon class="ch-poly ch-poly-d" points="330,150 380,95 420,130 420,160"/><circle class="ch-dot" cx="52" cy="38" r="3"/><circle class="ch-dot" cx="228" cy="26" r="4"/><circle class="ch-dot" cx="352" cy="118" r="3"/></svg><span class="ch-banner-icon"><i data-lucide="${esc(c.icon || 'book-open')}" class="w-7 h-7"></i></span></div>
      <div class="ch-body">
        <div class="ch-badges"><span class="ch-badge ch-badge-cat">${esc(c.category || '')}</span><span class="ch-badge">${esc(c.semester || '')}</span>${c.level ? `<span class="ch-badge">${esc(c.level)}</span>` : ''}</div>
        <h2 class="ch-card-title">${esc(c.title || id)}</h2>
        <p class="ch-desc">${esc(c.description || '')}</p>
        <ul class="ch-meta"><li><i data-lucide="layers" class="w-3.5 h-3.5"></i><strong>${Number(c.units) || 0}</strong> ${esc(unitLabel)}</li>${(c.highlights || []).map(item => `<li><i data-lucide="check" class="w-3.5 h-3.5"></i>${esc(item)}</li>`).join('')}</ul>
        ${mastery
          ? `<div class="ch-progress" data-course-progress="${esc(id)}" data-total="${Number(c.units) || 0}"><div class="ch-progress-row"><span class="ch-progress-text">0 dari ${Number(c.units) || 0} ${esc(c.unitLabel || 'topik')} dipahami</span><span class="ch-progress-pct">0%</span></div><div class="ch-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Penguasaan ${esc(c.title || id)}"><div class="ch-progress-bar"></div></div></div>`
          : `<p class="ch-last" data-course-last="${esc(id)}" hidden></p>`}
        <a class="btn btn-solid ch-open" href="${esc(c.route || '/course/' + id)}" data-course-open="${esc(id)}"><i data-lucide="play" class="w-3.5 h-3.5"></i>Buka Kursus</a>
      </div>
    </article>`;
  };

  const BRAND_LANG_SVGS = new Set(['java', 'python', 'cpp', 'sql']);
  const langCardHtml = l => {
    const breakdown = Object.entries(l.levelCounts || {}).map(([level, n]) => `${n} ${level}`).join(' · ');
    const level = l.level || 'Dasar';
    const lid = String(l.id || '').toLowerCase();
    const ico = BRAND_LANG_SVGS.has(lid)
      ? `<span class="lang-ico lang-ico-brand"><img class="lang-svg" src="/assets/img/lang/${esc(lid)}.svg" alt="${esc(l.label)}" width="30" height="30"></span>`
      : `<span class="lang-ico"><i data-lucide="${esc(l.icon || 'code')}" class="w-6 h-6"></i></span>`;
    return `<a class="lang-card in-right" href="/course/programming/${esc(l.id)}" data-lang="${esc(l.id)}" data-level="${esc(level)}" data-search="${esc(`${l.label || ''} ${l.tagline || ''} ${l.description || ''}`.toLowerCase())}">
      ${ico}
      <span class="lang-main"><span class="lang-name">${esc(l.label)}</span><span class="lang-tag">${esc(l.tagline || '')}</span><span class="lang-desc">${esc(l.description || '')}</span></span>
      <span class="lang-meta"><span class="lang-count">${Number(l.units) || 0} modul</span><span class="lang-level lang-level-${esc(level.toLowerCase())}">${esc(level)}</span><span class="lang-break">${esc(breakdown)}</span></span>
      <span class="lang-go">Mulai Belajar<i data-lucide="chevron-right" class="w-4 h-4"></i></span>
    </a>`;
  };

  /** Hub kosong dari server: muat katalog di klien -> kartu, atau state kosong SETELAH fetch selesai (tanpa refresh manual). */
  async function hydrateHub() {
    const grid = document.querySelector('#course-hub .ch-grid');
    if (!grid || grid.querySelector('[data-course-card]')) return;
    const stamp = ++hubToken;
    const release = beginLoad('menyiapkan materi...');
    setStates(grid, 'hub', 'loading');
    try {
      const courses = await loadCourses();
      if (stamp !== hubToken) return;
      if (courses.length) {
        grid.querySelectorAll('[data-hub-state]').forEach(el => el.remove());
        grid.innerHTML = courses.map(hubCardHtml).join('');
        if (typeof icons === 'function') icons();
        refreshHub();
      } else setStates(grid, 'hub', 'empty');
    } finally { release(); }
  }

  async function hydrateLanguages() {
    const grid = document.getElementById('prog-grid');
    const box = document.getElementById('prog-stage-langs');
    if (!grid || grid.querySelector('.lang-card')) return;
    const stamp = ++hubToken;
    const release = beginLoad('menyiapkan materi...');
    setStates(box, 'prog', 'loading');
    try {
      const courses = await loadCourses();
      if (stamp !== hubToken) return;
      const languages = ((courses.find(c => c.id === 'programming') || {}).languages) || [];
      if (languages.length) {
        box.querySelectorAll('[data-prog-state]').forEach(el => el.remove());
        grid.innerHTML = languages.map(langCardHtml).join('');
        if (typeof icons === 'function') icons();
        applyListFilters();
        refreshLastBanner();
      } else setStates(box, 'prog', 'empty');
    } finally { release(); }
  }

  // ----------------------------------------------------------------------
  // Programming: buka bahasa / modul
  // ----------------------------------------------------------------------
  const openProgramming = (langId, wantedSlug) => loadProgramming(langId, wantedSlug);

  async function loadProgramming(langId, wantedSlug) {
    const mine = ++token;
    const release = beginLoad('menyiapkan blueprint modul...');
    const stage = document.getElementById('prog-stage-room');
    stage.classList.remove('hidden');
    document.getElementById('prog-stage-langs').classList.add('hidden');
    CourseReader.showProgrammingLoading();
    try {
      const course = await courseEntry('programming');
      const lang = course && (course.languages || []).find(l => l.id === langId);
      if (!lang) { COY.navigate('/course/programming', { replace: true }); return; }
      const index = await getIndex(lang);
      if (mine !== token) return;
      const slugs = index.modules.map(m => m.slug);
      let slug = slugs.includes(wantedSlug) ? wantedSlug : '';
      if (!slug) { const remembered = CourseReader.lastSlugFor(langId); slug = slugs.includes(remembered) ? remembered : slugs[0]; }
      const path = `/course/programming/${langId}/${slug}`;
      if (location.pathname !== path) history.replaceState(history.state, '', path);

      const hrefOf = s => `/course/programming/${langId}/${s}`;
      const onSelect = s => COY.navigate(hrefOf(s));
      CourseReader.setupProgrammingList(langId, lang.label, index, hrefOf, onSelect, slug);
      const meta = index.modules.find(m => m.slug === slug);
      const module = await getModule(lang, meta.file);
      if (mine !== token) return;
      CourseReader.renderProgramming({ lang: langId, langLabel: lang.label, index, module, slug });
      renderedKey = `programming:${langId}:${slug}`;
      if (typeof icons === 'function') icons();
    } catch (error) {
      if (mine !== token) return;
      CourseReader.showProgrammingError(
        isMissing(error)
          ? 'Materi belum tersedia: file JSON-nya tidak ditemukan di storage/data/course/.'
          : `Materi gagal dimuat (${error.message}).`,
        { retry: true }
      );
    } finally {
      release();
    }
  }

  // ----------------------------------------------------------------------
  // Tampilan
  // ----------------------------------------------------------------------
  function showSection(section) {
    Object.entries(SECTIONS).forEach(([key, id]) => document.getElementById(id).classList.toggle('hidden', key !== section));
  }

  /** Batalkan pemuatan modul programming yang masih berjalan (mencegah URL/konten ditimpa setelah pindah halaman). */
  function leaveRoom() {
    token++;
    if (releaseLoad) { releaseLoad(); releaseLoad = null; }
  }

  /** Keluar dari Mode Materi: batalkan semua pemuatan tertunda dan lepas loader yang ditahan. */
  function leave() {
    token++;
    hubToken++;
    renderedKey = '';
    if (typeof DiscreteLab !== 'undefined') DiscreteLab.leave();
    if (releaseLoad) { releaseLoad(); releaseLoad = null; }
  }

  function setTitle(text) { document.title = text + ' — COY'; }

  /** Dipanggil app.js setiap kali view "course" tampil. */
  function show(target) {
    const next = target || parsePath(location.pathname);
    const key = `${next.section}:${next.lang}:${next.slug}`;
    const changedSection = next.section !== current.section || next.lang !== current.lang;
    current = next;
    showSection(next.section);

    if (next.section === 'hub') {
      setTitle('Mode Materi');
      refreshHub();
      CourseReader.syncContext('hub');
      renderedKey = '';
      leaveRoom();
      hydrateHub();
    } else if (next.section === 'programming') {
      initList();
      refreshLastBanner();
      if (next.lang) {
        if (renderedKey !== key) openProgramming(next.lang, next.slug);
        CourseReader.syncContext('programming');
      } else {
        leaveRoom();
        renderedKey = '';
        hydrateLanguages();
        document.getElementById('prog-stage-langs').classList.remove('hidden');
        document.getElementById('prog-stage-room').classList.add('hidden');
        setTitle('Dasar-Dasar Pemrograman');
        CourseReader.syncContext('programming');
      }
    } else {
      renderedKey = '';
      leaveRoom();
      setTitle('Matematika Diskrit');
      const release = beginLoad('menyiapkan blueprint modul...');
      DiscreteLab.show(next.slug).catch(() => {}).then(() => { release(); CourseReader.refreshContext(); });
      CourseReader.syncContext('discrete');
    }
    if (typeof icons === 'function') icons();
    if (changedSection && next.section !== 'programming') window.scrollTo(0, 0);
  }

  function parsePath(pathname) {
    const parts = pathname.split('/').filter(Boolean);
    const alias = { ddp: 'programming', diskrit: 'discrete' };
    let section = (parts[1] || '').toLowerCase();
    section = alias[section] || section;
    if (!['programming', 'discrete'].includes(section)) return { section: 'hub', lang: '', slug: '' };
    if (section === 'discrete') return { section, lang: '', slug: (parts[2] || '').toLowerCase() };
    return { section, lang: (parts[2] || '').toLowerCase(), slug: (parts[3] || '').toLowerCase() };
  }

  function init() {
    document.addEventListener('coy:course-progress', refreshHub);
    document.addEventListener('coy:course-last', refreshHub);
    document.addEventListener('click', event => {
      if (!event.target.closest('[data-course-retry]')) return;
      renderedKey = '';
      show(current);
    });
    window.addEventListener('storage', event => { if (!event.key || [MASTERY_KEY, 'coy_course_last'].includes(event.key)) refreshHub(); });
    refreshHub();
    // app.js sudah menentukan view awal sebelum skrip ini dimuat.
    if (COY.mode === 'course') show();
  }

  // Ditunda satu microtask agar window.CourseManager sudah terpasang sebelum DiscreteLab/Reader memanggilnya.
  queueMicrotask(init);
  return { show, leave, parsePath, getCatalog, getIndex, getModule, courseEntry, refreshHub, MASTERY_KEY };
})();
