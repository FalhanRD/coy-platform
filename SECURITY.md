# Kebijakan Keamanan COY

## Melaporkan kerentanan
Jangan membuka issue publik untuk celah keamanan. Kirim laporan privat ke pemelihara proyek (isi kontak di repositori Anda)
dengan langkah reproduksi, versi, dan dampak. Kami berusaha menanggapi dalam 7 hari.

## Model ancaman
COY menjalankan kode yang ditulis pengguna (Java, Python, C++, SQL) di server. Anggap setiap kode sebagai **tidak tepercaya**.

Terminal "Try it Yourself" mengirim kode ke layanan pihak ketiga **OnlineCompiler.io** (kode, stdin, dan output tercatat di riwayat akun pemilik API key). Endpoint ini dibatasi: POST saja, cek Origin/Referer (bisa dipalsukan klien non-browser), kode maksimal 15 KB, 20 permintaan per menit per IP. `COMPILER_API_KEY` hanya ada di server.

Lapisan runner lokal (`src/services/LocalRunner.php`; dipakai Quiz Mode dan fallback):
1. Batas panjang kode (20.000 karakter), jumlah input, dan ukuran output.
2. Timeout eksekusi 4 detik, ditambah `prlimit` (CPU, memori, ukuran file) bila tersedia.
3. Blocklist API berbahaya per bahasa (proses OS, jaringan, file di luar folder kerja, refleksi, `#include` berkas).
4. Folder kerja unik di `storage/temp/` yang selalu dihapus (plus pembersihan folder basi).
5. Rate limit 40 permintaan per menit per IP (Quiz Mode).

Request tanpa `source: "terminal"` memakai jalur Quiz Mode, jadi runner lokal tetap bisa dipanggil langsung; amankan seperti di bawah.

**Blocklist bukan sandbox.** Penyaring berbasis pola dapat dilewati oleh penyerang yang gigih. Untuk produksi publik wajib:
- jalankan di container non-root (lihat `Dockerfile`) dengan sistem berkas read-only kecuali `storage/temp`,
- batasi jaringan keluar dari container (egress deny, kecuali `api.onlinecompiler.io` dan penyedia AI) dan batasi CPU/memori/PID dari sisi orkestrator,
- set `COY_TOKEN` bila backend tidak untuk umum,
- pertimbangkan layanan eksekusi terpisah (gVisor, Firecracker, atau Judge0) bila sasaran Anda adalah pengguna anonim.

## Endpoint konten
`/api/content` hanya melayani `.json` dari `storage/data/` dengan whitelist path (huruf, angka, `-`, `_`, `/`) dan pengecekan
`realpath` terhadap folder induk, sehingga `..`, path absolut, dan symlink keluar tidak dapat dibaca.

## API key AI
Kunci milik pengguna disimpan di `localStorage` browser dan hanya diteruskan lewat `/api/ai` ke penyedia yang dipilih; server tidak
menyimpannya. Konten yang dirender dari AI melewati DOMPurify sebelum masuk ke DOM.

## Daftar periksa deploy
- Document root = `public/` (jangan arahkan ke akar proyek).
- `.env` berada di akar proyek, bukan di `public/`, dan tidak di-commit.
- HTTPS aktif; header keamanan di `public/.htaccess` (atau padanannya di Nginx) terpasang.
- `COMPILER_API_KEY` diisi di `.env` atau environment variable server.
- Di belakang reverse proxy/CDN, pastikan `REMOTE_ADDR` berisi IP asli pengunjung (mis. `mod_remoteip`), agar rate limit tidak dibagi semua orang.
- `storage/ratelimit/` dapat ditulis oleh user server web.
- `storage/temp/` dapat ditulis oleh user server web dan tidak dapat diakses dari browser.
