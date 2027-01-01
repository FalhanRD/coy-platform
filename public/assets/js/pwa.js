(() => {
  'use strict';

  // Registrasi Service Worker (hanya di HTTPS atau localhost/127.0.0.1).
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }

  let deferredPrompt = null;

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIos = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent || '') && !window.MSStream;

  function renderPwaState() {
    const btn = document.getElementById('st-pwa-install');
    const note = document.getElementById('st-pwa-note');
    const status = document.getElementById('st-pwa-status');
    if (!btn || !note || !status) return;

    if (isStandalone()) {
      btn.hidden = true;
      status.hidden = false;
      status.textContent = 'Sudah Terpasang';
      status.className = 'st-pwa-pill is-installed';
      note.textContent = 'COY sudah terpasang di perangkat ini. Konten dan cache bakal update sendiri.';
      return;
    }

    if (deferredPrompt) {
      btn.hidden = false;
      btn.disabled = false;
      status.hidden = true;
      note.textContent = 'Bisa dipasang langsung di perangkat ini. Kapan aja mau install, tinggal klik tombol di bawah.';
      return;
    }

    if (isIos()) {
      btn.hidden = true;
      status.hidden = false;
      status.textContent = 'Panduan iOS';
      status.className = 'st-pwa-pill';
      note.textContent = 'Di Safari iPhone/iPad: tekan tombol Bagikan (Share), lalu pilih "Tambah ke Layar Utama".';
      return;
    }

    btn.hidden = true;
    status.hidden = false;
    status.textContent = 'Lewat Browser';
    status.className = 'st-pwa-pill';
    note.textContent = 'Klik ikon install di address bar Chrome/Edge, atau buka menu browser lalu pilih "Install COY".';
  }

  window.addEventListener('beforeinstallprompt', event => {
    // Cegah popup bawaan browser muncul tiba-tiba; tampilkan tombol hanya di /settings.
    event.preventDefault();
    deferredPrompt = event;
    renderPwaState();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    renderPwaState();
  });

  document.addEventListener('DOMContentLoaded', () => {
    renderPwaState();
    const btn = document.getElementById('st-pwa-install');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      btn.disabled = true;
      try {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch {}
      deferredPrompt = null;
      renderPwaState();
    });
  });
})();
