const MathText = (() => {
  const SYMBOLS = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
    lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ',
    chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ',
    Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
    approx: '≈', equiv: '≡', sim: '~', infty: '∞', degree: '°', circ: '°', ldots: '…', cdots: '⋯', dots: '…',
    therefore: '∴', because: '∵', angle: '∠', perp: '⊥', parallel: '∥', propto: '∝', mid: '|',
    forall: '∀', exists: '∃', nexists: '∄', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨',
    to: '→', rightarrow: '→', Rightarrow: '⇒', implies: '⇒', leftarrow: '←', Leftarrow: '⇐',
    leftrightarrow: '↔', Leftrightarrow: '⇔', iff: '⇔', top: '⊤', bot: '⊥',
    in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩',
    emptyset: '∅', varnothing: '∅', setminus: '∖', oplus: '⊕', otimes: '⊗',
    sum: 'Σ', prod: 'Π', int: '∫', partial: '∂', nabla: '∇', langle: '⟨', rangle: '⟩',
    quad: ' ', qquad: '  '
  };

  const BLACKBOARD = { N: 'ℕ', Z: 'ℤ', Q: 'ℚ', R: 'ℝ', C: 'ℂ', P: 'ℙ' };
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ', i: 'ⁱ' };
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋' };

  const BRACE_OPEN = '\u0001';
  const BRACE_CLOSE = '\u0002';
  const DOLLAR = '\u0003';

  const mapAll = (text, table) => [...text].every(ch => table[ch] !== undefined) ? [...text].map(ch => table[ch]).join('') : null;
  const group = text => {
    const t = text.trim();
    return /^[A-Za-z0-9.]+$/.test(t) || t.length === 1 ? t : `(${t})`;
  };

  function latexToText(input) {
    let s = String(input);
    s = s.replace(/\\\{/g, BRACE_OPEN).replace(/\\\}/g, BRACE_CLOSE).replace(/\\\$/g, DOLLAR);
    s = s.replace(/\\(?:begin|end)\s*\{[^{}]*\}(?:\s*\{[^{}]*\})?/g, ' ');
    s = s.replace(/\\\\/g, ' ');
    s = s.replace(/\\(?:left|right)\s*\./g, '');
    s = s.replace(/\\(?:left|right|bigl|bigr|big|Big|Bigl|Bigr)(?![A-Za-z])\s*/g, '');
    s = s.replace(/\\mathbb\s*\{([A-Za-z])\}/g, (_, c) => BLACKBOARD[c] || c);
    s = s.replace(/\\(?:text|textbf|textit|mathrm|mathbf|mathit|mathsf|mathtt|operatorname|boldsymbol|mbox|overline|underline|bar|hat|vec|tilde)\s*\{([^{}]*)\}/g, '$1');
    for (let i = 0; i < 8; i++) {
      const before = s;
      s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${group(a)}/${group(b)}`);
      s = s.replace(/\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, (_, n, x) => `${mapAll(n.trim(), SUP) || `(${n.trim()})`}√${group(x)}`);
      s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, x) => `√${group(x)}`);
      s = s.replace(/\\sqrt\s*([A-Za-z0-9])/g, '√$1');
      if (s === before) break;
    }
    s = s.replace(/\^\s*\{?\s*\\circ\s*\}?/g, '°');
    s = s.replace(/\\([A-Za-z]+)/g, (_, name) => (Object.hasOwn(SYMBOLS, name) ? SYMBOLS[name] : name));
    s = s.replace(/\\[,;:! ]/g, ' ');
    s = s.replace(/([∀∃∄¬])[ \t]+(?=[A-Za-z(¬∀∃])/g, '$1');
    s = s.replace(/\^\s*\{([^{}]*)\}/g, (_, x) => mapAll(x.trim(), SUP) || `^(${x.trim()})`);
    s = s.replace(/\^\s*([A-Za-z0-9])/g, (_, x) => (/[0-9]/.test(x) ? SUP[x] : `^${x}`));
    s = s.replace(/_\s*\{([^{}]*)\}/g, (_, x) => mapAll(x.trim(), SUB) || `_(${x.trim()})`);
    s = s.replace(/_\s*([0-9])/g, (_, x) => SUB[x]);
    s = s.replace(/[{}]/g, '');
    s = s.replace(new RegExp(BRACE_OPEN, 'g'), '{').replace(new RegExp(BRACE_CLOSE, 'g'), '}').replace(new RegExp(DOLLAR, 'g'), '$');
    return s.replace(/[ \t]{2,}/g, ' ').trim();
  }

  const BARE = new RegExp(
    '\\\\(?:[dt]?frac\\s*\\{[^{}]*\\}\\s*\\{[^{}]*\\}|sqrt(?:\\s*\\[[^\\]]*\\])?\\s*\\{[^{}]*\\}|(?:' +
    Object.keys(SYMBOLS).sort((a, b) => b.length - a.length).join('|') + ')(?![A-Za-z]))', 'g');

  function clean(text, options = {}) {
    let s = String(text ?? '');
    if (!/[$\\]/.test(s)) return s;
    const inner = options.html ? '[^$\\n<>]+?' : '[^$\\n]+?';
    s = s.replace(/\\\$/g, DOLLAR);
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, x) => `\n${latexToText(x)}\n`);
    s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, x) => `\n${latexToText(x)}\n`);
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, x) => latexToText(x));
    s = s.replace(/\\begin\{(equation|align|gather|eqnarray)\*?\}([\s\S]+?)\\end\{\1\*?\}/g, (_, __, x) => `\n${latexToText(x)}\n`);
    s = s.replace(new RegExp(`\\$(?!\\s)(${inner})(?<!\\s)\\$(?!\\d)`, 'g'), (_, x) => latexToText(x));
    s = s.replace(BARE, m => latexToText(m));
    s = s.replace(/([∀∃∄¬])[ \t]+(?=[A-Za-z(¬∀∃])/g, '$1');
    return s.replace(new RegExp(DOLLAR, 'g'), '$');
  }

  /** Bersihkan LaTeX sisa, tetapi JANGAN sentuh blok kode berpagar maupun inline code (JSON, SQL, Java, dll. sering memuat $ atau \\). */
  function cleanSegments(text) {
    return String(text ?? '').split(/(```[\s\S]*?(?:```|$)|`[^`\n]+`)/).map((part, i) => (i % 2 ? part : clean(part))).join('');
  }

  const PROMPT_RULES =
    'ATURAN FORMAT (wajib dipatuhi): DILARANG memakai LaTeX atau tanda dolar ($) dalam bentuk apa pun, baik untuk variabel, ' +
    'pilihan ganda (tulis "A.", "B.", "C.", "D.", bukan $A$), maupun rumus. Jangan menulis \\frac, \\sqrt, \\(, \\[, atau $$. ' +
    'Tulis matematika sebagai teks biasa atau simbol Unicode: akar √, pangkat ^ atau ² ³, pecahan a/b, ×, ÷, ≤, ≥, ≠, ≈, π. ' +
    'Gunakan Markdown sederhana saja (**tebal**, `kode`, daftar bernomor atau berpoin). ' +
    'ATURAN LOGIKA MATEMATIKA: untuk negasi (ingkaran) dan kuantor, tulis dengan kata atau simbol Unicode yang bersih, ' +
    'misalnya "negasi dari P" atau ¬P, "untuk setiap x" atau ∀x, "ada x" atau ∃x. Contoh ingkaran kuantor: ' +
    '¬(∀x P(x)) ≡ ∃x ¬P(x) dan ¬(∃x P(x)) ≡ ∀x ¬P(x). Konektif: ∧ (dan), ∨ (atau), → (jika maka), ↔ (jika dan hanya jika). ' +
    'Jangan pernah memakai \\forall, \\exists, \\neg, \\land, \\lor, atau notasi LaTeX lain.';

  return { clean, cleanSegments, latexToText, PROMPT_RULES };
})();

/**
 * Markdown (marked + DOMPurify) untuk pesan AI Tutor dan pembahasan Quiz Review (berlaku untuk semua provider).
 * Alur: teks AI → MathText (LaTeX sisa → simbol Unicode, blok kode dilewati) → marked → DOMPurify → pembungkus blok kode
 * (header bahasa + tombol Salin ala Gemini). Jika CDN marked/DOMPurify gagal dimuat, dipakai renderer cadangan yang aman.
 */
const Markdown = (() => {
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const libsReady = () => typeof window.marked !== 'undefined' && typeof window.DOMPurify !== 'undefined';

  const SANITIZE = {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed', 'img'],
    FORBID_ATTR: ['style', 'onerror', 'onclick', 'onload']
  };

  // Path ikon Lucide (24x24, stroke) yang di-inline agar bisa dipakai di HTML buatan JS tanpa menunggu lucide.createIcons().
  const ICONS = {
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>'
  };
  const icon = (name, size = 14) =>
    `<svg class="md-ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

  const COPY_IDLE = `${icon('copy', 13)}<span>Salin</span>`;
  const COPY_DONE = `${icon('check', 13)}<span>Tersalin</span>`;

  let hooked = false;
  function installHooks() {
    if (hooked || !window.DOMPurify) return;
    hooked = true;
    DOMPurify.addHook('afterSanitizeAttributes', node => {
      if (node.tagName === 'A') {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer nofollow');
      }
    });
  }

  function fallbackInline(text) {
    return escapeHtml(text)
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
  }

  function fallback(src) {
    const out = [];
    const fence = /```([\w+-]*)[ \t]*\n?([\s\S]*?)(?:```|$)/g;
    let last = 0;
    let match;
    while ((match = fence.exec(src))) {
      out.push(fallbackInline(src.slice(last, match.index)));
      out.push(`<pre><code${match[1] ? ` class="language-${escapeHtml(match[1])}"` : ''}>${escapeHtml(match[2].replace(/\n$/, ''))}</code></pre>`);
      last = fence.lastIndex;
    }
    out.push(fallbackInline(src.slice(last)));
    return out.join('');
  }

  /** Aksi di bawah blok ```json yang valid sebagai bank soal Kuis CBT (hanya bila opsi quizActions aktif). */
  function quizActions() {
    const bar = document.createElement('div');
    bar.className = 'md-quiz-actions';
    bar.innerHTML =
      `<button type="button" class="md-quiz-btn" data-quiz-act="download" title="Unduh sebagai file .json">${icon('download', 14)}<span>Unduh .json</span></button>` +
      `<button type="button" class="md-quiz-btn is-primary" data-quiz-act="start" title="Muat soal ini ke Kuis CBT">${icon('play', 14)}<span>Mulai Kuis Sekarang</span></button>`;
    return bar;
  }

  /** Bungkus setiap <pre><code> dengan header bahasa (kiri) + tombol Salin (kanan). */
  function enhanceCode(html, options = {}) {
    const box = document.createElement('div');
    box.innerHTML = html;
    box.querySelectorAll('pre').forEach(pre => {
      const code = pre.querySelector('code');
      const lang = (code ? (code.className.match(/language-([\w+-]+)/) || [])[1] : '') || '';
      const wrap = document.createElement('div');
      wrap.className = 'md-code';
      wrap.dataset.lang = lang.toLowerCase();
      const head = document.createElement('div');
      head.className = 'md-code-head';
      const label = document.createElement('span');
      label.className = 'md-code-lang';
      label.textContent = lang || 'kode';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'md-copy';
      copy.setAttribute('data-md-copy', '');
      copy.setAttribute('aria-label', 'Salin kode');
      copy.innerHTML = COPY_IDLE;
      head.append(label, copy);
      pre.replaceWith(wrap);
      wrap.append(head, pre);
      if (options.quizActions && lang.toLowerCase() === 'json' && typeof QuizBank !== 'undefined' && QuizBank.parse(pre.textContent || '')) {
        wrap.insertAdjacentElement('afterend', quizActions());
      }
    });
    return box.innerHTML;
  }

  /** options.quizActions: tampilkan tombol Unduh .json / Mulai Kuis di bawah blok json bank soal yang valid (khusus chat AI Tutor). */
  function render(text, options = {}) {
    const src = MathText.cleanSegments(String(text ?? ''));
    if (!libsReady()) return enhanceCode(fallback(src), options);
    installHooks();
    let html;
    try { html = marked.parse(src, { gfm: true, breaks: true, async: false }); } catch { return enhanceCode(fallback(src), options); }
    return enhanceCode(DOMPurify.sanitize(html, SANITIZE), options);
  }

  function renderInline(text) {
    const src = MathText.cleanSegments(String(text ?? ''));
    if (!libsReady()) return fallbackInline(src);
    installHooks();
    try { return DOMPurify.sanitize(marked.parseInline(src, { gfm: true, breaks: false, async: false }), SANITIZE); } catch { return fallbackInline(src); }
  }

  /** Membersihkan HTML dari konten materi (data milik kita, tetap disaring). */
  function sanitize(html) {
    if (!window.DOMPurify) return escapeHtml(html);
    installHooks();
    return DOMPurify.sanitize(String(html ?? ''), { ...SANITIZE, FORBID_TAGS: SANITIZE.FORBID_TAGS.filter(t => t !== 'img') });
  }

  /** Teks polos tanpa sintaks Markdown mentah: dipakai untuk kotak kutipan (Reply) agar tidak tampil ** # ` dst. */
  function toPlain(text) {
    let s = String(text ?? '').replace(/\r/g, '');
    s = s.replace(/```[\w+-]*[ \t]*\n?([\s\S]*?)(?:```|$)/g, (_, code) => code.trim());
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s{0,3}>\s?/gm, '')
      .replace(/^\s*([-*+])\s+/gm, '• ')
      .replace(/^\s*[-*_]{3,}\s*$/gm, '')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)(?<!\s)\*(?!\w)/g, '$1$2')
      .replace(/~~([^~\n]+)~~/g, '$1')
      .replace(/<\/?[a-z][^>]*>/gi, '');
    return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy')); } catch (error) { reject(error); } finally { area.remove(); }
    });
  }

  document.addEventListener('click', async event => {
    const btn = event.target.closest('[data-md-copy]');
    if (!btn) return;
    const pre = btn.closest('.md-code') && btn.closest('.md-code').querySelector('pre');
    if (!pre) return;
    let ok = true;
    try { await copyText(pre.textContent || ''); } catch { ok = false; }
    clearTimeout(btn._copyTimer);
    btn.innerHTML = ok ? COPY_DONE : `${icon('copy', 13)}<span>Gagal</span>`;
    btn.classList.toggle('is-done', ok);
    btn._copyTimer = setTimeout(() => { btn.innerHTML = COPY_IDLE; btn.classList.remove('is-done'); }, 2000);
  });

  const RULES =
    'FORMAT JAWABAN: gunakan Markdown (**tebal**, *miring*, `kode`, blok kode ``` dengan nama bahasa, daftar - dan 1., heading ##, kutipan >). ' +
    'DILARANG memakai LaTeX atau delimiter dolar ($...$ atau $$...$$). Tulis simbol matematika/logika langsung dengan notasi Unicode: ' +
    '≤ ≥ ≠ × ÷ ∈ ∉ ∀ ∃ → ↔ ∧ ∨ ¬ ² ³ √ π.';

  return { render, renderInline, sanitize, toPlain, escapeHtml, icon, RULES };
})();
