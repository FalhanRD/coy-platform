'use strict';

/**
 * CourseReader: pembaca materi bersama untuk Programming & Discrete.
 *  1) createShell(): kerangka pembaca (breadcrumb, sidebar accordion + pencarian, panel yang bisa disembunyikan,
 *     Module Bar, Mode Fokus, drawer mobile, navigasi sebelumnya/selanjutnya)
 *  2) programming: render modul 5 bagian (Konsep, Anatomi, Contoh bertab + Output Terminal, Jebakan, Mini Challenge)
 *  3) konteks AI Tutor: window.openAiTutorWithContext() + chip konteks aktif
 * Data modul diambil lazy oleh CourseManager (moduleCache).
 */
window.CourseReader = (() => {
  const KEY_COLLAPSED = 'coy_rd_collapsed';   // desktop: '1' = Daftar Modul ditutup
  const KEY_EDGE = 'coy_rd_edge';             // { side: 'left'|'right', top: px } posisi Samsung Edge Handle
  const KEY_LAST = 'coy_course_last';
  const KEY_LAST_BY_LANG = 'coy_course_last_by_lang';
  const MAX_CODE_CHARS = 6000;
  const MOBILE = '(max-width: 767px)';
  const isMobile = () => matchMedia(MOBILE).matches;

  // ---- Kunci scroll latar belakang saat drawer Daftar Modul terbuka (mobile < 768px) ----
  function syncDrawerLock() {
    const locked = isMobile() && shells.some(sh => sh.state.open && sh.root.offsetParent !== null);
    document.body.classList.toggle('sidebar-open', locked);
  }

  // ---- Skeleton shimmer: pengganti sementara area bacaan saat memuat / berpindah modul ----
  const SKELETON_MS = 380;
  const skeletonHtml = () => `<div class="rd-skel" role="status" aria-label="Memuat materi"><span class="sr-only">Memuat materi…</span>
    <div class="skeleton-line sk-crumb"></div>
    <div class="skeleton-line sk-title"></div>
    <div class="sk-block"><div class="skeleton-line sk-l1"></div><div class="skeleton-line sk-l2"></div><div class="skeleton-line sk-l3"></div><div class="skeleton-line sk-l4"></div></div>
    <div class="skeleton-line sk-sub"></div>
    <div class="skeleton-line sk-code"></div>
    <div class="sk-block"><div class="skeleton-line sk-l1"></div><div class="skeleton-line sk-l3"></div><div class="skeleton-line sk-l2"></div></div>
  </div>`;

  // ---- Tabel sintaks/perbandingan: beri data-label per sel agar bisa tampil sebagai kartu bertumpuk di mobile ----
  function labelTables(root) {
    root.querySelectorAll('table.anat, .md-body table').forEach(table => {
      if (table.dataset.labeled) return;
      const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
      const labels = heads.length ? heads : [...(table.querySelector('tr') ? table.querySelector('tr').children : [])].map(c => c.textContent.trim());
      table.querySelectorAll('tbody tr, tr').forEach(tr => {
        if (tr.parentElement.tagName === 'THEAD') return;
        [...tr.children].forEach((cell, i) => { if (cell.tagName === 'TD' && labels[i]) cell.setAttribute('data-label', labels[i]); });
      });
      table.classList.add('coy-responsive-table');
      table.dataset.labeled = '1';
    });
  }
  const pad = n => String(n).padStart(2, '0');
  const readJson = (key, fallback) => { try { return JSON.parse(store.get(key) || 'null') ?? fallback; } catch { return fallback; } };

  // ======================================================================
  // 1. KERANGKA PEMBACA
  // ======================================================================
  const shells = [];

  /**
   * Samsung Edge Handle: satu preferensi global (sisi + posisi vertikal) yang dipakai semua pembaca.
   * Sisi handle = sisi tempat Daftar Modul terbuka (dan arah dorongan push-layout di desktop).
   */
  const Edge = (() => {
    const saved = readJson(KEY_EDGE, {});
    const pref = { side: saved.side === 'right' ? 'right' : 'left', top: Number.isFinite(saved.top) ? saved.top : null };
    const HEADER = 60;
    const MARGIN = 16;
    const clampTop = (top, height) => Math.max(HEADER + MARGIN, Math.min(window.innerHeight - height - MARGIN - ((document.body.classList.contains('nav-mode-floating') || document.body.classList.contains('nav-mode-orb')) && isMobile() ? 80 : 0), top));

    function place(root) {
      root.dataset.side = pref.side;
      const handle = root.querySelector('[data-rd="edge"]');
      if (handle) {
        const height = handle.offsetHeight || 64;
        handle.style.top = clampTop(pref.top ?? Math.round(window.innerHeight / 3), height) + 'px';
      }
      const close = root.querySelector('[data-rd="close-sidebar"]');
      if (close) {
        close.innerHTML = `<i data-lucide="${pref.side === 'right' ? 'panel-right-close' : 'panel-left-close'}" class="w-4 h-4"></i>`;
      }
    }
    const placeAll = () => document.querySelectorAll('.rd').forEach(place);
    const save = () => store.set(KEY_EDGE, JSON.stringify(pref));

    function setSide(side) {
      if (side === pref.side) return;
      pref.side = side;
      placeAll();
      icons();
    }

    /** Pointer Events = mouse + touch + pen dalam satu jalur. Geser < 5px dianggap klik. */
    function bind(handle, onTap) {
      let drag = null;
      let suppressClick = false;
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        drag = { id: event.pointerId, startY: event.clientY, startX: event.clientX, startTop: handle.offsetTop, moved: false };
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener('pointermove', event => {
        if (!drag || event.pointerId !== drag.id) return;
        const dy = event.clientY - drag.startY;
        const dx = event.clientX - drag.startX;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        if (!drag.moved) { drag.moved = true; handle.classList.add('dragging'); }
        pref.top = clampTop(drag.startTop + dy, handle.offsetHeight);
        handle.style.top = pref.top + 'px';
        setSide(event.clientX > window.innerWidth / 2 ? 'right' : 'left');
      });
      const end = event => {
        if (!drag || event.pointerId !== drag.id) return;
        if (drag.moved) { suppressClick = true; save(); placeAll(); }
        handle.classList.remove('dragging');
        drag = null;
      };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
      handle.addEventListener('click', event => {
        event.preventDefault();
        if (suppressClick) { suppressClick = false; return; }
        onTap();
      });
      // Keyboard: panah kiri/kanan memindahkan sisi, atas/bawah menggeser posisi.
      handle.addEventListener('keydown', event => {
        const step = { ArrowUp: -24, ArrowDown: 24 }[event.key];
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setSide(event.key === 'ArrowLeft' ? 'left' : 'right'); save(); }
        else if (step) { event.preventDefault(); pref.top = clampTop(handle.offsetTop + step, handle.offsetHeight); save(); placeAll(); }
      });
    }

    window.addEventListener('resize', placeAll);
    return { place, placeAll, bind, get side() { return pref.side; } };
  })();

  function createShell(root) {
    const q = sel => root.querySelector(sel);
    const qa = sel => [...root.querySelectorAll(sel)];
    const state = { items: [], active: '', query: '', open: !isMobile() && store.get(KEY_COLLAPSED) !== '1', openGroups: new Set(), hrefOf: slug => '#' + slug, onSelect: null };
    const content = q('.rd-content');
    const sidebar = q('.rd-sidebar');
    const edge = q('[data-rd="edge"]');
    const article = q('.rd-article');
    let skelTimer = 0;

    function applyLayout() {
      root.classList.toggle('side-open', state.open);
      sidebar.setAttribute('aria-hidden', String(!state.open));
      sidebar.inert = !state.open;
      edge.setAttribute('aria-expanded', String(state.open));
      Edge.place(root);
      syncDrawerLock();
    }

    /** Tampilkan skeleton shimmer sebentar di atas area bacaan; konten asli sudah dirender di bawahnya. */
    function flashSkeleton(ms = SKELETON_MS) {
      clearTimeout(skelTimer);
      if (reduceMotion() || !article) return;
      article.classList.add('is-skeleton');
      skelTimer = setTimeout(() => article.classList.remove('is-skeleton'), ms);
    }
    function clearSkeleton() { clearTimeout(skelTimer); if (article) article.classList.remove('is-skeleton'); }

    function setOpen(open, options = {}) {
      state.open = open;
      if (!isMobile()) store.set(KEY_COLLAPSED, open ? '0' : '1');
      applyLayout();
      icons();
      if (open && options.focus) {
        const target = isMobile() ? q('.rd-side-search [data-rd="search"]') : q('.rd-item.on') || q('.rd-item');
        if (target) setTimeout(() => target.focus({ preventScroll: true }), 60);
      }
      if (!open && options.returnFocus) edge.focus({ preventScroll: true });
    }

    function renderNavInto(box) {
      const query = state.query.trim().toLowerCase();
      const groups = [];
      state.items.forEach((item, i) => {
        if (query && !item.title.toLowerCase().includes(query)) return;
        let g = groups.find(x => x.name === item.group);
        if (!g) { g = { name: item.group, items: [] }; groups.push(g); }
        g.items.push({ ...item, no: i + 1 });
      });
      if (!groups.length) { box.innerHTML = '<p class="rd-none">Tidak ada yang cocok.</p>'; return; }
      box.innerHTML = groups.map(g => {
        const hasActive = g.items.some(it => it.slug === state.active);
        const open = !!query || hasActive || state.openGroups.has(g.name);
        return `<div class="rd-group ${open ? 'open' : ''}">
          <button type="button" class="rd-group-head" data-rd-group="${esc(g.name)}" aria-expanded="${open}"><i data-lucide="chevron-down" class="w-4 h-4"></i><span>${esc(g.name)}</span><small>${g.items.length}</small></button>
          <ol class="rd-group-list">${g.items.map(it => `<li><a class="rd-item ${it.slug === state.active ? 'on' : ''}" href="${esc(state.hrefOf(it.slug))}" data-slug="${esc(it.slug)}" title="${esc(it.title)}" ${it.slug === state.active ? 'aria-current="page"' : ''}><span class="rd-no">${pad(it.no)}.</span><span class="rd-name">${esc(it.title)}</span></a></li>`).join('')}</ol>
        </div>`;
      }).join('');
    }

    function renderNav() {
      renderNavInto(q('[data-rd="nav"]'));
      icons();
    }

    function renderModbar() {
      const i = state.items.findIndex(x => x.slug === state.active);
      const text = q('[data-rd-text="modbar"]');
      text.textContent = i < 0 ? '—' : `${pad(i + 1)} / ${pad(state.items.length)} · ${state.items[i].title}`;
    }

    /** Menutup drawer mobile (desktop: panel push-layout tetap sesuai pilihan pengguna). */
    function closeOverlays() {
      if (isMobile() && state.open) setOpen(false);
      else applyLayout();
    }

    function setZen(on, syncFullscreen = true) {
      document.body.classList.toggle('zen-mode', on);
      if (syncFullscreen && !isMobile()) {
        try {
          if (on && !document.fullscreenElement) {
            const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
            if (req) req.call(document.documentElement)?.catch?.(() => {});
          } else if (!on && document.fullscreenElement) {
            const ex = document.exitFullscreen || document.webkitExitFullscreen;
            if (ex) ex.call(document)?.catch?.(() => {});
          }
        } catch {}
      }
      const btn = q('[data-rd="zen"]');
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? 'Keluar Fullscreen / Mode Fokus (Esc)' : 'Mode Fokus & Fullscreen (seperti F11)';
      btn.innerHTML = `<i data-lucide="${on ? 'minimize-2' : 'maximize-2'}" class="w-3.5 h-3.5"></i><span>${on ? 'Keluar Fokus' : 'Mode Fokus'}</span>`;
      icons();
    }

    const onFsChange = () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!isFs && document.body.classList.contains('zen-mode')) {
        setZen(false, false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    Edge.bind(edge, () => setOpen(true, { focus: true }));

    if (article && !article.querySelector('.rd-skeleton')) {
      const sk = document.createElement('div');
      sk.className = 'rd-skeleton';
      sk.setAttribute('aria-hidden', 'true');
      sk.innerHTML = skeletonHtml();
      article.insertBefore(sk, article.firstChild);
    }
    let tblFrame = 0;
    new MutationObserver(() => { cancelAnimationFrame(tblFrame); tblFrame = requestAnimationFrame(() => labelTables(content)); })
      .observe(content, { childList: true, subtree: true });

    root.addEventListener('click', event => {
      const t = event.target.closest('[data-rd], [data-rd-group], .rd-item');
      if (!t || !root.contains(t) || t === edge) return;
      if (t.classList.contains('rd-item')) {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        closeOverlays();
        if (state.onSelect) state.onSelect(t.dataset.slug);
        return;
      }
      if (t.dataset.rdGroup !== undefined) {
        const name = t.dataset.rdGroup;
        const group = t.closest('.rd-group');
        const nowOpen = !group.classList.contains('open');
        group.classList.toggle('open', nowOpen);
        t.setAttribute('aria-expanded', String(nowOpen));
        if (nowOpen) state.openGroups.add(name); else state.openGroups.delete(name);
        return;
      }
      switch (t.dataset.rd) {
        case 'toggle-sidebar': setOpen(!state.open, { focus: !state.open }); break;
        case 'close-sidebar': setOpen(false, { returnFocus: true }); break;
        case 'close-drawer': setOpen(false); break;
        case 'zen': setZen(!document.body.classList.contains('zen-mode')); break;
        default: break;
      }
    });
    root.addEventListener('input', event => {
      if (!event.target.matches('[data-rd="search"]')) return;
      state.query = event.target.value;
      qa('[data-rd="search"]').forEach(input => { if (input !== event.target) input.value = state.query; });
      // Desktop: mengetik di search bar atas membuka Daftar Modul agar hasilnya terlihat.
      if (state.query.trim() && !state.open && !isMobile()) setOpen(true);
      renderNav();
    });
    matchMedia(MOBILE).addEventListener('change', event => {
      state.open = event.matches ? false : store.get(KEY_COLLAPSED) !== '1';
      applyLayout();
      icons();
    });

    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !root.offsetParent) return;
      if (state.open && (isMobile() || sidebar.contains(document.activeElement))) { setOpen(false, { returnFocus: true }); return; }
      if (document.body.classList.contains('zen-mode')) setZen(false);
    });

    const api = {
      root, content, state,
      setItems(items, hrefOf, onSelect) { state.items = items; state.hrefOf = hrefOf; state.onSelect = onSelect; state.query = ''; qa('[data-rd="search"]').forEach(s => { s.value = ''; }); renderNav(); renderModbar(); },
      setActive(slug) { state.active = slug; renderNav(); renderModbar(); },
      setCrumbs(crumbs) {
        q('.rd-crumbs').innerHTML = crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (last || !c.href ? `<span ${last ? 'aria-current="page"' : ''}>${esc(c.label)}</span>` : `<a href="${esc(c.href)}">${esc(c.label)}</a>`) + (last ? '' : '<i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>');
        }).join('');
        icons();
      },
      /** Footer navigasi: desktop = judul tetangga + "Modul 07 dari 18"; mobile = 1 baris "< Prev · 07 / 18 · Next >". */
      setPager(prev, next, noun) {
        const indexOf = item => state.items.findIndex(x => x.slug === item.slug);
        const total = state.items.length;
        const current = prev ? indexOf(prev) + 2 : next ? indexOf(next) : 1;
        const side = (item, kind) => {
          if (!item) return `<span class="pg ${kind} off" aria-hidden="true"></span>`;
          const no = pad(indexOf(item) + 1);
          const arrow = `<i data-lucide="chevron-${kind === 'prev' ? 'left' : 'right'}" class="w-4 h-4"></i>`;
          const label = `<span class="pg-text"><small>${noun} ${kind === 'prev' ? 'Sebelumnya' : 'Selanjutnya'}</small><b>${no}. ${esc(item.title)}</b></span><span class="pg-short">${kind === 'prev' ? 'Prev' : 'Next'}</span>`;
          return `<a class="pg ${kind}" href="${esc(state.hrefOf(item.slug))}" data-slug="${esc(item.slug)}" aria-label="${noun} ${kind === 'prev' ? 'sebelumnya' : 'selanjutnya'}: ${esc(item.title)}">${kind === 'prev' ? arrow + label : label + arrow}</a>`;
        };
        const counter = total ? `<span class="pg-count"><span class="pg-count-long">${noun} <b>${pad(current)}</b> dari ${total}</span><span class="pg-count-short">${pad(current)} / ${pad(total)}</span></span>` : '<span class="pg-count"></span>';
        q('.rd-pager').innerHTML = side(prev, 'prev') + counter + side(next, 'next');
        icons();
      },
      neighbours(slug) {
        const i = state.items.findIndex(x => x.slug === slug);
        return { prev: i > 0 ? state.items[i - 1] : null, next: i >= 0 && i < state.items.length - 1 ? state.items[i + 1] : null, index: i };
      },
      closeOverlays, setZen, applyLayout, setOpen, flashSkeleton, clearSkeleton
    };
    shells.push(api);
    applyLayout();
    return api;
  }

  // Terapkan posisi handle tersimpan ke semua pembaca sedini mungkin (sebelum shell-nya dibuat).
  Edge.placeAll();

  /** Pager <a> memakai data-slug; pastikan klik diarahkan lewat onSelect (SPA) dan bukan reload. */
  document.addEventListener('click', event => {
    const pg = event.target.closest('.rd-pager .pg[data-slug]');
    if (!pg || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const root = pg.closest('.rd');
    const shell = shells.find(s => s.root === root);
    if (shell && shell.state.onSelect) { event.preventDefault(); event.stopPropagation(); shell.state.onSelect(pg.dataset.slug); }
  }, true);

  // ======================================================================
  // 2. TERAKHIR DIBUKA
  // ======================================================================
  function rememberLast(info) {
    store.set(KEY_LAST, JSON.stringify({ ...info, ts: Date.now() }));
    if (info.course === 'programming') {
      const map = readJson(KEY_LAST_BY_LANG, {});
      map[info.lang] = info.slug;
      store.set(KEY_LAST_BY_LANG, JSON.stringify(map));
    }
    document.dispatchEvent(new CustomEvent('coy:course-last'));
    if (window.CoyFlex && info.title) CoyFlex.logActivity({ href: info.course === 'discrete' ? `/course/discrete/${info.slug}` : `/course/programming/${info.lang}/${info.slug}`, title: info.title, subject: info.course === 'discrete' ? 'Matematika Diskrit' : (info.langLabel ? 'Pemrograman · ' + info.langLabel : 'Dasar-Dasar Pemrograman'), category: 'Study Mode', badge: 'Dibaca' });
  }
  const lastOpened = () => readJson(KEY_LAST, null);
  const lastSlugFor = lang => (readJson(KEY_LAST_BY_LANG, {}))[lang] || '';

  // ======================================================================
  // 3. RENDER MODUL PROGRAMMING (5 BAGIAN)
  // ======================================================================
  const prog = { shell: null, lang: '', langLabel: '', index: null, module: null, editors: {}, runIds: 0, mountSeq: 0 };
  const joinCode = code => (Array.isArray(code) ? code.join('\n') : String(code ?? ''));
  const md = text => Markdown.render(text);
  const needsInput = (code, ex) => ex.stdin !== undefined || /Scanner\s*\(|input\s*\(|\bcin\s*>>|getline\s*\(/.test(code);

  const secHead = (n, icon, title) => `<h2 class="sec-title"><span class="sec-no">${n}</span><i data-lucide="${icon}" class="w-4 h-4"></i>${title}</h2>`;

  function sectionConcept(m) {
    const c = m.concept || {};
    return `<section class="sec" id="sec-concept">${secHead(1, 'lightbulb', 'Konsep &amp; Analogi Sehari-hari')}
      <div class="md-body">${md(c.summary || '')}</div>
      ${c.analogy ? `<aside class="analogy"><span class="analogy-ico"><i data-lucide="coffee" class="w-4 h-4"></i></span><div><b>Analogi</b><div class="md-body">${md(c.analogy)}</div></div></aside>` : ''}
      ${(c.when || []).length ? `<div class="when"><b>Kapan dipakai?</b><ul>${c.when.map(w => `<li>${Markdown.renderInline(w)}</li>`).join('')}</ul></div>` : ''}
    </section>`;
  }

  function sectionAnatomy(m) {
    const a = m.anatomy;
    if (!a) return '';
    const table = a.head && a.rows
      ? `<div class="tbl-wrap"><table class="anat"><thead><tr>${a.head.map(h => `<th>${Markdown.renderInline(h)}</th>`).join('')}</tr></thead><tbody>${a.rows.map(r => `<tr>${r.map((c, i) => `<td ${i === 0 ? 'class="first"' : ''}>${Markdown.renderInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
    return `<section class="sec" id="sec-anatomy">${secHead(2, 'blocks', 'Anatomi Sintaks / Struktur Konsep')}
      ${a.intro ? `<div class="md-body">${md(a.intro)}</div>` : ''}${table}</section>`;
  }

  function terminalHtml(key) {
    return `<div class="term" data-term="${key}"><div class="term-h"><i data-lucide="terminal" class="w-3.5 h-3.5"></i>Output Terminal</div><pre>Tekan "Try it Yourself" atau Ctrl + Enter untuk menjalankan kode.</pre></div>`;
  }

  function codeToolbar(key, opts = {}) {
    return `<div class="ex-f">
      <button type="button" class="btn btn-solid" data-act="run" data-key="${key}" title="Jalankan kode (Ctrl + Enter)"><i data-lucide="play" class="w-3 h-3"></i>Try it Yourself<kbd>Ctrl + Enter</kbd></button>
      <button type="button" class="btn" data-act="copy" data-key="${key}"><i data-lucide="copy" class="w-3 h-3"></i><span>Salin</span></button>
      <button type="button" class="btn" data-act="wrap" data-key="${key}" aria-pressed="false" title="Bungkus baris panjang"><i data-lucide="wrap-text" class="w-3 h-3"></i>Wrap Text</button>
      <button type="button" class="btn" data-act="reset" data-key="${key}"><i data-lucide="rotate-ccw" class="w-3 h-3"></i>Reset</button>
      <button type="button" class="btn" data-act="ask" data-key="${key}"><i data-lucide="bot" class="w-3 h-3"></i>Tanya AI</button>
      ${opts.extra || ''}
    </div>`;
  }

  function stdinHtml(key, value) {
    return `<label class="stdin"><span>Input (stdin), satu nilai per baris</span><textarea rows="2" data-stdin="${key}" spellcheck="false" placeholder="Opsional">${esc(value || '')}</textarea></label>`;
  }

  function sectionExamples(m) {
    const ex = m.examples || [];
    if (!ex.length) return '';
    const tabs = ex.map((e, i) => `<button type="button" role="tab" class="ex-tab ${i === 0 ? 'on' : ''}" id="tab-ex-${i}" data-act="tab" data-i="${i}" aria-selected="${i === 0}" aria-controls="pane-ex-${i}" tabindex="${i === 0 ? 0 : -1}">${esc(e.title)}</button>`).join('');
    const panes = ex.map((e, i) => {
      const code = joinCode(e.code);
      return `<div class="ex-pane ${i === 0 ? '' : 'hidden'}" role="tabpanel" id="pane-ex-${i}" aria-labelledby="tab-ex-${i}" data-pane="${i}">
        ${e.caption ? `<div class="md-body ex-cap">${md(e.caption)}</div>` : ''}
        <div class="ex">
          <div class="ex-h"><div>${esc(e.title)}</div><span>${esc((LANG[e.language || prog.lang] || {}).label || e.language || prog.lang)}</span></div>
          <div class="ex-cm" data-cm="ex-${i}"></div>
          ${needsInput(code, e) ? stdinHtml('ex-' + i, e.stdin) : ''}
          ${codeToolbar('ex-' + i)}
          ${terminalHtml('ex-' + i)}
        </div></div>`;
    }).join('');
    return `<section class="sec" id="sec-examples">${secHead(3, 'square-terminal', 'Contoh Bertahap dengan Output Terminal')}
      <div class="ex-tabs" role="tablist" aria-label="Contoh kode">${tabs}</div>${panes}</section>`;
  }

  function sectionPitfalls(m) {
    const list = m.pitfalls || [];
    if (!list.length) return '';
    const side = (kind, data) => `<div class="pit-side ${kind}"><div class="pit-label"><i data-lucide="${kind === 'wrong' ? 'circle-x' : 'circle-check'}" class="w-4 h-4"></i>${kind === 'wrong' ? 'Salah' : 'Benar'}</div>
      ${data.code ? `<pre class="pit-code"><code>${esc(joinCode(data.code))}</code></pre>` : ''}${data.note ? `<div class="md-body pit-note">${md(data.note)}</div>` : ''}</div>`;
    return `<section class="sec" id="sec-pitfalls">${secHead(4, 'triangle-alert', 'Studi Kasus &amp; Jebakan Umum')}
      ${list.map(p => `<div class="pit"><h3>${esc(p.title)}</h3><div class="pit-grid">${side('wrong', p.wrong || {})}${side('right', p.right || {})}</div>${p.why ? `<div class="md-body pit-why"><b>Mengapa?</b> ${Markdown.renderInline(p.why)}</div>` : ''}</div>`).join('')}</section>`;
  }

  function sectionChallenge(m) {
    const c = m.challenge;
    if (!c) return '';
    const code = joinCode(c.starter);
    return `<section class="sec" id="sec-challenge">${secHead(5, 'flag', 'Mini Challenge')}
      <div class="md-body">${md(c.prompt)}</div>
      ${c.hint ? `<p class="ch-hint"><i data-lucide="lightbulb" class="w-3.5 h-3.5"></i>${Markdown.renderInline(c.hint)}</p>` : ''}
      <div class="ex">
        <div class="ex-h"><div>Tulis jawabanmu di sini</div><span>${esc((LANG[c.language || prog.lang] || {}).label || prog.lang)}</span></div>
        <div class="ex-cm" data-cm="ch"></div>
        ${needsInput(code, c) ? stdinHtml('ch', c.stdin) : ''}
        ${codeToolbar('ch')}
        ${terminalHtml('ch')}
      </div>
      <button type="button" class="btn ch-reveal" data-act="reveal" aria-expanded="false"><i data-lucide="eye" class="w-3.5 h-3.5"></i><span>Lihat Kunci &amp; Pembahasan</span></button>
      <div class="ch-solution hidden" data-solution>
        <div class="ex-h"><div>Kunci jawaban</div><span>${esc((LANG[c.language || prog.lang] || {}).label || prog.lang)}</span></div>
        <div class="ex-cm" data-cm="sol"></div>
        <div class="md-body ch-explain">${md(c.explanation || '')}</div>
      </div></section>`;
  }

  function sectionQuiz(m) {
    const hasQuiz = (m.quiz || []).length || AIService.isReady();
    if (!hasQuiz) return '';
    return `<section class="uji">
      <div><div class="font-semibold">Uji Pemahaman</div><div class="text-xs text-[#586069]">Kerjakan kuis dari modul ini${AIService.isReady() ? ' (dibuat AI)' : ''}.</div></div>
      <button type="button" class="btn btn-solid px-3.5 py-2" data-act="quiz"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>Uji Pemahaman / Generate Kuis dari Materi</button>
    </section>`;
  }

  function moduleHtml(m, no) {
    const tipList = (m.tips || []).map(t => `<div class="tip"><i data-lucide="lightbulb" class="w-4 h-4"></i><div class="md-body">${md(t)}</div></div>`).join('');
    return `<header class="mod-head"><span class="mod-no">${pad(no)}</span><div><p class="mod-kicker">${esc(prog.langLabel)} · ${esc(m.level || '')}</p><h1 class="m-title">${esc(m.title)}</h1></div></header>
      ${sectionConcept(m)}${sectionAnatomy(m)}${sectionExamples(m)}${sectionPitfalls(m)}${sectionChallenge(m)}${tipList ? `<div class="tips">${tipList}</div>` : ''}${sectionQuiz(m)}`;
  }

  /** Editor kode (CodeMirror) dimuat lazy: kerangka modul tampil dulu, editor menyusul setelah library siap. */
  function mountEditors(m) {
    prog.editors = {};
    if (window.CodeMirror) { mountEditorsNow(m); return; }
    const stamp = ++prog.mountSeq;
    prog.shell.content.querySelectorAll('[data-cm]').forEach(host => { host.innerHTML = '<div class="rd-loading" role="status"><span class="spin"></span>Memuat editor…</div>'; });
    COY.loadEditor().then(() => {
      if (stamp === prog.mountSeq && prog.module === m) mountEditorsNow(m);
    }).catch(() => {
      if (stamp !== prog.mountSeq) return;
      prog.shell.content.querySelectorAll('[data-cm]').forEach(host => { host.innerHTML = '<div class="rd-error">Editor gagal dimuat. <button type="button" class="btn" data-course-retry>Coba lagi</button></div>'; });
    });
  }

  function mountEditorsNow(m) {
    prog.editors = {};
    const mode = key => (LANG[(key === 'ch' || key === 'sol') && m.challenge ? (m.challenge.language || prog.lang) : prog.lang] || {}).mode || null;
    const make = (key, value, readOnly) => {
      const host = prog.shell.content.querySelector(`[data-cm="${key}"]`);
      if (!host) return null;
      host.textContent = ''; // buang placeholder "memuat"
      installEditorCommands();
      const editor = readOnly
        ? CodeMirror(host, { ...EDITOR_OPTIONS, value, mode: mode(key), readOnly: true, viewportMargin: Infinity })
        : createEditor(host, { value, mode: mode(key), extraKeys: { 'Ctrl-Enter': () => runKey(key), 'Cmd-Enter': () => runKey(key) } });
      return editor;
    };
    (m.examples || []).forEach((e, i) => { prog.editors['ex-' + i] = { cm: make('ex-' + i, joinCode(e.code), false), original: joinCode(e.code), meta: e }; });
    if (m.challenge) {
      prog.editors.ch = { cm: make('ch', joinCode(m.challenge.starter), false), original: joinCode(m.challenge.starter), meta: m.challenge };
      prog.editors.sol = { cm: make('sol', joinCode(m.challenge.solution), true), original: joinCode(m.challenge.solution), meta: m.challenge };
    }
    refreshEditors();
  }

  function refreshEditors() {
    setTimeout(() => Object.values(prog.editors).forEach(e => e.cm && e.cm.refresh()), 0);
  }

  const termOf = key => prog.shell.content.querySelector(`[data-term="${key}"]`);

  async function runKey(key) {
    const entry = prog.editors[key];
    if (!entry || !entry.cm) return;
    const meta = entry.meta;
    const lang = meta.language || prog.lang;
    const term = termOf(key);
    const out = term.querySelector('pre');
    const setTerm = (text, isError) => { out.textContent = text; term.classList.toggle('err', !!isError); };
    const btn = prog.shell.content.querySelector(`[data-act="run"][data-key="${key}"]`);
    if (!BACKEND_LANGS.includes(lang)) { setTerm('Bahasa ini belum bisa dijalankan di compiler backend.', true); return; }
    const stdinEl = prog.shell.content.querySelector(`[data-stdin="${key}"]`);
    const stdin = stdinEl ? stdinEl.value : '';
    if (btn) btn.disabled = true;
    setTerm('Menjalankan…', false);
    try {
      // source: 'terminal' memberi tahu backend memakai OnlineCompiler (Quiz Mode tidak mengirimnya).
      const response = await COY.postApi('', { source: 'terminal', language: lang, code: entry.cm.getValue(), inputs: [stdin], setup: meta.setup || prog.module.setup || '', ...(lang === 'sql' ? { script: true } : {}) });
      if (response.status === 'compile_error') setTerm(response.compiler_error || 'Compile error', true);
      else if (response.status === 'error') setTerm(response.message || 'Error pada backend.', true);
      else {
        const run = (response.runs || [])[0] || {};
        setTerm(((run.output || '') + (run.error ? '\n' + run.error : '')) || '(tidak ada output)', run.status !== 'ok');
      }
    } catch (error) {
      const denied = { 403: 'Permintaan ditolak server (asal halaman atau token tidak diizinkan).', 413: 'Kode melebihi batas 15 KB.', 429: 'Terlalu banyak permintaan. Coba lagi dalam satu menit.' };
      const status = (/HTTP (\d+)/.exec(error.message) || [])[1];
      setTerm(denied[status] || 'Backend belum aktif. Jalankan scripts/start.bat (atau: php -S localhost:8000 -t public public/index.php) lalu buka http://localhost:8000', true);
    }
    if (btn) btn.disabled = false;
  }

  function selectTab(i, focus) {
    const root = prog.shell.content;
    root.querySelectorAll('.ex-tab').forEach((t, idx) => {
      const on = idx === i;
      t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    root.querySelectorAll('.ex-pane').forEach((p, idx) => p.classList.toggle('hidden', idx !== i));
    const entry = prog.editors['ex-' + i];
    if (entry && entry.cm) setTimeout(() => entry.cm.refresh(), 0);
  }

  async function copyKey(key, button) {
    const entry = prog.editors[key];
    const label = button.querySelector('span');
    if (!entry || !entry.cm) return;
    try { await navigator.clipboard.writeText(entry.cm.getValue()); label.textContent = 'Tersalin!'; setTimeout(() => { label.textContent = 'Salin'; }, 1200); }
    catch { label.textContent = 'Gagal menyalin'; }
  }

  function onContentClick(event) {
    const t = event.target.closest('[data-act]');
    if (!t || !prog.module || !prog.shell.content.contains(t)) return;
    const key = t.dataset.key;
    switch (t.dataset.act) {
      case 'tab': selectTab(Number(t.dataset.i)); break;
      case 'run': runKey(key); break;
      case 'copy': copyKey(key, t); break;
      case 'wrap': { if (!prog.editors[key] || !prog.editors[key].cm) break; const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', String(on)); t.classList.toggle('is-on', on); prog.editors[key].cm.setOption('lineWrapping', on); setTimeout(() => prog.editors[key].cm.refresh(), 0); break; }
      case 'reset': if (prog.editors[key] && prog.editors[key].cm) prog.editors[key].cm.setValue(prog.editors[key].original); break;
      case 'ask': askAboutCode(key); break;
      case 'reveal': {
        const box = prog.shell.content.querySelector('[data-solution]');
        const show = box.classList.contains('hidden');
        box.classList.toggle('hidden', !show);
        t.setAttribute('aria-expanded', String(show));
        t.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" class="w-3.5 h-3.5"></i><span>${show ? 'Sembunyikan Kunci' : 'Lihat Kunci &amp; Pembahasan'}</span>`;
        icons();
        if (show) refreshEditors();
        break;
      }
      case 'quiz': generateQuiz(); break;
      case 'vid-play': playVideoCard(t); break;
      case 'vid-part': selectVideoPart(Number(t.dataset.i)); break;
      default: break;
    }
  }

  function onContentKeydown(event) {
    const tab = event.target.closest('.ex-tab');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = [...prog.shell.content.querySelectorAll('.ex-tab')];
    let i = tabs.indexOf(tab);
    if (event.key === 'ArrowLeft') i = (i - 1 + tabs.length) % tabs.length;
    else if (event.key === 'ArrowRight') i = (i + 1) % tabs.length;
    else i = event.key === 'Home' ? 0 : tabs.length - 1;
    event.preventDefault();
    selectTab(i, true);
  }

  const QUIZ_SYSTEM = 'Anda pembuat soal ujian. Dari materi yang diberikan, buat 3 soal pilihan ganda dalam Bahasa Indonesia. ' +
    'Balas HANYA dengan JSON array tanpa teks lain, tiap elemen: {"type":"mcq","prompt":"...","options":["...","...","...","..."],"answerKey":"teks opsi yang benar"}.';

  async function generateQuiz() {
    const m = prog.module;
    const button = prog.shell.content.querySelector('[data-act="quiz"]');
    const original = button.innerHTML;
    let questions = null;
    if (AIService.isReady()) {
      button.disabled = true;
      button.textContent = 'Membuat kuis dengan AI…';
      try {
        const reply = await AIService.call({ system: `${QUIZ_SYSTEM} ${Markdown.RULES}`, prompt: `Materi: ${m.title}\n\n${moduleText(m)}` });
        questions = JSON.parse(reply.slice(reply.indexOf('['), reply.lastIndexOf(']') + 1));
        if (COY.validate(questions)) questions = null;
      } catch { questions = null; }
      button.disabled = false;
      button.innerHTML = original;
      icons();
    }
    if (!questions) questions = m.quiz;
    if (!questions || !questions.length) { alert('Modul ini belum punya latihan, dan AI belum aktif untuk membuatnya otomatis.'); return; }
    COY.loadQuiz({ judul: 'Uji Pemahaman: ' + m.title, soal: questions }, { fromMateri: true });
  }

  function moduleText(m) {
    const parts = [stripHtml(Markdown.render((m.concept || {}).summary || '')), (m.concept || {}).analogy || ''];
    (m.examples || []).forEach(e => parts.push(`Contoh ${e.title}:\n${joinCode(e.code)}`));
    if (m.challenge) parts.push('Mini challenge: ' + stripHtml(Markdown.render(m.challenge.prompt)));
    return parts.filter(Boolean).join('\n\n');
  }

  function codeOf(key) {
    const entry = prog.editors[key];
    const live = entry && entry.cm ? entry.cm.getValue() : '';
    return live && live.trim() ? live : (entry ? entry.original : '');
  }

  function askAboutCode(key) {
    const m = prog.module;
    const entry = prog.editors[key];
    if (!entry) return; // editor belum selesai dimuat
    const code = codeOf(key);
    const label = key === 'ch' ? 'Mini Challenge' : (entry.meta.title || 'Contoh');
    openAiTutorWithContext({
      source: 'programming',
      course: 'Dasar-Dasar Pemrograman',
      language: prog.langLabel,
      topic: m.title,
      caption: label,
      code,
      question: key === 'ch'
        ? 'Saya mengerjakan Mini Challenge ini. Beri petunjuk bertahap untuk kode saya (jangan langsung beri kunci jawaban):\n```\n' + code.slice(0, MAX_CODE_CHARS) + '\n```'
        : 'Jelaskan kode berikut baris per baris:\n```\n' + code.slice(0, MAX_CODE_CHARS) + '\n```'
    });
  }

  /**
   * Buka satu modul programming. Dipanggil CourseManager setelah index & modul siap (dari moduleCache).
   * data = { lang, langLabel, index, module, slug }
   */
  const videoCache = new Map();
  let curVideoList = [];
  let curVideoIdx = 0;

  function loadVideosForLang(lang) {
    if (!lang) return Promise.resolve(null);
    if (videoCache.has(lang)) return Promise.resolve(videoCache.get(lang));
    return COY.fetchJson(`/api/content?path=course/programming/${encodeURIComponent(lang)}/videos.json`)
      .then(data => {
        const val = data && data.modules && typeof data.modules === 'object' ? data : null;
        videoCache.set(lang, val);
        return val;
      })
      .catch(() => {
        videoCache.set(lang, null);
        return null;
      });
  }

  function ytIdOf(item) {
    if (item && /^[a-zA-Z0-9_-]{11}$/.test(item.videoId || '')) return item.videoId;
    const m = /[?&]v=([a-zA-Z0-9_-]{11})/.exec(String(item && item.url || ''));
    return m ? m[1] : '';
  }

  function renderVideoSectionHtml(list, idx = 0) {
    if (!Array.isArray(list) || !list.length) return '';
    const cur = list[idx] || list[0];
    const vid = ytIdOf(cur);
    if (!vid) return '';
    const start = Math.max(0, Number(cur.start || 0));
    const end = Math.max(0, Number(cur.end || 0));
    const hasRange = end > start;
    const durMin = hasRange ? Math.max(1, Math.round((end - start) / 60)) : 0;
    const rangeBadge = hasRange
      ? `${cur.label || ''} - ${cur.endLabel || ''} · ${durMin} mnt`
      : (cur.label ? 'Mulai ' + cur.label : 'Tersedia');
    const thumb = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    const pills = list.length > 1
      ? `<div class="rd-vid-pills" role="tablist" aria-label="Pilih bagian video">${list.map((it, i) => {
          const s = Number(it.start || 0);
          const e = Number(it.end || 0);
          const tag = (e > s && it.endLabel) ? `${it.label} - ${it.endLabel}` : (it.label || '');
          return `
          <button type="button" class="rd-vid-pill${i === idx ? ' is-on' : ''}" role="tab" aria-selected="${i === idx}" data-act="vid-part" data-i="${i}">
            <span>${esc(it.title)}</span>${tag ? `<small>${esc(tag)}</small>` : ''}
          </button>`;
        }).join('')}</div>`
      : '';
    return `<section class="sec" id="sec-video">
      <div class="rd-vid-head">
        <span class="rd-vid-title"><span class="rd-vid-ico"><i data-lucide="play" class="w-3 h-3"></i></span>Video Pembelajaran</span>
        <span class="rd-vid-badge">${esc(rangeBadge)}</span>
      </div>
      <div class="rd-vid-card">
        <div class="rd-vid-stage" data-vid-stage data-vid="${esc(vid)}" data-start="${start}" data-end="${end}">
          <button type="button" class="rd-vid-poster" data-act="vid-play" aria-label="Putar video ${esc(cur.title)}">
            <img src="${esc(thumb)}" alt="${esc(cur.title)}" loading="lazy">
            <span class="rd-vid-play" aria-hidden="true"><i data-lucide="play" class="w-6 h-6"></i></span>
          </button>
        </div>
        <div class="rd-vid-meta">
          <div class="rd-vid-info">
            <strong>${esc(cur.title)}</strong>
            <span>${esc(cur.channel || 'YouTube')}</span>
          </div>
          <a href="${esc(cur.url || ('https://www.youtube.com/watch?v=' + vid))}" target="_blank" rel="noopener noreferrer" class="rd-vid-ext">Tonton di YouTube <i data-lucide="external-link" class="w-3 h-3"></i></a>
        </div>
        ${pills}
      </div>
    </section>`;
  }

  function playVideoCard(btn) {
    const stage = btn.closest('[data-vid-stage]');
    if (!stage) return;
    const vid = stage.dataset.vid;
    const start = Math.max(0, Number(stage.dataset.start || 0));
    const end = Math.max(0, Number(stage.dataset.end || 0));
    const rangeParams = (start > 0 ? '&start=' + start : '') + (end > start ? '&end=' + end : '');
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1&rel=0&cc_load_policy=0&playsinline=1${rangeParams}`;
    stage.innerHTML = `<iframe src="${src}" width="100%" height="100%" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;display:block" title="Video Pembelajaran" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  }

  function selectVideoPart(idx) {
    if (!curVideoList.length || idx < 0 || idx >= curVideoList.length) return;
    curVideoIdx = idx;
    const sec = prog.shell && prog.shell.content.querySelector('#sec-video');
    if (!sec) return;
    sec.outerHTML = renderVideoSectionHtml(curVideoList, curVideoIdx);
    const playBtn = prog.shell.content.querySelector('#sec-video [data-act="vid-play"]');
    if (playBtn) playVideoCard(playBtn);
    icons();
  }

  function mountVideos(lang, slug) {
    curVideoList = [];
    curVideoIdx = 0;
    const stamp = prog.mountSeq;
    loadVideosForLang(lang).then(vData => {
      if (!vData || prog.lang !== lang || !prog.shell) return;
      if (stamp !== prog.mountSeq && prog.module && prog.module.slug && prog.module.slug !== slug) return;
      const list = vData.modules && vData.modules[slug];
      if (!Array.isArray(list) || !list.length) return;
      const head = prog.shell.content.querySelector('.mod-head');
      if (!head || prog.shell.content.querySelector('#sec-video')) return;
      curVideoList = list;
      curVideoIdx = 0;
      head.insertAdjacentHTML('afterend', renderVideoSectionHtml(list, 0));
      icons();
    });
  }

  function renderProgramming(data) {
    const shell = ensureProgShell();
    prog.lang = data.lang; prog.langLabel = data.langLabel; prog.index = data.index; prog.module = data.module;
    const { prev, next, index } = shell.neighbours(data.slug);
    shell.content.innerHTML = moduleHtml(data.module, index + 1);
    shell.flashSkeleton();
    shell.setCrumbs([{ label: 'Semua Kursus', href: '/course' }, { label: 'Dasar-Dasar Pemrograman', href: '/course/programming' }, { label: data.langLabel }]);
    shell.setPager(prev, next, 'Modul');
    shell.setActive(data.slug);
    mountEditors(data.module);
    mountVideos(data.lang, data.slug);
    icons();
    document.title = `${data.module.title} · ${data.langLabel} — COY`;
    rememberLast({ course: 'programming', lang: data.lang, langLabel: data.langLabel, slug: data.slug, title: data.module.title });
    clearStudyContext();
    refreshContext();
    window.scrollTo(0, 0);
  }

  /** Kerangka pembaca dibuat sekali, sedini mungkin (juga untuk status memuat/galat sebelum data tiba). */
  function ensureProgShell() {
    if (!prog.shell) {
      const root = document.querySelector('#prog-stage-room .rd');
      if (!root) return null;
      const s = createShell(root);
      s.content.addEventListener('click', onContentClick);
      s.content.addEventListener('keydown', onContentKeydown);
      prog.shell = s;
    }
    return prog.shell;
  }

  function setupProgrammingList(lang, langLabel, index, hrefOf, onSelect, activeSlug) {
    const shell = ensureProgShell();
    shell.setItems(index.modules.map(m => ({ slug: m.slug, title: m.title, group: m.group || m.level || 'Modul', level: m.level })), hrefOf, onSelect);
    shell.setActive(activeSlug || '');
    return shell;
  }

  const showProgrammingLoading = () => {
    if (!ensureProgShell()) return;
    prog.shell.clearSkeleton();
    prog.shell.content.innerHTML = skeletonHtml();
    prog.shell.root.querySelector('.rd-pager').innerHTML = '';
  };
  const showProgrammingError = (message, options = {}) => {
    if (!ensureProgShell()) return;
    prog.shell.root.querySelector('.rd-pager').innerHTML = '';
    prog.shell.content.innerHTML = `<div class="rd-error" role="alert"><p>${esc(message)}</p>${options.retry ? '<button type="button" class="btn rd-retry" data-course-retry>Coba lagi</button>' : ''}</div>`;
  };

  const ERROR_HINTS = [
    [/cannot find symbol/i, 'Compiler tidak menemukan nama (variabel/method/class) yang Anda pakai. Cek ejaan dan huruf besar-kecil (Java case-sensitive), pastikan sudah dideklarasikan dan di-import.'],
    [/';' expected|expected ';'/i, 'Ada titik koma (;) yang kurang. Lihat baris yang disebut — biasanya titik koma hilang di akhir baris itu atau baris sebelumnya.'],
    [/incompatible types|possible lossy conversion/i, 'Tipe data tidak cocok. Contoh: memasukkan nilai double/long ke int. Ubah tipe variabel (mis. int -> long) atau lakukan casting.'],
    [/class .* is public, should be declared/i, 'Nama class public harus sama dengan nama file. Gunakan "public class Main" atau hapus kata public.'],
    [/IndentationError/, 'Indentasi Python tidak konsisten. Gunakan 4 spasi per level dan jangan campur tab dengan spasi.'],
    [/SyntaxError/, 'Ada kesalahan sintaks Python — cek tanda kurung/kutip yang belum ditutup dan titik dua (:) setelah if/for/def.'],
    [/NameError: name '(\w+)'/, 'Variabel/fungsi belum didefinisikan atau salah ketik. Pastikan didefinisikan sebelum dipakai.'],
    [/TypeError/, 'Tipe data tidak sesuai operasi. Contoh: menjumlah str dengan int — ubah dengan int() atau str().'],
    [/ValueError/, 'Nilai tidak bisa dikonversi (mis. int("abc")). Periksa format input yang dibaca.'],
    [/ZeroDivision|divide by zero|ArithmeticException/i, 'Terjadi pembagian dengan nol. Tambahkan pengecekan sebelum membagi.'],
    [/not declared in this scope|undefined reference/i, 'C++: nama belum dideklarasikan / lupa #include / lupa mendefinisikan fungsi. Periksa header dan ejaan.'],
    [/NoSuchElementException|EOFError/, 'Program membaca input lebih banyak dari yang tersedia. Pastikan jumlah pembacaan (Scanner/input()) sesuai format input tes.'],
    [/ArrayIndexOutOfBounds|IndexError/, 'Indeks array di luar batas. Indeks valid adalah 0 sampai panjang - 1.'],
    [/timeout|time limit/i, 'Program terlalu lama (kemungkinan perulangan tak berujung). Periksa kondisi berhenti loop.']
  ];

  function explainError(text) {
    const hint = ERROR_HINTS.find(([pattern]) => pattern.test(text));
    const line = (text.match(/(?:line |\.java:|\.cpp:|main\.py", line )(\d+)/i) || [])[1];
    const base = hint ? hint[1] : 'Saya belum mengenali pola error ini. Baca pesan paling atas pada terminal — itu biasanya penyebab utamanya.';
    return base + (line ? `\n\nBaris yang ditunjuk: **${line}**. Mulai periksa dari sana.` : '');
  }



  // ======================================================================
  // 4. KONTEKS AI TUTOR: activeStudyContext + chip + openAiTutorWithContext
  // ======================================================================
  let activeStudyContext = null;
  const inCourseView = () => COY.mode === 'course';

  function currentStudy() {
    if (!activeStudyContext) return null;
    let live = {};
    if (typeof activeStudyContext.refresh === 'function') {
      try { live = activeStudyContext.refresh() || {}; } catch { live = {}; }
    }
    const { refresh, question, ...base } = activeStudyContext;
    return { ...base, ...live };
  }

  const studyLabel = c => [c.course, c.language, c.topic].filter(Boolean).join(' · ');

  function studyText(c) {
    const lines = [`KURSUS: ${c.course || '-'}`];
    if (c.language) lines.push(`BAHASA: ${c.language}`);
    lines.push(`TOPIK AKTIF: ${c.topic || '-'}`);
    if (c.summary) lines.push(`RINGKASAN: ${c.summary}`);
    if (c.intuition) lines.push(`INTUISI: ${c.intuition}`);
    if (c.labTitle) lines.push(`LAB AKTIF: ${c.labTitle}`);
    if (c.labState) lines.push(`KONDISI LAB SAAT INI (yang sedang diuji pengguna): ${c.labState}`);
    if (c.caption) lines.push(`BAGIAN: ${c.caption}`);
    if (c.code) lines.push(`KODE LENGKAP:\n${String(c.code).slice(0, MAX_CODE_CHARS)}`);
    return lines.join('\n');
  }

  function ensureChip() {
    let chip = document.getElementById('ai-study-chip');
    if (chip) return chip;
    const anchor = document.querySelector('#ai-view-chat .ai-chips');
    if (!anchor) return null;
    chip = document.createElement('div');
    chip.id = 'ai-study-chip';
    chip.className = 'ai-study-chip';
    chip.hidden = true;
    anchor.parentNode.insertBefore(chip, anchor);
    chip.addEventListener('click', event => { if (event.target.closest('[data-chip-clear]')) clearStudyContext(); });
    return chip;
  }

  function renderChip() {
    const chip = ensureChip();
    if (!chip) return;
    const study = inCourseView() ? currentStudy() : null;
    if (!study) { chip.hidden = true; chip.innerHTML = ''; return; }
    const head = [study.course, study.language].filter(Boolean).join(' · ');
    chip.innerHTML = `<span class="chip-ico"><i data-lucide="book-open" class="w-3.5 h-3.5"></i></span>` +
      `<span class="chip-text">Konteks: ${esc(head)}<small>${esc(study.topic || '')}</small></span>` +
      `<button type="button" class="chip-clear" data-chip-clear aria-label="Hapus konteks belajar" title="Hapus konteks"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>`;
    chip.hidden = false;
    icons();
  }

  function clearStudyContext() {
    if (!activeStudyContext) return;
    activeStudyContext = null;
    refreshContext();
  }

  /** Konteks milik kursus lain dibuang saat halaman berganti. */
  function syncContext(source) {
    if (activeStudyContext && activeStudyContext.source !== source) clearStudyContext();
    else refreshContext();
  }

  /**
   * Pintu tunggal tombol "Tanya AI".
   * payload: { source, course, language?, topic, summary?, intuition?, labTitle?, labState?, code?, caption?,
   *            refresh?: () => payloadBaru, question?: string }
   */
  function openAiTutorWithContext(payload) {
    if (!payload || typeof payload !== 'object') return false;
    activeStudyContext = { ...payload };
    refreshContext();
    AITutor.open();
    if (AITutor.showChat) AITutor.showChat();
    if (payload.question) AITutor.send(payload.question);
    else { const input = document.getElementById('ai-text'); if (input) input.focus(); }
    return true;
  }
  window.openAiTutorWithContext = openAiTutorWithContext;

  function context() {
    if (COY.mode === 'kuis' && COY.hasQuiz) return COY.getQuizContext();
    const study = inCourseView() ? currentStudy() : null;
    if (study) return { type: 'study', ...study };
    if (inCourseView() && prog.module && document.getElementById('prog-stage-room') && !document.getElementById('prog-stage-room').classList.contains('hidden')) {
      return { type: 'materi', judul: prog.module.title, text: moduleText(prog.module) };
    }
    return { type: 'none' };
  }

  function contextLabel(c) {
    if (c.type === 'study') return studyLabel(c);
    if (c.type === 'materi') return 'Materi: ' + c.judul;
    if (c.type === 'kuis') {
      const lang = c.lang ? ` · ${(LANG[c.lang] || {}).label || c.lang}` : '';
      return `Soal ${c.no}/${c.total}${lang}${c.terminal ? ' · ada output/error terakhir' : ''}`;
    }
    return 'belum ada konteks';
  }

  function contextText(c) {
    if (c.type === 'study') return studyText(c);
    if (c.type === 'materi') return `MATERI: ${c.judul}\n${c.text}`;
    if (c.type !== 'kuis') return '(tidak ada konteks)';
    let text = `SOAL ${c.no}/${c.total} (${c.qtype})\n${c.prompt}`;
    if (c.options) text += `\nPilihan: ${c.options.join(' | ')}\nPilihan siswa: ${c.selected ?? '(belum memilih)'}`;
    if (c.code !== undefined) {
      text += `\nBahasa: ${c.lang}\nKode siswa:\n${c.code}`;
      if (c.checks.length) text += '\nHasil tes: ' + c.checks.map(x => `${x.test} => expected "${x.expected}", got "${x.got}" (${x.ok ? 'passed' : 'failed'})`).join('; ');
      if (c.terminal) text += `\nOutput/terminal terakhir:\n${c.terminal}`;
    }
    return text;
  }

  function refreshContext() {
    if (!inCourseView() && document.body.classList.contains('zen-mode')) shells.forEach(s => s.setZen(false));
    syncDrawerLock();
    AITutor.refreshContext();
    renderChip();
  }


  function simulateReply(question, c) {
    const note = '_[Mode simulasi — isi API key di Settings untuk mengaktifkan AI]_\n\n';
    const q = question.toLowerCase();
    if (c.type === 'kuis') {
      if (c.terminal && /error|salah|gagal|kenapa|bug|terminal|output/.test(q)) {
        const failed = c.checks.filter(x => !x.ok);
        const detail = failed.length ? `\n\nTes yang gagal: ${failed.map(x => `\`${x.test}\` (expected \`${x.expected}\`, got \`${x.got}\`)`).join(', ')}.` : '';
        return note + explainError(c.terminal) + detail;
      }
      if (c.qtype === 'mcq') return note + 'Petunjuk: 1) tulis ulang premis dengan bahasamu sendiri, 2) coret opsi yang jelas bertentangan, 3) uji tiap opsi tersisa terhadap seluruh informasi soal. Opsi mana yang masih konsisten?';
      const failing = c.checks.find(x => !x.ok);
      return note + (failing
        ? `Tes \`${failing.test}\` belum lulus: diharapkan \`${failing.expected}\` tetapi hasilnya \`${failing.got}\`. Telusuri kode Anda dengan nilai input itu, baris demi baris — di baris mana nilai mulai berbeda dari yang Anda harapkan?`
        : 'Petunjuk: 1) tentukan input & output soal, 2) tulis langkah algoritma dalam kalimat, 3) terjemahkan ke kode, 4) tekan Periksa dan bandingkan Expected vs Got. Bagian mana yang masih membingungkan?');
    }
    if (c.type === 'study') {
      if (c.code) {
        const lines = String(c.code).split('\n').filter(l => l.trim()).length;
        return note + `Anda membuka **${c.caption || 'contoh'}** (${c.language || 'kode'}, ${lines} baris) pada topik **${c.topic}**. Cara membaca kode: 1) cari titik awal eksekusi, 2) catat nilai tiap variabel baris demi baris, 3) perhatikan percabangan dan perulangan, 4) cocokkan dengan output. Tekan "Try it Yourself", ubah satu nilai, lalu amati perubahannya. Bagian mana yang ingin dibahas lebih dulu?`;
      }
      const lab = c.labState ? `\n\n**Kondisi lab Anda:** ${c.labState}` : '';
      return note + `Topik **${c.topic}** (${c.course}): ${c.summary || ''}${c.intuition ? `\n\n**Intuisi:** ${c.intuition}` : ''}${lab}\n\nCoba ubah satu input di lab lalu lihat hasil mana yang berubah. Bagian mana yang masih membingungkan?`;
    }
    if (c.type === 'materi') {
      const summary = c.text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s/).slice(0, 2).join(' ');
      return note + `Ringkasan **${c.judul}**: ${summary}\n\nCoba tekan "Try it Yourself", ubah nilai pada contoh, lalu amati hasilnya.`;
    }
    return note + 'Buka materi atau mulai kuis dulu, lalu tanyakan sesuatu — saya akan membaca konteksnya.';
  }

  function init() {
    AITutor.init({
      label: () => contextLabel(context()),
      text: () => contextText(context()),
      simulate: question => simulateReply(question, context())
    });
    ensureChip();
  }

  init();
  return {
    createShell,
    renderProgramming, setupProgrammingList, showProgrammingLoading, showProgrammingError,
    rememberLast, lastOpened, lastSlugFor, skeletonHtml, syncDrawerLock,
    refreshContext, syncContext, clearStudyContext,
    get language() { return prog.lang; },
    get slug() { return prog.shell ? prog.shell.state.active : ''; }
  };
})();
