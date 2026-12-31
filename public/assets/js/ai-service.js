'use strict';

/**
 * QuizBank: skema resmi JSON Kuis CBT COY (lihat storage/data/demo-questions.json), validasi, unduh, dan muat ke CBT Engine.
 * Dipakai oleh system prompt (semua provider) dan oleh tombol "Unduh .json" / "Mulai Kuis Sekarang" di chat AI Tutor.
 */
const QuizBank = (() => {
  const SCHEMA_PROMPT =
    'MODE GENERATOR KUIS CBT (.json): HANYA aktif bila pengguna SECARA EKSPLISIT meminta file .json, bank soal untuk Kuis CBT, ' +
    'atau soal siap-unggah (termasuk lewat tombol cepat "+ Buat Soal .json"). Pada percakapan biasa (tanya konsep, debugging, diskusi kode, ' +
    'latihan tanya-jawab biasa) JANGAN mengeluarkan JSON dan jangan menawarkan format ini; jawab natural sebagai mentor. ' +
    'Bila diminta, keluarkan TEPAT SATU blok ```json ... ``` berisi JSON valid (tanpa komentar, tanpa koma sisa) berbentuk ' +
    '{"judul":"...","soal":[...]}, lalu 1-2 kalimat penjelasan singkat di luar blok. Skema satu soal: ' +
    '(a) pilihan ganda: {"type":"mcq","prompt":"teks soal (boleh HTML sederhana: <br>, <b>, <code>)","options":["...","..."] (minimal 2),' +
    '"answerKey":"teks opsi yang benar ATAU indeks angka ATAU huruf A/B/C"}; ' +
    '(b) coding/essay: {"type":"code","prompt":"...","instruction":"opsional","snippet":{"lang":"Contoh","code":"..."} (opsional),' +
    '"defaultLang":"python","languages":{"python":{"label":"Python","starter":"kode awal yang membaca STDIN"},"java":{"label":"Java","starter":"..."},' +
    '"cpp":{"label":"C++","starter":"..."},"sql":{"label":"SQL","starter":"..."}},' +
    '"tests":[{"test":"label tes","input":"teks STDIN","expected":"stdout yang diharapkan","pattern":"regex untuk simulasi lokal"}],"sqlSetup":"khusus soal SQL"}. ' +
    'Aturan: kunci languages hanya java | python | cpp | sql | text; program Java wajib memakai "public class Main"; berikan 3-4 tes termasuk edge case; ' +
    'untuk essay kosongkan/hilangkan tests (dinilai manual); untuk SQL, expected tiap baris "kolom1 | kolom2" tanpa baris header; ' +
    'durasi TIDAK ada di JSON; baris baru di string ditulis \\n dan tanda kutip ganda di-escape; jangan menambah properti lain. ' +
    'Untuk permintaan kode biasa (HTML, CSS, JS, Java, Python, C++, SQL, atau JSON non-kuis) cukup beri blok kode standar tanpa skema ini.';

  const listOf = data => Array.isArray(data) ? data : (data && Array.isArray(data.soal) ? data.soal : null);

  /** Kembalikan objek JSON bila teks adalah bank soal Kuis CBT yang lolos validasi CBT Engine; selain itu null. */
  function parse(text) {
    let data;
    try { data = JSON.parse(String(text ?? '').trim()); } catch { return null; }
    const list = listOf(data);
    if (!list || !list.length || typeof COY === 'undefined' || typeof COY.validate !== 'function') return null;
    return COY.validate(list) ? null : data;
  }

  const slug = text => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const fileName = data => (slug(!Array.isArray(data) && data.judul) || 'bank-soal-coy') + '.json';

  function download(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(data);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Muat langsung ke state CBT Engine (tanpa upload ulang). Mengembalikan true bila kuis dimulai. */
  function start(data) {
    if (typeof COY === 'undefined') return false;
    return COY.loadQuiz(data, { fileName: fileName(data), fromMateri: true }) !== false;
  }

  return { SCHEMA_PROMPT, parse, download, start, fileName };
})();

/**
 * AIService: lapisan fetch ke /api/ai yang dipakai AI Tutor (chat) dan Quiz Review (pembahasan inline).
 * Provider, model, dan API key dibaca dari localStorage yang sama dengan panel AI Tutor;
 * panggilan lewat sini TIDAK masuk ke riwayat chat AI Tutor, tetapi tetap dihitung di panel Usage.
 * Semua prompt di sini provider-agnostic: dikirim apa adanya ke Gemini, OpenAI, Claude, maupun DeepSeek.
 */
const AIService = (() => {
  const KEY_PROVIDER = 'coy_ai_provider';
  const PROVIDERS = ['gemini', 'openai', 'claude', 'deepseek', 'custom'];

  const provider = () => {
    const saved = store.get(KEY_PROVIDER);
    return PROVIDERS.includes(saved) ? saved : 'gemini';
  };
  const keyOf = id => store.get('coy_ai_key_' + id) || '';
  const endpointOf = id => (id === 'custom' ? (store.get('coy_ai_endpoint_custom') || '').trim() : '');
  const modelOf = id => (typeof AITutor !== 'undefined' && AITutor.modelFor ? AITutor.modelFor(id) : store.get('coy_ai_model_' + id)) || '';
  const isReady = () => {
    const id = provider();
    return id === 'custom' ? !!endpointOf(id) : !!keyOf(id);
  };

  const BASE_SYSTEM =
    'Anda AI Tutor di platform belajar COY (Clone of Yarsuy). Jawab dalam Bahasa Indonesia yang ringkas, ramah, dan akurat. ' +
    Markdown.RULES;

  /** System prompt AI Tutor: mentor natural + aturan ujian + format Markdown/Unicode + skema JSON Kuis CBT (on-demand). */
  const TUTOR_SYSTEM =
    'Anda AI Tutor di platform belajar COY (Clone of Yarsuy). Jawab dalam Bahasa Indonesia yang ringkas dan ramah, seperti mentor yang berdialog secara natural. ' +
    'Gunakan KONTEKS yang diberikan. Untuk soal ujian yang sedang berlangsung: JANGAN memberi jawaban final atau kunci; beri petunjuk bertahap dan pertanyaan pemandu. ' +
    'Untuk error compiler: jelaskan arti pesan, baris yang bermasalah, dan cara memperbaikinya. Untuk materi: jelaskan dengan contoh singkat. ' +
    'Bila pesan memuat bagian KUTIPAN YANG DIBALAS, pertanyaan siswa merujuk pada kutipan itu: jawab langsung terkait kutipan tersebut. ' +
    Markdown.RULES + ' ' + QuizBank.SCHEMA_PROMPT;

  /** Panggil LLM dan kembalikan { text, usage:{in,out,est}, provider, model }. Melempar Error bila backend/penyedia gagal. */
  async function callDetailed({ system = BASE_SYSTEM, prompt, history = [] }) {
    const id = provider();
    const model = modelOf(id);
    const messages = [...history, { role: 'user', text: prompt }];
    const body = { provider: id, model, key: keyOf(id), system, messages };
    if (id === 'custom') body.endpoint = endpointOf(id);
    const response = await COY.postApi('ai', body);
    if (response.status !== 'ok') throw new Error(response.message || 'Layanan AI tidak tersedia');
    const u = response.usage;
    const reported = !!u && Number.isFinite(u.input) && Number.isFinite(u.output);
    const usage = reported
      ? { in: u.input, out: u.output, est: false }
      : { in: Math.ceil((system.length + messages.reduce((n, m) => n + m.text.length, 0)) / 4), out: Math.ceil(String(response.text).length / 4), est: true };
    document.dispatchEvent(new CustomEvent('coy:ai-usage', { detail: { provider: id, model, usage: response.usage, system, messages, reply: response.text } }));
    return { text: response.text, usage, provider: id, model };
  }

  const call = async options => (await callDetailed(options)).text;

  const REVIEW_SYSTEM =
    'Anda pengajar yang membahas soal kuis untuk mahasiswa Teknik Informatika. Beri pembahasan singkat (maksimal sekitar 180 kata): ' +
    '1) jawaban yang benar beserta alasannya, 2) mengapa jawaban siswa benar/salah/kosong, 3) satu tips agar tidak salah lagi. ' +
    'Ini sesi review setelah ujian selesai, jadi boleh menyebut jawaban yang benar. ' + Markdown.RULES;

  /** Pembahasan satu soal untuk Quiz Review. */
  function explainQuestion(item) {
    const lines = [`SOAL ${item.no} (${item.type === 'mcq' ? 'pilihan ganda' : 'coding'}):`, item.promptText];
    if (item.snippet) lines.push('KODE PADA SOAL:\n' + item.snippet);
    if (item.type === 'mcq') {
      lines.push('PILIHAN: ' + item.options.join(' | '));
      lines.push('JAWABAN SISWA: ' + (item.userAnswer ?? '(tidak dijawab)'));
      lines.push('JAWABAN BENAR: ' + (item.correctAnswer ?? '(tidak ada kunci)'));
    } else {
      lines.push(`BAHASA: ${item.lang}`);
      lines.push('KODE SISWA:\n' + (item.userAnswer || '(kosong)'));
      if (item.rows && item.rows.length) lines.push('HASIL TES: ' + item.rows.map(r => `${r.test} → expected "${r.expected}", got "${r.got}" (${r.ok ? 'lulus' : 'gagal'})`).join('; '));
    }
    return call({ system: REVIEW_SYSTEM, prompt: lines.join('\n') });
  }

  return { call, callDetailed, explainQuestion, isReady, provider, BASE_SYSTEM, TUTOR_SYSTEM };
})();
