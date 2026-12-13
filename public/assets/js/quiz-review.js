'use strict';

/**
 * Quiz Review: hasil + evaluasi pasca-kuis.
 *  - Ringkasan skor, filter, matriks nomor soal, kartu bedah soal (jawaban kamu vs jawaban benar)
 *  - Pembahasan AI inline ON-DEMAND (per soal, tidak otomatis) dan di-cache bersama riwayat di localStorage
 *  - Bila API key AI belum diatur, tombol dan area pembahasan AI disembunyikan sepenuhnya
 */
const QuizReview = (() => {
  const HISTORY_KEY = 'coy_quiz_history';
  const MAX_HISTORY = 10;            // jumlah attempt review yang disimpan
  const MAX_EXPLANATION = 6000;      // batas karakter per pembahasan AI yang di-cache
  const HISTORY_BUDGET = 900000;     // batas total karakter riwayat di localStorage
  const root = () => document.getElementById('quiz-review');

  let current = null;
  let filter = 'all';
  let opened = false;
  const loading = new Set();
  const errors = {};

  const STATUS = {
    correct: { label: 'Benar', cls: 'ok' },
    wrong: { label: 'Salah', cls: 'bad' },
    blank: { label: 'Tidak dijawab', cls: 'blank' },
    manual: { label: 'Nilai manual', cls: 'manual' }
  };

  // ------------------------------------------------------------ riwayat (localStorage)
  function readHistory() {
    try {
      const list = JSON.parse(store.get(HISTORY_KEY) || '[]');
      return Array.isArray(list) ? list.filter(x => x && x.id && Array.isArray(x.items)) : [];
    } catch { return []; }
  }

  /** Cache review dibatasi jumlah, panjang pembahasan, dan total ukuran; yang tertua dibuang lebih dulu. */
  function writeHistory(list) {
    const slim = item => ({ ...item, items: (item.items || []).map(it => (it.explanation && it.explanation.length > MAX_EXPLANATION ? { ...it, explanation: it.explanation.slice(0, MAX_EXPLANATION) } : it)) });
    let data = list.slice(0, MAX_HISTORY).map(slim);
    let json = JSON.stringify(data);
    while (data.length > 1 && json.length > HISTORY_BUDGET) { data = data.slice(0, -1); json = JSON.stringify(data); }
    while (data.length) {
      try { localStorage.setItem(HISTORY_KEY, json); return; } catch { data = data.slice(0, -1); json = JSON.stringify(data); }
    }
  }

  function persistCurrent() {
    if (!current) return;
    const list = readHistory().filter(x => x.id !== current.id);
    list.unshift(current);
    writeHistory(list);
  }

  // ------------------------------------------------------------ util tampilan
  const fmtDate = ts => new Date(ts).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const scoreText = s => (s.graded ? `${s.points} / ${s.graded}` : '—');
  const visibleItems = () => current.items.filter(it => filter === 'all' || (filter === 'wrong' ? (it.status === 'wrong' || it.status === 'blank') : it.status === 'correct'));
  const aiReady = () => typeof AIService !== 'undefined' && AIService.isReady();

  function optionRow(item, option) {
    const isUser = item.userAnswer === option;
    const isKey = item.correctAnswer !== null && item.correctAnswer === option;
    const badges = [];
    if (isUser) badges.push(`<span class="qr-tag ${isKey ? 'ok' : 'bad'}">Jawaban Kamu</span>`);
    if (isKey) badges.push('<span class="qr-tag ok">Jawaban Benar</span>');
    const cls = isKey ? 'is-key' : (isUser ? 'is-wrong' : '');
    return `<li class="qr-opt ${cls}"><span class="qr-opt-text">${esc(option)}</span>${badges.join('')}</li>`;
  }

  function codeBody(item) {
    if (item.status === 'blank') return '<p class="qr-empty">Kamu tidak mengirim jawaban untuk soal ini (kode masih berupa kode awal).</p>';
    const code = item.userAnswer && item.userAnswer.trim() ? esc(item.userAnswer) : '';
    const rows = item.rows.length
      ? `<div class="qr-tests"><table><thead><tr><th>Tes</th><th>Expected</th><th>Got</th><th>Hasil</th></tr></thead><tbody>${item.rows.map(r =>
        `<tr class="${r.ok ? 'ok' : 'bad'}"><td>${esc(r.test)}</td><td><code>${esc(r.expected)}</code></td><td><code>${esc(r.got)}</code></td><td>${r.ok ? 'Lulus' : 'Gagal'}</td></tr>`).join('')}</tbody></table></div>`
      : '';
    return `<div class="qr-label"><span class="qr-tag ${item.status === 'correct' ? 'ok' : 'bad'}">Jawaban Kamu</span><span class="qr-lang">${esc(item.lang || '')}</span></div>` +
      (code ? `<pre class="qr-code">${code}</pre>` : '<p class="qr-empty">Tidak ada kode yang dikirim.</p>') + rows;
  }

  function aiBlock(item, idx) {
    if (!aiReady()) return '';
    if (item.explanation) {
      return `<div class="qr-ai"><div class="qr-ai-top"><div class="qr-ai-head"><i data-lucide="sparkles" class="w-3.5 h-3.5"></i>Pembahasan AI</div>` +
        `<button type="button" class="qr-ai-reply" data-qr="reply" data-idx="${idx}" title="Balas pembahasan ini di panel AI Tutor"><i data-lucide="corner-up-left" class="w-3.5 h-3.5"></i>Reply di AI Tutor</button></div>` +
        `<div class="qr-ai-body md-body" data-qr-ai="${idx}">${Markdown.render(item.explanation)}</div></div>`;
    }
    const busy = loading.has(idx);
    const err = errors[idx] ? `<p class="qr-ai-err" role="alert">${esc(errors[idx])}</p>` : '';
    return `<div class="qr-ai">${err}<button type="button" class="btn qr-ai-btn" data-qr="explain" data-idx="${idx}" ${busy ? 'disabled' : ''}>` +
      `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i>${busy ? 'Menyusun pembahasan…' : 'Lihat Pembahasan AI'}</button></div>`;
  }

  function card(item) {
    const idx = item.no - 1;
    const st = STATUS[item.status] || STATUS.manual;
    const body = item.type === 'mcq'
      ? `<ul class="qr-opts">${item.options.map(o => optionRow(item, o)).join('')}</ul>` +
        (item.userAnswer === null ? '<p class="qr-empty">Kamu tidak memilih jawaban untuk soal ini.</p>' : '') +
        (item.correctAnswer === null ? '<p class="qr-empty">Soal ini tidak punya kunci jawaban.</p>' : '')
      : codeBody(item);
    return `<article class="qr-card ${st.cls}" id="qr-q-${item.no}">
      <header class="qr-card-head"><span class="qr-no">Soal ${item.no}</span><span class="qr-status ${st.cls}">${st.label}${item.status === 'wrong' && item.score > 0 ? ' (sebagian)' : ''}</span></header>
      <div class="qr-prompt md-body">${Markdown.sanitize(item.prompt)}</div>
      ${item.snippet ? `<pre class="qr-code">${esc(item.snippet)}</pre>` : ''}
      ${body}
      ${aiBlock(item, idx)}
    </article>`;
  }

  function render() {
    const el = root();
    if (!el || !current) return;
    const s = current.summary;
    const history = readHistory();
    const counts = { all: current.items.length, wrong: s.wrong + s.blank, correct: s.correct };
    const list = visibleItems();
    el.innerHTML = `
      <div class="qr-head">
        <div>
          <p class="qr-eyebrow"><i data-lucide="clipboard-check" class="w-4 h-4"></i>Hasil &amp; Review Kuis</p>
          <h1 class="qr-title">${esc(current.title)}</h1>
          <p class="qr-sub">${esc(fmtDate(current.finishedAt))}${current.timeUp ? ' · waktu habis' : ''}</p>
        </div>
        <div class="qr-head-actions">
          ${history.length > 1 ? `<label class="qr-hist"><i data-lucide="history" class="w-3.5 h-3.5"></i><select data-qr="history" aria-label="Riwayat kuis">${history.map(h =>
            `<option value="${esc(h.id)}" ${h.id === current.id ? 'selected' : ''}>${esc(h.title)} · ${esc(fmtDate(h.finishedAt))} · ${esc(scoreText(h.summary))}</option>`).join('')}</select></label>` : ''}
          <button type="button" class="btn btn-solid" data-qr="home"><i data-lucide="house" class="w-3.5 h-3.5"></i>Kembali ke Beranda</button>
        </div>
      </div>

      <div class="qr-stats">
        <div class="qr-stat score"><span>Skor Akhir</span><strong>${esc(scoreText(s))}</strong><small>${s.percent === null ? 'belum ada soal bernilai otomatis' : s.percent + '%'}</small></div>
        <div class="qr-stat ok"><span>Benar</span><strong>${s.correct}</strong></div>
        <div class="qr-stat bad"><span>Salah</span><strong>${s.wrong}</strong></div>
        <div class="qr-stat blank"><span>Tidak Dijawab</span><strong>${s.blank}</strong></div>
      </div>
      ${s.manual ? `<p class="qr-note">${s.manual} soal essay/tanpa kunci menunggu penilaian manual.</p>` : ''}

      <div class="qr-toolbar">
        <div class="qr-tabs" role="tablist" aria-label="Filter review">
          ${[['all', 'Semua Soal'], ['wrong', 'Salah Saja'], ['correct', 'Benar']].map(([k, label]) =>
            `<button type="button" role="tab" class="qr-tab ${filter === k ? 'on' : ''}" aria-selected="${filter === k}" data-qr="filter" data-filter="${k}">${label}<span>${counts[k]}</span></button>`).join('')}
        </div>
        <div class="qr-matrix" aria-label="Matriks nomor soal">
          ${current.items.map(it => `<button type="button" class="qr-dot ${(STATUS[it.status] || STATUS.manual).cls}" data-qr="jump" data-no="${it.no}" title="Soal ${it.no}: ${(STATUS[it.status] || STATUS.manual).label}" aria-label="Soal ${it.no}: ${(STATUS[it.status] || STATUS.manual).label}">${it.no}</button>`).join('')}
        </div>
      </div>

      <div class="qr-list">${list.length ? list.map(card).join('') : '<p class="qr-empty-list">Tidak ada soal pada filter ini.</p>'}</div>`;
    if (typeof icons === 'function') icons();
  }

  // ------------------------------------------------------------ pembahasan AI
  async function explain(idx) {
    const item = current.items[idx];
    if (!item || loading.has(idx) || item.explanation || !aiReady()) return;
    loading.add(idx);
    delete errors[idx];
    render();
    try {
      item.explanation = (await AIService.explainQuestion(item)).trim();
      persistCurrent();
    } catch (error) {
      errors[idx] = 'Gagal membuat pembahasan: ' + (error.message || 'layanan AI tidak tersedia') + '. Coba lagi.';
    }
    loading.delete(idx);
    render();
    const target = document.getElementById('qr-q-' + item.no);
    if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ reply ke panel AI Tutor
  const replyContext = item => `Soal ${item.no}: ${String(item.promptText || stripHtml(item.prompt || '')).replace(/\s+/g, ' ').slice(0, 400)}`;

  /** Buka panel AI Tutor dengan Reply Preview Bar terisi kutipan pembahasan; diskusi lanjutan terjadi di panel, bukan di kartu soal. */
  function replyToTutor(idx, text) {
    const item = current && current.items[idx];
    if (!item || typeof AITutor === 'undefined') return;
    AITutor.replyTo({
      label: `Pembahasan AI · Soal ${item.no}`,
      text: text || item.explanation,
      source: 'review',
      ref: `Soal ${item.no}`,
      context: replyContext(item)
    });
  }

  // Popover seleksi teks pada area pembahasan: "Tanyakan ke {Provider}"
  let pop = null;
  let picked = null;
  let popTimer = null;

  function hidePop() { if (pop) pop.hidden = true; }

  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement('button');
    pop.type = 'button';
    pop.id = 'qr-sel-pop';
    pop.className = 'qr-sel-pop';
    pop.hidden = true;
    pop.innerHTML = '<i data-lucide="message-square-quote" class="w-3.5 h-3.5"></i><span></span>';
    pop.addEventListener('pointerdown', event => event.preventDefault());
    pop.addEventListener('click', () => {
      const chosen = picked;
      hidePop();
      if (!chosen) return;
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
      replyToTutor(chosen.idx, chosen.text);
    });
    document.body.appendChild(pop);
    return pop;
  }

  function updatePop() {
    if (!opened || !current || (pop && pop.matches(':active'))) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || typeof AITutor === 'undefined') { hidePop(); return; }
    const range = sel.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const body = el && el.closest('.qr-ai-body');
    const text = sel.toString().trim();
    if (!body || !text || el.closest('.md-code-head')) { hidePop(); return; }

    picked = { idx: Number(body.dataset.qrAi), text };
    const box = ensurePop();
    box.querySelector('span').textContent = 'Tanyakan ke ' + AITutor.providerName();
    if (typeof icons === 'function') icons();
    box.hidden = false;
    const rect = range.getBoundingClientRect();
    const width = box.offsetWidth;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
    const above = rect.top - box.offsetHeight - 8;
    box.style.left = left + 'px';
    box.style.top = (above >= 8 ? above : rect.bottom + 8) + 'px';
  }

  // Listener seleksi/scroll hanya terpasang selama review terbuka; dilepas (beserta timer-nya) saat review ditutup.
  const onSelection = () => {
    clearTimeout(popTimer);
    popTimer = setTimeout(updatePop, 160);
  };
  let popBound = false;
  function bindPop() {
    if (popBound) return;
    popBound = true;
    document.addEventListener('selectionchange', onSelection);
    window.addEventListener('scroll', hidePop, { passive: true });
  }
  function unbindPop() {
    clearTimeout(popTimer);
    popTimer = null;
    if (!popBound) return;
    popBound = false;
    document.removeEventListener('selectionchange', onSelection);
    window.removeEventListener('scroll', hidePop);
  }

  // Kunci/provider diubah di panel AI Tutor: tampilkan atau sembunyikan tombol pembahasan tanpa memuat ulang halaman.
  document.addEventListener('coy:ai-config', () => { if (opened && current) render(); });

  // ------------------------------------------------------------ API publik
  function showPanels(open) {
    const el = root();
    if (!el) return;
    el.classList.toggle('hidden', !open);
    if (open) {
      document.getElementById('quiz-main').classList.add('hidden');
      document.getElementById('quiz-empty').classList.add('hidden');
    }
  }

  function open(attempt, options = {}) {
    current = attempt;
    filter = 'all';
    opened = true;
    bindPop();
    Object.keys(errors).forEach(k => delete errors[k]);
    if (options.fresh) persistCurrent();
    showPanels(true);
    render();
    refreshTitle();
    // Di /quiz/review, ingat attempt yang sedang dibuka agar refresh memuat review yang sama.
    if (location.pathname === '/quiz/review') history.replaceState({ ...(history.state || {}), reviewId: attempt.id }, '', location.pathname);
    window.scrollTo(0, 0);
  }

  function refreshTitle() {
    if (opened && current) document.title = `Review — ${current.title} — COY`;
  }

  function close() {
    opened = false;
    current = null;
    unbindPop();
    hidePop();
    const el = root();
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
  }

  /** Dipanggil showView('kuis'): sinkronkan visibilitas panel + tombol riwayat di layar kosong. */
  function sync(quizShown) {
    const el = root();
    if (!el) return;
    if (opened && current) { bindPop(); showPanels(true); render(); return; }
    el.classList.add('hidden');
    const empty = document.getElementById('quiz-empty');
    let btn = document.getElementById('qr-open-last');
    const history = readHistory();
    if (!quizShown && history.length) {
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'qr-open-last';
        btn.type = 'button';
        btn.className = 'btn mt-2 mx-auto';
        btn.dataset.qr = 'open-last';
        btn.textContent = 'Lihat riwayat review kuis terakhir';
        empty.appendChild(btn);
      }
    } else if (btn) btn.remove();
  }

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-qr]');
    if (!target) return;
    const act = target.dataset.qr;
    if (act === 'home') { COY.endQuiz(); }
    else if (act === 'open-last') { const [last] = readHistory(); if (last) open(last); }
    else if (act === 'filter') { filter = target.dataset.filter; render(); }
    else if (act === 'jump') {
      if (filter !== 'all') { filter = 'all'; render(); }
      const card = document.getElementById('qr-q-' + target.dataset.no);
      if (card) { card.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1400); }
    } else if (act === 'explain') explain(Number(target.dataset.idx));
    else if (act === 'reply') replyToTutor(Number(target.dataset.idx));
  });

  document.addEventListener('change', event => {
    const sel = event.target.closest('select[data-qr="history"]');
    if (!sel) return;
    const found = readHistory().find(h => h.id === sel.value);
    if (found) open(found);
  });

  // app.js memilih view awal sebelum skrip ini dimuat: sinkronkan sekali setelah modul terpasang.
  setTimeout(() => { if (typeof COY !== 'undefined' && COY.mode === 'kuis') sync(!!COY.hasQuiz); }, 0);

  // Rute /quiz/review yang dibuka langsung (refresh) menunggu modul ini; app.js memulihkannya dari riwayat.
  setTimeout(() => { if (typeof COY !== 'undefined' && COY.resumeReview) COY.resumeReview(); }, 0);

  /** Meninggalkan view Kuis tanpa menutup review: lepas listener seleksi dan sembunyikan popover. */
  function pause() { unbindPop(); hidePop(); }

  return { open, close, sync, pause, refreshTitle, isOpen: () => opened, currentId: () => (current ? current.id : ''), history: readHistory };
})();
