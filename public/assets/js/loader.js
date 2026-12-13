'use strict';

/**
 * CoyLoader: page loader COY (Page-Load #03). Dipakai untuk (1) load awal, (2) perpindahan halaman/rute/mode.
 * BUKAN untuk fetch biasa: request AI Tutor, runner kode, dan ping backend tidak memunculkan loader.
 * Data async pada rute yang valid (katalog kosong/hilang, soal demo) memakai start()/done() atau track() secara eksplisit;
 * setelah selesai, halaman menampilkan konten atau state kosongnya sendiri.
 *
 *   CoyLoader.start('label...', { immediate: true })   // wajib dipasangkan dengan done()
 *   CoyLoader.done()
 *   CoyLoader.track(promise, 'label...')               // start + done otomatis (sukses maupun gagal)
 *   const release = CoyLoader.hold('label...')         // seperti start, tetapi mengembalikan pelepas yang idempotent
 *   CoyLoader.ready()                                  // dipanggil app.js: melepas "tahan" boot
 *
 * Aturan anti-berkedip: tampil sekurangnya MIN_VISIBLE ms; start() tanpa immediate baru tampil setelah SHOW_DELAY ms;
 * penghitung tahan (busy) memastikan loader hanya menutup saat semua pekerjaan selesai; failsafe mencegah loader macet.
 */
window.CoyLoader = (() => {
  const SHOW_DELAY = 120;
  const MIN_VISIBLE = 450;
  const FAILSAFE = 12000;
  const BOOT_FAILSAFE = 8000;
  const now = () => (window.performance ? performance.now() : Date.now());
  const el = () => document.getElementById('coy-pageloader');

  const LABELS = [
    [/^\/quiz\/review/, 'menyiapkan hasil review...'],
    [/^\/quiz/, 'menyiapkan ruang ujian...'],
    [/^\/mode-kuis/, 'membuka mode kuis...'],
    [/^\/settings/, 'membuka pengaturan...'],
    [/^\/course\/(programming\/[^/]+|discrete)/, 'menyiapkan blueprint modul...'],
    [/^\/course/, 'menyiapkan materi...'],
    [/^\/(home)?\/?$/, 'memuat beranda...']
  ];

  let busy = 0;
  let visible = false;
  let shownAt = 0;
  let showTimer = 0;
  let hideTimer = 0;
  let failsafe = 0;
  let bootHold = false;

  function labelFor(target) {
    if (target instanceof Element) {
      const explicit = target.closest('[data-loader-label]');
      if (explicit) return explicit.getAttribute('data-loader-label').trim().toLowerCase();
      try { target = new URL(target.href, location.href).pathname; } catch { target = ''; }
    }
    const path = String(target || '');
    const hit = LABELS.find(([pattern]) => pattern.test(path));
    return hit ? hit[1] : 'memuat halaman...';
  }

  function setLabel(text) {
    const label = document.getElementById('coy-loader-label');
    if (label && text) label.textContent = String(text).trim().toLowerCase();
  }

  function restartSync(node) {
    node.classList.remove('is-active');
    void node.offsetWidth; // paksa reflow agar siklus 2.8s dimulai serempak dari 0%
    node.classList.add('is-active');
  }

  function reveal() {
    if (document.body.hasAttribute('data-boot')) document.body.removeAttribute('data-boot');
  }

  function show() {
    clearTimeout(hideTimer);
    const node = el();
    if (!node || visible) return;
    visible = true;
    shownAt = now();
    restartSync(node);
  }

  function hide() {
    visible = false;
    const node = el();
    if (node) node.classList.remove('is-active');
    reveal();
  }

  function reset() {
    busy = 0;
    bootHold = false;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    clearTimeout(failsafe);
    showTimer = 0;
    hide();
  }

  const arm = ms => { clearTimeout(failsafe); failsafe = setTimeout(reset, ms); };

  function start(text, options = {}) {
    busy++;
    setLabel(text);
    clearTimeout(hideTimer);
    if (!visible) {
      if (options.immediate) show();
      else if (!showTimer) showTimer = setTimeout(() => { showTimer = 0; if (busy > 0) show(); }, SHOW_DELAY);
    }
    arm(bootHold ? BOOT_FAILSAFE : FAILSAFE);
  }

  function done() {
    if (busy === 0) return;
    busy--;
    if (busy > 0) return;
    clearTimeout(showTimer);
    showTimer = 0;
    clearTimeout(failsafe);
    if (!visible) { reveal(); return; }
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (busy === 0) hide(); }, Math.max(0, MIN_VISIBLE - (now() - shownAt)));
  }

  /** Tahan loader dan kembalikan fungsi pelepas (aman dipanggil berkali-kali); dipakai agar pemuatan yang dibatalkan tidak menggantung. */
  function hold(text, options) {
    start(text, options);
    let released = false;
    return () => { if (!released) { released = true; done(); } };
  }

  /** Jalankan loader selama promise berjalan; error tetap menjadi urusan pemanggil (state kosong/galat ditampilkan halaman). */
  function track(promise, text, options) {
    const release = hold(text, options);
    Promise.resolve(promise).then(release, release);
    return promise;
  }

  /** app.js memanggil ini setelah rute awal ditentukan; boot dilepas setelah halaman juga selesai dimuat (window.load). */
  function ready() {
    if (!bootHold) return;
    bootHold = false;
    if (document.readyState === 'complete') done();
    else window.addEventListener('load', done, { once: true });
  }

  // Boot: layout merender loader dengan class is-active dan body[data-boot]; tahan sampai ready().
  if (document.body && document.body.hasAttribute('data-boot')) {
    bootHold = true;
    busy = 1;
    visible = !!(el() && el().classList.contains('is-active'));
    shownAt = now();
    arm(BOOT_FAILSAFE);
  }

  // Navigasi penuh (bukan SPA), mis. dari halaman 404: tampilkan loader selama browser berpindah halaman.
  document.addEventListener('click', event => {
    const link = event.target.closest && event.target.closest('a[href]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const href = link.getAttribute('href') || '';
    if (!href || href.startsWith('#') || /^(javascript|mailto|tel):/i.test(href)) return;
    if (link.origin !== location.origin || (link.pathname === location.pathname && link.search === location.search)) return;
    setTimeout(() => { if (!event.defaultPrevented) start(labelFor(link), { immediate: true }); }, 0);
  });

  // Kembali dari bfcache: pastikan loader tidak tertinggal aktif.
  window.addEventListener('pageshow', event => { if (event.persisted) reset(); });

  return { start, done, hold, track, ready, reset, labelFor, isVisible: () => visible };
})();
