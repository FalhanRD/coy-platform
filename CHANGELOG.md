# Changelog

## Terminal memakai OnlineCompiler.io sebagai runner utama
- `src/services/OnlineCompilerClient.php` (utama) dan `LocalRunner.php` (cadangan darurat, sekaligus runner Quiz Mode).
- Terminal: validasi POST + Origin/Referer, kode maks. 15 KB, rate limit 20/menit per IP (`storage/ratelimit/`), field `engine` pada respons.
- `COMPILER_API_KEY` di `.env`; akses dotfile, `src/`, dan `storage/` diblokir juga di router dan `.htaccess`.

## Polish: ukuran PFP & jarak AI Tutor ke PFP/hamburger
- PFP top navbar 36px (desktop) / 32px (mobile), Center Orb 32px; Floating tetap •••. Jarak tombol AI Tutor ke PFP/hamburger 16px (desktop) / 14px (mobile).


## Polish: PFP ringkas di top navbar & Center Orb; Floating tetap •••
- Tombol More Floating kembali ikon standar (slot img & has-pfp dihapus). PFP hanya di hamburger top navbar (28px desktop / 24px mobile) dan Center Orb (26px), lingkaran bersih tanpa frame.


## Polish: PFP navigasi lingkaran penuh tanpa frame
- `.has-pfp` tanpa border/outline/shadow/background/padding; foto 38px `border-radius: 9999px`; Center Orb memakai `.pfp-on` (lingkaran 38px tanpa ring).


## Fix: PFP pada tombol hamburger & More
- Slot `<img class="nav-pfp-avatar">` + `data-default-icon` di `#btn-console` dan `#coy-dock-more-btn`; `window.syncNavbarAvatar()` membaca `coy_profile` (juga dipanggil saat load, `storage`, `coy:profile`, dan pratinjau draf Settings).


## Study COY Studio — fix scroll chaining mobile
- Backdrop 100dvh + overscroll-behavior none; kartu modal jadi bottom-sheet flex (maks 92dvh) dengan header diam dan body scroll internal (overscroll contain, safe-area). html & body dikunci saat modal terbuka dan dipulihkan saat ditutup (X, backdrop, Escape).


## Study COY Studio — perbaikan bug & polish UI
- Foto profil/username dibaca langsung dari localStorage (`coy_profile`); canvas digambar ulang saat modal dibuka, saat Image.onload, dan saat profil disimpan (event `coy:profile` / `storage`). Fallback monogram "CO".
- Study Quote: tab Auto Pool hanya menampilkan kutipan acak + Next; tab Custom hanya dua input. Penyebab bug: `display:flex/grid` mengalahkan atribut `hidden`. Canvas memisahkan sumber teks, sitasi custom otomatis `(Nama, Tahun)` tanpa kurung ganda.
- Header kartu: sub-label "Study COY" dihapus, @username sejajar tengah dengan avatar. Footer: `tarocoy.my.id` + qr-coy.svg.
- Custom Photo Background (upload, hapus, Dim 10–85%, Blur 0–16px, kontras teks otomatis).
- Card Theme & Quick Presets sebagai accordion (terbuka di desktop, terlipat di mobile); 8 Quick Presets di atas tombol aksi.
- Color Mood 7 pilihan, Font Color 6 swatch + pemilih Hex manual; tombol Copy PNG / Save PNG / Post Story.


## Pembaruan lanjutan UI/UX, navigasi mobile & Study Flexing
- Reader: kunci scroll latar saat drawer Daftar Modul terbuka (mobile), skeleton shimmer saat memuat/berpindah modul, tabel sintaks jadi kartu bertumpuk (data-label) di mobile, footer Prev/Next simetris.
- Settings: username @handle, toggle Flexing & Recent Activity (Beta), 3 tata letak navigasi mobile (Hamburger, Floating, Center Orb), sembunyikan navigasi saat scroll, tombol Simpan Perubahan.
- Beranda full-width (Generator CBT + Study Activity + Recent Activity), halaman /flexing khusus mobile.
- Heatmap dengan auto-tracking & tooltip hover/tap; Study COY Studio (Flex Card) dengan QR dari public/assets/img/qr-coy.svg.


Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/).

## [2.0.0] - 2026-12-07
### Added
- Struktur produksi: `public/` (web root), `src/` (routes, API, komponen, view), `storage/` (data dan folder kerja), `scripts/`.
- Route dinamis `src/routes.php` dengan halaman 404 dan alias lama (`/sillabus`, `/course/ddp`, `/course/diskrit`).
- Daftar bahasa dengan *view switcher* ikon (Grid/List), pencarian, filter tingkat, dan banner "Terakhir dibuka".
- Pembaca materi: sidebar yang bisa disembunyikan, Module Bar, Mode Fokus (Esc), accordion per tingkat, pencarian modul, breadcrumb, navigasi Sebelumnya/Selanjutnya, drawer di mobile.
- Konten per modul (`index.json` + satu file per modul, dimuat lazy) dengan 5 bagian: Konsep & Analogi, Anatomi Sintaks, Contoh bertab + Output Terminal, Jebakan Umum (Salah vs Benar), Mini Challenge.
- Quiz Review: skor, statistik, filter, matriks nomor soal, kartu bedah soal, pembahasan AI inline on-demand yang di-cache, riwayat di `localStorage`.
- `markdown.js` (marked + DOMPurify + Unicode math) dan `ai-service.js`.
- Endpoint `/api/content` dengan whitelist path; `/api/health`, `/api/run`, `/api/ai`.
- `SECURITY.md`, `LICENSE`, `.editorconfig`, `.gitignore`.

### Changed
- Branding "Clone of Yarsuyyy" menjadi "Clone of Yarsuy"; logo navbar memakai `favicon.svg`.
- Warna bottom bar global menjadi `#7ACAB0` dengan teks gelap.
- Runner kode dipecah dari `evaluator.php` menjadi `src/api/runner.php` (timeout 4 detik, blocklist, rate limit, pembersihan folder kerja) dan `src/api/ai.php`.
- `Dockerfile` memakai document root `public/` dan sistem berkas read-only kecuali `storage/temp`.
- `jalankan.bat` menjadi `scripts/start.bat`.

### Removed
- Tombol dan pelacakan "Tandai Selesai" pada kursus pemrograman.
- `evaluator.php`, `router.php`, `index.php` di akar proyek.

## [1.1.0] - 2026-12-06
### Added
- Mode Materi bergaya Course Hub, kursus Matematika Diskrit dengan 6 Visual Lab, dan sinkronisasi tombol "Tanya AI" lewat `openAiTutorWithContext`.
