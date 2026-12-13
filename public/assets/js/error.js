'use strict';
// Halaman error (404) tidak memuat app.js: render ikon Lucide lalu lepaskan tahan boot loader.
if (window.lucide) window.lucide.createIcons();
if (window.CoyLoader) window.CoyLoader.ready();
