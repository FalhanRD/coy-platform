'use strict';

/**
 * COY — Matematika Diskrit: materi + 6 Visual Lab.
 * - CSP-safe: tanpa onclick/style inline; semua interaksi lewat addEventListener
 *   dan event delegation atribut data-action / data-bind pada #course-discrete.
 * - Bergantung pada global dari app.js: esc, store, icons; memakai CourseReader (kerangka) dan CourseManager (data lazy).
 */
window.DiscreteLab = (() => {
  const KEYS = { mastered: 'coy_course_discrete_mastered' };
  const VARS = ['p', 'q', 'r', 's', 't'];
  const COURSE_NAME = 'Matematika Diskrit';

  // ======================================================================
  // 0. UTILITAS
  // ======================================================================
  const q$ = id => document.getElementById(id);
  const escape = s => (typeof esc === 'function' ? esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const refreshIcons = () => { if (typeof icons === 'function') icons(); };
  const storeGet = key => (typeof store !== 'undefined' ? store.get(key) : null);
  const storeSet = (key, value) => { if (typeof store !== 'undefined') store.set(key, value); };
  const tf = v => (v ? 'T' : 'F');
  const setText = (id, text) => { const el = q$(id); if (el) el.textContent = text; };
  const setHtml = (id, html) => { const el = q$(id); if (el) el.innerHTML = html; };
  const fmtSet = list => (list.length ? `{${list.join(', ')}}` : '∅');

  /** Markup mini dari JSON: **tebal** dan `kode` (setelah di-escape, jadi aman). */
  function fmtInline(text) {
    return escape(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  // ======================================================================
  // 1. PARSER & EVALUATOR LOGIKA PROPOSISI (murni, bisa diuji tanpa DOM)
  // ======================================================================
  function tokenizeLogic(str) {
    const tokens = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '(' || ch === ')') { tokens.push({ type: ch, val: ch }); i++; continue; }
      const three = str.slice(i, i + 3);
      const two = str.slice(i, i + 2);
      if (three === '<->' || three === '<=>') { tokens.push({ type: 'IFF', val: '<->' }); i += 3; continue; }
      if (two === '->' || two === '=>') { tokens.push({ type: 'IMP', val: '->' }); i += 2; continue; }
      if (two === '&&' || two === '/\\') { tokens.push({ type: 'AND', val: '&&' }); i += 2; continue; }
      if (two === '||' || two === '\\/') { tokens.push({ type: 'OR', val: '||' }); i += 2; continue; }
      if (ch === '!' || ch === '~' || ch === '¬') { tokens.push({ type: 'NOT', val: '!' }); i++; continue; }
      if (ch === '^' || ch === '⊕') { tokens.push({ type: 'XOR', val: '^' }); i++; continue; }
      if (ch === '∧') { tokens.push({ type: 'AND', val: '&&' }); i++; continue; }
      if (ch === '∨') { tokens.push({ type: 'OR', val: '||' }); i++; continue; }
      if (ch === '→') { tokens.push({ type: 'IMP', val: '->' }); i++; continue; }
      if (ch === '↔') { tokens.push({ type: 'IFF', val: '<->' }); i++; continue; }
      if (ch === '0' || ch === '1') { tokens.push({ type: 'CONST', val: ch === '1' }); i++; continue; }
      if (/[a-zA-Z]/.test(ch)) {
        let word = '';
        while (i < str.length && /[a-zA-Z]/.test(str[i])) { word += str[i]; i++; }
        const up = word.toUpperCase();
        // Catatan: huruf tunggal "t" adalah VARIABEL (bukan True). Konstanta hanya TRUE/FALSE atau 1/0.
        if (up === 'AND') tokens.push({ type: 'AND', val: '&&' });
        else if (up === 'OR') tokens.push({ type: 'OR', val: '||' });
        else if (up === 'NOT') tokens.push({ type: 'NOT', val: '!' });
        else if (up === 'XOR') tokens.push({ type: 'XOR', val: '^' });
        else if (up === 'TRUE') tokens.push({ type: 'CONST', val: true });
        else if (up === 'FALSE') tokens.push({ type: 'CONST', val: false });
        else if (VARS.includes(word.toLowerCase()) && word.length === 1) tokens.push({ type: 'VAR', val: word.toLowerCase() });
        else throw new Error(`Variabel/operator tidak dikenal: "${word}" (gunakan p, q, r, s, t)`);
        continue;
      }
      throw new Error(`Karakter tidak valid: "${ch}"`);
    }
    return tokens;
  }

  /** Prioritas (tinggi→rendah): ! , && , ^ , || , -> (asosiatif kanan) , <-> */
  function buildAST(tokens) {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseIff() {
      let node = parseImp();
      while (peek() && peek().type === 'IFF') { consume(); node = { op: 'IFF', left: node, right: parseImp() }; }
      return node;
    }
    function parseImp() {
      const node = parseOr();
      if (peek() && peek().type === 'IMP') { consume(); return { op: 'IMP', left: node, right: parseImp() }; }
      return node;
    }
    function parseOr() {
      let node = parseXor();
      while (peek() && peek().type === 'OR') { consume(); node = { op: 'OR', left: node, right: parseXor() }; }
      return node;
    }
    function parseXor() {
      let node = parseAnd();
      while (peek() && peek().type === 'XOR') { consume(); node = { op: 'XOR', left: node, right: parseAnd() }; }
      return node;
    }
    function parseAnd() {
      let node = parseNot();
      while (peek() && peek().type === 'AND') { consume(); node = { op: 'AND', left: node, right: parseNot() }; }
      return node;
    }
    function parseNot() {
      if (peek() && peek().type === 'NOT') { consume(); return { op: 'NOT', child: parseNot() }; }
      return parsePrimary();
    }
    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Ekspresi belum lengkap');
      if (tok.type === 'VAR') { consume(); return { op: 'VAR', name: tok.val }; }
      if (tok.type === 'CONST') { consume(); return { op: 'CONST', value: tok.val }; }
      if (tok.type === '(') {
        consume();
        const inner = parseIff();
        if (!peek() || peek().type !== ')') throw new Error('Kurung tutup ")" hilang');
        consume();
        return inner;
      }
      throw new Error(`Token tak terduga: "${tok.val}"`);
    }

    const ast = parseIff();
    if (pos < tokens.length) throw new Error(`Sisa token tidak valid: "${tokens[pos].val}"`);
    return ast;
  }

  const parseExpr = text => buildAST(tokenizeLogic(text));

  function formatNode(node) {
    if (node.op === 'VAR') return node.name;
    if (node.op === 'CONST') return node.value ? 'T' : 'F';
    if (node.op === 'NOT') return `!${formatNode(node.child)}`;
    const map = { AND: '&&', OR: '||', XOR: '^', IMP: '->', IFF: '<->' };
    return `(${formatNode(node.left)} ${map[node.op]} ${formatNode(node.right)})`;
  }

  function evalAST(node, env, steps = null) {
    if (node.op === 'CONST') return node.value;
    if (node.op === 'VAR') return Boolean(env[node.name]);
    if (node.op === 'NOT') {
      const v = evalAST(node.child, env, steps);
      const res = !v;
      if (steps) steps.push(`!${formatNode(node.child)} = !${tf(v)} → ${tf(res)}`);
      return res;
    }
    const l = evalAST(node.left, env, steps);
    const r = evalAST(node.right, env, steps);
    let res = false;
    let sym = '';
    if (node.op === 'AND') { res = l && r; sym = '&&'; }
    else if (node.op === 'OR') { res = l || r; sym = '||'; }
    else if (node.op === 'XOR') { res = l !== r; sym = '^'; }
    else if (node.op === 'IMP') { res = !l || r; sym = '->'; }
    else if (node.op === 'IFF') { res = l === r; sym = '<->'; }
    if (steps) steps.push(`${formatNode(node.left)} ${sym} ${formatNode(node.right)} = ${tf(l)} ${sym} ${tf(r)} → ${tf(res)}`);
    return res;
  }

  function collectVars(node, set = new Set()) {
    if (!node) return set;
    if (node.op === 'VAR') set.add(node.name);
    if (node.child) collectVars(node.child, set);
    if (node.left) collectVars(node.left, set);
    if (node.right) collectVars(node.right, set);
    return set;
  }

  /** Baris ke-i: bit 0 = True, sehingga baris pertama semua True (konvensi buku). */
  function makeEnv(vars, index) {
    const env = {};
    vars.forEach((v, idx) => { env[v] = ((index >> (vars.length - 1 - idx)) & 1) === 0; });
    return env;
  }

  // ======================================================================
  // 2. STATE
  // ======================================================================
  let initialized = false;
  let entry = null;          // entri katalog kursus discrete
  let indexData = null;      // index.json (labs + daftar topik)
  let shell = null;          // kerangka pembaca bersama
  let mod = null;            // modul (topik) yang sedang tampil
  let activeLab = 'logic';
  let quizIdx = 0;
  let quizAnswered = false;
  let openToken = 0;
  let mastered = new Set();

  // Lab 1
  let varCount = 4;
  let rowFilter = 'all';
  let practiceMode = false;
  let practiceGuesses = {};
  let practiceChecked = false;
  let inspectedRow = 0;
  let truthData = [];
  let logicSummary = null;

  // Lab 2
  let premiseValues = ['p -> q', 'q -> r', '', '', '', ''];
  let validitySummary = null;

  // Lab 3
  let quantSummary = null;

  // Lab 4
  let relMatrix = [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1]];
  let funcMap = [0, 1, 2, 3];
  let setA = new Set([1, 2, 3, 4]);
  let setB = new Set([3, 4, 5]);
  let relSummary = null;
  let fnSummary = null;

  // Lab 5
  let recShown = 2;
  let combSummary = null;

  // Lab 6
  let graphNodes = [];
  let graphEdges = [];
  let graphDirected = false;
  let graphSelected = null;
  let visitedOrder = [];
  let traceLines = [];
  let graphBanner = '';

  // ======================================================================
  // 3. TOPIK (5 bagian terstruktur), KUIS CEPAT, MASTERY, PRESET LAB
  // ======================================================================
  const pad = n => String(n).padStart(2, '0');
  const md = text => Markdown.render(text);
  const tracksMastery = () => !!entry && entry.tracking === 'mastery';
  const topic = () => mod;
  const labMeta = id => ((indexData && indexData.labs) || []).find(l => l.id === id) || { id, title: id, full: id, icon: 'flask-conical' };

  function loadMastered() {
    try {
      const list = JSON.parse(storeGet(KEYS.mastered) || '[]');
      mastered = new Set(Array.isArray(list) ? list.filter(x => typeof x === 'string') : []);
    } catch { mastered = new Set(); }
  }

  function saveMastered() {
    storeSet(KEYS.mastered, JSON.stringify([...mastered]));
    document.dispatchEvent(new CustomEvent('coy:course-progress', { detail: { course: 'discrete' } }));
  }

  const secHead = (n, icon, title) => `<h2 class="sec-title"><span class="sec-no">${n}</span><i data-lucide="${icon}" class="w-4 h-4"></i>${title}</h2>`;

  function blockHtml(block) {
    let html = `<h3 class="blk-title">${fmtInline(block.title)}</h3>`;
    if (block.text) html += `<p>${fmtInline(block.text)}</p>`;
    if (block.items && block.items.length) html += `<ul>${block.items.map(i => `<li>${fmtInline(i)}</li>`).join('')}</ul>`;
    if (block.head) {
      html += `<div class="tbl-wrap"><table class="anat"><thead><tr>${block.head.map(h => `<th>${fmtInline(h)}</th>`).join('')}</tr></thead>` +
        `<tbody>${block.rows.map(r => `<tr>${r.map((c, i) => `<td ${i === 0 ? 'class="first"' : ''}>${fmtInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    return html;
  }

  function sectionsHtml(m, labTitle) {
    const c = m.concept || {};
    const concept = `<section class="sec" id="sec-concept">${secHead(1, 'lightbulb', 'Konsep &amp; Analogi Sehari-hari')}
      <div class="md-body"><p>${fmtInline(c.summary || '')}</p></div>
      ${c.analogy ? `<aside class="analogy"><span class="analogy-ico"><i data-lucide="lightbulb" class="w-4 h-4"></i></span><div><b>Analogi &amp; intuisi</b><p>${fmtInline(c.analogy)}</p></div></aside>` : ''}
      ${(c.objectives || []).length ? `<div class="when"><b>Tujuan belajar</b><ul>${c.objectives.map(o => `<li>${fmtInline(o)}</li>`).join('')}</ul></div>` : ''}
      <div class="dl-prose">${(c.blocks || []).map(blockHtml).join('')}</div></section>`;

    const a = m.anatomy || {};
    const anatomy = (a.blocks || []).length ? `<section class="sec" id="sec-anatomy">${secHead(2, 'blocks', 'Anatomi Sintaks / Struktur Konsep')}
      ${a.intro ? `<p>${fmtInline(a.intro)}</p>` : ''}<div class="dl-prose">${a.blocks.map(blockHtml).join('')}</div></section>` : '';

    const ex = m.examples || [];
    const examples = ex.length ? `<section class="sec" id="sec-examples">${secHead(3, 'list-checks', 'Contoh Bertahap dengan Pembahasan')}
      <div class="ex-tabs" role="tablist" aria-label="Contoh soal">${ex.map((e, i) => `<button type="button" role="tab" class="ex-tab ${i === 0 ? 'on' : ''}" id="dl-tab-ex-${i}" data-action="exTab" data-i="${i}" aria-selected="${i === 0}" aria-controls="dl-pane-ex-${i}" tabindex="${i === 0 ? 0 : -1}">${esc(e.title)}</button>`).join('')}</div>
      ${ex.map((e, i) => `<div class="ex-pane ${i === 0 ? '' : 'hidden'}" role="tabpanel" id="dl-pane-ex-${i}" aria-labelledby="dl-tab-ex-${i}">
        <div class="dl-example"><p>${fmtInline(e.problem)}</p>${(e.steps || []).length ? `<ol>${e.steps.map(st => `<li>${fmtInline(st)}</li>`).join('')}</ol>` : ''}
        ${e.answer ? `<div class="dl-answer">Jawaban: ${fmtInline(e.answer)}</div>` : ''}</div>
        <button type="button" class="btn" data-action="openTopicLab"><i data-lucide="flask-conical" class="w-3.5 h-3.5"></i>Coba di ${esc(labTitle)}</button></div>`).join('')}</section>` : '';

    const pits = m.pitfalls || [];
    const pitfalls = pits.length ? `<section class="sec" id="sec-pitfalls">${secHead(4, 'triangle-alert', 'Studi Kasus &amp; Jebakan Umum')}
      ${pits.map(p => `<div class="pit"><h3>${fmtInline(p.title)}</h3><div class="pit-grid">
        <div class="pit-side wrong"><div class="pit-label"><i data-lucide="circle-x" class="w-4 h-4"></i>Salah</div><div class="pit-note"><p>${fmtInline(p.wrong)}</p></div></div>
        <div class="pit-side right"><div class="pit-label"><i data-lucide="circle-check" class="w-4 h-4"></i>Benar</div><div class="pit-note"><p>${fmtInline(p.right)}</p></div></div></div>
        ${p.why ? `<div class="pit-why"><b>Mengapa?</b> ${fmtInline(p.why)}</div>` : ''}</div>`).join('')}</section>` : '';

    const ch = m.challenge;
    const challenge = ch ? `<section class="sec" id="sec-challenge">${secHead(5, 'flag', 'Mini Challenge')}
      <div class="md-body"><p>${fmtInline(ch.prompt)}</p></div>
      ${ch.hint ? `<p class="ch-hint"><i data-lucide="lightbulb" class="w-3.5 h-3.5"></i>${fmtInline(ch.hint)}</p>` : ''}
      <button type="button" class="btn ch-reveal" data-action="revealChallenge" aria-expanded="false"><i data-lucide="eye" class="w-3.5 h-3.5"></i><span>Lihat Kunci &amp; Pembahasan</span></button>
      <div class="ch-solution hidden" data-solution><ol>${(ch.steps || []).map(st => `<li>${fmtInline(st)}</li>`).join('')}</ol><div class="dl-answer">Jawaban: ${fmtInline(ch.answer || '')}</div></div></section>` : '';

    const quiz = (m.quiz || []).length ? `<section class="sec dl-quiz" id="sec-quiz">
      <div class="dl-quiz-head"><h3>Cek Pemahaman Cepat</h3><span id="dl-quiz-feedback" class="dl-quiz-feedback" role="status"></span></div>
      <p id="dl-quiz-q" class="dl-quiz-q"></p><div id="dl-quiz-options" class="dl-quiz-options"></div>
      <div class="dl-quiz-foot"><span id="dl-quiz-count" class="dl-muted dl-small"></span><button type="button" id="dl-quiz-next" class="dl-link-btn" data-action="nextQuiz" hidden>Soal berikutnya<i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button></div>
      <p id="dl-quiz-explain" class="dl-quiz-explain" hidden></p></section>` : '';

    const tip = m.labTip ? `<p class="dl-labtip"><strong>Coba di lab:</strong> ${fmtInline(m.labTip)}</p>` : '';
    return concept + anatomy + examples + pitfalls + challenge + tip + quiz;
  }

  function topicHtml(m, no) {
    const doneBtn = tracksMastery()
      ? `<button type="button" id="dl-mastered-btn" class="btn" data-action="toggleMastered" aria-pressed="false"><i data-lucide="circle-check" class="w-3.5 h-3.5"></i><span>Tandai Paham</span></button>` : '';
    return `<header class="mod-head"><span class="mod-no">${pad(no)}</span><div><p class="mod-kicker">${esc(m.category)} · ${esc(m.level || '')}</p><h1 class="m-title">${esc(m.title)}</h1></div></header>
      <div class="dl-actions">
        <button type="button" class="btn btn-solid" data-action="openTopicLab"><i data-lucide="flask-conical" class="w-3.5 h-3.5"></i>Buka Lab Terkait</button>
        ${doneBtn}
        <button type="button" class="btn" data-action="askAi"><i data-lucide="bot" class="w-3.5 h-3.5"></i>Tanya AI</button>
      </div>
      ${sectionsHtml(m, labMeta(m.lab).title)}`;
  }

  function renderMasteredButton() {
    const btn = q$('dl-mastered-btn');
    if (!btn || !mod) return;
    const done = mastered.has(mod.slug);
    btn.classList.toggle('is-done', done);
    btn.setAttribute('aria-pressed', String(done));
    btn.innerHTML = `<i data-lucide="${done ? 'circle-check-big' : 'circle-check'}" class="w-3.5 h-3.5"></i><span>${done ? 'Sudah Paham' : 'Tandai Paham'}</span>`;
  }

  function renderQuiz() {
    const quizzes = (mod && mod.quiz) || [];
    quizAnswered = false;
    if (!q$('dl-quiz-q')) return;
    const fb = q$('dl-quiz-feedback');
    fb.textContent = ''; fb.className = 'dl-quiz-feedback';
    q$('dl-quiz-explain').hidden = true;
    q$('dl-quiz-next').hidden = true;
    if (!quizzes.length) return;
    const quiz = quizzes[quizIdx % quizzes.length];
    setHtml('dl-quiz-q', fmtInline(quiz.q));
    setText('dl-quiz-count', `Soal ${(quizIdx % quizzes.length) + 1} dari ${quizzes.length}`);
    setHtml('dl-quiz-options', quiz.options.map((opt, i) => `<button type="button" class="dl-quiz-opt" data-action="answerQuiz" data-opt-idx="${i}">${fmtInline(opt)}</button>`).join(''));
  }

  function answerQuiz(optIdx) {
    if (quizAnswered) return;
    const quizzes = (mod && mod.quiz) || [];
    const quiz = quizzes[quizIdx % quizzes.length];
    if (!quiz) return;
    quizAnswered = true;
    const correct = optIdx === quiz.answer;
    document.querySelectorAll('#dl-quiz-options .dl-quiz-opt').forEach((btn, i) => {
      btn.disabled = true;
      if (i === quiz.answer) btn.classList.add('correct');
      else if (i === optIdx) btn.classList.add('wrong');
    });
    const fb = q$('dl-quiz-feedback');
    fb.className = 'dl-quiz-feedback ' + (correct ? 'ok' : 'bad');
    fb.textContent = correct ? 'Benar, tepat sekali!' : 'Belum tepat, baca penjelasannya.';
    const ex = q$('dl-quiz-explain');
    ex.textContent = quiz.explain || '';
    ex.hidden = !quiz.explain;
    q$('dl-quiz-next').hidden = quizzes.length < 2;
  }

  function selectExampleTab(i, focus) {
    const content = shell.content;
    content.querySelectorAll('.ex-tab').forEach((t, idx) => { const on = idx === i; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    content.querySelectorAll('.ex-pane').forEach((p, idx) => p.classList.toggle('hidden', idx !== i));
  }

  function toggleMastered() {
    if (!mod || !tracksMastery()) return;
    if (mastered.has(mod.slug)) mastered.delete(mod.slug); else mastered.add(mod.slug);
    saveMastered();
    renderMasteredButton();
    refreshIcons();
  }

  function renderLabTabs() {
    const box = q$('dl-lab-tabs');
    if (!box || !indexData) return;
    box.innerHTML = indexData.labs.map((l, i) =>
      `<button type="button" class="dl-labtab" role="tab" id="dl-tab-${escape(l.id)}" data-action="switchLab" data-lab="${escape(l.id)}" aria-selected="false">` +
      `<i data-lucide="${escape(l.icon)}" class="w-3.5 h-3.5"></i><span>${i + 1}. ${escape(l.title)}</span></button>`).join('');
  }

  function switchLab(labId) {
    activeLab = labId;
    document.querySelectorAll('#course-discrete .dl-lab').forEach(sec => { sec.hidden = sec.dataset.labPanel !== labId; });
    document.querySelectorAll('#dl-lab-tabs .dl-labtab').forEach(btn => {
      const on = btn.dataset.lab === labId;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }

  function openTopicLab() {
    const t = topic();
    if (!t) return;
    applyPreset(t.preset || { lab: t.lab });
    const bar = document.querySelector('#course-discrete .dl-labbar');
    if (bar && bar.scrollIntoView) {
      const calm = typeof reduceMotion === 'function' && reduceMotion();
      bar.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function applyPreset(p) {
    if (!p || !p.lab) return;
    switch (p.lab) {
      case 'logic':
        if (p.vars) setVarCount(p.vars, true);
        if (p.e1 !== undefined) q$('dl-logic-e1').value = p.e1;
        if (p.e2 !== undefined) q$('dl-logic-e2').value = p.e2;
        renderTruthTable();
        break;
      case 'validity': if (p.key) applyValidityPreset(p.key); break;
      case 'quantifier':
        if (p.domain) q$('dl-quant-domain').value = p.domain;
        if (p.pattern) q$('dl-quant-pattern').value = p.pattern;
        renderQuantifierLab();
        break;
      case 'relation':
        if (p.relation) presetRelation(p.relation);
        if (p.function) presetFunction(p.function);
        if (p.section === 'sets') { presetSets(); const panel = q$('dl-sets-panel'); if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: 'center' }); }
        break;
      case 'combinatorics':
        if (p.n) { q$('dl-comb-n').value = String(p.n); }
        if (p.r) { q$('dl-comb-r').value = String(p.r); }
        if (p.n || p.r) updateCombinatorics();
        if (p.recurrence) { q$('dl-rec-select').value = p.recurrence; resetRecurrence(); }
        break;
      default: break;
    }
    switchLab(p.lab);
  }

  const hrefOf = slug => '/course/discrete/' + slug;

  /** Muat (lazy) dan tampilkan satu topik. */
  async function openTopic(wanted) {
    const mine = ++openToken;
    shell.clearSkeleton();
    shell.content.innerHTML = CourseReader.skeletonHtml();
    const modules = indexData.modules;
    let meta = modules.find(m => m.slug === wanted);
    if (!meta) { const remembered = (CourseReader.lastOpened() || {}); meta = modules.find(m => m.slug === remembered.slug && remembered.course === 'discrete') || modules[0]; }
    const path = hrefOf(meta.slug);
    if (location.pathname !== path) history.replaceState(history.state, '', path);
    let loaded;
    try { loaded = await CourseManager.getModule(entry, meta.file); }
    catch (error) {
      if (mine === openToken) shell.content.innerHTML = stateHtml(error.status === 404 ? 'Topik belum tersedia: file JSON-nya tidak ditemukan di storage/data/course/.' : `Topik gagal dimuat (${error.message}).`);
      return;
    }
    if (mine !== openToken) return;
    mod = loaded;
    const { prev, next, index } = shell.neighbours(meta.slug);
    shell.content.innerHTML = topicHtml(mod, index + 1);
    shell.flashSkeleton();
    shell.setCrumbs([{ label: 'Semua Kursus', href: '/course' }, { label: 'Matematika Diskrit' }, { label: mod.title }]);
    shell.setPager(prev, next, 'Topik');
    shell.setActive(meta.slug);
    quizIdx = 0;
    renderQuiz();
    renderMasteredButton();
    switchLab(mod.lab);
    CourseReader.rememberLast({ course: 'discrete', slug: meta.slug, title: mod.title });
    document.title = `${mod.title} · Matematika Diskrit — COY`;
    refreshIcons();
    window.scrollTo(0, 0);
    CourseReader.refreshContext();
  }

  // ======================================================================
  // 4. LAB 1 — LOGIC COMPILER & TRUTH TABLE (2–5 variabel)
  // ======================================================================
  function setVarCount(count, silent) {
    varCount = Math.min(5, Math.max(2, count));
    practiceGuesses = {};
    practiceChecked = false;
    inspectedRow = 0;
    document.querySelectorAll('[data-var-btn]').forEach(btn => btn.classList.toggle('on', Number(btn.dataset.varBtn) === varCount));
    const sel = q$('dl-certainty-target');
    if (sel) {
      const prev = sel.value;
      const active = VARS.slice(0, varCount);
      sel.innerHTML = `<option value="__EXPR__">Ekspresi utama</option>` + active.map(v => `<option value="${v}">Variabel ${v}</option>`).join('');
      if (prev === '__EXPR__' || active.includes(prev)) sel.value = prev;
    }
    if (!silent) renderTruthTable();
  }

  function insertLogicToken(tok) {
    const inp = q$('dl-logic-e1');
    const start = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, start) + tok + inp.value.slice(end);
    const caret = start + tok.length;
    inp.focus();
    try { inp.setSelectionRange(caret, caret); } catch { /* abaikan */ }
    renderTruthTable();
  }

  const LOGIC_PRESETS = {
    auth: { vars: 3, e1: '(p && (q || r)) -> p', e2: '' },
    modusPonens: { vars: 2, e1: '((p -> q) && p) -> q', e2: '' },
    deMorgan: { vars: 2, e1: '!(p && q)', e2: '!p || !q' },
    contrapositive: { vars: 2, e1: 'p -> q', e2: '!q -> !p' },
    '5varRule': { vars: 5, e1: '((p -> q) && (r || s)) -> t', e2: '' },
    contradiction: { vars: 2, e1: 'p && !p', e2: '' }
  };

  function applyLogicPreset(key) {
    const p = LOGIC_PRESETS[key];
    if (!p) return;
    setVarCount(p.vars, true);
    q$('dl-logic-e1').value = p.e1;
    q$('dl-logic-e2').value = p.e2;
    renderTruthTable();
  }

  function setRowFilter(mode) {
    rowFilter = mode;
    document.querySelectorAll('[data-filter-btn]').forEach(btn => btn.classList.toggle('on', btn.dataset.filterBtn === mode));
    renderTruthTable();
  }

  function togglePractice() {
    practiceMode = !practiceMode;
    practiceGuesses = {};
    practiceChecked = false;
    const btn = q$('dl-practice-btn');
    btn.setAttribute('aria-pressed', String(practiceMode));
    btn.classList.toggle('btn-solid', practiceMode);
    btn.innerHTML = `<i data-lucide="pencil" class="w-3.5 h-3.5"></i>Mode Latihan: ${practiceMode ? 'ON' : 'OFF'}`;
    q$('dl-practice-check').hidden = !practiceMode;
    setText('dl-practice-score', '');
    renderTruthTable();
    refreshIcons();
  }

  function togglePracticeGuess(rowIdx) {
    practiceChecked = false;
    const cur = practiceGuesses[rowIdx];
    practiceGuesses[rowIdx] = cur === undefined ? true : !cur;
    renderTruthTable();
  }

  function checkPractice() {
    practiceChecked = true;
    renderTruthTable();
  }

  const pillClass = kind => `dl-pill dl-pill-${kind}`;

  function renderTruthTable() {
    const e1 = q$('dl-logic-e1').value.trim();
    const e2 = q$('dl-logic-e2').value.trim();
    const errBox = q$('dl-logic-error');
    const vars = VARS.slice(0, varCount);

    let ast1 = null;
    let ast2 = null;
    try {
      if (!e1) throw new Error('Masukkan ekspresi logika terlebih dahulu.');
      ast1 = parseExpr(e1);
      if (e2) ast2 = parseExpr(e2);
      const used = new Set([...collectVars(ast1), ...(ast2 ? collectVars(ast2) : [])]);
      const outside = [...used].filter(v => !vars.includes(v));
      if (outside.length) {
        throw new Error(`Ekspresi memakai variabel ${outside.join(', ')} yang di luar ${varCount} variabel terpilih (${vars.join(', ')}). Naikkan jumlah variabel atau ubah ekspresi.`);
      }
      errBox.hidden = true;
    } catch (err) {
      errBox.textContent = `Syntax error: ${err.message}`;
      errBox.hidden = false;
      logicSummary = { e1, e2, error: err.message };
      return;
    }

    const total = 1 << varCount;
    truthData = [];
    let trueCount = 0;
    let eqMatches = 0;
    for (let i = 0; i < total; i++) {
      const env = makeEnv(vars, i);
      const steps = [];
      const res1 = evalAST(ast1, env, steps);
      const res2 = ast2 ? evalAST(ast2, env) : null;
      if (res1) trueCount++;
      if (ast2 && res1 === res2) eqMatches++;
      truthData.push({ index: i, env, res1, res2, steps });
    }

    const cls = q$('dl-logic-class');
    let classification;
    if (trueCount === total) { classification = 'TAUTOLOGI (selalu True)'; cls.className = pillClass('ok'); }
    else if (trueCount === 0) { classification = 'KONTRADIKSI (selalu False)'; cls.className = pillClass('bad'); }
    else { classification = `KONTINGENSI (${trueCount}/${total} True)`; cls.className = pillClass('info'); }
    cls.textContent = classification;

    const eq = q$('dl-logic-eq');
    let eqText = '';
    if (ast2) {
      if (eqMatches === total) { eqText = 'EKUIVALEN (E₁ ≡ E₂)'; eq.className = 'dl-mono dl-small dl-strong dl-ok-text'; }
      else { eqText = `TIDAK EKUIVALEN (${eqMatches}/${total} baris cocok)`; eq.className = 'dl-mono dl-small dl-strong dl-bad-text'; }
    }
    eq.textContent = eqText;
    logicSummary = { e1, e2, vars: varCount, classification, equivalence: eqText, trueCount, total };

    q$('dl-tt-head').innerHTML = `<tr><th>#</th>${vars.map(v => `<th class="var">${v}</th>`).join('')}` +
      `<th class="e1">E₁: ${escape(e1)}</th>${ast2 ? `<th class="e2">E₂: ${escape(e2)}</th>` : ''}</tr>`;

    const filtered = truthData.filter(r => (rowFilter === 'true' ? r.res1 : rowFilter === 'false' ? !r.res1 : true));
    q$('dl-tt-body').innerHTML = filtered.map(r => {
      let cell;
      if (practiceMode) {
        const g = practiceGuesses[r.index];
        let cls2 = 'dl-guess';
        if (g !== undefined) cls2 += g ? ' t' : ' f';
        if (practiceChecked) cls2 += g === r.res1 ? ' right' : ' wrong';
        cell = `<button type="button" class="${cls2}" data-action="togglePracticeGuess" data-row-idx="${r.index}" aria-label="Tebakan baris ${r.index + 1}">${g === undefined ? '?' : tf(g)}</button>`;
      } else {
        cell = `<span class="dl-tv ${r.res1 ? 't' : 'f'}">${tf(r.res1)}</span>`;
      }
      return `<tr class="clickable ${r.index === inspectedRow ? 'is-selected' : ''}" data-action="inspectRow" data-row-idx="${r.index}">` +
        `<td class="idx">${r.index + 1}</td>` +
        vars.map(v => `<td><span class="dl-tv dim">${tf(r.env[v])}</span></td>`).join('') +
        `<td>${cell}</td>` +
        (ast2 ? `<td><span class="dl-tv ${r.res2 ? 't' : 'f'}">${tf(r.res2)}</span></td>` : '') + '</tr>';
    }).join('');

    if (practiceChecked) {
      const correct = truthData.filter(r => practiceGuesses[r.index] === r.res1).length;
      setText('dl-practice-score', `Skor: ${correct}/${total}`);
    } else {
      setText('dl-practice-score', '');
    }

    renderInspector();
    updateCertaintySolver();
  }

  function inspectRow(rowIdx) {
    inspectedRow = truthData[rowIdx] ? rowIdx : 0;
    renderTruthTable();
  }

  function renderInspector() {
    const row = truthData[inspectedRow] || truthData[0];
    if (!row) return;
    inspectedRow = row.index;
    const vars = VARS.slice(0, varCount);
    setText('dl-row-label', `Baris #${row.index + 1} (${vars.map(v => `${v}=${tf(row.env[v])}`).join(', ')})`);
    setHtml('dl-row-steps', row.steps.length
      ? row.steps.map((s, i) => `<div>${i + 1}. ${escape(s)}</div>`).join('')
      : `<div>Nilai langsung: <strong>${row.res1 ? 'TRUE' : 'FALSE'}</strong></div>`);
  }

  function updateCertaintySolver() {
    const sel = q$('dl-certainty-target');
    if (!sel || !truthData.length) return;
    const target = sel.value;
    const total = truthData.length;
    const vals = truthData.map(r => (target === '__EXPR__' ? r.res1 : Boolean(r.env[target])));
    const t = vals.filter(Boolean).length;
    const f = total - t;
    let label; let cls; let note;
    if (t === total) { label = 'PASTI BENAR (Always True)'; cls = 'dl-ok-text'; note = `Target bernilai TRUE di seluruh ${total} baris (0 contoh penyangkal).`; }
    else if (f === total) { label = 'PASTI SALAH (Always False)'; cls = 'dl-bad-text'; note = `Target bernilai FALSE di seluruh ${total} baris; tidak pernah menjadi True.`; }
    else { label = 'TIDAK TENTU (bergantung kombinasi)'; cls = 'dl-warn-text'; note = `Hasil terbelah: ${t} baris TRUE dan ${f} baris FALSE, sehingga nilainya bergantung pada kombinasi variabel.`; }
    setHtml('dl-certainty-body',
      `<div class="dl-cert-status"><span>Status kepastian: <span class="${cls}">${label}</span></span>` +
      `<span class="dl-cert-count">TRUE: <strong>${t}</strong> | FALSE: <strong>${f}</strong> (total ${total})</span></div>` +
      `<p class="dl-cert-note">${note}</p>`);
    if (logicSummary) logicSummary.certainty = `${target === '__EXPR__' ? 'ekspresi utama' : 'variabel ' + target}: ${label}`;
  }

  // ======================================================================
  // 5. LAB 2 — PREMISE & ARGUMENT VALIDITY (1–6 premis)
  // ======================================================================
  const VALIDITY_PRESETS = {
    hypothetical: { count: 2, premises: ['p -> q', 'q -> r'], conclusion: 'p -> r' },
    modusPonens: { count: 2, premises: ['p -> q', 'p'], conclusion: 'q' },
    modusTollens: { count: 2, premises: ['p -> q', '!q'], conclusion: '!p' },
    disjunctive: { count: 2, premises: ['p || q', '!p'], conclusion: 'q' },
    denyingAntecedent: { count: 2, premises: ['p -> q', '!p'], conclusion: '!q' },
    affirmingConsequent: { count: 2, premises: ['p -> q', 'q'], conclusion: 'p' },
    chain5: { count: 5, premises: ['p -> q', 'q -> r', 'r -> s', 's -> t', 'p'], conclusion: 't' }
  };

  const premiseCount = () => parseInt(q$('dl-premise-count').value, 10) || 1;

  function renderPremiseInputs() {
    const count = premiseCount();
    let html = '';
    for (let i = 0; i < count; i++) {
      html += `<div class="dl-premise-row"><label for="dl-premise-${i}">Premis ${i + 1}</label>` +
        `<input id="dl-premise-${i}" class="dl-input dl-mono" type="text" data-bind="premise" data-premise-idx="${i}" value="${escape(premiseValues[i] || '')}" autocomplete="off" spellcheck="false" placeholder="Contoh: p -> q"></div>`;
    }
    setHtml('dl-premise-list', html);
  }

  function applyValidityPreset(key) {
    const p = VALIDITY_PRESETS[key];
    if (!p) return;
    q$('dl-premise-count').value = String(p.count);
    premiseValues = [...p.premises, '', '', '', '', '', ''].slice(0, 6);
    q$('dl-conclusion').value = p.conclusion;
    renderPremiseInputs();
    evaluateValidityLab();
  }

  function evaluateValidityLab() {
    const count = premiseCount();
    const active = premiseValues.slice(0, count).map(s => s.trim()).filter(Boolean);
    const conclusion = q$('dl-conclusion').value.trim();
    const errBox = q$('dl-validity-error');

    if (!active.length || !conclusion) {
      errBox.textContent = 'Masukkan minimal 1 premis aktif dan 1 kesimpulan.';
      errBox.hidden = false;
      validitySummary = { error: 'input belum lengkap' };
      return;
    }
    let premAst; let concAst;
    try {
      premAst = active.map(expr => ({ expr, ast: parseExpr(expr) }));
      concAst = parseExpr(conclusion);
      errBox.hidden = true;
    } catch (e) {
      errBox.textContent = `Error parsing: ${e.message}`;
      errBox.hidden = false;
      validitySummary = { error: e.message };
      return;
    }

    const used = new Set(collectVars(concAst));
    premAst.forEach(p => collectVars(p.ast, used));
    const activeVars = VARS.filter(v => used.has(v));
    if (!activeVars.length) activeVars.push('p');
    const total = 1 << activeVars.length;
    const rows = [];
    const critical = [];
    const counters = [];
    for (let i = 0; i < total; i++) {
      const env = makeEnv(activeVars, i);
      const pVals = premAst.map(p => evalAST(p.ast, env));
      const allTrue = pVals.every(Boolean);
      const cVal = evalAST(concAst, env);
      const row = { index: i, env, pVals, allTrue, cVal };
      rows.push(row);
      if (allTrue) { critical.push(row); if (!cVal) counters.push(row); }
    }

    const valid = counters.length === 0;
    const critT = critical.filter(r => r.cVal).length;
    const critF = critical.length - critT;
    let certainty;
    if (!critical.length) certainty = 'Pasti benar secara vakum (premis tidak pernah TRUE bersamaan)';
    else if (critF === 0) certainty = `Pasti benar (${critT}/${critical.length} baris premis-benar menghasilkan kesimpulan TRUE)`;
    else if (critT === 0) certainty = `Pasti salah (${critF}/${critical.length} baris premis-benar menghasilkan kesimpulan FALSE)`;
    else certainty = `Tidak tentu (${critT} baris TRUE dan ${critF} baris FALSE saat semua premis TRUE)`;

    const verdict = q$('dl-validity-verdict');
    verdict.className = `dl-verdict ${valid ? 'ok' : 'bad'}`;
    verdict.innerHTML = `<div class="dl-verdict-top"><span class="dl-verdict-title"><i data-lucide="${valid ? 'circle-check' : 'circle-x'}" class="w-5 h-5"></i>${valid ? 'ARGUMEN VALID' : 'ARGUMEN TIDAK VALID'}</span>` +
      `<span class="dl-cert-count">Baris premis-benar: <strong>${critical.length}</strong> / ${total}</span></div>` +
      `<div class="dl-verdict-line"><strong>Kepastian kesimpulan:</strong> ${escape(certainty)}</div>`;

    setHtml('dl-validity-ce', valid
      ? `<span class="dl-ok-text">Tidak ada counterexample.</span> Setiap kombinasi yang membuat semua premis TRUE juga membuat kesimpulan TRUE.`
      : `<span class="dl-bad-text">Counterexample ditemukan (${counters.length} baris: semua premis TRUE, kesimpulan FALSE):</span>` +
        `<div class="dl-ce-list">${counters.map(c => `<span class="dl-ce-chip">Baris #${c.index + 1} (${activeVars.map(v => `${v}=${tf(c.env[v])}`).join(', ')})</span>`).join('')}</div>`);

    q$('dl-validity-head').innerHTML = `<tr><th>#</th>${activeVars.map(v => `<th class="var">${v}</th>`).join('')}` +
      premAst.map((p, i) => `<th class="e1">P${i + 1}: ${escape(p.expr)}</th>`).join('') + `<th class="e2">⊢ ${escape(conclusion)}</th></tr>`;
    q$('dl-validity-body').innerHTML = rows.map(r => {
      const cls2 = r.allTrue && !r.cVal ? 'is-counter' : r.allTrue ? 'is-crit' : '';
      return `<tr class="${cls2}"><td class="idx">${r.index + 1}</td>` +
        activeVars.map(v => `<td><span class="dl-tv dim">${tf(r.env[v])}</span></td>`).join('') +
        r.pVals.map(pv => `<td><span class="dl-tv ${pv ? 't' : 'dim'}">${tf(pv)}</span></td>`).join('') +
        `<td><span class="dl-tv ${r.cVal ? 't' : 'f'}">${tf(r.cVal)}</span></td></tr>`;
    }).join('');

    validitySummary = { premises: active, conclusion, valid, criticalRows: critical.length, total, certainty, counterexamples: counters.length };
    refreshIcons();
  }

  // ======================================================================
  // 6. LAB 3 — QUANTIFIER EVALUATOR (∀, ∃, ∀x∃y, ∃x∀y)
  // ======================================================================
  const QUANT_PATTERNS = [
    { id: 'forall_gt2', kind: 'A', o: 'x', body: 'x > 2', pred: x => x > 2, show: x => `${x} > 2` },
    { id: 'exists_gt2', kind: 'E', o: 'x', body: 'x > 2', pred: x => x > 2, show: x => `${x} > 2` },
    { id: 'forall_sq4', kind: 'A', o: 'x', body: 'x² ≥ 4', pred: x => x * x >= 4, show: x => `${x}² = ${x * x} ≥ 4` },
    { id: 'exists_even', kind: 'E', o: 'x', body: 'x genap', pred: x => ((x % 2) + 2) % 2 === 0, show: x => `${x} mod 2 = 0` },
    { id: 'forall_exists_sum5', kind: 'AE', o: 'x', i: 'y', body: 'x + y = 5', pred: (x, y) => x + y === 5 },
    { id: 'forall_exists_neg', kind: 'AE', o: 'x', i: 'y', body: 'x + y = 0', pred: (x, y) => x + y === 0 },
    { id: 'forall_exists_gt', kind: 'AE', o: 'x', i: 'y', body: 'y > x', pred: (x, y) => y > x },
    { id: 'exists_forall_le', kind: 'EA', o: 'y', i: 'x', body: 'x ≤ y', pred: (y, x) => x <= y },
    { id: 'exists_forall_prod0', kind: 'EA', o: 'x', i: 'y', body: 'x · y = 0', pred: (x, y) => x * y === 0 }
  ];

  function patternLabel(p) {
    if (p.kind === 'A') return `∀${p.o} ∈ D : (${p.body})`;
    if (p.kind === 'E') return `∃${p.o} ∈ D : (${p.body})`;
    if (p.kind === 'AE') return `∀${p.o} ∈ D, ∃${p.i} ∈ D : (${p.body})`;
    return `∃${p.o} ∈ D, ∀${p.i} ∈ D : (${p.body})`;
  }

  function patternNegation(p) {
    const flip = { A: `∃${p.o} ∈ D : ¬(${p.body})`, E: `∀${p.o} ∈ D : ¬(${p.body})` };
    if (flip[p.kind]) return flip[p.kind];
    if (p.kind === 'AE') return `∃${p.o} ∈ D, ∀${p.i} ∈ D : ¬(${p.body})`;
    return `∀${p.o} ∈ D, ∃${p.i} ∈ D : ¬(${p.body})`;
  }

  /** Evaluasi murni (tanpa DOM) agar mudah diuji. */
  function evalQuantifier(pattern, domain) {
    const witnesses = [];
    const counters = [];
    const cards = [];
    let overall = false;
    if (pattern.kind === 'A' || pattern.kind === 'E') {
      domain.forEach(x => {
        const ok = pattern.pred(x);
        (ok ? witnesses : counters).push(`${pattern.o}=${x}`);
        cards.push({ title: `${pattern.o} = ${x}`, detail: `${pattern.show(x)} → ${ok ? 'benar' : 'salah'}`, ok });
      });
      overall = pattern.kind === 'A' ? counters.length === 0 : witnesses.length > 0;
    } else if (pattern.kind === 'AE') {
      domain.forEach(x => {
        const matched = domain.filter(y => pattern.pred(x, y));
        const ok = matched.length > 0;
        if (ok) witnesses.push(`${pattern.o}=${x} (${pattern.i}=${matched.join(',')})`); else counters.push(`${pattern.o}=${x}`);
        cards.push({ title: `Untuk ${pattern.o} = ${x}`, detail: ok ? `∃${pattern.i}: ${pattern.i} ∈ {${matched.join(', ')}} memenuhi ${pattern.body}` : `Tidak ada ${pattern.i} ∈ D yang memenuhi ${pattern.body}`, ok });
      });
      overall = counters.length === 0;
    } else {
      domain.forEach(x => {
        const bad = domain.find(y => !pattern.pred(x, y));
        const ok = bad === undefined;
        (ok ? witnesses : counters).push(`${pattern.o}=${x}`);
        cards.push({ title: `Kandidat ${pattern.o} = ${x}`, detail: ok ? `∀${pattern.i} ∈ D: ${pattern.body} terpenuhi` : `Gagal untuk ${pattern.i} = ${bad}`, ok });
      });
      overall = witnesses.length > 0;
    }
    return { overall, witnesses, counters, cards };
  }

  function renderQuantifierLab() {
    const domain = q$('dl-quant-domain').value.split(',').map(Number);
    const p = QUANT_PATTERNS.find(x => x.id === q$('dl-quant-pattern').value) || QUANT_PATTERNS[0];
    const res = evalQuantifier(p, domain);
    const verdict = q$('dl-quant-summary');
    verdict.className = `dl-verdict ${res.overall ? 'ok' : 'bad'}`;
    const universal = p.kind === 'A' || p.kind === 'AE';
    verdict.innerHTML = `<div class="dl-mono dl-strong">${escape(patternLabel(p))}</div>` +
      `<div class="dl-verdict-title">Nilai kebenaran: ${res.overall ? 'TRUE (BENAR)' : 'FALSE (SALAH)'}</div>` +
      `<div class="dl-verdict-line"><strong>Witness (memenuhi):</strong> ${res.witnesses.length ? escape(res.witnesses.join('; ')) : 'tidak ada'}</div>` +
      `<div class="dl-verdict-line"><strong>Counterexample (gagal):</strong> ${res.counters.length ? escape(res.counters.join('; ')) : 'tidak ada'}</div>` +
      `<div class="dl-verdict-line"><strong>Negasi:</strong> <span class="dl-mono">${escape(patternNegation(p))}</span> bernilai <strong>${res.overall ? 'FALSE' : 'TRUE'}</strong> ` +
      `(${universal ? 'untuk ∀ cukup satu counterexample membuat pernyataan salah' : 'untuk ∃ cukup satu witness membuat pernyataan benar'}).</div>`;
    setHtml('dl-quant-breakdown', res.cards.map(c =>
      `<div class="dl-qcard ${c.ok ? 'ok' : ''}"><div class="dl-qcard-top"><span>${escape(c.title)}</span><span class="v ${c.ok ? '' : 'no'}">${c.ok ? 'TRUE' : 'FALSE'}</span></div><div class="dl-qcard-note">${escape(c.detail)}</div></div>`).join(''));
    quantSummary = { domain: `{${domain.join(', ')}}`, formula: patternLabel(p), truth: res.overall, witnesses: res.witnesses, counters: res.counters };
  }

  function initQuantifierOptions() {
    const sel = q$('dl-quant-pattern');
    if (!sel || sel.options.length) return;
    sel.innerHTML = QUANT_PATTERNS.map(p => `<option value="${p.id}">${escape(patternLabel(p))}</option>`).join('');
  }

  // ======================================================================
  // 7. LAB 4 — MATRIKS RELASI, FUNGSI & HIMPUNAN
  // ======================================================================
  const REL_PRESETS = {
    equivalence: [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1]],
    poset: [[1, 1, 1, 1], [0, 1, 1, 1], [0, 0, 1, 1], [0, 0, 0, 1]],
    clear: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
  };

  function presetRelation(type) {
    relMatrix = (REL_PRESETS[type] || REL_PRESETS.clear).map(row => [...row]);
    renderRelationLab();
  }

  function toggleRelationCell(r, c) {
    relMatrix[r][c] = relMatrix[r][c] ? 0 : 1;
    renderRelationLab();
  }

  /** Diagnosis sifat relasi (murni). */
  function relationProps(m) {
    const n = m.length;
    let ref = null; let sym = null; let anti = null; let trans = null;
    for (let i = 0; i < n; i++) {
      if (!m[i][i] && !ref) ref = `(${i + 1},${i + 1}) tidak ada`;
      for (let j = 0; j < n; j++) {
        if (m[i][j] && !m[j][i] && !sym) sym = `(${i + 1},${j + 1}) ada, tetapi (${j + 1},${i + 1}) tidak`;
        if (i !== j && m[i][j] && m[j][i] && !anti) anti = `(${i + 1},${j + 1}) dan (${j + 1},${i + 1}) keduanya ada`;
        if (m[i][j]) {
          for (let k = 0; k < n; k++) {
            if (m[j][k] && !m[i][k] && !trans) trans = `(${i + 1},${j + 1}) dan (${j + 1},${k + 1}) ada, tetapi (${i + 1},${k + 1}) tidak`;
          }
        }
      }
    }
    return [
      { key: 'refleksif', name: 'Refleksif', ok: !ref, note: ref || 'Semua (a,a) ada: diagonal utama bernilai 1' },
      { key: 'simetris', name: 'Simetris', ok: !sym, note: sym || 'Setiap panah punya panah balik' },
      { key: 'antisimetris', name: 'Antisimetris', ok: !anti, note: anti || 'Tidak ada dua anggota berbeda saling terhubung' },
      { key: 'transitif', name: 'Transitif', ok: !trans, note: trans || 'Setiap jalur 2-langkah punya pintasan' }
    ];
  }

  function relationClasses(m) {
    const n = m.length; const seen = new Set(); const classes = [];
    for (let i = 0; i < n; i++) {
      if (seen.has(i)) continue;
      const cls = [];
      for (let j = 0; j < n; j++) if (m[i][j]) { cls.push(j + 1); seen.add(j); }
      classes.push(cls);
    }
    return classes;
  }

  function renderRelationLab() {
    const labels = ['1', '2', '3', '4'];
    let grid = '<span></span>' + labels.map(l => `<span class="hd">${l}</span>`).join('');
    for (let r = 0; r < 4; r++) {
      grid += `<span class="hd">${labels[r]}</span>`;
      for (let c = 0; c < 4; c++) {
        const v = relMatrix[r][c];
        grid += `<button type="button" class="dl-cell ${v ? 'on' : ''}" data-action="toggleRelationCell" data-r="${r}" data-c="${c}" aria-label="(${r + 1},${c + 1}) = ${v}" aria-pressed="${v ? 'true' : 'false'}">${v}</button>`;
      }
    }
    setHtml('dl-rel-grid', grid);

    const pts = [{ x: 60, y: 50 }, { x: 180, y: 50 }, { x: 60, y: 160 }, { x: 180, y: 160 }];
    let svg = '<defs><marker id="dlArrowRel" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path class="dl-arrow" d="M0,0 L0,6 L7,3 z"/></marker></defs>';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (!relMatrix[r][c]) continue;
        const a = pts[r]; const b = pts[c];
        if (r === c) {
          const dx = a.x < 120 ? -1 : 1; const dy = a.y < 105 ? -1 : 1;
          svg += `<circle class="dl-loop" cx="${a.x + dx * 19}" cy="${a.y + dy * 19}" r="11"/>`;
        } else {
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
          const nx = -uy * 5; const ny = ux * 5;
          svg += `<line class="dl-edge" x1="${a.x + ux * 16 + nx}" y1="${a.y + uy * 16 + ny}" x2="${b.x - ux * 18 + nx}" y2="${b.y - uy * 18 + ny}" marker-end="url(#dlArrowRel)"/>`;
        }
      }
    }
    pts.forEach((p, i) => {
      svg += `<circle class="dl-node" cx="${p.x}" cy="${p.y}" r="15"/><text class="dl-node-label" x="${p.x}" y="${p.y + 4}">${labels[i]}</text>`;
    });
    setHtml('dl-rel-svg', svg);

    const props = relationProps(relMatrix);
    const get = k => props.find(p => p.key === k).ok;
    let kind = 'Bukan relasi ekuivalensi maupun urutan parsial.';
    let classNote = '';
    if (get('refleksif') && get('simetris') && get('transitif')) {
      kind = 'RELASI EKUIVALENSI (refleksif + simetris + transitif)';
      classNote = `Kelas ekuivalensi: ${relationClasses(relMatrix).map(c => fmtSet(c)).join(', ')}`;
    } else if (get('refleksif') && get('antisimetris') && get('transitif')) {
      kind = 'URUTAN PARSIAL / POSET (refleksif + antisimetris + transitif)';
    }
    setHtml('dl-rel-props', props.map(pr =>
      `<div class="dl-propcard ${pr.ok ? 'ok' : 'bad'}"><div class="dl-propcard-top"><span>${pr.name}</span><span class="v">${pr.ok ? 'YA' : 'TIDAK'}</span></div><div class="dl-propcard-note">${escape(pr.note)}</div></div>`).join('') +
      `<div class="dl-propcard ${kind.startsWith('Bukan') ? '' : 'ok'} dl-span-all"><div class="dl-propcard-top"><span>${escape(kind)}</span></div>${classNote ? `<div class="dl-propcard-note">${escape(classNote)}</div>` : ''}</div>`);
    relSummary = { matrix: relMatrix.map(r => r.join(' ')).join(' | '), props: props.map(p => `${p.name}=${p.ok ? 'ya' : 'tidak'}`).join(', '), kind };
  }

  const FN_DOMAIN = ['a', 'b', 'c', 'd'];
  const FN_CODOMAIN = ['1', '2', '3', '4'];

  function presetFunction(type) {
    funcMap = type === 'nonInjective' ? [0, 0, 2, 3] : type === 'nonSurjective' ? [0, 1, 2, 2] : [0, 1, 2, 3];
    renderFunctionLab();
  }

  function functionProps(map, codSize) {
    const unique = new Set(map);
    const counts = Array.from({ length: codSize }, (_, i) => map.filter(t => t === i).length);
    return {
      injective: unique.size === map.length,
      surjective: unique.size === codSize,
      shared: counts.map((c, i) => (c > 1 ? i : -1)).filter(i => i >= 0),
      unused: counts.map((c, i) => (c === 0 ? i : -1)).filter(i => i >= 0)
    };
  }

  function renderFunctionLab() {
    setHtml('dl-fn-controls', FN_DOMAIN.map((d, idx) =>
      `<div class="dl-fn-row"><span>f(${d}) =</span><select class="dl-select dl-mono" data-bind="fnMap" data-fn-domain="${idx}" aria-label="Nilai f(${d})">` +
      FN_CODOMAIN.map((c, ci) => `<option value="${ci}" ${funcMap[idx] === ci ? 'selected' : ''}>${c}</option>`).join('') + '</select></div>').join(''));

    const ys = [45, 90, 135, 180];
    let svg = '<defs><marker id="dlArrowFn" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path class="dl-arrow-pink" d="M0,0 L0,6 L7,3 z"/></marker></defs>' +
      '<rect class="dl-oval" x="20" y="15" width="60" height="190" rx="28"/><rect class="dl-oval dl-oval-b" x="180" y="15" width="60" height="190" rx="28"/>' +
      '<text class="dl-svg-hint" x="50" y="213" text-anchor="middle">A</text><text class="dl-svg-hint" x="210" y="213" text-anchor="middle">B</text>';
    funcMap.forEach((t, s) => { svg += `<line class="dl-fn-edge" x1="63" y1="${ys[s]}" x2="196" y2="${ys[t]}" marker-end="url(#dlArrowFn)"/>`; });
    FN_DOMAIN.forEach((d, i) => { svg += `<circle class="dl-node" cx="50" cy="${ys[i]}" r="12"/><text class="dl-node-label" x="50" y="${ys[i] + 4}">${d}</text>`; });
    FN_CODOMAIN.forEach((c, i) => { svg += `<circle class="dl-node dl-node-b" cx="210" cy="${ys[i]}" r="12"/><text class="dl-node-label" x="210" y="${ys[i] + 4}">${c}</text>`; });
    setHtml('dl-fn-svg', svg);

    const fp = functionProps(funcMap, FN_CODOMAIN.length);
    const bij = fp.injective && fp.surjective;
    const cards = [
      { title: 'Injektif (1-1)', ok: fp.injective, desc: fp.injective ? 'Setiap output dituju paling banyak satu input.' : `Output ${fp.shared.map(i => FN_CODOMAIN[i]).join(', ')} dituju ≥ 2 input.` },
      { title: 'Surjektif (onto)', ok: fp.surjective, desc: fp.surjective ? 'Semua elemen kodomain terpakai.' : `Kodomain ${fp.unused.map(i => FN_CODOMAIN[i]).join(', ')} menganggur.` },
      { title: 'Bijektif', ok: bij, desc: bij ? 'Injektif + surjektif, sehingga punya invers f⁻¹.' : 'Belum injektif dan surjektif sekaligus.' }
    ];
    setHtml('dl-fn-props', cards.map(c =>
      `<div class="dl-propcard ${c.ok ? 'ok' : ''}"><div class="dl-propcard-top"><span>${c.title}</span><span class="v">${c.ok ? 'YA' : 'TIDAK'}</span></div><div class="dl-propcard-note">${escape(c.desc)}</div></div>`).join(''));
    fnSummary = { mapping: funcMap.map((t, i) => `f(${FN_DOMAIN[i]})=${FN_CODOMAIN[t]}`).join(', '), injective: fp.injective, surjective: fp.surjective, bijective: bij };
  }

  // ---- Operasi himpunan ----
  const SET_UNIVERSE = [1, 2, 3, 4, 5, 6, 7, 8];
  const sorted = set => [...set].sort((a, b) => a - b);

  function presetSets() {
    setA = new Set([1, 2, 3, 4]);
    setB = new Set([3, 4, 5]);
    renderSets();
  }

  function toggleSet(which, n) {
    const target = which === 'A' ? setA : setB;
    if (target.has(n)) target.delete(n); else target.add(n);
    renderSets();
  }

  function renderSets() {
    const chips = (set, which) => SET_UNIVERSE.map(n =>
      `<button type="button" class="dl-chip ${set.has(n) ? 'on' : ''}" data-action="toggleSet" data-set="${which}" data-n="${n}" aria-pressed="${set.has(n)}" aria-label="${n} di himpunan ${which}">${n}</button>`).join('');
    setHtml('dl-set-a', chips(setA, 'A'));
    setHtml('dl-set-b', chips(setB, 'B'));
    const A = sorted(setA); const B = sorted(setB);
    const union = SET_UNIVERSE.filter(n => setA.has(n) || setB.has(n));
    const inter = SET_UNIVERSE.filter(n => setA.has(n) && setB.has(n));
    const aMinusB = A.filter(n => !setB.has(n));
    const bMinusA = B.filter(n => !setA.has(n));
    const sym = SET_UNIVERSE.filter(n => setA.has(n) !== setB.has(n));
    const compA = SET_UNIVERSE.filter(n => !setA.has(n));
    const compB = SET_UNIVERSE.filter(n => !setB.has(n));
    const subA = A.every(n => setB.has(n));
    const subB = B.every(n => setA.has(n));
    const rel = subA && subB ? 'A = B' : subA ? 'A ⊆ B' : subB ? 'B ⊆ A' : 'tidak saling subset';
    const disjoint = inter.length === 0;
    const cards = [
      ['A ∪ B', fmtSet(union), `|A ∪ B| = ${union.length} = ${A.length} + ${B.length} − ${inter.length}`],
      ['A ∩ B', fmtSet(inter), disjoint ? 'A dan B saling lepas (disjoint)' : `|A ∩ B| = ${inter.length}`],
      ['A − B', fmtSet(aMinusB), `|A − B| = ${aMinusB.length}`],
      ['B − A', fmtSet(bMinusA), `|B − A| = ${bMinusA.length}`],
      ['A ⊕ B', fmtSet(sym), 'beda simetris: tepat satu himpunan'],
      ['Aᶜ', fmtSet(compA), 'komplemen terhadap U = {1..8}'],
      ['Bᶜ', fmtSet(compB), 'komplemen terhadap U = {1..8}'],
      ['|A × B|', String(A.length * B.length), `${A.length} · ${B.length} pasangan terurut`],
      ['Hubungan', rel, `|P(A)| = ${2 ** A.length}, |P(B)| = ${2 ** B.length}`]
    ];
    setHtml('dl-set-result', cards.map(([t, v, n]) =>
      `<div class="dl-propcard ok"><div class="dl-propcard-top"><span>${escape(t)}</span><span class="v dl-mono">${escape(v)}</span></div><div class="dl-propcard-note">${escape(n)}</div></div>`).join(''));
  }

  // ======================================================================
  // 8. LAB 5 — PERMUTASI vs KOMBINASI, REKURENS & INDUKSI
  // ======================================================================
  const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));

  function updateCombinatorics() {
    const n = parseInt(q$('dl-comb-n').value, 10);
    const rSlider = q$('dl-comb-r');
    rSlider.max = String(n);
    if (parseInt(rSlider.value, 10) > n) rSlider.value = String(n);
    const r = parseInt(rSlider.value, 10);
    setText('dl-comb-n-val', n);
    setText('dl-comb-r-val', r);

    const items = ['A', 'B', 'C', 'D', 'E'].slice(0, n);
    const perms = []; const combs = [];
    (function genPerm(curr, used) {
      if (curr.length === r) { perms.push(curr.join('')); return; }
      items.forEach((it, i) => {
        if (used[i]) return;
        used[i] = true; curr.push(it); genPerm(curr, used); curr.pop(); used[i] = false;
      });
    })([], []);
    (function genComb(start, curr) {
      if (curr.length === r) { combs.push(`{${curr.join(',')}}`); return; }
      for (let i = start; i < items.length; i++) { curr.push(items[i]); genComb(i + 1, curr); curr.pop(); }
    })(0, []);

    setText('dl-perm-count', perms.length);
    setText('dl-comb-count', combs.length);
    setText('dl-comb-formula', `P(${n},${r}) = ${n}!/${n - r}! = ${perms.length};  C(${n},${r}) = P(${n},${r})/${r}! = ${perms.length}/${factorial(r)} = ${combs.length}`);
    setHtml('dl-perm-list', perms.map(p => `<span class="p">${p}</span>`).join(''));
    setHtml('dl-comb-list', combs.map(c => `<span class="c">${c}</span>`).join(''));
    combSummary = { n, r, permutations: perms.length, combinations: combs.length };
  }

  /** Daftar langkah penuh per mode rekurens/induksi (murni). */
  function buildRecurrenceItems(mode) {
    const items = [];
    if (mode === 'fib') {
      const fib = [0, 1];
      for (let i = 2; i <= 10; i++) fib[i] = fib[i - 1] + fib[i - 2];
      for (let i = 0; i <= 10; i++) {
        items.push({ title: `Suku a_${i} = ${fib[i]}`, detail: i < 2 ? 'Kondisi awal (base case).' : `a_${i - 1} + a_${i - 2} = ${fib[i - 1]} + ${fib[i - 2]} = ${fib[i]}` });
      }
    } else if (mode === 'hanoi') {
      let h = 1;
      items.push({ title: 'n = 1 cakram → H_1 = 1 langkah', detail: 'Base case: pindahkan 1 cakram langsung ke tiang tujuan.' });
      for (let n = 2; n <= 10; n++) {
        const prev = h; h = 2 * prev + 1;
        items.push({ title: `n = ${n} cakram → H_${n} = ${h} langkah`, detail: `2·H_${n - 1} + 1 = 2(${prev}) + 1 = ${h}  (bentuk tertutup 2^${n} − 1 = ${2 ** n - 1})` });
      }
    } else {
      const odd = mode === 'inductionOdd';
      const lhsText = odd ? '1 + 3 + ... + (2n − 1)' : '1 + 2 + ... + n';
      const rhsText = odd ? 'n²' : 'n(n + 1)/2';
      items.push({ kind: 'proof', title: '1. Basis induksi (n = 1)', detail: odd ? 'Ruas kiri = 1. Ruas kanan = 1² = 1. Benar untuk n = 1.' : 'Ruas kiri = 1. Ruas kanan = 1(1 + 1)/2 = 1. Benar untuk n = 1.' });
      items.push({ kind: 'proof', title: '2. Hipotesis induksi (n = k)', detail: `Asumsikan ${lhsText.replace(/n/g, 'k')} = ${rhsText.replace(/n/g, 'k')} benar untuk suatu bilangan bulat k ≥ 1.` });
      items.push({ kind: 'proof', title: '3. Langkah induktif (n = k + 1)', detail: odd
        ? 'Tambahkan (2k + 1) ke kedua ruas: k² + (2k + 1) = (k + 1)². Jadi P(k + 1) benar.'
        : 'Tambahkan (k + 1) ke kedua ruas: k(k + 1)/2 + (k + 1) = (k + 1)(k + 2)/2. Jadi P(k + 1) benar.' });
      for (let n = 1; n <= 6; n++) {
        const lhs = odd ? n * n : (n * (n + 1)) / 2; // jumlah sebenarnya sama dengan rumus; dihitung eksplisit di bawah
        let sum = 0;
        for (let k = 1; k <= n; k++) sum += odd ? 2 * k - 1 : k;
        const rhs = odd ? n * n : (n * (n + 1)) / 2;
        items.push({ kind: 'check', title: `Uji numerik n = ${n}`, detail: `Ruas kiri = ${sum}; ruas kanan = ${rhs}; ${sum === rhs && lhs === rhs ? 'sama (cocok).' : 'tidak sama!'}` });
      }
    }
    return items;
  }

  const recInitial = mode => (mode === 'fib' ? 2 : 1);

  function resetRecurrence() {
    recShown = recInitial(q$('dl-rec-select').value);
    renderRecurrence();
  }

  function stepRecurrence() {
    const total = buildRecurrenceItems(q$('dl-rec-select').value).length;
    if (recShown < total) recShown++;
    renderRecurrence();
  }

  function renderRecurrence() {
    const mode = q$('dl-rec-select').value;
    const all = buildRecurrenceItems(mode);
    recShown = Math.min(Math.max(recShown, 1), all.length);
    const html = all.slice(0, recShown).map(it =>
      `<div class="dl-step-card ${it.kind || ''}"><div class="dl-step-title">${escape(it.title)}</div><div class="dl-step-detail">${escape(it.detail)}</div></div>`).join('');
    setHtml('dl-rec-steps', html + (recShown >= all.length ? '<p class="dl-step-detail dl-step-done">Semua langkah sudah ditampilkan.</p>' : ''));
  }

  // ======================================================================
  // 9. LAB 6 — INTERACTIVE GRAPH PLAYGROUND (BFS / DFS)
  // ======================================================================
  function resetGraph() {
    graphNodes = [{ id: 'A', x: 110, y: 90 }, { id: 'B', x: 270, y: 65 }, { id: 'C', x: 270, y: 215 }, { id: 'D', x: 450, y: 140 }];
    graphEdges = [{ from: 0, to: 1 }, { from: 0, to: 2 }, { from: 1, to: 3 }, { from: 2, to: 3 }];
    graphSelected = null;
    visitedOrder = [];
    traceLines = [];
    graphBanner = 'Urutan penelusuran: klik BFS atau DFS (mulai dari simpul A, atau simpul yang sedang dipilih).';
    renderGraph();
  }

  function toggleGraphDirected() {
    graphDirected = !graphDirected;
    visitedOrder = []; traceLines = [];
    graphBanner = graphDirected ? 'Mode berarah: sisi A → B hanya bisa dilalui satu arah.' : 'Mode tak berarah: sisi dapat dilalui dua arah.';
    const btn = q$('dl-graph-mode');
    btn.setAttribute('aria-pressed', String(graphDirected));
    btn.querySelector('span').textContent = graphDirected ? 'Mode: Berarah' : 'Mode: Tak Berarah';
    renderGraph();
  }

  function graphClick(event) {
    const svg = q$('dl-graph-svg');
    let x; let y;
    try {
      const pt = svg.createSVGPoint();
      pt.x = event.clientX; pt.y = event.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      x = p.x; y = p.y;
    } catch {
      const rect = svg.getBoundingClientRect();
      x = ((event.clientX - rect.left) / rect.width) * 600;
      y = ((event.clientY - rect.top) / rect.height) * 340;
    }
    const hit = graphNodes.findIndex(n => Math.hypot(n.x - x, n.y - y) < 22);
    visitedOrder = []; traceLines = [];
    if (hit !== -1) {
      if (graphSelected === null) graphSelected = hit;
      else if (graphSelected === hit) graphSelected = null;
      else {
        const same = ed => (graphDirected
          ? ed.from === graphSelected && ed.to === hit
          : (ed.from === graphSelected && ed.to === hit) || (ed.from === hit && ed.to === graphSelected));
        const at = graphEdges.findIndex(same);
        if (at !== -1) graphEdges.splice(at, 1); else graphEdges.push({ from: graphSelected, to: hit });
        graphSelected = null;
      }
      renderGraph();
      return;
    }
    if (graphNodes.length >= 8) { graphBanner = 'Maksimum 8 simpul. Tekan Reset untuk mengulang.'; renderGraph(); return; }
    graphNodes.push({ id: String.fromCharCode(65 + graphNodes.length), x: Math.round(Math.min(580, Math.max(20, x))), y: Math.round(Math.min(320, Math.max(20, y))) });
    graphSelected = null;
    renderGraph();
  }

  function adjacency(nodeCount, edges, directed) {
    const adj = Array.from({ length: nodeCount }, () => []);
    edges.forEach(ed => {
      adj[ed.from].push(ed.to);
      if (!directed) adj[ed.to].push(ed.from);
    });
    adj.forEach(list => list.sort((a, b) => a - b));
    return adj;
  }

  /** BFS/DFS murni: mengembalikan urutan kunjungan + jejak langkah. */
  function traverse(algo, adj, start, labelOf) {
    const visited = new Set([start]);
    const order = []; const trace = [];
    if (algo === 'BFS') {
      const queue = [start];
      while (queue.length) {
        const u = queue.shift();
        order.push(u);
        const added = [];
        adj[u].forEach(v => { if (!visited.has(v)) { visited.add(v); queue.push(v); added.push(v); } });
        trace.push(`Kunjungi ${labelOf(u)}; tambah ke antrian: [${added.map(labelOf).join(', ')}]; antrian: [${queue.map(labelOf).join(', ')}]`);
      }
    } else {
      (function dfs(u, path) {
        order.push(u);
        trace.push(`Kunjungi ${labelOf(u)}; tumpukan (jalur): [${path.map(labelOf).join(' → ')}]`);
        adj[u].forEach(v => { if (!visited.has(v)) { visited.add(v); dfs(v, [...path, v]); } });
      })(start, [start]);
    }
    return { order, trace };
  }

  function runTraversal(algo) {
    if (!graphNodes.length) return;
    const start = graphSelected !== null ? graphSelected : 0;
    const adj = adjacency(graphNodes.length, graphEdges, graphDirected);
    const res = traverse(algo, adj, start, i => graphNodes[i].id);
    visitedOrder = res.order;
    traceLines = res.trace;
    const names = res.order.map(i => graphNodes[i].id);
    const unreached = graphNodes.length - names.length;
    graphBanner = `Urutan ${algo} dari ${graphNodes[start].id}: ${names.join(' → ')}` + (unreached ? ` (${unreached} simpul tidak terjangkau dari ${graphNodes[start].id})` : '');
    renderGraph();
  }

  function renderGraph() {
    const n = graphNodes.length;
    let svg = '<defs><marker id="dlArrowGraph" markerWidth="9" markerHeight="9" refX="8" refY="3.5" orient="auto"><path class="dl-arrow-graph" d="M0,0 L0,7 L8,3.5 z"/></marker></defs>';
    graphEdges.forEach(ed => {
      const a = graphNodes[ed.from]; const b = graphNodes[ed.to];
      if (!a || !b) return;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
      const off = graphDirected ? 4 : 0;
      const nx = -uy * off; const ny = ux * off;
      const x2 = graphDirected ? b.x - ux * 20 : b.x;
      const y2 = graphDirected ? b.y - uy * 20 : b.y;
      svg += `<line class="dl-edge dl-edge-graph" x1="${a.x + nx}" y1="${a.y + ny}" x2="${x2 + nx}" y2="${y2 + ny}" ${graphDirected ? 'marker-end="url(#dlArrowGraph)"' : ''}/>`;
    });
    graphNodes.forEach((nd, idx) => {
      const cls = idx === graphSelected ? 'sel' : visitedOrder.includes(idx) ? 'seen' : '';
      svg += `<circle class="dl-node ${cls}" cx="${nd.x}" cy="${nd.y}" r="18"/><text class="dl-node-label" x="${nd.x}" y="${nd.y + 4}">${nd.id}</text>`;
      const order = visitedOrder.indexOf(idx);
      if (order !== -1) svg += `<circle class="dl-visit-badge" cx="${nd.x + 15}" cy="${nd.y - 15}" r="8"/><text class="dl-visit-no" x="${nd.x + 15}" y="${nd.y - 12}">${order + 1}</text>`;
    });
    setHtml('dl-graph-svg', svg);
    setText('dl-graph-banner', graphBanner);
    setHtml('dl-graph-trace', traceLines.map((l, i) => `<div>${i + 1}. ${escape(l)}</div>`).join(''));

    const mat = Array.from({ length: n }, () => Array(n).fill(0));
    graphEdges.forEach(ed => { mat[ed.from][ed.to] = 1; if (!graphDirected) mat[ed.to][ed.from] = 1; });
    let table = '<table class="dl-adj-table"><thead><tr><th></th>' + graphNodes.map(x => `<th>${x.id}</th>`).join('') + '</tr></thead><tbody>';
    for (let r = 0; r < n; r++) {
      table += `<tr><th>${graphNodes[r].id}</th>` + mat[r].map(v => `<td class="${v ? 'one' : 'zero'}">${v}</td>`).join('') + '</tr>';
    }
    setHtml('dl-graph-matrix', table + '</tbody></table>');

    const outDeg = mat.map(row => row.reduce((a, b) => a + b, 0));
    const inDeg = graphNodes.map((_, c) => mat.reduce((a, row) => a + row[c], 0));
    setHtml('dl-graph-list', graphNodes.map((nd, r) => {
      const nb = []; for (let c = 0; c < n; c++) if (mat[r][c]) nb.push(graphNodes[c].id);
      const deg = graphDirected ? `keluar=${outDeg[r]}, masuk=${inDeg[r]}` : `deg=${outDeg[r]}`;
      return `<div><strong>${nd.id}</strong> (${deg}): [${nb.join(', ')}]</div>`;
    }).join(''));
    const e = graphEdges.length;
    setText('dl-graph-facts', graphDirected
      ? `|V| = ${n}, |E| = ${e}. Σ derajat keluar = ${outDeg.reduce((a, b) => a + b, 0)} = Σ derajat masuk = ${inDeg.reduce((a, b) => a + b, 0)} = |E|.`
      : `|V| = ${n}, |E| = ${e}. Σ derajat = ${outDeg.reduce((a, b) => a + b, 0)} = 2|E| = ${2 * e} (lemma jabat tangan).`);
  }

  // ======================================================================
  // 10. KONTEKS AI TUTOR (dipakai tombol "Tanya AI")
  // ======================================================================
  function describeLab() {
    const meta = labMeta(activeLab);
    let state = '';
    if (activeLab === 'logic' && logicSummary) {
      state = logicSummary.error
        ? `E1 = "${logicSummary.e1}"${logicSummary.e2 ? `, E2 = "${logicSummary.e2}"` : ''}; sedang error: ${logicSummary.error}`
        : `${logicSummary.vars} variabel (${logicSummary.total} baris). E1 = "${logicSummary.e1}"${logicSummary.e2 ? `; E2 = "${logicSummary.e2}" → ${logicSummary.equivalence}` : ''}. Klasifikasi: ${logicSummary.classification}. Uji kepastian ${logicSummary.certainty || '-'}.`;
    } else if (activeLab === 'validity' && validitySummary) {
      state = validitySummary.error
        ? `Input belum valid: ${validitySummary.error}`
        : `Premis: ${validitySummary.premises.map((p, i) => `P${i + 1}: ${p}`).join('; ')}. Kesimpulan: ${validitySummary.conclusion}. Hasil: ${validitySummary.valid ? 'VALID' : 'TIDAK VALID'} (${validitySummary.criticalRows}/${validitySummary.total} baris premis-benar, ${validitySummary.counterexamples} counterexample). ${validitySummary.certainty}.`;
    } else if (activeLab === 'quantifier' && quantSummary) {
      state = `Domain D = ${quantSummary.domain}. Pernyataan: ${quantSummary.formula} bernilai ${quantSummary.truth ? 'TRUE' : 'FALSE'}. Witness: ${quantSummary.witnesses.join('; ') || '-'}. Counterexample: ${quantSummary.counters.join('; ') || '-'}.`;
    } else if (activeLab === 'relation' && relSummary && fnSummary) {
      state = `Matriks relasi 4x4 (baris dipisah |): ${relSummary.matrix}. Sifat: ${relSummary.props}. Jenis: ${relSummary.kind}. Fungsi f: ${fnSummary.mapping} → injektif=${fnSummary.injective ? 'ya' : 'tidak'}, surjektif=${fnSummary.surjective ? 'ya' : 'tidak'}, bijektif=${fnSummary.bijective ? 'ya' : 'tidak'}. Himpunan A=${fmtSet(sorted(setA))}, B=${fmtSet(sorted(setB))}.`;
    } else if (activeLab === 'combinatorics' && combSummary) {
      const mode = q$('dl-rec-select') ? q$('dl-rec-select').value : '';
      state = `n=${combSummary.n}, r=${combSummary.r}: P(n,r)=${combSummary.permutations}, C(n,r)=${combSummary.combinations}. Stepper rekurens/induksi: ${mode}, ${recShown} langkah ditampilkan.`;
    } else if (activeLab === 'graph') {
      const edges = graphEdges.map(e => `${graphNodes[e.from].id}${graphDirected ? '→' : '–'}${graphNodes[e.to].id}`).join(', ') || '(tanpa sisi)';
      state = `Graf ${graphDirected ? 'berarah' : 'tak berarah'}: simpul ${graphNodes.map(n => n.id).join(', ')}; sisi ${edges}. ${visitedOrder.length ? 'Penelusuran terakhir: ' + visitedOrder.map(i => graphNodes[i].id).join(' → ') : 'Belum ada penelusuran.'}`;
    }
    return { labTitle: meta.full || meta.title, labState: state };
  }

  function buildAiPayload() {
    const t = topic();
    if (!t) return null;
    const lab = describeLab();
    return {
      source: 'diskrit',
      course: COURSE_NAME,
      topic: t.title,
      summary: (t.concept || {}).summary,
      intuition: (t.concept || {}).analogy,
      labTitle: lab.labTitle,
      labState: lab.labState
    };
  }

  function askAi() {
    const payload = buildAiPayload();
    if (!payload || typeof window.openAiTutorWithContext !== 'function') return;
    window.openAiTutorWithContext({
      ...payload,
      refresh: buildAiPayload,
      question: `Jelaskan konsep "${payload.topic}" dengan sederhana, lalu jelaskan hasil yang sedang tampil di lab saya.`
    });
  }

  // ======================================================================
  // 11. EVENT DELEGATION (CSP-safe) & INISIALISASI
  // ======================================================================
  function onClick(event) {
    const root = q$('course-discrete');
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const d = target.dataset;
    switch (d.action) {
      case 'openTopicLab': openTopicLab(); break;
      case 'toggleMastered': toggleMastered(); break;
      case 'askAi': askAi(); break;
      case 'exTab': selectExampleTab(Number(d.i)); break;
      case 'revealChallenge': {
        const box = shell.content.querySelector('[data-solution]');
        const show = box.classList.contains('hidden');
        box.classList.toggle('hidden', !show);
        target.setAttribute('aria-expanded', String(show));
        target.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" class="w-3.5 h-3.5"></i><span>${show ? 'Sembunyikan Kunci' : 'Lihat Kunci &amp; Pembahasan'}</span>`;
        break;
      }
      case 'answerQuiz': answerQuiz(Number(d.optIdx)); break;
      case 'nextQuiz': quizIdx++; renderQuiz(); break;
      case 'switchLab': switchLab(d.lab); break;
      case 'setVarCount': setVarCount(Number(d.count)); break;
      case 'insertLogicToken': insertLogicToken(d.token); break;
      case 'applyLogicPreset': applyLogicPreset(d.preset); break;
      case 'setRowFilter': setRowFilter(d.filter); break;
      case 'inspectRow': inspectRow(Number(d.rowIdx)); break;
      case 'togglePracticeGuess': event.stopPropagation(); togglePracticeGuess(Number(d.rowIdx)); break;
      case 'togglePractice': togglePractice(); break;
      case 'checkPractice': checkPractice(); break;
      case 'applyValidityPreset': applyValidityPreset(d.preset); break;
      case 'presetRelation': presetRelation(d.preset); break;
      case 'toggleRelationCell': toggleRelationCell(Number(d.r), Number(d.c)); break;
      case 'presetFunction': presetFunction(d.preset); break;
      case 'presetSets': presetSets(); break;
      case 'toggleSet': toggleSet(d.set, Number(d.n)); break;
      case 'stepRecurrence': stepRecurrence(); break;
      case 'resetRecurrence': resetRecurrence(); break;
      case 'toggleGraphDirected': toggleGraphDirected(); break;
      case 'runTraversal': runTraversal(d.algo); break;
      case 'resetGraph': resetGraph(); break;
      default: break;
    }
    refreshIcons();
  }

  function onInput(event) {
    const el = event.target;
    switch (el.dataset && el.dataset.bind) {
      case 'logic': renderTruthTable(); break;
      case 'certaintyTarget': updateCertaintySolver(); break;
      case 'premiseCount': renderPremiseInputs(); evaluateValidityLab(); break;
      case 'premise': premiseValues[Number(el.dataset.premiseIdx)] = el.value; evaluateValidityLab(); break;
      case 'conclusion': evaluateValidityLab(); break;
      case 'quantDomain': case 'quantPattern': renderQuantifierLab(); break;
      case 'fnMap': funcMap[Number(el.dataset.fnDomain)] = Number(el.value); renderFunctionLab(); break;
      case 'combN': case 'combR': updateCombinatorics(); break;
      case 'recurrence': resetRecurrence(); break;
      default: break;
    }
  }

  function onKeydown(event) {
    const tab = event.target.closest('.ex-tab');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = [...shell.content.querySelectorAll('.ex-tab')];
    let i = tabs.indexOf(tab);
    if (event.key === 'ArrowLeft') i = (i - 1 + tabs.length) % tabs.length;
    else if (event.key === 'ArrowRight') i = (i + 1) % tabs.length;
    else i = event.key === 'Home' ? 0 : tabs.length - 1;
    event.preventDefault();
    selectExampleTab(i, true);
  }

  /** State galat/kosong dengan tombol "Coba lagi" (ditangani CourseManager): tidak perlu refresh manual. */
  const stateHtml = message => `<div class="rd-error" role="alert"><p>${esc(message)}</p><button type="button" class="btn rd-retry" data-course-retry>Coba lagi</button></div>`;

  let initPromise = null;

  /** Siklus: loading -> (siap | kosong | galat). init dijaga satu promise agar listener tidak terpasang ganda. */
  function init() {
    if (initialized) return Promise.resolve(true);
    if (!initPromise) initPromise = setup().finally(() => { initPromise = null; });
    return initPromise;
  }

  async function setup() {
    const root = q$('course-discrete');
    if (!root) return false;
    const content = root.querySelector('.rd-content');
    const fail = html => { setHtml('dl-lab-tabs', ''); content.innerHTML = html; return false; };
    content.innerHTML = CourseReader.skeletonHtml();
    try {
      entry = await CourseManager.courseEntry('discrete');
      if (!entry) return fail(stateHtml('Silabus Matematika Diskrit belum tersedia di katalog kursus.'));
      indexData = await CourseManager.getIndex(entry);
    } catch (err) {
      return fail(stateHtml(err.status === 404 ? 'Silabus belum tersedia: file JSON-nya tidak ditemukan di storage/data/course/.' : `Silabus gagal dimuat (${err.message}).`));
    }
    if (!indexData || !Array.isArray(indexData.modules) || !indexData.modules.length) return fail(stateHtml('Belum ada topik pada silabus Matematika Diskrit.'));
    initialized = true;
    shell = CourseReader.createShell(root.querySelector('.rd'));
    shell.setItems(indexData.modules.map(m => ({ slug: m.slug, title: m.title, group: m.group || m.category || 'Topik', level: m.level })), hrefOf, slug => COY.navigate(hrefOf(slug)));
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onInput);
    root.addEventListener('keydown', onKeydown);
    q$('dl-graph-svg').addEventListener('click', graphClick);

    loadMastered();
    initQuantifierOptions();
    renderLabTabs();
    setVarCount(4, true);
    setRowFilter('all');
    renderPremiseInputs();
    applyValidityPreset('hypothetical');
    renderQuantifierLab();
    renderRelationLab();
    renderFunctionLab();
    renderSets();
    updateCombinatorics();
    resetRecurrence();
    resetGraph();
    renderTruthTable();
    refreshIcons();
    return true;
  }

  /** Dipanggil CourseManager saat meninggalkan Matematika Diskrit: batalkan pemuatan topik yang masih berjalan. */
  function leave() { openToken++; }

  /** Dipanggil CourseManager saat halaman Matematika Diskrit (atau topik tertentu) tampil. */
  async function show(slug) {
    const ok = await init();
    if (!ok) return;
    loadMastered();
    if (!mod || mod.slug !== slug || !slug) await openTopic(slug);
    else { shell.applyLayout(); }
  }

  return {
    show, leave, askAi, buildAiPayload,
    // Diekspos untuk pengujian & modul lain:
    logic: { tokenizeLogic, buildAST, parseExpr, evalAST, collectVars, makeEnv, formatNode },
    engine: { evalQuantifier, QUANT_PATTERNS, relationProps, functionProps, buildRecurrenceItems, traverse, adjacency }
  };
})();
