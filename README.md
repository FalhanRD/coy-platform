# COY — Clone of Yarsuy

Platform belajar pemrograman dan matematika diskrit + simulasi ujian CBT. PHP + Vanilla JS, satu server (frontend dan backend dalam satu proyek).

## Struktur

```
coy-platform/
├── public/                 satu-satunya folder yang diakses browser (web root)
│   ├── index.php           front controller
│   ├── .htaccess           clean URL + header keamanan (Apache)
│   └── assets/
│       ├── css/            global, loader, 404, home, quiz-mode, quiz-cbt, ai-tutor, course/{hub,discrete-lab}
│       ├── js/             loader, error, app, markdown, ai-service, ai-tutor, quiz-review, course/{reader,manager,discrete-lab}
│       └── img/            favicon.svg (logo), favicon-32.png, favicon.ico, apple-touch-icon.png
├── src/                    kode internal (di luar web root)
│   ├── routes.php          route dinamis + renderer halaman + 404
│   ├── api/                _common, runner (pilih engine eksekusi), ai (proxy LLM), content (baca JSON aman)
│   ├── services/           OnlineCompilerClient (runner utama Terminal), LocalRunner (cadangan + Quiz Mode)
│   ├── components/         navbar.php (termasuk panel AI Tutor), footer.php
│   └── views/              home, quiz, quiz-mode, 404, course/{hub, programming, discrete}
├── storage/
│   ├── data/               demo-questions.json, course/catalog.json, course/programming/<bahasa>/, course/discrete/
│   ├── ratelimit/          hitungan rate limit Terminal per IP (harus bisa ditulis)
│   └── temp/               folder kerja runner (dibersihkan otomatis)
├── scripts/start.bat       peluncur Windows
├── Dockerfile, .dockerignore, .env.example, .gitignore, .editorconfig
└── CHANGELOG.md, LICENSE, SECURITY.md, README.md
```

## Menjalankan
- Windows: klik dua kali `scripts/start.bat` (butuh PHP di PATH; JDK, Python, g++ opsional; ekstensi `sqlite3` PHP untuk SQL).
- Manual: `php -S localhost:8000 -t public public/index.php` lalu buka http://localhost:8000/home
- Docker: `docker build -t coy . && docker run -p 8000:8000 coy`
- Apache: arahkan `DocumentRoot` ke folder `public/` (`.htaccess` sudah menyertakan rewrite).
- Nginx: lihat di bawah.

```
root /path/coy-platform/public;
location / { try_files $uri /index.php?$query_string; }
location ~ /\.(?!well-known) { deny all; }
location ~ \.php$ { include fastcgi_params; fastcgi_pass unix:/run/php/php-fpm.sock; fastcgi_param SCRIPT_FILENAME $document_root/index.php; }
```

## Eksekusi kode
| Fitur | Engine |
|---|---|
| Terminal "Try it Yourself" (`source: "terminal"`) | OnlineCompiler.io; runner lokal hanya sebagai cadangan darurat |
| Quiz Mode | Runner lokal |

Isi `COMPILER_API_KEY` di `.env` (butuh ekstensi PHP `curl`), lalu uji dengan `php scripts/test-onlinecompiler.php` (memakai 5 run kuota). Kolom `engine` pada respons `/api/run` bernilai `onlinecompiler` atau `local_fallback`; alasan fallback dicatat di error log PHP.

Fallback terjadi hanya bila key kosong/`xxx`, cURL gagal atau timeout (15 detik), HTTP 401/403/429/5xx, atau respons tidak valid. Error pada kode pengguna tidak memicu fallback. Terminal dibatasi 15 KB, 20 permintaan/menit per IP, dan hanya menerima Origin/Referer `tarocoy.my.id`, `www.tarocoy.my.id`, `localhost`, `127.0.0.1` (ubah `ALLOWED_HOSTS` di `src/api/_common.php`).

## Rute
| Path | Halaman |
|---|---|
| `/home` | Beranda: upload kuis, pilihan durasi, pengaturan lanjutan |
| `/course` | Mode Materi: Course Hub |
| `/course/programming` | Daftar bahasa (Grid/List, pencarian, filter, terakhir dibuka) |
| `/course/programming/<java\|python\|cpp\|sql>[/<modul>]` | Ruang belajar |
| `/course/discrete[/<topik>]` | Matematika Diskrit: materi + 6 Visual Lab |
| `/mode-kuis`, `/quiz`, `/quiz/<slug>` | Mode Kuis dan ujian CBT |
| `/api/run`, `/api/ai`, `/api/health`, `/api/content?path=...` | Backend |
| `/sillabus`, `/course/ddp`, `/course/diskrit` | Alias lama (301) |

Alamat lain menampilkan halaman 404.

## Mode Materi
- **Pembaca**: sidebar dengan accordion per tingkat + pencarian, tombol sembunyikan panel (status tersimpan), Module Bar saat panel tersembunyi, Mode Fokus (`Esc` untuk keluar), breadcrumb, dan navigasi Sebelumnya/Selanjutnya.
- **5 bagian per modul**: Konsep & Analogi, Anatomi Sintaks, Contoh bertab dengan Output Terminal (`Ctrl + Enter` menjalankan), Jebakan Umum (Salah vs Benar), Mini Challenge dengan tombol Lihat Kunci & Pembahasan.
- **Data lazy**: `index.json` dimuat saat bahasa dibuka, file modul diambil saat diklik dan disimpan di `moduleCache`.
- **Tanya AI**: `window.openAiTutorWithContext(payload)` membuka AI Tutor, menampilkan chip konteks (bisa dihapus), dan menyisipkan konteks ke setiap permintaan chat.
- **Progres**: kursus pemrograman tidak memakai penanda selesai. Matematika Diskrit memakai "Tandai Paham" (ubah `tracking` di `catalog.json` menjadi `"none"` untuk mematikannya).

## Quiz Review
Setelah **Selesai**, halaman Hasil & Review menampilkan skor, jumlah Benar/Salah/Tidak Dijawab, filter, matriks nomor soal, dan kartu bedah soal (Jawaban Kamu vs Jawaban Benar). Tombol **Lihat Pembahasan AI** muncul hanya bila API key AI sudah diisi; pembahasan dibuat per soal saat diklik, tidak masuk riwayat chat AI Tutor, dan disimpan di riwayat kuis (`coy_quiz_history` di `localStorage`).

## AI Tutor
Panel kanan (tombol AI Tutor di navbar): **Settings** (provider Gemini, OpenAI, Claude, DeepSeek; model; API key; tema Light atau Glassmorphism), **Chat History**, **New Conversation**, **Token Usage & Cost**. Balasan dirender dengan `marked` + `DOMPurify`. System prompt melarang LaTeX dan delimiter dolar; simbol ditulis langsung dengan Unicode (≤ ≥ ≠ × ÷ ∈ ∉ ∀ ∃ → ↔ ∧ ∨ ¬ ² ³). Server tidak menyimpan API key; key dikirim ke `/api/ai` lalu diteruskan ke penyedia.

## Menambah konten
1. Daftarkan kursus/bahasa di `storage/data/course/catalog.json`.
2. Buat `index.json` (judul, deskripsi, `modules[]` berisi `slug`, `title`, `level`, `group`, `file`) di folder yang ditunjuk.
3. Satu file JSON per modul: `concept`, `anatomy`, `examples[]` (kode disimpan sebagai array baris), `pitfalls[]`, `challenge`, `quiz[]`.

## Keamanan
Lihat `SECURITY.md`. Ringkas: runner lokal memakai timeout 4 detik, blocklist API berbahaya, rate limit, dan folder kerja sementara; `/api/content` hanya membaca `.json` dari `storage/data/` dengan whitelist path. Blocklist bukan sandbox: untuk produksi publik jalankan di container non-root tanpa jaringan keluar.
