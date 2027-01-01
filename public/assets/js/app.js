'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stripHtml = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent || ''; };
const fmt = s => `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const icons = () => window.lucide && lucide.createIcons();
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get: key => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch {  } },
  remove: key => { try { localStorage.removeItem(key); } catch {  } }
};

const CONFIG = {
  // Backend satu server: /api/run, /api/ai, /api/health, /api/content. Nilai lama "evaluator.php" otomatis dimigrasi.
  API_URL: (() => { const saved = store.get('coy_api'); return !saved || /evaluator\.php$/i.test(saved) ? '/api' : saved; })(),
  API_TOKEN: store.get('coy_token') || '',
  SOAL_URL: '/api/content?path=demo-questions.json',
  FETCH_TIMEOUT: 45000
};

const LANG = {
  java:   { label: 'Java',   mode: 'text/x-java' },
  python: { label: 'Python', mode: 'python' },
  cpp:    { label: 'C++',    mode: 'text/x-c++src' },
  sql:    { label: 'SQL',    mode: 'text/x-sql' },
  rust:   { label: 'Rust',   mode: 'text/x-rustsrc' },
  text:   { label: 'Teks',   mode: null }
};
const BACKEND_LANGS = ['java', 'python', 'cpp', 'sql', 'rust'];

function duplicateLine(cm, dir) {
  cm.operation(() => {
    const sel = cm.listSelections()[0];
    const from = cm.getCursor('from');
    const to = cm.getCursor('to');
    const first = from.line;
    let last = to.line;
    if (last > first && to.ch === 0) last--;
    const text = cm.getRange({ line: first, ch: 0 }, { line: last, ch: cm.getLine(last).length });
    const count = last - first + 1;
    if (dir === 'down') {
      cm.replaceRange('\n' + text, { line: last, ch: cm.getLine(last).length });
      cm.setSelection({ line: sel.anchor.line + count, ch: sel.anchor.ch }, { line: sel.head.line + count, ch: sel.head.ch });
    } else {
      cm.replaceRange(text + '\n', { line: first, ch: 0 });
      cm.setSelection(sel.anchor, sel.head);
    }
  });
}

function moveLines(cm, direction) {
  cm.operation(() => {
    const sel = cm.listSelections()[0];
    const from = cm.getCursor('from');
    const to = cm.getCursor('to');
    const first = from.line;
    let last = to.line;
    if (last > first && to.ch === 0) last--;
    if (direction < 0 ? first === 0 : last >= cm.lastLine()) return;
    const block = [];
    for (let i = first; i <= last; i++) block.push(cm.getLine(i));
    if (direction < 0) {
      const above = cm.getLine(first - 1);
      cm.replaceRange([...block, above].join('\n'), { line: first - 1, ch: 0 }, { line: last, ch: cm.getLine(last).length });
    } else {
      const below = cm.getLine(last + 1);
      cm.replaceRange([below, ...block].join('\n'), { line: first, ch: 0 }, { line: last + 1, ch: cm.getLine(last + 1).length });
    }
    const shift = pos => ({ line: pos.line + direction, ch: pos.ch });
    cm.setSelection(shift(sel.anchor), shift(sel.head));
  });
}

function setFullscreen(cm, on) {
  const host = cm.getWrapperElement().parentNode;
  cm.setOption('fullScreen', on);
  host.classList.toggle('fs', on);
  const button = host.querySelector('.cm-fs-btn');
  if (button) {
    button.textContent = on ? '✕' : '⛶';
    button.title = on ? 'Keluar layar penuh (Esc)' : 'Layar penuh (F11)';
    button.setAttribute('aria-label', button.title);
  }
  cm.refresh();
  cm.focus();
}
const toggleFullscreen = cm => setFullscreen(cm, !cm.getOption('fullScreen'));

const FIND_CAP = 2000;
const finders = new WeakMap();

function createFinder(cm) {
  const host = cm.getWrapperElement().parentNode;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const readOnly = !!cm.getOption('readOnly');

  const el = document.createElement('div');
  el.className = 'cm-find';
  el.setAttribute('role', 'search');
  el.hidden = true;
  el.innerHTML = `
    <button type="button" class="cm-find-toggle" aria-label="Toggle Replace" aria-expanded="false" title="Toggle Replace (Ctrl+H)">▸</button>
    <div class="cm-find-rows">
      <div class="cm-find-row">
        <div class="cm-find-field">
          <input class="cm-find-input" type="text" placeholder="Find" aria-label="Find" spellcheck="false" autocomplete="off">
          <button type="button" class="cm-find-case" aria-pressed="false" aria-label="Match Case" title="Match Case (Alt+C)">Aa</button>
        </div>
        <span class="cm-find-count" aria-live="polite">No results</span>
        <button type="button" class="cm-find-btn" data-act="prev" aria-label="Previous Match" title="Previous Match (Shift+Enter)">↑</button>
        <button type="button" class="cm-find-btn" data-act="next" aria-label="Next Match" title="Next Match (Enter)">↓</button>
        <button type="button" class="cm-find-btn" data-act="close" aria-label="Close" title="Close (Esc)">×</button>
      </div>
      <div class="cm-find-row cm-find-replace-row">
        <div class="cm-find-field">
          <input class="cm-find-replace" type="text" placeholder="Replace with..." aria-label="Replace with" spellcheck="false" autocomplete="off">
        </div>
        <button type="button" class="cm-find-txt" data-act="replace" title="Replace (Enter)">Replace</button>
        <button type="button" class="cm-find-txt" data-act="replaceAll" title="Replace All (Ctrl+Alt+Enter)">Replace All</button>
      </div>
    </div>`;
  host.appendChild(el);
  if (readOnly) el.querySelector('.cm-find-toggle').style.display = 'none';

  const q = selector => el.querySelector(selector);
  const findInput = q('.cm-find-input');
  const replInput = q('.cm-find-replace');
  const caseBtn = q('.cm-find-case');
  const countEl = q('.cm-find-count');
  const toggleBtn = q('.cm-find-toggle');
  const st = { matches: [], marks: [], current: null, index: -1, matchCase: false, busy: false, timer: null };

  const cursorFor = query => cm.getSearchCursor(query, { line: 0, ch: 0 }, { caseFold: !st.matchCase });

  function clearMarks() {
    st.marks.forEach(mark => mark.clear());
    st.marks = [];
    if (st.current) { st.current.clear(); st.current = null; }
  }

  function renderCount() {
    const total = st.matches.length;
    const hasQuery = findInput.value !== '';
    countEl.textContent = total
      ? `${st.index + 1} of ${total >= FIND_CAP ? FIND_CAP + '+' : total}`
      : 'No results';
    el.classList.toggle('no-results', hasQuery && !total);
    el.querySelectorAll('[data-act="prev"], [data-act="next"], [data-act="replace"], [data-act="replaceAll"]')
      .forEach(button => { button.disabled = !total; });
  }

  function focusMatch(select) {
    if (st.current) { st.current.clear(); st.current = null; }
    const match = st.matches[st.index];
    if (match) {
      st.current = cm.markText(match.from, match.to, { className: 'cm-find-current' });
      if (select) {
        cm.setSelection(match.from, match.to, { scroll: false });
        cm.scrollIntoView({ from: match.from, to: match.to }, 80);
      }
    }
    renderCount();
  }

  function refresh(from, select) {
    cm.operation(() => {
      clearMarks();
      st.matches = [];
      const query = findInput.value;
      if (query) {
        const cursor = cursorFor(query);
        while (st.matches.length < FIND_CAP && cursor.findNext()) {
          const range = { from: cursor.from(), to: cursor.to() };
          st.matches.push(range);
          st.marks.push(cm.markText(range.from, range.to, { className: 'cm-find-match' }));
        }
      }
      const anchor = from || cm.getCursor('from');
      let index = st.matches.findIndex(match => CodeMirror.cmpPos(match.from, anchor) >= 0);
      if (index < 0) index = 0;
      st.index = st.matches.length ? index : -1;
      focusMatch(select);
    });
  }

  function step(direction) {
    if (!st.matches.length) return;
    st.index = (st.index + direction + st.matches.length) % st.matches.length;
    focusMatch(true);
  }

  function replaceOne() {
    if (readOnly || !st.matches.length) return;
    const match = st.matches[st.index];
    const text = replInput.value;
    st.busy = true;
    cm.replaceRange(text, match.from, match.to, '+find');
    st.busy = false;
    const after = cm.posFromIndex(cm.indexFromPos(match.from) + text.length);
    refresh(after, true);
  }

  function replaceAll() {
    const query = findInput.value;
    if (readOnly || !query) return;
    const all = [];
    const cursor = cursorFor(query);
    while (cursor.findNext()) all.push({ from: cursor.from(), to: cursor.to() });
    if (!all.length) return;
    const text = replInput.value;
    st.busy = true;
    cm.operation(() => {
      for (let i = all.length - 1; i >= 0; i--) cm.replaceRange(text, all[i].from, all[i].to, '*replaceAll');
    });
    st.busy = false;
    refresh(cm.getCursor('from'), false);
  }

  function setReplace(open) {
    if (readOnly) open = false;
    el.classList.toggle('replace-open', open);
    toggleBtn.textContent = open ? '▾' : '▸';
    toggleBtn.setAttribute('aria-expanded', String(open));
  }

  function setCase(on) {
    st.matchCase = on;
    caseBtn.classList.toggle('on', on);
    caseBtn.setAttribute('aria-pressed', String(on));
    const current = st.matches[st.index];
    refresh(current ? current.from : cm.getCursor('from'), !!current);
  }

  function close() {
    el.hidden = true;
    clearTimeout(st.timer);
    clearMarks();
    st.matches = [];
    cm.focus();
  }

  function open(withReplace) {
    el.hidden = false;
    const selected = cm.getSelection();
    const prefill = !!selected && !selected.includes('\n') && selected.length <= 200;
    if (prefill) findInput.value = selected;
    if (withReplace) setReplace(true);
    refresh(cm.getCursor('from'), prefill);
    findInput.focus();
    findInput.select();
  }

  cm.on('change', () => {
    if (el.hidden || st.busy) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(() => refresh(cm.getCursor('from'), false), 120);
  });

  el.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target === toggleBtn) { setReplace(!el.classList.contains('replace-open')); return; }
    if (target === caseBtn) { setCase(!st.matchCase); return; }
    const action = target.dataset.act;
    if (action === 'next') step(1);
    else if (action === 'prev') step(-1);
    else if (action === 'close') close();
    else if (action === 'replace') replaceOne();
    else if (action === 'replaceAll') replaceAll();
  });

  const isMod = event => event.ctrlKey || event.metaKey;
  const keyIs = (event, letter) => event.key.toLowerCase() === letter;

  findInput.addEventListener('input', () => refresh(cm.getCursor('from'), true));
  findInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === 'F3') { event.preventDefault(); step(event.shiftKey ? -1 : 1); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.altKey && keyIs(event, 'c')) { event.preventDefault(); setCase(!st.matchCase); }
    else if (isMod(event) && keyIs(event, 'h')) { event.preventDefault(); setReplace(true); replInput.focus(); replInput.select(); }
    else if (isMod(event) && keyIs(event, 'f')) { event.preventDefault(); findInput.select(); }
  });
  replInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); (event.ctrlKey && event.altKey) ? replaceAll() : replaceOne(); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (isMod(event) && keyIs(event, 'f')) { event.preventDefault(); findInput.focus(); findInput.select(); }
  });

  return { open, close, step, replaceOne, replaceAll, get isOpen() { return !el.hidden; } };
}

function getFinder(cm) {
  let finder = finders.get(cm);
  if (!finder) { finder = createFinder(cm); finders.set(cm, finder); }
  return finder;
}

function openFind(cm, withReplace) {
  getFinder(cm).open(!!withReplace);
}

const whenEditable = fn => cm => cm.getOption('readOnly') ? CodeMirror.Pass : fn(cm);

function stepFind(cm, direction) {
  const finder = getFinder(cm);
  finder.isOpen ? finder.step(direction) : finder.open(false);
}

function closeFind(cm) {
  const finder = finders.get(cm);
  if (finder && finder.isOpen) { finder.close(); return true; }
  return false;
}

let editorCommandsReady = false;
function installEditorCommands() {
  if (editorCommandsReady || !window.CodeMirror) return;
  editorCommandsReady = true;
  Object.assign(CodeMirror.commands, {
    find: whenEditable(cm => openFind(cm, false)),
    replace: whenEditable(cm => openFind(cm, true)),
    replaceAll: whenEditable(cm => openFind(cm, true)),
    findNext: whenEditable(cm => stepFind(cm, 1)),
    findPrev: whenEditable(cm => stepFind(cm, -1)),
    clearSearch: cm => { closeFind(cm); }
  });
}

// CodeMirror dimuat sekali dan hanya ketika sebuah view membutuhkan editor kode (soal coding, kode di modul pemrograman).
const CM_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/';
const CM_STYLES = ['codemirror.min.css', 'theme/dracula.min.css', 'addon/display/fullscreen.min.css'];
const CM_CORE = 'codemirror.min.js';
const CM_EXTRAS = ['mode/clike/clike.min.js', 'mode/python/python.min.js', 'mode/sql/sql.min.js', 'addon/mode/simple.min.js', 'mode/rust/rust.min.js', 'addon/edit/closebrackets.min.js', 'addon/edit/matchbrackets.min.js', 'addon/search/searchcursor.min.js', 'addon/display/fullscreen.min.js'];
let editorLib = null;

function loadScript(src, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    const timer = setTimeout(() => { tag.remove(); reject(new Error('Waktu habis memuat ' + src)); }, timeout); // CDN menggantung: jangan menunggu selamanya
    tag.src = src;
    tag.onload = () => { clearTimeout(timer); resolve(); };
    tag.onerror = () => { clearTimeout(timer); tag.remove(); reject(new Error('Gagal memuat ' + src)); };
    document.head.appendChild(tag);
  });
}

function loadEditor() {
  if (window.CodeMirror) { installEditorCommands(); return Promise.resolve(); }
  if (!editorLib) {
    CM_STYLES.forEach(file => {
      const href = CM_BASE + file;
      if ([...document.styleSheets].some(sheet => sheet.href === href) || document.querySelector(`link[href="${href}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
    });
    editorLib = loadScript(CM_BASE + CM_CORE)
      .then(() => Promise.all(CM_EXTRAS.map(file => loadScript(CM_BASE + file))))
      .then(installEditorCommands)
      .catch(error => { editorLib = null; throw error; }); // gagal: boleh dicoba lagi
  }
  return editorLib;
}

const EDITOR_KEYS = {
  Tab: cm => cm.somethingSelected() ? cm.indentSelection('add') : cm.replaceSelection('    ', 'end'),
  'Alt-Up': cm => moveLines(cm, -1),
  'Alt-Down': cm => moveLines(cm, 1),
  'Shift-Alt-Up': cm => duplicateLine(cm, 'up'),
  'Shift-Alt-Down': cm => duplicateLine(cm, 'down'),
  'Ctrl-F': whenEditable(cm => openFind(cm, false)),
  'Cmd-F': whenEditable(cm => openFind(cm, false)),
  'Ctrl-H': whenEditable(cm => openFind(cm, true)),
  'Cmd-Alt-F': whenEditable(cm => openFind(cm, true)),
  F3: whenEditable(cm => stepFind(cm, 1)),
  'Shift-F3': whenEditable(cm => stepFind(cm, -1)),
  F11: toggleFullscreen,
  Esc: cm => closeFind(cm) || (cm.getOption('fullScreen') ? setFullscreen(cm, false) : CodeMirror.Pass)
};

const CM_THEMES = { dracula: 'Dracula', default: 'Default' };
let cmTheme = Object.hasOwn(CM_THEMES, store.get('coy_cm_theme')) ? store.get('coy_cm_theme') : 'dracula';
document.body.classList.toggle('cm-light', cmTheme === 'default');

function themeButtonHtml() {
  const next = cmTheme === 'dracula' ? 'default' : 'dracula';
  const label = `Tema editor: ${CM_THEMES[cmTheme]} (klik untuk ${CM_THEMES[next]})`;
  return `<button type="button" class="btn btn-white cm-theme-btn" data-theme-toggle aria-label="${label}" title="${label}"><i data-lucide="palette" class="w-3.5 h-3.5"></i></button>`;
}

function applyTheme(theme) {
  cmTheme = theme;
  EDITOR_OPTIONS.theme = theme;
  store.set('coy_cm_theme', theme);
  document.body.classList.toggle('cm-light', theme === 'default');
  document.querySelectorAll('.CodeMirror').forEach(node => node.CodeMirror && node.CodeMirror.setOption('theme', theme));
  const next = theme === 'dracula' ? 'default' : 'dracula';
  const label = `Tema editor: ${CM_THEMES[theme]} (klik untuk ${CM_THEMES[next]})`;
  document.querySelectorAll('[data-theme-toggle]').forEach(button => { button.title = label; button.setAttribute('aria-label', label); });
}

document.addEventListener('click', event => {
  if (event.target.closest('[data-theme-toggle]')) applyTheme(cmTheme === 'dracula' ? 'default' : 'dracula');
});

const EDITOR_OPTIONS = {
  theme: cmTheme,
  lineNumbers: true,
  autoCloseBrackets: true,
  matchBrackets: true,
  smartIndent: true,
  indentUnit: 4,
  tabSize: 4,
  indentWithTabs: false,
  extraKeys: EDITOR_KEYS
};

function createEditor(host, options = {}) {
  installEditorCommands();
  const cm = CodeMirror(host, { ...EDITOR_OPTIONS, ...options, extraKeys: { ...EDITOR_KEYS, ...(options.extraKeys || {}) } });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cm-fs-btn';
  button.textContent = '⛶';
  button.title = 'Layar penuh (F11)';
  button.setAttribute('aria-label', button.title);
  button.onclick = () => toggleFullscreen(cm);
  host.appendChild(button);

  cm.getWrapperElement().addEventListener('keydown', event => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) event.preventDefault();
  });
  return cm;
}

const FALLBACK_DEMO = {
  judul: 'Demo Offline',
  soal: [
    { type: 'mcq', prompt: 'Apa kepanjangan HTML?', options: ['Hyper Text Markup Language', 'High Tech Modern Language', 'Hyperlink Text Mode Logic'], answerKey: 'A' },
    {
      type: 'code',
      prompt: 'Baca bilangan n lalu cetak n * 2.',
      languages: { python: { label: 'Python', starter: 'n = int(input())\n' } },
      tests: [
        { test: 'n = 4', input: '4', expected: '8', pattern: 'print\\s*\\(.*(\\*\\s*2|\\+)' },
        { test: 'n = 10', input: '10', expected: '20', pattern: 'print\\s*\\(.*(\\*\\s*2|\\+)' }
      ]
    }
  ]
};

const S = {
  qs: [], title: '', cur: 0, view: 'home',
  answers: {}, drafts: {}, langSel: {}, results: {}, flagged: {},
  secs: 0, endAt: 0, tick: null, running: false, cm: null,
  slug: null, raw: [], timerHidden: false, quizVisible: false,
  backend: null, tools: null
};

const court = $('court');
const fileIco = $('fileIco');
const net = $('net');
let dunking = false;

(function buildNet() {
  const n = 7;
  const left = y => 114 + 20 * (y - 106) / 64;
  const right = y => 206 - 20 * (y - 106) / 64;
  let d = '';
  for (let k = 0; k < n - 1; k++) {
    const a = 114 + k * 92 / (n - 1), a2 = 114 + (k + 1) * 92 / (n - 1);
    const b = 134 + k * 52 / (n - 1), b2 = 134 + (k + 1) * 52 / (n - 1);
    d += `M${a} 106L${b2} 170M${a2} 106L${b} 170`;
  }
  [125, 145].forEach(y => { d += `M${left(y)} ${y}L${right(y)} ${y}`; });
  net.innerHTML = `<path d="${d}"/>`;
})();

function placeFile() {
  fileIco.classList.remove('fly');
  net.classList.remove('swish');
  dunking = false;
}

function dunk(done) {
  if (dunking) return;
  dunking = true;
  if (reduceMotion()) { dunking = false; done(); return; }
  fileIco.classList.add('fly');
  setTimeout(() => net.classList.add('swish'), 1000);
  setTimeout(() => { dunking = false; done(); }, 1900);
}

// Page loader (loader.js dimuat lebih dulu; shim ini menjaga app.js tetap jalan bila loader gagal dimuat).
const Loader = window.CoyLoader || { start() {}, done() {}, ready() {}, track: promise => promise, labelFor: () => '' };
/**
 * Cache memori kecil (LRU) untuk JSON katalog/modul/demo: bolak-balik antar rute tidak fetch + parse ulang.
 * Dibatasi CACHE_LIMIT entri dan berumur CACHE_TTL ms (lalu divalidasi ulang lewat ETag di server), sehingga RAM terkendali
 * dan perubahan file JSON tetap terbaca tanpa refresh manual. Promise yang gagal tidak pernah disimpan.
 */
const CACHE_LIMIT = 10;
const CACHE_TTL = 60000;
const jsonCache = new Map();

function fetchJson(url, options = {}) {
  const hit = jsonCache.get(url);
  if (hit && !options.force && Date.now() - hit.at < CACHE_TTL) {
    jsonCache.delete(url);
    jsonCache.set(url, hit); // segarkan urutan LRU
    return hit.promise;
  }
  const promise = fetch(url).then(response => {
    if (!response.ok) { const error = new Error('HTTP ' + response.status); error.status = response.status; throw error; }
    return response.json();
  }).catch(error => { if (jsonCache.get(url) && jsonCache.get(url).promise === promise) jsonCache.delete(url); throw error; });
  jsonCache.delete(url);
  jsonCache.set(url, { promise, at: Date.now() });
  while (jsonCache.size > CACHE_LIMIT) jsonCache.delete(jsonCache.keys().next().value);
  return promise;
}
const clone = value => JSON.parse(JSON.stringify(value));

const REVIEW_SLUG = 'review';
const REVIEW_PATH = '/quiz/review';

const slugify = text => String(text || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\.json$/i, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const quizPath = slug => slug ? '/quiz/' + slug : '/quiz';
const stateKey = slug => 'coy_quiz:' + (slug || '_default');

const cleanSlug = value => (/^[a-z0-9][a-z0-9-]{0,60}$/i.test(value || '') ? value.toLowerCase() : '');

/** /course, /course/programming[/<bahasa>[/<modul>]], /course/discrete[/<topik>] (alias lama: ddp, diskrit, /sillabus). */
function courseRoute(parts) {
  const alias = { ddp: 'programming', diskrit: 'discrete' };
  let section = parts[0] === 'course' ? (parts[1] || '').toLowerCase() : '';
  section = alias[section] || section;
  if (!['programming', 'discrete'].includes(section)) section = 'hub';
  let lang = '';
  let slug = '';
  if (section === 'programming') {
    const candidate = (parts[2] || '').toLowerCase();
    lang = Object.hasOwn(LANG, candidate) && candidate !== 'text' ? candidate : '';
    slug = lang ? cleanSlug(parts[3]) : '';
  } else if (section === 'discrete') {
    slug = cleanSlug(parts[2]);
  }
  const path = '/course' + (section === 'hub' ? '' : '/' + section + (lang ? '/' + lang : '') + (slug ? '/' + slug : ''));
  return { view: 'course', path, course: { section, lang, slug } };
}

function parseRoute(pathname) {
  let parts = [];
  try { parts = decodeURIComponent(pathname).split('/').filter(Boolean); } catch {  }
  const head = parts[0] || '';
  if (head === 'course' || head === 'sillabus') return courseRoute(parts);
  if (head === 'mode-kuis') return { view: 'mode-kuis', path: '/mode-kuis' };
  if (head === 'settings') return { view: 'settings', path: '/settings' };
  if (head === 'flexing') return { view: 'flexing', path: '/flexing' };
  if (head === 'quiz') {
    if ((parts[1] || '').toLowerCase() === REVIEW_SLUG) return { view: 'kuis', review: true, slug: '', path: REVIEW_PATH };
    const slug = slugify(parts[1] || '');
    return { view: 'kuis', slug, path: quizPath(slug) };
  }
  return { view: 'home', path: '/home' };
}

function navigate(path, options = {}) {
  if (location.pathname !== path || options.replace) {
    history[options.replace ? 'replaceState' : 'pushState']({}, '', path);
  }
  routeTo(parseRoute(path));
}

let lastPath = null;
let lastCoursePath = null; // tujuan tombol "Kembali ke Materi" di /settings
let pendingReview = null;

/** Perpindahan halaman/rute/mode: loader tampil selama transisi (lihat loader.js untuk aturan anti-berkedip). */
let routeSeq = 0;

function routeTo(route) {
  const changing = route.path !== lastPath;
  const seq = ++routeSeq; // navigasi yang lebih baru membatalkan eksekusi tertunda milik navigasi lama
  // Perpindahan antar view yang sudah ada di DOM selesai seketika: loader dibatalkan sebelum sempat tampil (tanpa ghost loader).
  // Hanya masuk review yang tampil langsung; pemuatan data (modul, demo, katalog) menahan loader lewat hold/start masing-masing.
  // Loader dimulai tepat sebelum applyRoute (bukan sebelum animasi keluar beranda) agar penantian animasi tidak dihitung "memuat".
  const run = () => {
    if (changing) Loader.start(Loader.labelFor(route.path), { immediate: !!route.review });
    try { applyRoute(route); } finally { if (changing) Loader.done(); }
  };
  const home = $('upload-screen');
  if (S.view === 'home' && route.view !== 'home' && !reduceMotion()) {
    home.classList.add('leaving');
    setTimeout(() => {
      if (seq !== routeSeq) return; // sudah ada navigasi baru (mis. kembali ke beranda): jangan menimpa URL/view
      home.classList.remove('leaving');
      run();
    }, 220);
  } else {
    home.classList.remove('leaving');
    run();
  }
}

/** /quiz/review: tampilkan hasil review yang sedang dibuka, atau pulihkan dari riwayat (saat refresh/akses langsung). */
function openReviewRoute(route) {
  if (typeof QuizReview === 'undefined') {
    // quiz-review.js dimuat setelah app.js: ia memanggil COY.resumeReview() begitu siap.
    pendingReview = route;
    showView('kuis', { loading: true, label: 'Memuat hasil review…' });
    return;
  }
  pendingReview = null;
  if (!QuizReview.isOpen()) {
    const list = QuizReview.history();
    const wanted = history.state && history.state.reviewId;
    const attempt = list.find(item => item.id === wanted) || list[0];
    if (!attempt) { showView('kuis', { reviewEmpty: true }); return; }
    QuizReview.open(attempt);
  }
  showView('kuis', { route });
  QuizReview.refreshTitle();
  history.replaceState({ ...(history.state || {}), reviewId: QuizReview.currentId() }, '', REVIEW_PATH);
}

function resumeReview() {
  if (pendingReview) applyRoute(pendingReview);
}

const mobileMQ = matchMedia('(max-width: 767px)');
function applyRoute(route) {
  // Halaman Flexing khusus mobile & hanya bila fitur aktif; selain itu kembali ke Beranda (desktop menampilkannya di Beranda).
  if (route.view === 'flexing' && (!mobileMQ.matches || !window.CoyFlex || !CoyFlex.isEnabled())) route = parseRoute('/home');
  // Setelah dikumpulkan, alamat yang benar selama review terbuka adalah /quiz/review (bukan /quiz/<slug>).
  if (route.view === 'kuis' && !route.review && S.qs.length && !S.running && typeof QuizReview !== 'undefined' && QuizReview.isOpen()) {
    route = parseRoute(REVIEW_PATH);
  }
  lastPath = route.path;
  if (route.view === 'course') lastCoursePath = route.path;
  if (location.pathname !== route.path) history.replaceState(history.state || {}, '', route.path);
  if (route.review) { openReviewRoute(route); return; }
  if (route.view === 'kuis' && !(S.qs.length && S.slug === route.slug)) {
    if (!restoreQuiz(route.slug)) {
      if (route.slug === '') {
        showView('kuis', { loading: true });
        loadDemoForRoute();
      } else {
        showView('kuis', { missing: route.slug });
      }
      return;
    }
  }
  showView(route.view, { route });
}

const VIEWS = { home: 'upload-screen', flexing: 'view-flexing', course: 'view-course', 'mode-kuis': 'view-mode-kuis', kuis: 'view-kuis', settings: 'view-settings' };

function showView(view, options = {}) {
  S.view = view;
  Object.entries(VIEWS).forEach(([key, id]) => $(id).classList.toggle('hidden', key !== view));
  document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('tab-on', tab.dataset.view === view || tab.dataset.also === view));
  // Item navigasi di Hamburger Console & Floating Bawah
  document.querySelectorAll('[data-nav]').forEach(item => {
    const on = item.dataset.nav === view || item.dataset.navAlso === view;
    item.classList.toggle('is-on', on);
    if (on) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
  });
  NavMenus.closeAll();
  const quizShown = view === 'kuis' && S.qs.length > 0 && !options.missing && !options.loading;
  S.quizVisible = quizShown;

  document.body.classList.toggle('exam-mode', quizShown && S.running);
  if (view === 'kuis') {
    const reviewing = quizShown && typeof QuizReview !== 'undefined' && QuizReview.isOpen();
    $('quiz-empty').classList.toggle('hidden', quizShown);
    // Siklus loading -> render/kosong: saat memuat, kotak tampil sebagai status "memuat" (tanpa tombol), bukan sebagai state kosong.
    $('quiz-empty').classList.toggle('is-loading', !!options.loading);
    $('quiz-empty').setAttribute('aria-busy', String(!!options.loading));
    $('btn-empty-home').classList.toggle('hidden', !!options.loading);
    $('quiz-main').classList.toggle('hidden', !quizShown || reviewing);
    if (typeof QuizReview !== 'undefined') QuizReview.sync(quizShown);
    $('quiz-empty-msg').textContent = options.loading
      ? (options.label || 'Memuat kuis demo…')
      : options.reviewEmpty
        ? 'Belum ada hasil review kuis di perangkat ini. Selesaikan sebuah kuis terlebih dahulu, lalu hasilnya akan muncul di sini.'
        : options.missing
        ? `Kuis "${options.missing}" tidak ditemukan di perangkat ini. Upload ulang file soalnya dari Beranda, atau buka Mode Kuis default.`
        : 'Belum ada soal yang dimuat. Upload file soal di Beranda, atau buat kuis dari modul di Mode Materi.';
    if (S.cm) S.cm.refresh();
  }
  document.title = view === 'course' ? 'Mode Materi — COY'
    : view === 'settings' ? 'Settings — COY'
    : view === 'flexing' ? 'Flexing & Study Activity — COY'
    : view === 'mode-kuis' ? 'Mode Kuis — COY'
    : quizShown ? `${S.title} — COY`
    : view === 'kuis' ? (options.reviewEmpty ? 'Hasil & Review Kuis — COY' : 'Kuis — COY')
    : 'Beranda — COY';
  if (view === 'mode-kuis') ModeKuis.show();
  if (window.CoyFlex) CoyFlex.setView(view);
  if (typeof NavAutoHide !== 'undefined') NavAutoHide.reset();
  if (typeof NavDock !== 'undefined') NavDock.sync();
  if (view === 'settings') CoySettings.show(lastCoursePath);
  else CoySettings.leave();
  if (view !== 'kuis' && typeof QuizReview !== 'undefined') QuizReview.pause();
  if (view !== 'course' && window.CourseManager) CourseManager.leave(); // batalkan fetch/loader yang masih berjalan milik Mode Materi
  if (view === 'course' && window.CourseManager) CourseManager.show(options.route && options.route.course);
  if (window.CourseReader) CourseReader.refreshContext();
}

function quizEntryPath() {
  if (typeof QuizReview !== 'undefined' && QuizReview.isOpen()) return REVIEW_PATH;
  if (S.qs.length && S.slug !== null) return quizPath(S.slug);
  const active = store.get('coy_active');
  if (active && store.get(active)) return quizPath(active.slice('coy_quiz:'.length).replace(/^_default$/, ''));
  return '/quiz';
}

function switchView(view) {
  const paths = { home: '/home', course: '/course', 'mode-kuis': '/mode-kuis' };
  navigate(paths[view] || quizEntryPath());
}

window.addEventListener('popstate', () => routeTo(parseRoute(location.pathname)));
// Halaman /flexing tidak berlaku di desktop: bila viewport melebar saat sedang dibuka, pindah ke Beranda.
mobileMQ.addEventListener('change', () => { if (S.view === 'flexing' && !mobileMQ.matches) navigate('/home', { replace: true }); });

document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !/^\/(home|course|sillabus|mode-kuis|quiz|settings|flexing)(\/|$)/.test(url.pathname)) return;
  event.preventDefault();
  navigate(url.pathname);
});

function persist() {
  if (!S.running || !S.qs.length || S.slug === null) return;
  store.set(stateKey(S.slug), JSON.stringify({
    v: 1, raw: S.raw, title: S.title, cur: S.cur,
    answers: S.answers, drafts: S.drafts, langSel: S.langSel, results: S.results, flagged: S.flagged,
    endAt: S.endAt, timerHidden: S.timerHidden, savedAt: Date.now()
  }));
  store.set('coy_active', stateKey(S.slug));
}

let persistTimer = null;
const persistSoon = () => { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 300); };
window.addEventListener('pagehide', persist);
window.addEventListener('beforeunload', persist);

function markSubmitted() {
  const key = stateKey(S.slug);
  const raw = store.get(key);
  if (!raw) return;
  try { const saved = JSON.parse(raw); saved.submitted = true; store.set(key, JSON.stringify(saved)); } catch {  }
}

function forgetQuiz(slug) {
  store.remove(stateKey(slug));
  if (store.get('coy_active') === stateKey(slug)) store.remove('coy_active');
}

function restoreQuiz(slug) {
  const raw = store.get(stateKey(slug));
  if (!raw) return false;
  let saved;
  try { saved = JSON.parse(raw); } catch { forgetQuiz(slug); return false; }
  if (!saved || saved.submitted || !Array.isArray(saved.raw) || validate(saved.raw)) { forgetQuiz(slug); return false; }
  clearInterval(S.tick);
  Object.assign(S, {
    raw: saved.raw, qs: saved.raw.map(normalize), title: saved.title || 'Kuis Online', slug,
    cur: Math.min(Math.max(saved.cur || 0, 0), saved.raw.length - 1),
    answers: saved.answers || {}, drafts: saved.drafts || {}, langSel: saved.langSel || {},
    results: saved.results || {}, flagged: saved.flagged || {},
    endAt: Number(saved.endAt) || Date.now(), running: true, cm: null
  });
  $('course-title').textContent = S.title;
  setTimerHidden(!!saved.timerHidden);
  render();
  pingBackend();
  startTimer();
  return true;
}

function showError(message) {
  if (S.view === 'home') {
    $('upload-error').textContent = message;
    $('upload-error').classList.toggle('hidden', !message);
  } else if (message) {
    alert(message);
  }
}

function validate(list) {
  if (!list || !list.length) return 'Format JSON salah! Gunakan array soal atau objek { "judul": "...", "soal": [ ... ] }.';
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    const prefix = `Soal ${i + 1}: `;
    if (!q || typeof q.prompt !== 'string') return prefix + 'properti "prompt" wajib berupa teks.';
    if (q.type === 'mcq') {
      if (!Array.isArray(q.options) || q.options.length < 2) return prefix + '"options" minimal 2 pilihan.';
    } else if (q.type === 'code' || q.type === 'essay') {
      if (q.languages && typeof q.languages !== 'object') return prefix + '"languages" harus berupa objek.';
    } else {
      return prefix + '"type" harus "mcq" atau "code".';
    }
  }
  return '';
}

function normalize(q) {
  const item = { ...q };
  if (item.type === 'mcq') {
    item.prompt = MathText.clean(item.prompt, { html: true });
    if (Array.isArray(item.options)) item.options = item.options.map(option => MathText.clean(option));
    if (typeof item.answerKey === 'string') item.answerKey = MathText.clean(item.answerKey);
    return item;
  }
  item.type = 'code';
  if (!item.languages || !Object.keys(item.languages).length) {
    item.languages = { text: { label: 'Teks', starter: q.initialCode || '' } };
  }
  item.tests = Array.isArray(item.tests) ? item.tests : [];
  return item;
}

const listOf = data => Array.isArray(data) ? data : (data && Array.isArray(data.soal) ? data.soal : null);

let durMode = 30;
const clampDuration = () => durMode === 'custom'
  ? Math.min(600, Math.max(1, parseInt($('dur').value, 10) || 45))
  : durMode;

function setDuration(mode) {
  durMode = mode;
  document.querySelectorAll('#dur-pills .pill').forEach(pill => {
    const on = (pill.dataset.min === 'custom' ? 'custom' : Number(pill.dataset.min)) === mode;
    pill.classList.toggle('on', on);
    pill.setAttribute('aria-checked', String(on));
  });
  $('dur-custom').classList.toggle('hidden', mode !== 'custom');
  if (mode === 'custom') $('dur').focus();
}

const canReplace = () => !S.running || confirm('Kuis yang sedang berjalan akan diganti. Lanjutkan?');

function readFile(file) {
  if (!file) return;
  $('file-name').textContent = file.name;
  const reader = new FileReader();
  reader.onload = event => {
    let data;
    try { data = JSON.parse(event.target.result); } catch { showError('Gagal membaca file JSON. Pastikan file valid.'); return; }
    const error = validate(listOf(data));
    if (error) { showError(error); return; }
    if (!canReplace()) return;
    showError('');
    dunk(() => loadQuiz(data, { fileName: file.name }));
  };
  reader.readAsText(file);
}

async function fetchDemo() {
  try {
    return clone(await fetchJson(CONFIG.SOAL_URL)); // salinan: state kuis tidak boleh mengubah isi cache
  } catch {
    return FALLBACK_DEMO;
  }
}

async function loadDemo() {
  if (!canReplace()) return;
  const data = await Loader.track(fetchDemo(), 'menyiapkan ruang ujian...');
  showError('');
  dunk(() => loadQuiz(data, { isDemo: true }));
}

async function loadDemoForRoute() {
  // Data async pada rute valid: loader menutup begitu data siap atau gagal (fetchDemo jatuh ke soal bawaan).
  Loader.start('menyiapkan ruang ujian...');
  try { loadQuiz(await fetchDemo(), { isDemo: true }); } finally { Loader.done(); }
}

function loadQuiz(data, options = {}) {
  const list = listOf(data);
  const error = validate(list);
  if (error) { showError(error); return false; }
  if (options.fromMateri && !canReplace()) return false;
  const judul = !Array.isArray(data) && data.judul;
  let slug = options.isDemo ? '' : (slugify(judul || options.fileName) || 'kuis');
  if (slug === REVIEW_SLUG) slug = 'review-kuis'; // "review" dicadangkan untuk /quiz/review
  if (typeof QuizReview !== 'undefined') QuizReview.close(); // kuis baru menggantikan hasil review yang masih terbuka
  if (list.some(q => q && q.type === 'code')) loadEditor().catch(() => {}); // prefetch editor: siap sebelum soal coding dibuka
  clearInterval(S.tick);
  Object.assign(S, {
    raw: list, qs: list.map(normalize), slug,
    title: judul || 'Kuis Online',
    cur: 0, answers: {}, drafts: {}, langSel: {}, results: {}, flagged: {},
    endAt: Date.now() + clampDuration() * 60000, running: true, cm: null
  });
  $('course-title').textContent = S.title;
  setTimerHidden(false);
  render();
  pingBackend();
  startTimer();
  persist();
  if (window.CoyFlex) CoyFlex.logActivity({ title: S.title, subject: 'CBT Quiz', category: 'Quiz Mode', badge: 'CBT Aktif', href: quizPath(slug) });
  navigate(quizPath(slug));
  return true;
}

function endQuiz() {
  clearInterval(S.tick);
  closeModal();
  if (typeof QuizReview !== 'undefined') QuizReview.close();
  if (S.slug !== null) forgetQuiz(S.slug);
  Object.assign(S, { qs: [], raw: [], slug: null, cur: 0, answers: {}, drafts: {}, langSel: {}, results: {}, flagged: {}, running: false, cm: null });
  setTimerHidden(false);
  placeFile();
  $('file-input').value = '';
  $('file-name').textContent = 'Klik atau seret file .json ke area ring';
  navigate('/home', { replace: true });
}

function updateTimer() {
  $('timer-text').textContent = fmt(Math.max(S.secs, 0));
  $('timer-box').classList.toggle('low', S.secs <= 300);
}

function tickTimer() {
  S.secs = Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000));
  updateTimer();
  if (S.secs <= 0) { clearInterval(S.tick); finalize(true); return false; }
  return true;
}

function startTimer() {
  clearInterval(S.tick);
  if (tickTimer()) S.tick = setInterval(tickTimer, 1000);
}

function setTimerHidden(hide) {
  S.timerHidden = !!hide;
  $('timer-text').style.display = hide ? 'none' : 'inline';
  $('timer-hidden').style.display = hide ? 'inline' : 'none';
  const button = $('btn-timer');
  const label = hide ? 'Tampilkan timer' : 'Sembunyikan timer';
  button.innerHTML = `<i data-lucide="${hide ? 'eye' : 'eye-off'}" class="w-4 h-4"></i>`;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', String(!!hide));
  button.title = label;
  icons();
}

function langOf(i) {
  const q = S.qs[i];
  const keys = Object.keys(q.languages);
  return S.langSel[i] || (q.defaultLang && q.languages[q.defaultLang] ? q.defaultLang : keys[0]);
}
const starterOf = (i, lang) => S.qs[i].languages[lang]?.starter || '';
const getCode = (i, lang) => S.drafts[i + ':' + lang] ?? starterOf(i, lang);

function hasAnswer(i) {
  const q = S.qs[i];
  if (q.type === 'mcq') return S.answers[i] !== undefined;
  return Object.keys(q.languages).some(lang => {
    const draft = S.drafts[i + ':' + lang];
    return draft !== undefined && draft.trim() !== '' && draft !== starterOf(i, lang);
  });
}

function keyText(q) {
  const key = q.answerKey;
  if (key === undefined || key === null || !q.options) return null;
  if (typeof key === 'number') return q.options[key];
  if (typeof key === 'string' && /^[A-Za-z]$/.test(key.trim()) && !q.options.includes(key)) {
    return q.options['ABCDEFGHIJ'.indexOf(key.trim().toUpperCase())];
  }
  return key;
}

const isStale = i => { const r = S.results[i]; return !!r && (r.lang !== langOf(i) || r.code !== getCode(i, langOf(i))); };
const allPassed = i => { const r = S.results[i]; return !!(r && r.rows.length && r.rows.every(row => row.ok)); };

function updateStatus() {
  $('q-status').textContent = hasAnswer(S.cur) ? 'Jawaban tersimpan' : 'Belum dijawab';
}

function renderNav() {
  $('nav-grid').innerHTML = S.qs.map((_, i) => {
    const state = S.results[i] && !isStale(i) ? (allPassed(i) ? 'ok' : 'bad') : '';
    const status = hasAnswer(i) ? 'Jawaban tersimpan' : 'Belum dijawab';
    return `<div class="nav-item ${i === S.cur ? 'active' : ''} ${hasAnswer(i) ? 'answered' : ''} ${state} ${S.flagged[i] ? 'flag' : ''}" data-i="${i}" title="Soal ${i + 1} - ${status}"><span>${i + 1}</span><i></i></div>`;
  }).join('');
  $('nav-grid').querySelectorAll('.nav-item').forEach(el => { el.onclick = () => go(+el.dataset.i); });
}

function snippetHtml(snippet) {
  const item = typeof snippet === 'string' ? { code: snippet } : snippet;
  return `<div class="snip"><div class="snip-h">Snippet${item.lang ? ' (' + esc(item.lang) + ')' : ''}</div><pre>${esc(item.code)}</pre></div>`;
}

function banner(kind, message) {
  const box = $('feedback');
  if (!kind) { box.className = 'hidden'; box.innerHTML = ''; return; }
  box.className = '';
  box.innerHTML = `<div class="banner ${kind}"><i data-lucide="${kind === 'ok' ? 'circle-check' : 'triangle-alert'}" class="w-4 h-4"></i>${esc(message)}</div>`;
  icons();
}

function render() {
  persistSoon();
  const i = S.cur;
  const q = S.qs[i];
  $('q-num').textContent = i + 1;
  updateStatus();
  $('q-flag').classList.toggle('on', !!S.flagged[i]);
  $('q-flag').innerHTML = `<i data-lucide="flag" class="w-3 h-3 shrink-0"></i>${S.flagged[i] ? 'Lepas tanda' : 'Tandai soal'}`;
  $('btn-prev').style.visibility = i === 0 ? 'hidden' : 'visible';
  $('btn-next').textContent = i === S.qs.length - 1 ? 'Selesaikan kuis' : 'Halaman selanjutnya';

  let html = `<div class="q-prompt">${q.prompt.replace(/\n/g, '<br>')}</div>`;
  if (q.instruction) html += `<p class="text-xs text-[#586069] mb-2">${esc(q.instruction)}</p>`;
  if (q.snippet) html += snippetHtml(q.snippet);

  if (q.type === 'mcq') {
    html += '<div class="mt-5">' + q.options.map((option, k) => `
      <label class="opt-row"><input type="radio" name="opt" data-o="${k}" ${S.answers[i] === option ? 'checked' : ''} class="w-4 h-4 accent-[#444]"><span>${esc(option)}</span></label>`).join('') + '</div>';
    if (hasAnswer(i)) html += '<button id="btn-reset" class="btn btn-white ml-1.5 mt-1">Hapus pilihan saya</button>';
  } else {
    const lang = langOf(i);
    const keys = Object.keys(q.languages);
    const showSelect = keys.length > 1 || keys[0] !== 'text';
    const options = keys.map(k => `<option value="${k}" ${k === lang ? 'selected' : ''}>${esc(q.languages[k].label || LANG[k]?.label || k)}</option>`).join('');
    html += `
      <div class="flex flex-wrap items-center justify-between gap-2 mt-3 mb-2">
        <div class="flex items-center gap-2 text-xs font-bold">Jawaban Anda:
          ${showSelect ? `<select id="lang" class="border border-[#c9ced3] rounded px-2 py-1 text-xs font-normal bg-white">${options}</select>` : ''}
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[11px] text-[#6a737d] max-sm:hidden">Indentasi 4 spasi · Alt+↑/↓ geser baris</span>
          ${themeButtonHtml()}
        </div>
      </div>
      <div id="cm-host" class="cm-host"></div>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <button id="btn-check" class="btn btn-solid px-3.5 py-2">Periksa</button>
        <button id="btn-reset" class="btn px-3.5 py-2" title="Kembalikan kode ke starter code awal">↺ Reset</button>
        <span class="text-[11px] text-[#6a737d]">Ctrl+Enter untuk memeriksa</span>
      </div>
      <div id="result"></div>`;
  }

  $('q-body').innerHTML = html;
  banner(null);
  if (S.cm && S.cm.getOption('fullScreen')) setFullscreen(S.cm, false);
  S.cm = null;

  $('q-body').querySelectorAll('input[type=radio]').forEach(el => {
    el.onchange = () => { S.answers[i] = q.options[+el.dataset.o]; render(); };
  });
  const resetButton = $('btn-reset');
  if (resetButton) {
    resetButton.onclick = () => {
      if (q.type === 'mcq') { delete S.answers[i]; render(); return; }
      if (hasAnswer(i) && !confirm('Kembalikan kode ke starter code awal? Perubahan Anda akan hilang.')) return;
      delete S.drafts[i + ':' + langOf(i)];
      delete S.results[i];
      render();
    };
  }
  if (q.type === 'code') {
    if ($('lang')) $('lang').onchange = event => { S.langSel[i] = event.target.value; render(); };
    mountEditor();
    $('btn-check').onclick = check;
    showResult(i);
  }
  renderNav();
  icons();
  if (window.CourseReader) CourseReader.refreshContext();
}

/** Soal coding: editor dimuat lazy; selama menunggu tampil status "memuat", gagal -> tombol coba lagi. */
function mountEditor() {
  if (window.CodeMirror) { mountEditorNow(); return; }
  const i = S.cur;
  const host = $('cm-host');
  const attempt = () => {
    host.innerHTML = '<div class="rd-loading" role="status"><span class="spin"></span>Memuat editor kode…</div>';
    loadEditor().then(() => {
      if (S.cur === i && $('cm-host') === host && !S.cm) { host.innerHTML = ''; mountEditorNow(); }
    }).catch(() => {
      host.innerHTML = '<div class="rd-error" role="alert">Editor gagal dimuat. <button type="button" class="btn" data-editor-retry>Coba lagi</button></div>';
      host.querySelector('[data-editor-retry]').onclick = attempt;
    });
  };
  attempt();
}

function mountEditorNow() {
  const i = S.cur;
  const lang = langOf(i);
  const cm = createEditor($('cm-host'), {
    value: getCode(i, lang),
    mode: LANG[lang] ? LANG[lang].mode : null,
    extraKeys: {
      'Ctrl-Enter': () => $('btn-check').click(),
      'Cmd-Enter': () => $('btn-check').click()
    }
  });
  cm.on('change', () => {
    S.drafts[i + ':' + langOf(i)] = cm.getValue();

    updateStale();
    banner(null);
    updateStatus();
    renderNav();
    persistSoon();
    if (window.CourseReader) CourseReader.refreshContext();
  });
  S.cm = cm;
  setTimeout(() => cm.refresh(), 0);
}

const rootPath = url => (/^([a-z][a-z0-9+.-]*:)?\/\//i.test(url) || url.startsWith('/')) ? url : '/' + url;
/** action: '' (jalankan kode) -> /run, 'ai' -> /ai, 'health' -> /health, 'content' -> /content */
const apiUrl = action => rootPath(CONFIG.API_URL).replace(/\/+$/, '') + '/' + (action || 'run');
const authHeaders = () => CONFIG.API_TOKEN ? { 'X-COY-Token': CONFIG.API_TOKEN } : {};

class BackendError extends Error {}

async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); } finally { clearTimeout(timer); }
}

async function postApi(action, payload) {
  const response = await fetchWithTimeout(apiUrl(action), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload)
  }, CONFIG.FETCH_TIMEOUT);
  if (!response.ok) throw new Error(`backend error (HTTP ${response.status})`);
  return response.json();
}

const runCode = (language, code, stdin = '', setup = '', script = false) =>
  postApi('', { language, code, inputs: [stdin], setup, ...(script ? { script: true } : {}) });

async function pingBackend() {
  try {
    const response = await fetchWithTimeout(apiUrl('health'), { headers: authHeaders() }, 6000);
    const info = await response.json();
    S.backend = info.status === 'ok';
    S.tools = info.tools || null;
  } catch {
    S.backend = false;
    S.tools = null;
  }
  updateBadge();
  if (window.CourseReader) CourseReader.refreshContext();
}

function updateBadge() {
  const online = S.backend === true;
  const tools = S.tools
    ? ' · ' + BACKEND_LANGS.map(k => `${LANG[k].label} ${S.tools[k] ? '✓' : '✗'}`).join(' ')
    : '';
  const text = S.backend === null ? 'memeriksa…' : online ? 'online' + tools : 'offline (mode simulasi lokal)';
  const dot = `<span class="inline-block w-2 h-2 rounded-full ${online ? 'bg-[#28b55f]' : 'bg-[#e03e52]'}"></span>`;
  if ($('be-badge')) $('be-badge').innerHTML = `${dot}Backend compiler: ${text}`;
  if ($('be-status')) $('be-status').textContent = 'Status: ' + text;
}

const normalizeOutput = s => String(s ?? '').replace(/\r/g, '').split('\n').map(line => line.replace(/\s*\|\s*/g, ' | ').trimEnd()).join('\n').trim();
const firstLine = s => String(s || '').split('\n').map(line => line.trim()).find(Boolean) || '';

function stripComments(code, lang) {
  const withoutBlocks = code.replace(/\/\*[\s\S]*?\*\//g, '');
  if (lang === 'python') return withoutBlocks.replace(/#.*/g, '');
  if (lang === 'sql') return withoutBlocks.replace(/--.*/g, '');
  return withoutBlocks.replace(/\/\/.*/g, '');
}

function matchesPattern(pattern, code) {
  try { return !!pattern && code.trim() !== '' && new RegExp(pattern, 'i').test(code); } catch { return false; }
}

function reasonOf(error) {
  if (error.name === 'AbortError') return 'backend tidak merespons (timeout)';
  if (error instanceof SyntaxError) return 'respons backend tidak valid';
  if (error instanceof TypeError) return 'backend tidak terjangkau';
  return error.message || 'error pada backend';
}

function simulate(q, lang, code, reason) {
  const clean = stripComments(code, lang);
  const rows = q.tests.map(t => {
    const pattern = typeof t.pattern === 'string' ? t.pattern : (t.pattern || {})[lang];
    const ok = matchesPattern(pattern, clean);
    const got = ok ? t.expected : (clean.trim() ? (t.wrong ?? '(berbeda dari Expected: pola kode belum sesuai)') : '(tidak ada kode)');
    return { test: t.test, expected: t.expected, got, ok, sim: true };
  });
  const text = `[Simulasi Lokal] ${reason}.\nNilai kolom Got diperkirakan dari pola kode Anda, bukan hasil eksekusi asli.\nJalankan jalankan.bat (php -S localhost:8000) lalu buka http://localhost:8000 untuk pengujian nyata.`;
  return { rows, mode: 'fallback', terminal: { status: 'simulasi', text } };
}

function fromBackend(q, response) {
  const compileFailed = response.status === 'compile_error';
  const runs = response.runs || [];
  const rows = q.tests.map((t, k) => {
    const run = runs[k] || {};
    let got;
    let ok = false;
    if (compileFailed) {
      got = '(compile error) ' + firstLine(response.compiler_error);
    } else if (run.status === 'timeout') {
      got = '(timeout) ' + firstLine(run.error);
    } else if (run.status === 'runtime_error') {
      got = (run.output ? run.output + '\n' : '') + '(runtime error) ' + firstLine(run.error);
    } else {
      got = run.output ?? '';
      ok = normalizeOutput(got) === normalizeOutput(t.expected);
      if (got === '') got = '(output kosong)';
    }
    return { test: t.test, expected: t.expected, got, ok };
  });
  const text = compileFailed
    ? (response.compiler_error || 'Compile error')
    : runs.map((run, k) => `# ${q.tests[k] ? q.tests[k].test : 'run ' + (k + 1)}\n${run.output || ''}${run.error ? '\n' + run.error : ''}`).join('\n\n');
  const failed = compileFailed || runs.some(run => run.status !== 'ok');
  return { rows, mode: 'backend', terminal: { status: failed ? 'error' : 'ok', text: text || '(tidak ada output)' } };
}

async function runTests(i) {
  const q = S.qs[i];
  const lang = langOf(i);
  const code = getCode(i, lang);
  if (!BACKEND_LANGS.includes(lang)) return simulate(q, lang, code, 'bahasa ini tidak didukung compiler backend');
  if (S.tools && S.tools[lang] === false) return simulate(q, lang, code, `${LANG[lang].label} belum terpasang di server`);
  try {
    const response = await postApi('', { language: lang, code, inputs: q.tests.map(t => String(t.input ?? '')), setup: q.sqlSetup || '' });
    if (response.status === 'error') throw new BackendError(response.message || 'error sistem pada backend');
    S.backend = true;
    updateBadge();
    return fromBackend(q, response);
  } catch (error) {
    if (!(error instanceof BackendError)) { S.backend = false; updateBadge(); }
    return simulate(q, lang, code, reasonOf(error));
  }
}

function setBusy(busy) {
  const button = $('btn-check');
  if (!button) return;
  button.disabled = busy;
  button.innerHTML = busy ? '<i data-lucide="loader-circle" class="w-3.5 h-3.5 animate-spin"></i>Memeriksa…' : 'Periksa';
  icons();
}

async function check() {
  const i = S.cur;
  const q = S.qs[i];
  if (!hasAnswer(i)) { banner('warn', 'Anda belum menulis jawaban.'); return; }
  if (!q.tests.length) { banner('ok', 'Jawaban tersimpan'); return; }
  setBusy(true);
  const snapshot = { code: getCode(i, langOf(i)), lang: langOf(i) };
  const result = await runTests(i);
  S.results[i] = { ...result, ...snapshot };
  persist();
  if (S.cur === i) { setBusy(false); showResult(i); }
  renderNav();
  if (window.CourseReader) CourseReader.refreshContext();
}

function showResult(i) {
  const result = S.results[i];
  const box = $('result');
  if (!box) return;
  if (!result || result.lang !== langOf(i)) { box.innerHTML = ''; return; }
  const passed = result.rows.filter(row => row.ok).length;
  const all = result.rows.length > 0 && passed === result.rows.length;
  const rows = result.rows.map(row => `
    <tr class="${row.ok ? 'p' : 'f'}">
      <td><pre>${esc(row.test)}</pre></td>
      <td><pre>${esc(row.expected)}</pre></td>
      <td><pre>${esc(row.got)}</pre>${row.sim ? '<span class="sim-tag">[Simulasi Lokal]</span>' : ''}</td>
      <td><span class="badge ${row.ok ? 'p' : 'f'}"><i data-lucide="${row.ok ? 'check' : 'x'}" class="w-3.5 h-3.5"></i>${row.ok ? 'Passed' : 'Failed'}</span></td>
    </tr>`).join('');
  const summary = all ? 'Passed all tests!' : `Lulus ${passed} dari ${result.rows.length} tes. Perbaiki kode Anda lalu periksa lagi.`;
  box.innerHTML = `
    <div id="stale-note" class="banner warn hidden"><i data-lucide="info" class="w-4 h-4"></i>Kode sudah diubah sejak pemeriksaan terakhir. Hasil di bawah masih dari kode sebelumnya (berguna sebagai acuan nomor baris). Tekan "Periksa" untuk memperbarui.</div>
    <div class="res-wrap"><table class="res">
      <thead><tr><th>Test</th><th>Expected</th><th>Got</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <div class="banner ${all ? 'ok' : 'bad'}"><i data-lucide="${all ? 'circle-check' : 'circle-x'}" class="w-4 h-4"></i>${summary}</div>
    <div class="term ${result.terminal.status === 'error' ? 'err' : ''}">
      <div class="term-h"><i data-lucide="terminal" class="w-3.5 h-3.5"></i>Terminal · ${result.mode === 'backend' ? 'compiler asli' : 'simulasi lokal'}</div>
      <pre>${esc(result.terminal.text)}</pre>
    </div>`;
  updateStale();
  icons();
}

function updateStale() {
  const note = $('stale-note');
  if (note) note.classList.toggle('hidden', !isStale(S.cur));
}

function go(i) { S.cur = i; render(); }

function closeModal() { $('modal').classList.add('hidden'); $('modal').classList.remove('flex'); }
function openModal() { $('modal').classList.remove('hidden'); $('modal').classList.add('flex'); icons(); }

function showSummary() {
  const answered = S.qs.filter((_, i) => hasAnswer(i)).length;
  $('modal-title').textContent = 'Ringkasan Pengerjaan Kuis';
  $('modal-body').innerHTML = `<p class="mb-2 text-[#586069]">Terjawab ${answered} dari ${S.qs.length} soal. Sisa waktu ${fmt(Math.max(S.secs, 0))}.</p>` +
    S.qs.map((_, i) => `
      <div class="flex justify-between py-1.5 border-b border-[#eee]">
        <span class="inline-flex items-center gap-1.5">Soal ${i + 1}${S.flagged[i] ? '<i data-lucide="flag" class="w-3 h-3 text-[#d93025]"></i>' : ''}</span>
        <strong class="${hasAnswer(i) ? 'text-[#155724]' : 'text-[#856404]'}">${hasAnswer(i) ? 'Telah dijawab' : 'Belum dijawab'}</strong>
      </div>`).join('');
  $('modal-actions').innerHTML = '<button class="btn px-3.5 py-2" id="m-back">Kembali ke kuis</button><button class="btn btn-solid flex-1 justify-center px-3.5 py-2" id="m-send">Kirim Semua dan Selesai</button>';
  $('m-back').onclick = closeModal;
  $('m-send').onclick = () => finalize(false);
  openModal();
}

async function score(i) {
  const q = S.qs[i];
  if (q.type === 'mcq') {
    const key = keyText(q);
    return key === null || key === undefined ? null : (S.answers[i] === key ? 1 : 0);
  }
  if (!q.tests.length) return null;
  if (!hasAnswer(i)) return 0;
  const result = S.results[i] && !isStale(i) ? S.results[i] : await runTests(i);
  return result.rows.filter(row => row.ok).length / result.rows.length;
}

async function finalize(timeUp) {
  clearInterval(S.tick);
  if (S.cm && S.cm.getOption('fullScreen')) setFullscreen(S.cm, false);
  S.running = false;
  markSubmitted();
  $('modal-title').textContent = timeUp ? 'Waktu habis — menilai jawaban…' : 'Menilai jawaban…';
  $('modal-body').innerHTML = '<p class="text-center text-[#586069] py-4">Memeriksa jawaban…</p>';
  $('modal-actions').innerHTML = '';
  openModal();

  const scores = [];
  for (let i = 0; i < S.qs.length; i++) {
    try { scores.push(await score(i)); } catch { scores.push(null); }
  }
  const graded = scores.filter(x => x !== null);
  const total = graded.reduce((a, b) => a + b, 0);
  const manual = scores.length - graded.length;
  closeModal();

  const items = S.qs.map((q, i) => {
    const isMcq = q.type === 'mcq';
    const lang = isMcq ? '' : langOf(i);
    const answered = hasAnswer(i);
    const result = S.results[i];
    const score = scores[i];
    let status = 'manual';
    if (!answered) status = 'blank';
    else if (score === 1) status = 'correct';
    else if (score !== null) status = 'wrong';
    return {
      no: i + 1,
      type: q.type,
      prompt: q.prompt || '',
      promptText: stripHtml(q.prompt || ''),
      snippet: q.snippet ? (q.snippet.code || q.snippet) : '',
      options: isMcq ? q.options.slice() : [],
      userAnswer: isMcq ? (S.answers[i] ?? null) : getCode(i, lang),
      correctAnswer: isMcq ? (keyText(q) ?? null) : null,
      lang,
      rows: result && !isStale(i) ? result.rows.map(({ test, expected, got, ok }) => ({ test, expected, got, ok })) : [],
      score,
      status,
      explanation: ''
    };
  });
  const summary = {
    correct: items.filter(x => x.status === 'correct').length,
    wrong: items.filter(x => x.status === 'wrong').length,
    blank: items.filter(x => x.status === 'blank').length,
    manual,
    points: +total.toFixed(2),
    graded: graded.length,
    percent: graded.length ? Math.round(total / graded.length * 100) : null
  };
  if (window.CoyFlex) CoyFlex.recordQuiz({ title: S.title, percent: summary.percent, href: REVIEW_PATH });
  if (typeof QuizReview !== 'undefined') {
    QuizReview.open({
      id: 'r' + Date.now().toString(36),
      title: S.title,
      slug: S.slug,
      finishedAt: Date.now(),
      timeUp: !!timeUp,
      summary,
      items
    }, { fresh: true });
    // Masuk mode "Hasil & Review Kuis": alamat menjadi /quiz/review (replace: /quiz/<slug> sudah tidak bermakna) + page loader.
    navigate(REVIEW_PATH, { replace: true });
  }
}

function getQuizContext() {
  const i = S.cur;
  const q = S.qs[i];
  const result = S.results[i];
  const context = {
    type: 'kuis', no: i + 1, total: S.qs.length, qtype: q.type,
    prompt: stripHtml(q.prompt) + (q.snippet ? '\n' + (q.snippet.code || q.snippet) : '')
  };
  if (q.type === 'mcq') {
    context.options = q.options;
    context.selected = S.answers[i] ?? null;
  } else {
    context.lang = langOf(i);
    context.code = S.cm ? S.cm.getValue() : getCode(i, context.lang);
    context.checks = result ? result.rows.map(({ test, expected, got, ok }) => ({ test, expected, got, ok })) : [];
    context.terminal = result ? result.terminal.text : '';
  }
  return context;
}

window.COY = {
  loadQuiz, validate, getQuizContext, runCode, postApi, endQuiz, navigate, resumeReview, fetchJson, loadEditor,
  setView: showView,
  get mode() { return S.view; },
  get hasQuiz() { return S.quizVisible; },
  navigate
};

const ModeKuis = (() => {
  let resumeTimer = null;

  const fmtClock = secs => `${Math.floor(secs / 3600)}:${String(Math.floor(secs % 3600 / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  function toggleBox() {
    const box = $('previewContainer');
    const frame = $('driveFrame');
    if (!frame.getAttribute('src')) frame.setAttribute('src', frame.dataset.src);
    const hidden = box.classList.contains('hidden-box');
    box.classList.toggle('hidden-box', !hidden);
    box.classList.toggle('show-box', hidden);
    if (hidden) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function closeBox() {
    $('previewContainer').classList.remove('show-box');
    $('previewContainer').classList.add('hidden-box');
  }

  const restore = () => $('driveBody').classList.remove('minimized');

  function switchDriveView(mode) {
    restore();
    const frame = $('driveFrame');
    const base = frame.dataset.src.split('#')[0];
    frame.setAttribute('src', `${base}#${mode}`);
    const on = 'text-xs font-semibold px-3.5 py-1.5 rounded-lg bg-white text-gray-800 shadow-xs transition';
    const off = 'text-xs font-semibold px-3.5 py-1.5 rounded-lg text-gray-500 hover:text-gray-800 transition';
    $('btnGrid').className = mode === 'grid' ? on : off;
    $('btnList').className = mode === 'list' ? on : off;
  }

  function toggleFaq(button) {
    const item = button.parentElement;
    const wasOpen = item.classList.contains('active');
    document.querySelectorAll('.faq-item').forEach(el => el.classList.remove('active'));
    if (!wasOpen) item.classList.add('active');
  }

  function renderResume() {
    const banner = $('resumeBanner');
    clearInterval(resumeTimer);
    banner.classList.add('hidden');
    const key = store.get('coy_active') || '';
    if (!key.startsWith('coy_quiz:')) return;
    let saved;
    try { saved = JSON.parse(store.get(key) || 'null'); } catch { return; }
    const slug = key.slice('coy_quiz:'.length).replace(/^_default$/, '');
    if (!saved || saved.submitted || !/^[a-z0-9-]*$/.test(slug)) return;

    const update = () => {
      const secs = Math.max(0, Math.ceil((Number(saved.endAt) - Date.now()) / 1000));
      $('resumeTime').textContent = secs > 0 ? `Sisa waktu ${fmtClock(secs)}` : 'Waktu habis, buka untuk melihat penilaian';
      return secs > 0;
    };
    $('resumeTitle').textContent = saved.title || 'Kuis Online';
    $('resumeLink').setAttribute('href', quizPath(slug));
    banner.classList.remove('hidden');
    if (update()) {
      resumeTimer = setInterval(() => { if (S.view !== 'mode-kuis' || !update()) clearInterval(resumeTimer); }, 1000);
    }
  }

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const actions = {
      'drive-toggle': toggleBox,
      'drive-close': closeBox,
      'drive-minimize': () => $('driveBody').classList.toggle('minimized'),
      'drive-restore': restore,
      'drive-view': () => switchDriveView(target.dataset.mode),
      'faq-toggle': () => toggleFaq(target)
    };
    if (actions[target.dataset.action]) actions[target.dataset.action]();
  });

  return { show() { persist(); renderResume(); } };
})();

if ($('api-url')) {
  $('api-url').value = CONFIG.API_URL;
  $('api-url').onchange = event => {
    CONFIG.API_URL = event.target.value.trim() || '/api';
    event.target.value = CONFIG.API_URL;
    store.set('coy_api', CONFIG.API_URL);
    S.backend = null;
    updateBadge();
    pingBackend();
  };
}
if ($('api-token')) {
  $('api-token').value = CONFIG.API_TOKEN;
  $('api-token').onchange = event => {
    CONFIG.API_TOKEN = event.target.value.trim();
    store.set('coy_token', CONFIG.API_TOKEN);
    pingBackend();
  };
}

court.onclick = () => $('file-input').click();
court.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); $('file-input').click(); } };
$('file-input').onchange = event => readFile(event.target.files[0]);
['dragover', 'dragenter'].forEach(name => court.addEventListener(name, event => { event.preventDefault(); court.classList.add('hot'); }));
['dragleave', 'drop'].forEach(name => court.addEventListener(name, event => { event.preventDefault(); court.classList.remove('hot'); }));
court.addEventListener('drop', event => readFile(event.dataTransfer.files[0]));

$('btn-demo').onclick = loadDemo;
$('btn-empty-home').onclick = () => switchView('home');
$('btn-back').onclick = () => {
  if (S.running && !confirm('Kembali ke Beranda? Ujian tetap berjalan dan waktu terus berkurang.')) return;
  switchView('home');
};
$('btn-timer').onclick = () => { setTimerHidden(!S.timerHidden); persist(); };
$('btn-upload').onclick = () => $('file-input').click();
document.querySelectorAll('#dur-pills .pill').forEach(pill => {
  pill.onclick = () => setDuration(pill.dataset.min === 'custom' ? 'custom' : Number(pill.dataset.min));
});
setDuration(30);
$('btn-prev').onclick = () => go(S.cur - 1);
$('btn-next').onclick = () => S.cur < S.qs.length - 1 ? go(S.cur + 1) : showSummary();
$('q-flag').onclick = () => { S.flagged[S.cur] = !S.flagged[S.cur]; render(); };
$('btn-finish').onclick = showSummary;
$('be-badge').onclick = () => { S.backend = null; updateBadge(); pingBackend(); };


// ======================================================================
// NAVIGASI: Hamburger Console (≡) + Floating Bawah (dock + popover More)
// ======================================================================
const NavMenus = (() => {
  const pairs = [
    { btn: () => $('btn-console'), menu: () => $('console-menu'), wrap: () => $('console-wrap') },
    { btn: () => $('coy-dock-more-btn'), menu: () => $('coy-dock-more'), wrap: () => $('coy-dock-wrap') }
  ];
  const isOpen = p => p.menu() && !p.menu().hidden;
  function set(p, open, focusFirst) {
    const btn = p.btn(); const menu = p.menu();
    if (!btn || !menu) return;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (typeof NavDock !== 'undefined') NavDock.sync();
    if (open) { icons(); if (focusFirst) { const first = [...menu.querySelectorAll('a, button')].find(el => el.offsetParent); if (first) first.focus(); } }
  }
  const closeAll = () => pairs.forEach(p => set(p, false));

  pairs.forEach(p => {
    const btn = p.btn();
    if (!btn) return;
    btn.addEventListener('click', event => {
      const open = !isOpen(p);
      pairs.forEach(other => { if (other !== p) set(other, false); });
      set(p, open, event.detail === 0); // detail 0 = dibuka dengan keyboard: fokus ke item pertama
    });
    p.menu().addEventListener('click', event => { if (event.target.closest('a')) closeAll(); });
  });
  // composedPath: icons() mengganti node target saat klik, jadi contains(target) tidak andal.
  document.addEventListener('click', event => {
    pairs.forEach(p => { if (isOpen(p) && !event.composedPath().includes(p.wrap())) set(p, false); });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = pairs.find(isOpen);
    if (open) { set(open, false); open.btn().focus(); }
  });
  matchMedia('(max-width: 767px)').addEventListener('change', closeAll);
  return { closeAll };
})();

/** Notifikasi singkat di bawah layar. */
function toast(message) {
  let el = $('coy-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'coy-toast';
    el.className = 'coy-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ======================================================================
// Foto profil pada tombol hamburger top navbar (desktop & mobile). Floating bar (•••) sengaja tetap ikon standar; Center Orb diurus paintIdentity.
// Sumber: localStorage 'coy_profile' -> { username, avatar (data URL) }. Tanpa argumen = baca dari storage;
// Settings memanggilnya dengan foto draf agar pratinjau langsung tanpa reload.
// ======================================================================
window.syncNavbarAvatar = function syncNavbarAvatar(override) {
  let src = override;
  if (src === undefined) {
    try { const p = JSON.parse(localStorage.getItem('coy_profile') || '{}'); src = p && p.avatar; } catch { src = ''; }
  }
  const ok = typeof src === 'string' && src.startsWith('data:image/');
  ['btn-console'].forEach(id => {
    const btn = document.getElementById(id);
    if (!btn) return;
    const img = btn.querySelector('.nav-pfp-avatar');
    if (!img) return;
    if (ok) { if (img.getAttribute('src') !== src) img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    btn.classList.toggle('has-pfp', ok);
  });
};
window.addEventListener('storage', e => { if (e.key === 'coy_profile' || e.key === null) window.syncNavbarAvatar(); });
document.addEventListener('coy:profile', () => window.syncNavbarAvatar());
document.addEventListener('DOMContentLoaded', () => window.syncNavbarAvatar());
window.syncNavbarAvatar();

// ======================================================================
// NAVIGASI MOBILE: pil geser Floating + sembunyikan saat scroll
// ======================================================================
const NavDock = (() => {
  function activeKey() {
    const v = S.view;
    const open = $('coy-dock-more') && !$('coy-dock-more').hidden;
    if (open || v === 'flexing' || v === 'settings') return 'more';
    return v === 'kuis' ? 'mode-kuis' : v;
  }
  function sync() {
    const pill = $('coy-dock-pill');
    const dock = $('coy-dock');
    if (!pill || !dock) return;
    const item = dock.querySelector(`[data-dock="${activeKey()}"]`);
    dock.querySelectorAll('[data-dock]').forEach(el => el.classList.toggle('is-on', el === item));
    if (!item || !item.offsetWidth) { pill.classList.remove('ready'); return; }
    pill.style.width = item.offsetWidth + 'px';
    pill.style.transform = `translateX(${item.offsetLeft}px)`;
    pill.classList.add('ready');
  }
  window.addEventListener('resize', () => requestAnimationFrame(sync));
  return { sync };
})();

const NavAutoHide = (() => {
  let enabled = false, lastY = 0, down = 0, up = 0;
  const show = () => document.body.classList.remove('nav-hidden');
  window.addEventListener('scroll', () => {
    if (!enabled || !mobileMQ.matches || document.body.classList.contains('sidebar-open')) return;
    const y = window.scrollY; const d = y - lastY; lastY = y;
    if (d > 0) { down += d; up = 0; if (down > 95 && y > 110) document.body.classList.add('nav-hidden'); }
    else if (d < 0) { up -= d; down = 0; if (up > 45 || y <= 40) show(); }
  }, { passive: true });
  return {
    set(on) { enabled = !!on; if (!enabled) show(); },
    reset() { show(); lastY = window.scrollY; down = up = 0; }
  };
})();

// ======================================================================
// SETTINGS: profil (@username + foto crop), toggle Flexing (Beta), 3 tata letak navigasi mobile.
// Perubahan berlaku langsung sebagai pratinjau, tetapi baru disimpan ke localStorage lewat "Simpan Perubahan".
// ======================================================================
const CoySettings = (() => {
  const KEY_PROFILE = 'coy_profile';   // { username, avatar (data URL JPEG) }
  const KEY_NAV = 'coy_nav_mode';      // 'hamburger' | 'floating' | 'center-orb'
  const KEY_HIDE = 'coy_nav_hide';     // '1' | '0'
  const KEY_FLEX = 'coy_flexing';      // '1' | '0'
  const NAV_MODES = ['hamburger', 'floating', 'center-orb'];
  const GUEST = 'coy_guest';
  const CROP_OUT = 256;
  const cleanName = raw => String(raw || '').replace(/^@+/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 24);
  const readProfile = () => { try { const p = JSON.parse(store.get(KEY_PROFILE) || '{}'); return { username: cleanName(p.username), avatar: typeof p.avatar === 'string' && p.avatar.startsWith('data:image/') ? p.avatar : '' }; } catch { return { username: '', avatar: '' }; } };
  const readNav = () => { const v = store.get(KEY_NAV); return v === 'bottom' ? 'floating' : NAV_MODES.includes(v) ? v : 'hamburger'; };

  const p0 = readProfile();
  let saved = { username: p0.username, avatar: p0.avatar, nav: readNav(), hide: store.get(KEY_HIDE) !== '0', flexing: store.get(KEY_FLEX) !== '0' };
  let draft = { ...saved };
  const isDirty = () => JSON.stringify(draft) !== JSON.stringify(saved);

  /** Terapkan identitas ke semua tempat: navbar, drawer, orb, kartu Settings, Studio. */
  function paintIdentity() {
    const named = draft.username.length > 0;
    document.querySelectorAll('[data-profile-name]').forEach(el => {
      el.textContent = '@' + (named ? draft.username : GUEST);
      el.classList.toggle('is-guest', !named);
    });
    document.querySelectorAll('[data-profile-avatar]').forEach(el => {
      el.classList.toggle('is-named', named);
      el.classList.toggle('pfp-on', !!draft.avatar);
      if (draft.avatar) {
        el.innerHTML = '';
        const img = document.createElement('img');
        img.src = draft.avatar; img.alt = '';
        el.appendChild(img);
      } else {
        el.textContent = el.dataset.avatarInitials || (named ? draft.username[0] : 'C').toUpperCase();
      }
    });
    window.syncNavbarAvatar(draft.avatar || '');
  }

  const setSwitch = (id, on) => { const el = $(id); if (el) el.setAttribute('aria-checked', String(on)); };

  function applyNav(mode) {
    document.body.classList.toggle('nav-mode-floating', mode === 'floating');
    document.body.classList.toggle('nav-mode-orb', mode === 'center-orb');
    document.querySelectorAll('[data-nav-mode]').forEach(opt => opt.setAttribute('aria-checked', String(opt.dataset.navMode === mode)));
    const row = $('st-hide-row'); if (row) row.hidden = mode === 'hamburger';
    NavMenus.closeAll();
    NavAutoHide.set(mode !== 'hamburger' && draft.hide);
    requestAnimationFrame(NavDock.sync);
    if (typeof CourseReader !== 'undefined' && CourseReader.syncDrawerLock) CourseReader.syncDrawerLock();
  }

  function applyHide(on) {
    setSwitch('st-hide-scroll', on);
    NavAutoHide.set(draft.nav !== 'hamburger' && on);
  }

  function applyFlexing(on) {
    setSwitch('st-flexing', on);
    if (window.CoyFlex && CoyFlex.isEnabled() !== on) CoyFlex.setEnabled(on);
    if (!on && S.view === 'flexing') navigate('/home', { replace: true });
    NavDock.sync();
  }

  function applyAll() { paintIdentity(); applyNav(draft.nav); applyHide(draft.hide); applyFlexing(draft.flexing); const i = $('st-username'); if (i) i.value = draft.username; }

  function commit() {
    let ok = true;
    try {
      localStorage.setItem(KEY_PROFILE, JSON.stringify({ username: draft.username, avatar: draft.avatar }));
      localStorage.setItem(KEY_NAV, draft.nav);
      localStorage.setItem(KEY_HIDE, draft.hide ? '1' : '0');
      localStorage.setItem(KEY_FLEX, draft.flexing ? '1' : '0');
    } catch { ok = false; }
    if (ok) { saved = { ...draft }; document.dispatchEvent(new CustomEvent('coy:profile')); }
    toast(ok ? 'Perubahan disimpan' : 'Gagal menyimpan: penyimpanan browser penuh.');
  }

  function revert() { if (!isDirty()) return; draft = { ...saved }; applyAll(); }

  // ---------- Crop foto profil ----------
  const crop = { img: null, base: 1, zoom: 1, x: 0, y: 0, drag: null, returnFocus: null };
  const boxSize = () => $('crop-box').clientWidth || 240;

  function layoutCrop() {
    if (!crop.img) return;
    const size = boxSize();
    const scale = crop.base * crop.zoom;
    const w = crop.img.naturalWidth * scale;
    const h = crop.img.naturalHeight * scale;
    // Foto selalu menutupi seluruh area crop.
    const maxX = Math.max(0, (w - size) / 2);
    const maxY = Math.max(0, (h - size) / 2);
    crop.x = Math.max(-maxX, Math.min(maxX, crop.x));
    crop.y = Math.max(-maxY, Math.min(maxY, crop.y));
    const img = $('crop-img');
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    img.style.left = ((size - w) / 2 + crop.x) + 'px';
    img.style.top = ((size - h) / 2 + crop.y) + 'px';
  }

  function setZoom(value) {
    crop.zoom = Math.max(1, Math.min(3, Number(value) || 1));
    $('crop-zoom').value = String(crop.zoom);
    $('crop-zoom-val').textContent = Math.round(crop.zoom * 100) + '%';
    layoutCrop();
  }

  function openCrop(dataUrl) {
    const img = new Image();
    img.onload = () => {
      crop.img = img; crop.x = 0; crop.y = 0;
      crop.returnFocus = document.activeElement;
      $('crop-img').src = dataUrl;
      $('crop-modal').hidden = false;
      crop.base = Math.max(boxSize() / img.naturalWidth, boxSize() / img.naturalHeight);
      setZoom(1);
      icons();
      $('crop-box').focus();
    };
    img.onerror = () => toast('File ini bukan gambar yang bisa dibaca. Pilih foto JPG, PNG, atau WebP.');
    img.src = dataUrl;
  }

  function closeCrop() {
    $('crop-modal').hidden = true;
    crop.img = null;
    $('crop-img').removeAttribute('src');
    if (crop.returnFocus && crop.returnFocus.focus) crop.returnFocus.focus();
  }

  function applyCrop() {
    if (!crop.img) return;
    const size = boxSize();
    const scale = crop.base * crop.zoom;
    const w = crop.img.naturalWidth * scale;
    const h = crop.img.naturalHeight * scale;
    const ratio = CROP_OUT / size;
    const canvas = document.createElement('canvas');
    canvas.width = CROP_OUT; canvas.height = CROP_OUT;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CROP_OUT, CROP_OUT);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(crop.img, ((size - w) / 2 + crop.x) * ratio, ((size - h) / 2 + crop.y) * ratio, w * ratio, h * ratio);
    draft.avatar = canvas.toDataURL('image/jpeg', 0.9);
    paintIdentity();
    closeCrop();
    toast('Foto diterapkan ke navigasi & Study COY Studio. Tekan Simpan Perubahan.');
  }

  function bindCrop() {
    const box = $('crop-box');
    box.addEventListener('pointerdown', event => {
      if (!crop.img || event.button !== 0) return;
      crop.drag = { id: event.pointerId, sx: event.clientX - crop.x, sy: event.clientY - crop.y };
      box.setPointerCapture(event.pointerId);
      box.classList.add('dragging');
    });
    box.addEventListener('pointermove', event => {
      if (!crop.drag || crop.drag.id !== event.pointerId) return;
      crop.x = event.clientX - crop.drag.sx;
      crop.y = event.clientY - crop.drag.sy;
      layoutCrop();
    });
    const end = () => { crop.drag = null; box.classList.remove('dragging'); };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    box.addEventListener('wheel', event => { if (!crop.img) return; event.preventDefault(); setZoom(crop.zoom - Math.sign(event.deltaY) * 0.1); }, { passive: false });
    box.addEventListener('keydown', event => {
      const move = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[event.key];
      if (move) { event.preventDefault(); crop.x += move[0]; crop.y += move[1]; layoutCrop(); }
      else if (event.key === '+' || event.key === '=') setZoom(crop.zoom + 0.1);
      else if (event.key === '-') setZoom(crop.zoom - 0.1);
    });
    $('crop-zoom').addEventListener('input', event => setZoom(event.target.value));
    $('crop-modal').addEventListener('click', event => {
      const act = event.target.closest('[data-crop]');
      if (act) { if (act.dataset.crop === 'apply') applyCrop(); else closeCrop(); return; }
      if (event.target === $('crop-modal')) closeCrop();
    });
    $('crop-modal').addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.stopPropagation(); closeCrop(); return; }
      if (event.key !== 'Tab') return; // jebak fokus di dalam modal
      const items = [...$('crop-modal').querySelectorAll('button, input, [tabindex="0"]')].filter(el => el.offsetParent);
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  function bind() {
    if (!$('view-settings')) return;
    const input = $('st-username');
    input.value = draft.username;
    input.addEventListener('input', () => {
      const clean = cleanName(input.value);
      if (clean !== input.value) { const pos = Math.max(0, input.selectionStart - (input.value.length - clean.length)); input.value = clean; input.setSelectionRange(pos, pos); }
      draft.username = clean;
      paintIdentity();
    });
    $('st-photo-input').addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (!/^image\//.test(file.type)) { toast('Pilih file gambar (JPG, PNG, atau WebP).'); return; }
      const reader = new FileReader();
      reader.onload = () => openCrop(String(reader.result));
      reader.onerror = () => toast('Foto gagal dibaca. Coba pilih file lain.');
      reader.readAsDataURL(file);
    });
    $('st-photo-reset').addEventListener('click', () => {
      if (!draft.avatar) { toast('Foto profil sudah memakai inisial otomatis'); return; }
      draft.avatar = '';
      paintIdentity();
      toast('Foto dikembalikan ke inisial. Tekan Simpan Perubahan.');
    });
    document.querySelectorAll('[data-nav-mode]').forEach(opt => opt.addEventListener('click', () => { draft.nav = opt.dataset.navMode; applyNav(draft.nav); }));
    $('st-hide-scroll').addEventListener('click', () => { draft.hide = !draft.hide; applyHide(draft.hide); });
    $('st-flexing').addEventListener('click', () => { draft.flexing = !draft.flexing; applyFlexing(draft.flexing); });
    $('st-save').addEventListener('click', () => { draft.username = cleanName($('st-username').value); paintIdentity(); commit(); });
    $('st-cancel').addEventListener('click', () => { revert(); navigate($('st-back').getAttribute('href') || '/course'); });
    bindCrop();
  }

  /** Tujuan "Kembali ke Materi": rute materi terakhir di sesi ini, lalu modul terakhir yang dibuka, lalu /course. */
  function backPath(lastPathInSession) {
    if (lastPathInSession) return lastPathInSession;
    const last = window.CourseReader && CourseReader.lastOpened ? CourseReader.lastOpened() : null;
    if (last && last.course === 'programming' && last.lang && last.slug) return `/course/programming/${last.lang}/${last.slug}`;
    if (last && last.course === 'discrete' && last.slug) return `/course/discrete/${last.slug}`;
    return '/course';
  }

  // Inisialisasi: Flexing memuat/menghentikan pelacakan sesuai preferensi tersimpan
  if (window.CoyFlex) CoyFlex.init(saved.flexing);
  applyAll();
  bind();

  return {
    show(lastPathInSession) {
      $('st-back').setAttribute('href', backPath(lastPathInSession));
      applyAll();
      icons();
    },
    leave() {
      if ($('crop-modal') && !$('crop-modal').hidden) closeCrop();
      revert(); // perubahan yang belum disimpan dibatalkan
    },
    profile: () => ({ username: draft.username, avatar: draft.avatar })
  };
})();

updateBadge();
pingBackend();
icons();
applyRoute(parseRoute(location.pathname));
Loader.ready(); // loader awal menutup setelah rute awal + data async-nya selesai dan halaman selesai dimuat
