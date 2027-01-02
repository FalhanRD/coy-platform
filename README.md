<div align="center">

<img src="docs/screenshots/hero.png" alt="COY - Platform kuis interaktif & belajar bareng" width="100%" />

# COY

🇮🇩 **Bahasa Indonesia** · [🇬🇧 English](README.en.md)

Platform belajar interaktif & simulasi ujian CBT untuk berbagai mata kuliah, mulai dari pemrograman, matematika diskrit, hingga topik lainnya. PHP + Vanilla JS, satu server (frontend dan backend dalam satu proyek).

[![Live Site](https://img.shields.io/badge/Live-tarocoy.my.id-059669?style=for-the-badge)](https://tarocoy.my.id)
[![PHP](https://img.shields.io/badge/PHP-8.x-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![JavaScript](https://img.shields.io/badge/Vanilla_JS-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/)
[![PWA](https://img.shields.io/badge/PWA-Beta-0f766e?style=for-the-badge)](https://tarocoy.my.id/settings)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate?style=for-the-badge)](LICENSE)

[Buka Web Live](https://tarocoy.my.id) · [Fitur Unik](#yang-bikin-coy-beda) · [Desktop](#tampilan-desktop) · [Mobile](#tampilan-mobile) · [Status Materi](#status-materi) · [Keamanan](SECURITY.md)

</div>

---

## Yang Bikin COY Beda

- **Kuis CBT & Pembahasan AI:** Upload soal `.json` ke ring basket (atau pakai soal demo). Kalau API key AI nyambung, tiap soal di halaman review bisa dicek pakai **Lihat Pembahasan AI**.
- **AI Tutor (BYOK):** Panel kanan kontekstual buat Gemini, OpenAI, Claude, dan DeepSeek. Key nggak disimpan di server.
- **Study Heatmap & Flex Card:** Heatmap belajar harian + kartu share `9:16` lokal (`1080×1920`). Bisa dimatikan lewat Settings kalau mau lebih ringan.
- **3 Gaya Navigasi Mobile:** Pilih **Hamburger**, **Floating Capsule**, atau **Center Orb**, plus auto-hide saat scroll.
- **6 Visual Lab Diskrit:** Logika proposisi, tabel kebenaran, pembuktian, matriks, relasi, sampai graf.
- **Video per Bab (Auto-Stop):** Video pilihan sudah dipotong ke menit babnya (`start–end`) dan *lazy-load*.
- **Mode Fokus & Terminal:** Fullscreen penuh di desktop (mirip `Fn+F11`), plus terminal "Try it Yourself" (`Ctrl + Enter`).
- **PWA Beta:** Bisa di-install ke layar utama lewat Settings (tanpa popup spam) dengan halaman offline cadangan.

## Tampilan Desktop

<p align="center">
  <img src="docs/screenshots/desktop-quiz-ai.png" alt="Generator Kuis CBT, Study Heatmap, dan Pembahasan AI" width="100%" />
</p>
<p align="center">
  <img src="docs/screenshots/desktop-ai-tutor.png" alt="AI Tutor Kontekstual saat API Key Tersambung" width="100%" />
</p>
<p align="center">
  <img src="docs/screenshots/desktop-labs-code.png" alt="6 Visual Lab Matematika Diskrit dan Kurikulum Multi-Bahasa" width="100%" />
</p>

## Tampilan Mobile

<img src="docs/screenshots/mobile-showcase.png" alt="Tampilan Mobile COY: Flex Card 9:16, 3 Gaya Navigasi, dan Video Auto-Stop" width="100%" />

## Status Materi

| Kursus / Track | Jumlah Modul | Video Pembelajaran | Status |
| :--- | :--- | :--- | :--- |
| **Matematika Diskrit** | 12 topik + 6 Visual Lab | Belum ada | `Live` |
| **Java** | 18 modul (Dasar & OOP) | 18 / 18 modul (`Kelas Terbuka`, `PZN`, `Bro Code`) | `Live` |
| **Python** | 15 modul (Dasar sampai File I/O) | 15 / 15 modul (`Kelas Terbuka`, `PZN`) | `Live` |
| **Rust** | 23 modul (Dasar sampai Smart Pointers) | 23 / 23 bab (`Programmer Zaman Now`) | `Live` |
| **C++** | 5 modul live (10 modul lagi disiapkan) | Segera menyusul | `Upcoming` |
| **SQL** | 6 modul live (12 modul lagi disiapkan) | Segera menyusul | `Upcoming` |

## Stack

- **Backend:** PHP 8 (satu front controller, tanpa framework berat)
- **Frontend:** Vanilla JS, CSS modular, CodeMirror (lazy-load), Lucide Icons
- **Eksekusi Kode:** OnlineCompiler API + runner lokal cadangan (SQLite3 in-memory untuk SQL)
- **Penyimpanan:** File JSON statis + Upstash Redis (opsional untuk sinkronisasi statistik dan konfigurasi)
- **Deploy:** Wasmer Edge + proxy Cloudflare

## Cara Jalanin di Lokal

```bash
git clone https://github.com/FalhanRD/coy-platform.git
cd coy-platform
cp .env.example .env
php -S localhost:8000 -t public public/index.php
```

Buka `http://localhost:8000/home`.  
Di Windows, kamu juga bisa langsung klik dua kali `scripts/start.bat`.

Kalau mau pakai Docker:

```bash
docker build -t coy .
docker run -p 8000:8000 coy
```

Apache cukup arahkan `DocumentRoot` ke folder `public/` (`.htaccess` sudah menyertakan rewrite). Untuk **Nginx**:

```nginx
root /path/coy-platform/public;
location / { try_files $uri /index.php?$query_string; }
location ~ /\.(?!well-known) { deny all; }
location ~ \.php$ {
  include fastcgi_params;
  fastcgi_pass unix:/run/php/php-fpm.sock;
  fastcgi_param SCRIPT_FILENAME $document_root/index.php;
}
```

## Eksekusi Kode

| Fitur | Engine |
| :--- | :--- |
| Terminal "Try it Yourself" (`source: "terminal"`) | OnlineCompiler.io; runner lokal hanya sebagai cadangan darurat |
| Quiz Mode | Runner lokal |

Isi `COMPILER_API_KEY` di `.env` (butuh ekstensi PHP `curl`), lalu uji dengan `php scripts/test-onlinecompiler.php` (memakai 5 run kuota). Fallback ke runner lokal hanya terjadi kalau key kosong/`xxx`, cURL gagal atau timeout (15 detik), HTTP 401/403/429/5xx, atau respons tidak valid. Error pada kode pengguna tidak memicu fallback.

Terminal dibatasi 15 KB, 20 permintaan/menit per IP, dan hanya menerima Origin/Referer dari daftar `ALLOWED_HOSTS` di `src/api/_common.php`.

## Rute Publik

| Path | Halaman |
| :--- | :--- |
| `/home` | Beranda: generator kuis CBT, pilihan durasi, Study Activity & Flexing |
| `/course` | Mode Materi: Course Hub |
| `/course/programming` | Daftar bahasa (Grid/List, pencarian, filter, terakhir dibuka) |
| `/course/programming/<java\|python\|cpp\|sql\|rust>[/<modul>]` | Ruang belajar + video per bab + Terminal |
| `/course/discrete[/<topik>]` | Matematika Diskrit: materi + 6 Visual Lab |
| `/mode-kuis`, `/quiz`, `/quiz/<slug>` | Mode Kuis dan ujian CBT |
| `/settings` | Profil pengguna, toggle Flexing Beta, PWA Beta, & navigasi mobile |
| `/sillabus`, `/course/ddp`, `/course/diskrit` | Alias lama (301) |

Alamat lain otomatis menampilkan halaman 404.

## Struktur

```text
coy-platform/
│
├── public/                       # web root (diakses browser)
│   ├── index.php                 # front controller
│   ├── .htaccess                 # clean URL + header keamanan (Apache)
│   ├── manifest.webmanifest      # manifest PWA (install ke HP/desktop)
│   ├── sw.js                     # service worker (cache + offline fallback)
│   ├── offline.html              # halaman cadangan saat offline
│   └── assets/
│       ├── css/
│       │   └── global, loader, 404, home, quiz-mode, quiz-cbt,
│       │       ai-tutor, settings, admin, course/{hub,discrete-lab}
│       ├── js/
│       │   └── loader, error, app, markdown, pwa, ai-service,
│       │       ai-tutor, quiz-review, flexing, admin,
│       │       course/{reader,manager,discrete-lab}
│       └── img/
│           └── favicon.{svg,ico}, favicon-32.png, apple-touch-icon.png,
│               icon-{192,512}.png, admin-icon.svg, qr-coy.svg,
│               lang/{java,python,cpp,sql,rust}.svg
│
├── src/                          # kode internal (di luar web root)
│   ├── routes.php                # route dinamis + renderer + 404
│   ├── api/
│   │   └── _common, runner, ai, content, admin
│   ├── services/
│   │   └── OnlineCompilerClient, LocalRunner, CompilerStats,
│   │       CourseStore, KvStore, SiteConfig, VisitorTracker, WasmerClient
│   ├── components/
│   │   └── navbar.php, footer.php, loader.php,
│   │       flexing-cards.php, study-studio.php
│   └── views/
│       └── home, quiz, quiz-mode, settings, maintenance, 404, admin,
│           course/{hub,programming,discrete,_reader-start,_reader-end}
│
├── storage/
│   ├── data/
│   │   └── demo-questions.json, course/catalog.json,
│   │       course/programming/<bahasa>/, course/discrete/
│   ├── ratelimit/                # hitungan rate limit per IP
│   └── temp/                     # folder kerja runner (auto-clean)
│
├── docs/screenshots/             # mockup preview untuk README
├── scripts/                      # start.bat, test-onlinecompiler.php
│
├── Dockerfile, .dockerignore, .env.example,
│   .gitignore, .editorconfig, app.yaml, wasmer.toml
└── CHANGELOG.md, LICENSE, SECURITY.md, SECURITY.en.md, README.md, README.en.md
```

## Kontribusi & Lisensi

Pull request dan laporan bug selalu terbuka lewat branch `staging` sebelum masuk ke `main`.  
Untuk laporan celah keamanan, baca dulu [SECURITY.md](SECURITY.md) dan **jangan** buka issue publik.

Dirilis di bawah lisensi [MIT](LICENSE) · Dibuat oleh [@FalhanRD](https://github.com/FalhanRD).
