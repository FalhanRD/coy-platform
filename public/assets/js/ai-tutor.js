const AITutor = (() => {
  const META = {
    gemini:   { label: 'Google Gemini',    short: 'Gemini',     keyUrl: 'https://aistudio.google.com/apikey' },
    openai:   { label: 'OpenAI',           short: 'OpenAI',     keyUrl: 'https://platform.openai.com/api-keys' },
    claude:   { label: 'Anthropic Claude', short: 'Claude',     keyUrl: 'https://platform.claude.com/settings/keys' },
    deepseek: { label: 'DeepSeek',         short: 'DeepSeek',   keyUrl: 'https://platform.deepseek.com/api_keys' },
    custom:   { label: 'Custom API (Bebas LLM)', short: 'Custom API', keyUrl: '' }
  };

  const ICON_PATHS = {
    gemini: '<path fill="#4285F4" d="M12 2c.7 5.8 4.2 9.3 10 10-5.8.7-9.3 4.2-10 10-.7-5.8-4.2-9.3-10-10 5.8-.7 9.3-4.2 10-10z"/>',
    openai: '<g fill="none" stroke="#10A37F" stroke-width="1.7"><ellipse cx="12" cy="12" rx="9" ry="4.1"/><ellipse cx="12" cy="12" rx="9" ry="4.1" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="4.1" transform="rotate(120 12 12)"/></g>',
    claude: '<g stroke="#D97757" stroke-width="2.6" stroke-linecap="round"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/></g>',
    deepseek: '<circle cx="12" cy="12" r="10" fill="#4D6BFE"/><path fill="#fff" d="M6 13.2c1.4-3.2 4.2-4.6 7.2-3.9 1.2.3 2.1.2 3.1-.4-.1 1.4-.8 2.5-1.9 3.1 1.5.1 2.3.8 2.6 1.9-1.7-.7-3-.5-4.6.3-2.3 1.2-4.3.9-6.4-1z"/>',
    custom: '<g fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></g>'
  };

  const iconSvg = (provider, size = 20) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICON_PATHS[provider]}</svg>`;

  const MODELS = {
    gemini: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', badges: ['Default', 'Free', 'Fast'],
        desc: 'Seimbang untuk tanya-jawab dan penjelasan kode. Ada kuota gratis di Google AI Studio.',
        price: { in: 0.30, out: 2.50 } },
      { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', badges: ['Free', 'Fast'],
        desc: 'Paling hemat dan cepat, cocok untuk pertanyaan singkat. Ada kuota gratis.',
        price: { in: 0.10, out: 0.40 } },
      { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', badges: ['New'],
        desc: 'Generasi Flash terbaru dengan penalaran lebih kuat. Tarif perkenalan sampai 31 Des 2026.',
        price: { in: 0.75, out: 3.75, until: '2026-12-31', then: { in: 1.5, out: 7.5 } } },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', badges: ['Pro'],
        desc: 'Penalaran terdalam untuk soal sulit. Berbayar.',
        price: { in: 1.25, out: 10 } }
    ],
    openai: [
      { id: 'gpt-4o-mini', name: 'GPT-4o mini', badges: ['Default', 'Fast'],
        desc: 'Cepat dan murah untuk pertanyaan sehari-hari.',
        price: { in: 0.15, out: 0.60 } },
      { id: 'gpt-5-mini', name: 'GPT-5 mini', badges: [],
        desc: 'Penalaran lebih baik dengan biaya rendah. Sedikit lebih lambat karena berpikir dulu.',
        price: { in: 0.25, out: 2 } },
      { id: 'gpt-5', name: 'GPT-5', badges: ['Pro'],
        desc: 'Model penalaran utama untuk soal rumit dan debugging mendalam.',
        price: { in: 1.25, out: 10 } },
      { id: 'gpt-4o', name: 'GPT-4o', badges: [],
        desc: 'Model serba bisa generasi sebelumnya.',
        price: { in: 2.50, out: 10 } }
    ],
    claude: [
      { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', badges: ['Fast'],
        desc: 'Tercepat dan termurah di keluarga Claude (tarif untuk prompt sampai 100 ribu token).',
        price: { in: 0.10, out: 0.50 } },
      { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', badges: ['Default'],
        desc: 'Keseimbangan terbaik antara kualitas jawaban dan biaya.',
        price: { in: 2, out: 10 } },
      { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', badges: ['Pro'],
        desc: 'Paling mampu untuk soal rumit dan penjelasan panjang.',
        price: { in: 4, out: 20 } }
    ],
    deepseek: [
      { id: 'deepseek-flash', name: 'DeepSeek Flash', badges: ['Default', 'Fast'],
        desc: 'Murah dan cepat. Tarif puncak; separuhnya di jam sepi.',
        price: { in: 0.30, out: 1.20 } },
      { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', badges: ['Pro'],
        desc: 'Penalaran dan coding tingkat lanjut.',
        price: { in: 1.32, out: 3.96 } }
    ],
    custom: [
      { id: 'default', name: 'Default Model', badges: ['Default'],
        desc: 'Model bawaan dari endpoint API custom kamu. Ketik nama model manual (mis. openai/gpt-4o-mini atau llama-3.3-70b-versatile).',
        price: { in: 0, out: 0 } }
    ]
  };

  const RETIRED = {
    'deepseek-chat': 'deepseek-flash',
    'deepseek-reasoner': 'deepseek-flash',
    'claude-3-5-sonnet-latest': 'claude-sonnet-5-5',
    'claude-3-5-sonnet': 'claude-sonnet-5-5',
    'claude-3-5-sonnet-20241022': 'claude-sonnet-5-5'
  };

  const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:\/\-]{0,149}$/;
  const KEYS = { provider: 'coy_ai_provider', theme: 'coy_ai_theme', sessions: 'coy_ai_sessions', usage: 'coy_ai_usage', prices: 'coy_ai_prices', kurs: 'coy_ai_kurs', endpointCustom: 'coy_ai_endpoint_custom' };
  const MAX_SESSIONS = 30;
  const SESSIONS_BUDGET = 1500000; // batas total karakter riwayat chat di localStorage
  const GREETING = 'Halo! Saya AI Tutor COY. Saya membaca materi atau soal yang sedang Anda buka. Untuk soal ujian saya hanya memberi petunjuk, bukan jawaban.';
  const SIM_NOTE = '_[Mode simulasi — isi API key di Settings untuk mengaktifkan AI]_\n\n';
  const VIEWS = ['chat', 'settings', 'history', 'usage'];

  const readJson = (key, fallback) => {
    try { return JSON.parse(store.get(key) || 'null') ?? fallback; } catch { return fallback; }
  };
  const writeJson = (key, value) => store.set(key, JSON.stringify(value));

  const state = {
    provider: Object.hasOwn(META, store.get(KEYS.provider)) ? store.get(KEYS.provider) : 'gemini',
    theme: store.get(KEYS.theme) === 'glass' ? 'glass' : 'light',
    view: 'chat',
    session: null,
    notices: [],
    busy: false,
    reply: null,
    renaming: null,
    modelOpen: false,
    selection: null,
    hooks: { label: () => 'belum ada konteks', text: () => '(tidak ada konteks)', simulate: () => '' }
  };

  const keyOf = provider => store.get('coy_ai_key_' + provider) || '';
  const endpointOf = () => (store.get(KEYS.endpointCustom) || '').trim();
  const catalog = (provider, id) => MODELS[provider].find(model => model.id === id);
  const defaultModel = provider => MODELS[provider].find(model => model.badges.includes('Default')).id;
  const modelOf = provider => store.get('coy_ai_model_' + provider) || defaultModel(provider);
  const isReady = () => state.provider === 'custom' ? !!endpointOf() : !!keyOf(state.provider);

  function migrateRetiredModels() {
    Object.keys(META).forEach(provider => {
      const saved = store.get('coy_ai_model_' + provider);
      if (saved && RETIRED[saved]) {
        store.set('coy_ai_model_' + provider, RETIRED[saved]);
        state.notices.push(`Model "${saved}" sudah tidak tersedia di ${META[provider].label}, jadi diganti otomatis ke "${RETIRED[saved]}".`);
      }
    });
  }

  function priceFor(provider, id) {
    const override = readJson(KEYS.prices, {})[`${provider}:${id}`];
    if (override && Number.isFinite(override.in) && Number.isFinite(override.out)) return { in: override.in, out: override.out, custom: true };
    const item = catalog(provider, id);
    if (!item || !item.price) return null;
    const { price } = item;
    const today = new Date().toISOString().slice(0, 10);
    return price.until && price.then && today > price.until ? { ...price.then } : { in: price.in, out: price.out };
  }

  const fmtInt = n => Math.round(n).toLocaleString('id-ID');
  const fmtUsd = value => value === null ? '—' : value > 0 && value < 0.01 ? '$' + value.toFixed(4) : '$' + value.toFixed(2);
  const kurs = () => { const v = Number(store.get(KEYS.kurs)); return v > 0 ? v : 16000; };
  const fmtIdr = usd => 'Rp ' + fmtInt(usd * kurs());

  function timeAgo(ts) {
    const seconds = Math.round((Date.now() - ts) / 1000);
    if (seconds < 60) return 'baru saja';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} menit lalu`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam lalu`;
    return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  const markdown = text => Markdown.render(text);

  const systemPrompt = () => AIService.TUTOR_SYSTEM;

  const LOGIC_PATTERN = /negasi|ingkaran|kuantor|quantifier|eksistensial|de\s*morgan|∀|∃|¬/i;

  function logicReply(question) {
    if (!LOGIC_PATTERN.test(question)) return '';
    return SIM_NOTE +
      '**Negasi (ingkaran)**: negasi dari P ditulis ¬P dan nilai kebenarannya berlawanan dengan P.\n' +
      '**Kuantor**: ∀x P(x) dibaca "untuk setiap x berlaku P(x)", sedangkan ∃x P(x) dibaca "ada x sehingga P(x)".\n' +
      '**Ingkaran kuantor**: ¬(∀x P(x)) ≡ ∃x ¬P(x) dan ¬(∃x P(x)) ≡ ∀x ¬P(x).\n' +
      '**De Morgan**: ¬(P ∧ Q) ≡ ¬P ∨ ¬Q dan ¬(P ∨ Q) ≡ ¬P ∧ ¬Q. Ingkaran implikasi: ¬(P → Q) ≡ P ∧ ¬Q.\n\n' +
      'Contoh: "Semua mahasiswa lulus" ditulis ∀x Lulus(x). Ingkarannya adalah "Ada mahasiswa yang tidak lulus", yaitu ∃x ¬Lulus(x).';
  }

  const simulate = question => logicReply(question) || state.hooks.simulate(question);

  const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clip = (text, max) => { const s = String(text ?? ''); return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s; };
  const senderLabel = message => message.role === 'user' ? 'Anda' : (META[message.provider || state.provider] || META.gemini).short;
  const emit = name => document.dispatchEvent(new CustomEvent(name));

  const makeSession = () => ({
    id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    created: Date.now(),
    updated: Date.now(),
    messages: []
  });

  const loadSessions = () => { const list = readJson(KEYS.sessions, []); return Array.isArray(list) ? list : []; };
  const hasUserMessage = session => session.messages.some(m => m.role === 'user');

  const slimMessage = m => ({
    id: m.id,
    role: m.role,
    text: String(m.text).slice(0, 30000),
    ...(m.quote ? { quote: m.quote } : {}),
    ...(m.usage ? { usage: m.usage } : {}),
    ...(m.provider ? { provider: m.provider } : {})
  });

  /** Simpan daftar sesi; bila kuota localStorage penuh, sesi paling lama dibuang satu per satu. */
  function persistSessions(list) {
    let data = list.slice(0, MAX_SESSIONS);
    let json = JSON.stringify(data);
    // Anggaran ukuran: sesi tertua dibuang lebih dulu; satu sesi raksasa dipangkas ke pesan terbaru.
    while (data.length > 1 && json.length > SESSIONS_BUDGET) { data = data.slice(0, -1); json = JSON.stringify(data); }
    if (data.length === 1 && json.length > SESSIONS_BUDGET) { data = [{ ...data[0], messages: data[0].messages.slice(-20) }]; json = JSON.stringify(data); }
    while (data.length) {
      try { localStorage.setItem(KEYS.sessions, json); return; } catch { data = data.slice(0, -1); json = JSON.stringify(data); }
    }
  }

  function saveSession(session) {
    if (!hasUserMessage(session)) return;
    session.updated = Date.now();
    if (!session.titleLocked) session.title = session.messages.find(m => m.role === 'user').text.replace(/\s+/g, ' ').slice(0, 52);
    session.provider = state.provider;
    const trimmed = { ...session, messages: session.messages.slice(-60).map(slimMessage) };
    persistSessions([trimmed, ...loadSessions().filter(item => item.id !== session.id)]);
  }

  function renderStatus() {
    const provider = state.provider;
    const ready = isReady();
    const label = ready ? `${META[provider].short} · ${modelOf(provider)}` : 'API key belum diisi · mode simulasi';
    $('ai-source').innerHTML = `${iconSvg(provider, 14)}<span>${esc(label)}</span>`;
    $('ai-source').classList.toggle('is-warn', !ready);
    $('ai-banner').hidden = ready;
  }

  function refreshContext() {
    if ($('ai-ctx')) $('ai-ctx').textContent = 'Konteks aktif: ' + state.hooks.label();
    if ($('ai-source')) renderStatus();
  }

  const tokenHtml = usage => {
    const tilde = usage.est ? '~' : '';
    const total = usage.in + usage.out;
    return `<span class="chat-tokens" title="${usage.est ? 'Perkiraan: provider tidak melaporkan jumlah token' : 'Jumlah token dari provider'}"><i data-lucide="cpu"></i>${tilde}${fmtInt(usage.in)} in · ${tilde}${fmtInt(usage.out)} out (${tilde}${fmtInt(total)} token)</span>`;
  };

  function quoteHtml(quote) {
    const target = quote.id || '';
    const text = clip(Markdown.toPlain(quote.text).replace(/\s+/g, ' '), 220);
    return `<div class="chat-quote select-none ${target ? 'cursor-pointer is-link' : ''}" data-target-msg="${esc(target)}" ${target ? 'role="button" tabindex="0" title="Lihat pesan asli"' : ''}>` +
      `<i data-lucide="corner-up-left"></i><span class="chat-quote-text"><b>${esc(quote.label || 'Kutipan')}</b><span>${esc(text)}</span></span></div>`;
  }

  /** Gelembung chat. meta: { id, quote, usage } dari pesan tersimpan; tanpa id berarti pesan statis (sapaan). */
  function bubble(role, text, meta = {}) {
    const el = document.createElement('div');
    el.className = 'chat ' + role;
    if (role === 'note') { el.textContent = text; return el; }
    if (meta.id) { el.id = 'chat-msg-' + meta.id; el.dataset.msgId = meta.id; }
    const body = `<div class="chat-body md-body">${Markdown.render(text, { quizActions: role === 'ai' })}</div>`;
    const foot = meta.id
      ? `<div class="chat-foot"><button type="button" class="chat-act" data-reply="${esc(meta.id)}" title="Balas pesan ini" aria-label="Balas pesan ini"><i data-lucide="corner-up-left"></i></button>${role === 'ai' && meta.usage ? tokenHtml(meta.usage) : ''}</div>`
      : '';
    el.innerHTML = (meta.quote ? quoteHtml(meta.quote) : '') + body + foot;
    return el;
  }

  function typingBubble() {
    const el = document.createElement('div');
    el.className = 'chat ai typing';
    el.setAttribute('aria-label', 'AI sedang mengetik');
    el.innerHTML = '<i></i><i></i><i></i>';
    return el;
  }

  const scrollLog = () => { $('ai-log').scrollTop = $('ai-log').scrollHeight; };

  function ensureIds(messages) {
    messages.forEach(m => { if (!m.id) m.id = newId(); });
    return messages;
  }

  function renderLog() {
    const log = $('ai-log');
    log.innerHTML = '';
    log.appendChild(bubble('ai', GREETING));
    state.notices.splice(0).forEach(notice => log.appendChild(bubble('note', notice)));
    ensureIds(state.session.messages).forEach(m => log.appendChild(bubble(m.role, m.text, m)));
    hidePop();
    icons();
    scrollLog();
  }

  function showView(name) {
    state.view = name;
    VIEWS.forEach(view => {
      const el = $('ai-view-' + view);
      el.hidden = view !== name;
      if (view === name) {
        el.classList.remove('ai-view-in');
        void el.offsetWidth;
        el.classList.add('ai-view-in');
      }
    });
    document.querySelectorAll('.ai-nav [data-ai-nav]').forEach(button => {
      if (button.dataset.aiNav === 'new') return;
      const on = button.dataset.aiNav === name;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    });
    if (name === 'settings') renderSettings();
    if (name === 'history') renderHistory();
    if (name === 'usage') renderUsage();
    icons();
  }

  function navigate(target) {
    if (target === 'new') { newConversation(); return; }
    showView(state.view === target ? 'chat' : target);
  }

  function newConversation() {
    saveSession(state.session);
    state.session = makeSession();
    clearReply();
    renderLog();
    showView('chat');
    $('ai-text').focus();
  }

  function recordUsage(provider, model, usage, system, messages, reply) {
    const all = readJson(KEYS.usage, {});
    const key = `${provider}:${model}`;
    const row = all[key] || { req: 0, in: 0, out: 0, est: 0 };
    const reported = usage && Number.isFinite(usage.input) && Number.isFinite(usage.output);
    row.in += reported ? usage.input : Math.ceil((system.length + messages.reduce((n, m) => n + m.text.length, 0)) / 4);
    row.out += reported ? usage.output : Math.ceil(String(reply).length / 4);
    row.req += 1;
    if (!reported) row.est += 1;
    all[key] = row;
    writeJson(KEYS.usage, all);
    if (state.view === 'usage') renderUsage();
  }

  document.addEventListener('coy:ai-usage', event => {
    const d = event.detail;
    recordUsage(d.provider, d.model || modelOf(d.provider), d.usage, d.system, d.messages, d.reply);
  });

  /** Susun prompt akhir: konteks aktif + (opsional) kutipan yang dibalas + pertanyaan siswa. */
  function buildPrompt(question, quote) {
    let block = '';
    if (quote) {
      const lines = [`KUTIPAN YANG DIBALAS (dari ${quote.label}):`, quote.text];
      if (quote.context) lines.push('KONTEKS KUTIPAN: ' + quote.context);
      if (quote.source === 'review') lines.push('CATATAN: ini sesi review setelah kuis selesai, jadi boleh membahas jawaban yang benar.');
      block = lines.join('\n') + '\n\n';
    }
    return `KONTEKS AKTIF:\n${state.hooks.text()}\n\n${block}PERTANYAAN SISWA:\n${question}`;
  }

  async function send(text) {
    const input = $('ai-text');
    const question = (text ?? input.value).trim();
    if (!question || state.busy) return;
    input.value = '';
    if (state.view !== 'chat') showView('chat');

    const quote = state.reply
      ? { id: state.reply.id, label: state.reply.label, text: state.reply.text, source: state.reply.source, ref: state.reply.ref, context: state.reply.context }
      : null;
    clearReply();

    const session = state.session;
    const history = session.messages.slice(-6).map(m => ({ role: m.role, text: m.text }));
    const userMsg = { id: newId(), role: 'user', text: question, ...(quote ? { quote: { id: quote.id, label: quote.label, text: clip(quote.text, 600), source: quote.source } } : {}) };
    session.messages.push(userMsg);
    saveSession(session);
    $('ai-log').appendChild(bubble('user', question, userMsg));
    const pending = typingBubble();
    $('ai-log').appendChild(pending);
    icons();
    scrollLog();

    state.busy = true;
    let answer;
    let usage = null;
    let provider = state.provider;
    try {
      if (isReady()) {
        const result = await AIService.callDetailed({ system: systemPrompt(), prompt: buildPrompt(question, quote), history });
        answer = result.text;
        usage = result.usage;
        provider = result.provider;
      } else {
        answer = await new Promise(resolve => setTimeout(() => resolve(simulate(question)), 450));
      }
    } catch (error) {
      answer = `Gagal menghubungi AI (${error.message}). Berikut jawaban simulasi:\n\n${simulate(question)}`;
    }
    state.busy = false;

    const aiMsg = { id: newId(), role: 'ai', text: answer, provider, ...(usage ? { usage } : {}) };
    session.messages.push(aiMsg);
    saveSession(session);
    if (state.session === session) {
      pending.replaceWith(bubble('ai', answer, aiMsg));
      icons();
      scrollLog();
    }
  }

  // ------------------------------------------------------------ Reply / Quote
  function renderReply() {
    const bar = $('ai-reply');
    if (!bar) return;
    bar.hidden = !state.reply;
    if (!state.reply) return;
    $('ai-reply-label').textContent = 'Membalas ' + state.reply.label;
    $('ai-reply-text').textContent = clip(state.reply.text.replace(/\s+/g, ' '), 160);
    icons();
  }

  function clearReply() {
    state.reply = null;
    renderReply();
  }

  /** Tempelkan kutipan ke Reply Preview Bar (tidak mengirim pesan) lalu fokus ke kolom ketik. */
  function setReply({ id = '', label, text, source = 'chat', ref = '', context = '' }) {
    const plain = clip(Markdown.toPlain(text), 1200);
    if (!plain) return;
    state.reply = { id, label: label || 'pesan', text: plain, source, ref, context };
    renderReply();
    $('ai-text').focus();
  }

  function replyFromMessage(id) {
    const message = state.session.messages.find(m => m.id === id);
    if (message) setReply({ id: message.id, label: senderLabel(message), text: message.text });
  }

  /** API publik: dipakai Quiz Review untuk membalas pembahasan AI langsung di panel AI Tutor. */
  function replyTo(options) {
    open();
    showChat();
    setReply(options);
  }

  function jumpToMessage(id) {
    const target = id && document.getElementById('chat-msg-' + id);
    if (!target) return;
    target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('flash');
    void target.offsetWidth;
    target.classList.add('flash');
    setTimeout(() => target.classList.remove('flash'), 1800);
  }

  // Popover seleksi teks: "Tanyakan ke {Provider}"
  function hidePop() {
    const pop = $('ai-sel-pop');
    if (pop) pop.hidden = true;
  }

  function updatePop() {
    const pop = $('ai-sel-pop');
    if (!pop || pop.matches(':active')) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) { hidePop(); return; }
    const range = selection.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const body = el && el.closest('.chat.ai .chat-body');
    const text = selection.toString().trim();
    if (!body || !text || el.closest('.md-code-head, .md-quiz-actions')) { hidePop(); return; }

    const message = state.session.messages.find(m => m.id === body.closest('.chat').dataset.msgId);
    state.selection = { id: message ? message.id : '', text, label: message ? senderLabel(message) : META[state.provider].short };
    pop.querySelector('span').textContent = 'Tanyakan ke ' + META[state.provider].short;
    pop.hidden = false;

    const host = $('ai-view-chat').getBoundingClientRect();
    const rect = range.getBoundingClientRect();
    const width = pop.offsetWidth;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - host.left - width / 2), Math.max(8, host.width - width - 8));
    const above = rect.top - host.top - pop.offsetHeight - 8;
    pop.style.left = left + 'px';
    pop.style.top = (above >= 4 ? above : rect.bottom - host.top + 8) + 'px';
  }

  // Listener seleksi hanya terpasang selama panel AI terbuka (dipasang di open(), dilepas di close()).
  let popTimer = null;
  let selectionBound = false;
  const onSelection = () => {
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { if (state.view === 'chat') updatePop(); }, 160);
  };
  function bindSelection() {
    if (selectionBound) return;
    selectionBound = true;
    document.addEventListener('selectionchange', onSelection);
  }
  function unbindSelection() {
    clearTimeout(popTimer);
    popTimer = null;
    if (!selectionBound) return;
    selectionBound = false;
    document.removeEventListener('selectionchange', onSelection);
  }

  // ------------------------------------------------------------ Settings
  const badgeHtml = badge => `<span class="ai-badge ai-badge-${badge.toLowerCase()}">${esc(badge)}</span>`;
  const priceShort = (provider, id) => { const price = priceFor(provider, id); return price ? `$${price.in} / $${price.out}` : 'tarif ?'; };

  function modelToggleHtml(provider, current) {
    const item = catalog(provider, current);
    const badges = item ? item.badges.filter(badge => badge === 'Free' || badge === 'Pro') : [];
    return `${iconSvg(provider, 18)}
      <span class="ai-mt-body"><span class="ai-mt-top"><b>${esc(item ? item.name : 'Model kustom')}</b>${badges.map(badgeHtml).join('')}</span><code>${esc(current)}</code></span>
      <i data-lucide="chevron-down" class="ai-mt-chev"></i>`;
  }

  function modelOptionHtml(provider, model, selected) {
    return `<button type="button" class="ai-opt ${selected ? 'on' : ''}" role="radio" aria-checked="${selected}" data-model="${esc(model.id)}" title="${esc(model.desc)}">
      <span class="ai-opt-body"><span class="ai-opt-top"><b>${esc(model.name)}</b>${model.badges.map(badgeHtml).join('')}</span><code>${esc(model.id)}</code></span>
      <span class="ai-opt-price" title="USD per 1 juta token (masuk / keluar)">${esc(priceShort(provider, model.id))}</span>
      <i data-lucide="check" class="ai-opt-check"></i>
    </button>`;
  }

  function renderModels() {
    const provider = state.provider;
    const current = modelOf(provider);
    const custom = !catalog(provider, current);
    const toggle = $('ai-model-toggle');
    toggle.innerHTML = modelToggleHtml(provider, current);
    toggle.setAttribute('aria-expanded', String(state.modelOpen));
    const list = $('ai-model-list');
    list.hidden = !state.modelOpen;
    list.innerHTML = MODELS[provider].map(model => modelOptionHtml(provider, model, model.id === current)).join('') + `
      <div class="ai-model-custom ${custom ? 'on' : ''}">
        <header>Model lain (ketik manual)</header>
        <div>
          <input id="ai-model-custom" type="text" placeholder="mis. ${esc(defaultModel(provider))}" value="${custom ? esc(current) : ''}" autocomplete="off" spellcheck="false" aria-label="Nama model manual">
          <button type="button" class="btn" id="ai-model-apply">Pakai</button>
        </div>
        <p id="ai-model-error" role="alert"></p>
      </div>`;
  }

  function renderSettings() {
    const provider = state.provider;
    const isCustom = provider === 'custom';
    $('ai-provider-tabs').innerHTML = Object.keys(META).map(id => {
      const hasConfig = id === 'custom' ? !!endpointOf() : !!keyOf(id);
      return `<button type="button" class="ai-ptab ${id === 'custom' ? 'is-wide' : ''} ${id === provider ? 'on' : ''}" role="tab" aria-selected="${id === provider}" data-provider="${id}">
        ${iconSvg(id, 18)}<span>${esc(META[id].short)}</span>${hasConfig ? '<i class="has-key" title="Konfigurasi tersimpan"></i>' : ''}
      </button>`;
    }).join('');
    const epBox = $('ai-endpoint-box');
    if (epBox) epBox.hidden = !isCustom;
    if ($('ai-endpoint')) $('ai-endpoint').value = endpointOf();
    renderModels();
    $('ai-key').value = keyOf(provider);
    $('ai-key').type = 'password';
    $('ai-key').placeholder = isCustom ? 'API key (opsional jika endpoint tidak butuh auth)' : 'Tempel API key milik Anda';
    const keyLink = $('ai-key-link');
    if (META[provider].keyUrl) {
      keyLink.setAttribute('href', META[provider].keyUrl);
      keyLink.hidden = false;
    } else {
      keyLink.hidden = true;
    }
    if (isCustom) {
      $('ai-key-state').textContent = endpointOf()
        ? `Custom API aktif: ${endpointOf()}${keyOf(provider) ? ' (dengan API key)' : ' (tanpa API key)'}`
        : 'Isi Endpoint URL lalu klik Simpan Key untuk mengaktifkan Custom API.';
    } else {
      $('ai-key-state').textContent = keyOf(provider)
        ? `API key ${META[provider].label} tersimpan di browser ini.`
        : `Belum ada API key untuk ${META[provider].label}.`;
    }
    document.querySelectorAll('[data-theme-choice]').forEach(button => button.setAttribute('aria-checked', String(button.dataset.themeChoice === state.theme)));
    icons();
  }

  function selectProvider(provider) {
    state.provider = provider;
    state.modelOpen = false;
    store.set(KEYS.provider, provider);
    renderSettings();
    renderStatus();
    renderPriceFields();
    emit('coy:ai-config');
  }

  function selectModel(id) {
    store.set('coy_ai_model_' + state.provider, id);
    state.modelOpen = false;
    renderModels();
    renderStatus();
    renderPriceFields();
    icons();
  }

  function applyCustomModel() {
    const id = $('ai-model-custom').value.trim();
    if (!MODEL_PATTERN.test(id)) {
      $('ai-model-error').textContent = 'Nama model hanya boleh huruf, angka, titik, titik dua, garis bawah, dan tanda hubung.';
      return;
    }
    selectModel(id);
  }

  function saveKey() {
    if (state.provider === 'custom' && $('ai-endpoint')) {
      const ep = $('ai-endpoint').value.trim();
      if (ep) store.set(KEYS.endpointCustom, ep); else store.remove(KEYS.endpointCustom);
    }
    const key = $('ai-key').value.trim();
    if (key) store.set('coy_ai_key_' + state.provider, key); else store.remove('coy_ai_key_' + state.provider);
    renderSettings();
    renderStatus();
    emit('coy:ai-config');
  }

  function deleteKey() {
    if (state.provider === 'custom') store.remove(KEYS.endpointCustom);
    store.remove('coy_ai_key_' + state.provider);
    renderSettings();
    renderStatus();
    emit('coy:ai-config');
  }

  function applyTheme(theme) {
    state.theme = theme;
    store.set(KEYS.theme, theme);
    $('ai-panel').dataset.theme = theme;
    document.querySelectorAll('[data-theme-choice]').forEach(button => button.setAttribute('aria-checked', String(button.dataset.themeChoice === theme)));
  }

  function renderHistory() {
    const list = loadSessions();
    $('ai-history-list').innerHTML = list.length ? list.map(item => {
      const renaming = state.renaming === item.id;
      const ico = iconSvg(Object.hasOwn(META, item.provider) ? item.provider : 'gemini', 18);
      const main = renaming
        ? `<div class="ai-history-edit">${ico}<input id="ai-rename-input" class="ai-history-input" type="text" maxlength="80" value="${esc(item.title || 'Percakapan')}" autocomplete="off" aria-label="Nama obrolan"><button type="button" class="ai-history-act is-ok" data-rename-save="${esc(item.id)}" title="Simpan nama" aria-label="Simpan nama"><i data-lucide="check" class="w-4 h-4"></i></button></div>`
        : `<button type="button" class="ai-history-open" data-open="${esc(item.id)}">${ico}<span class="ai-history-text"><b>${esc(item.title || 'Percakapan')}</b><small>${item.messages.length} pesan · ${timeAgo(item.updated)}</small></span></button>` +
          `<button type="button" class="ai-history-act" data-rename="${esc(item.id)}" title="Ubah nama obrolan" aria-label="Ubah nama obrolan"><i data-lucide="pencil" class="w-4 h-4"></i></button>`;
      return `<div class="ai-history-item ${item.id === state.session.id ? 'on' : ''} ${renaming ? 'is-renaming' : ''}">${main}<button type="button" class="ai-history-del" data-del="${esc(item.id)}" title="Hapus percakapan" aria-label="Hapus percakapan"><i data-lucide="trash-2" class="w-4 h-4"></i></button></div>`;
    }).join('') : '<p class="ai-empty">Belum ada riwayat percakapan.<br>Mulai bertanya, dan sesi akan tersimpan di sini.</p>';
    $('ai-history-clear').hidden = !list.length;
  }

  function startRename(id) {
    state.renaming = id;
    renderHistory();
    icons();
    const input = $('ai-rename-input');
    if (input) { input.focus(); input.select(); }
  }

  function cancelRename() {
    state.renaming = null;
    renderHistory();
    icons();
  }

  /** Simpan nama baru; judul dikunci (titleLocked) agar tidak ditimpa lagi oleh judul otomatis pesan pertama. */
  function saveRename(id) {
    const input = $('ai-rename-input');
    const title = input ? input.value.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
    if (!title) { if (input) input.focus(); return; }
    const list = loadSessions();
    const found = list.find(item => item.id === id);
    if (found) {
      found.title = title;
      found.titleLocked = true;
      persistSessions(list);
    }
    if (state.session.id === id) { state.session.title = title; state.session.titleLocked = true; }
    cancelRename();
  }

  function openSession(id) {
    const found = loadSessions().find(item => item.id === id);
    if (!found) return;
    saveSession(state.session);
    state.session = { ...found, messages: ensureIds(found.messages.map(m => ({ ...m }))) };
    clearReply();
    renderLog();
    showView('chat');
  }

  function deleteSession(id) {
    persistSessions(loadSessions().filter(item => item.id !== id));
    if (state.renaming === id) state.renaming = null;
    if (state.session.id === id) { state.session = makeSession(); clearReply(); renderLog(); }
    renderHistory();
    icons();
  }

  function usageRows() {
    return Object.entries(readJson(KEYS.usage, {})).map(([key, row]) => {
      const [provider, ...rest] = key.split(':');
      const model = rest.join(':');
      const price = Object.hasOwn(META, provider) ? priceFor(provider, model) : null;
      return { key, provider, model, ...row, price, cost: price ? (row.in * price.in + row.out * price.out) / 1e6 : null };
    }).filter(row => Object.hasOwn(META, row.provider));
  }

  function renderUsage() {
    const rows = usageRows();
    const tokensIn = rows.reduce((n, r) => n + r.in, 0);
    const tokensOut = rows.reduce((n, r) => n + r.out, 0);
    const requests = rows.reduce((n, r) => n + r.req, 0);
    const estimated = rows.reduce((n, r) => n + r.est, 0);
    const known = rows.filter(r => r.cost !== null);
    const total = known.reduce((n, r) => n + r.cost, 0);
    const partial = known.length < rows.length;

    $('ai-usage-summary').innerHTML = `
      <div class="ai-card"><small>Total token</small><b>${fmtInt(tokensIn + tokensOut)}</b><span>${fmtInt(tokensIn)} masuk · ${fmtInt(tokensOut)} keluar</span></div>
      <div class="ai-card"><small>Estimasi biaya</small><b>${rows.length ? (partial ? '≥ ' : '') + fmtUsd(total) : '$0.00'}</b><span>${rows.length ? (partial ? '≥ ' : '') + fmtIdr(total) : 'Rp 0'}</span></div>
      <div class="ai-card"><small>Permintaan</small><b>${fmtInt(requests)}</b><span>${estimated ? `${fmtInt(estimated)} dengan token diperkirakan` : 'token dari provider'}</span></div>`;

    $('ai-usage-table').innerHTML = rows.length ? rows.sort((a, b) => b.req - a.req).map(r => `
      <div class="ai-usage-row">
        <span class="name">${iconSvg(r.provider, 16)}<code>${esc(r.model)}</code></span>
        <span class="cost">${r.cost === null ? 'tarif ?' : fmtUsd(r.cost)}</span>
        <span class="meta">${fmtInt(r.req)} permintaan · ${fmtInt(r.in)} masuk · ${fmtInt(r.out)} keluar${r.cost === null ? ' · isi tarif di bawah' : ''}</span>
      </div>`).join('') : '<p class="ai-empty">Belum ada pemakaian. Angka muncul setelah Anda bertanya ke AI dengan API key sendiri.</p>';

    renderPriceFields();
    $('ai-kurs').value = kurs();
  }

  /** Isi otomatis kolom tarif Input/Output dari preset model aktif (tetap bisa diedit manual). Dipanggil tiap provider/model berganti. */
  function renderPriceFields() {
    if (!$('ai-price-in')) return;
    const provider = state.provider;
    const model = modelOf(provider);
    const price = priceFor(provider, model);
    $('ai-price-model').textContent = `${META[provider].label} · ${model}${price && price.custom ? ' (tarif kustom)' : price ? ' (tarif bawaan)' : ' (tarif belum diketahui, isi manual)'}`;
    $('ai-price-in').value = price ? price.in : '';
    $('ai-price-out').value = price ? price.out : '';
    $('ai-price-default').hidden = !(price && price.custom);
  }

  function resetPrice() {
    const prices = readJson(KEYS.prices, {});
    delete prices[`${state.provider}:${modelOf(state.provider)}`];
    writeJson(KEYS.prices, prices);
    renderUsage();
  }

  function savePrice() {
    const provider = state.provider;
    const key = `${provider}:${modelOf(provider)}`;
    const prices = readJson(KEYS.prices, {});
    const input = parseFloat($('ai-price-in').value);
    const output = parseFloat($('ai-price-out').value);
    if (Number.isNaN(input) && Number.isNaN(output)) delete prices[key];
    else if (input >= 0 && output >= 0) prices[key] = { in: input, out: output };
    else return;
    writeJson(KEYS.prices, prices);
    renderUsage();
  }

    const mobileMQ = window.matchMedia('(max-width: 768px)');
  let lockY = null; // null = tidak terkunci

  function syncScrollLock() {
    const body = document.body;
    const want = mobileMQ.matches && $('ai-panel').classList.contains('open');
    if (want && lockY === null) {
      lockY = window.scrollY;
      body.style.setProperty('--ai-lock-y', `${lockY}px`);
      body.style.top = `-${lockY}px`;
      body.classList.add('ai-lock');
    } else if (!want && lockY !== null) {
      body.classList.remove('ai-lock');
      body.style.top = '';
      body.style.removeProperty('--ai-lock-y');
      window.scrollTo({ top: lockY, behavior: 'instant' });
      lockY = null;
    }
  }
  mobileMQ.addEventListener('change', syncScrollLock);

  function open() {
    $('ai-panel').classList.add('open');
    $('ai-panel').setAttribute('aria-hidden', 'false');
    document.body.classList.add('ai-open');
    bindSelection();
    refreshContext();
  }

  function close() {
    $('ai-panel').classList.remove('open');
    $('ai-panel').setAttribute('aria-hidden', 'true');
    document.body.classList.remove('ai-open');
    unbindSelection();
    hidePop();
  }

  const toggle = () => ($('ai-panel').classList.contains('open') ? close() : open());

  function init(hooks) {
    Object.assign(state.hooks, hooks);
    migrateRetiredModels();
    state.session = makeSession();
    applyTheme(state.theme);

    document.querySelectorAll('[data-ai-nav]').forEach(button => { button.onclick = () => navigate(button.dataset.aiNav); });
    $('btn-ai').onclick = toggle;
    $('ai-close').onclick = close;
    $('ai-source').onclick = () => { open(); showView('settings'); };
    $('ai-panel').addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    $('ai-send').onclick = () => send();
    $('ai-text').onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } };
    document.querySelectorAll('.ai-chips button[data-q]').forEach(button => { button.onclick = () => send(button.dataset.q); });
    $('ai-quiz-chip').onclick = () => {
      const starter = 'Buatkan file .json bank soal untuk Kuis CBT, 5 soal tentang ';
      if (state.view !== 'chat') showView('chat');
      const field = $('ai-text');
      field.value = starter;
      field.focus();
      field.setSelectionRange(starter.length, starter.length);
    };

    $('ai-reply-clear').onclick = () => { clearReply(); $('ai-text').focus(); };
    $('ai-sel-pop').addEventListener('pointerdown', event => event.preventDefault());
    $('ai-sel-pop').addEventListener('click', () => {
      const picked = state.selection;
      hidePop();
      if (!picked) return;
      const current = window.getSelection();
      if (current) current.removeAllRanges();
      setReply({ id: picked.id, label: picked.label, text: picked.text });
    });

    const log = $('ai-log');
    log.addEventListener('scroll', hidePop, { passive: true });
    log.addEventListener('mousedown', event => { if (event.detail > 1 && event.target.closest('.chat-quote')) event.preventDefault(); });
    log.addEventListener('click', event => {
      const reply = event.target.closest('[data-reply]');
      if (reply) { replyFromMessage(reply.dataset.reply); return; }
      const quote = event.target.closest('.chat-quote');
      if (quote) { jumpToMessage(quote.dataset.targetMsg); return; }
      const act = event.target.closest('[data-quiz-act]');
      if (!act) return;
      const block = act.closest('.md-quiz-actions').previousElementSibling;
      const data = block && QuizBank.parse((block.querySelector('pre') || {}).textContent || '');
      if (!data) return;
      if (act.dataset.quizAct === 'download') QuizBank.download(data);
      else if (QuizBank.start(data) && window.innerWidth < 1100) close();
    });
    log.addEventListener('keydown', event => {
      const quote = event.target.closest && event.target.closest('.chat-quote');
      if (quote && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); jumpToMessage(quote.dataset.targetMsg); }
    });

    $('ai-view-settings').addEventListener('click', event => {
      const tab = event.target.closest('[data-provider]');
      if (tab) { selectProvider(tab.dataset.provider); return; }
      if (event.target.closest('#ai-model-toggle')) { state.modelOpen = !state.modelOpen; renderModels(); icons(); return; }
      const card = event.target.closest('[data-model]');
      if (card) { selectModel(card.dataset.model); return; }
      if (event.target.closest('#ai-model-apply')) { applyCustomModel(); return; }
      const theme = event.target.closest('[data-theme-choice]');
      if (theme) applyTheme(theme.dataset.themeChoice);
    });
    $('ai-view-settings').addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.id === 'ai-model-custom') { event.preventDefault(); applyCustomModel(); }
      if (event.key === 'Enter' && event.target.id === 'ai-key') { event.preventDefault(); saveKey(); }
    });
    $('ai-save').onclick = saveKey;
    $('ai-reset').onclick = deleteKey;
    $('ai-key-toggle').onclick = () => {
      const hidden = $('ai-key').type === 'password';
      $('ai-key').type = hidden ? 'text' : 'password';
      $('ai-key-toggle').innerHTML = `<i data-lucide="${hidden ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>`;
      $('ai-key-toggle').setAttribute('aria-label', hidden ? 'Sembunyikan API key' : 'Tampilkan API key');
      icons();
    };

    $('ai-history-list').addEventListener('keydown', event => {
      if (event.target.id !== 'ai-rename-input') return;
      if (event.key === 'Enter') { event.preventDefault(); saveRename(state.renaming); }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelRename(); }
    });
    $('ai-history-list').addEventListener('click', event => {
      const save = event.target.closest('[data-rename-save]');
      if (save) { saveRename(save.dataset.renameSave); return; }
      const rename = event.target.closest('[data-rename]');
      if (rename) { startRename(rename.dataset.rename); return; }
      const del = event.target.closest('[data-del]');
      if (del) { deleteSession(del.dataset.del); return; }
      const opened = event.target.closest('[data-open]');
      if (opened) openSession(opened.dataset.open);
    });
    $('ai-history-clear').onclick = () => {
      if (!confirm('Hapus semua riwayat percakapan?')) return;
      store.remove(KEYS.sessions);
      state.session = makeSession();
      state.renaming = null;
      clearReply();
      renderLog();
      renderHistory();
    };

    $('ai-price-save').onclick = savePrice;
    $('ai-price-default').onclick = resetPrice;
    $('ai-kurs').onchange = event => { if (Number(event.target.value) > 0) store.set(KEYS.kurs, String(Number(event.target.value))); renderUsage(); };
    $('ai-usage-reset').onclick = () => {
      if (!confirm('Reset penghitung token dan biaya?')) return;
      store.remove(KEYS.usage);
      renderUsage();
    };

    renderLog();
    renderStatus();
    renderReply();
    showView('chat');
  }

  const showChat = () => { if (state.view !== 'chat') showView('chat'); };

  return { init, open, close, send, isReady, refreshContext, showChat, replyTo, modelFor: modelOf, providerName: () => META[state.provider].short };
})();
