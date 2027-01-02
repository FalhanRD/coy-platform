# Security Policy

🇮🇩 **Bahasa Indonesia** · [🇬🇧 English](SECURITY.en.md)

Terima kasih sudah ikut menjaga COY tetap aman.

## Cara Lapor Celah Keamanan

**Jangan buka public issue** untuk masalah keamanan.  
Silakan kirim laporan secara privat lewat **GitHub Security Advisories** di tab **Security -> Report a vulnerability** pada repositori ini (boleh pakai **Bahasa Indonesia** atau **English**). Sertakan:

1. Penjelasan singkat celahnya dan bagian yang terdampak.
2. Langkah reproduksi sejelas mungkin (atau PoC sederhana).
3. Perkiraan dampaknya.

Laporan bakal dicoba ditanggapi maksimal dalam 7 hari.

## Prinsip Keamanan COY

- **Tidak ada secret di repo:** Semua password, token, dan API key server disimpan lewat file `.env` (di luar web root dan di-ignore Git) atau environment variable hosting.
- **BYOK untuk AI Tutor:** API key AI milik pengguna hanya disimpan di `localStorage` browser masing-masing dan tidak pernah disimpan di server. Output AI dibersihkan lewat DOMPurify sebelum masuk ke DOM.
- **Eksekusi kode dianggap tidak tepercaya:** Terminal menjalankan kode lewat sandbox eksternal; runner lokal cadangan dilengkapi batas panjang kode, timeout eksekusi singkat, rate limit per IP, blocklist dasar, dan folder kerja sementara yang otomatis dibersihkan.
- **Akses file konten ketat:** Pembacaan konten JSON dibatasi whitelist path dan dicek dengan `realpath` agar tidak bisa keluar dari folder data.
- **Tanpa database SQL:** Aplikasi tidak memakai server SQL eksternal untuk menyimpan akun atau konfigurasi, sehingga risiko SQL injection pada sisi backend tidak berlaku.
- **Admin terkunci & bisa dipindah:** Area kontrol admin wajib autentikasi, memakai rate limit ketat, pengecekan `Origin`, serta mendukung custom path lewat environment variable `COY_ADMIN_PATH`.

## Catatan untuk Self-Host / Deploy

- Pastikan document root server mengarah ke folder **`public/`**, bukan root proyek.
- Jangan pernah menaruh atau meng-commit file `.env` ke repositori.
- Wajib jalankan di balik **HTTPS** dan aktifkan proxy/rate limit di sisi CDN atau reverse proxy.
- Gunakan password admin yang panjang dan acak, lalu atur `COY_ADMIN_PATH` ke slug privat kalau repo bersifat publik.
- Untuk runner lokal di server publik, jalankan container sebagai non-root (lihat `Dockerfile`) dan batasi akses jaringan keluar.
