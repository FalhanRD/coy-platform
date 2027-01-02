<div align="center">

<img src="docs/screenshots/en/hero.png" alt="COY - Interactive learning and CBT quiz platform" width="100%" />

# COY

[🇮🇩 Bahasa Indonesia](README.md) · 🇬🇧 **English**

An interactive learning & CBT exam simulation platform for multiple subjects, from programming and discrete math to other topics. PHP + Vanilla JS, single server (frontend and backend in one project).

[![Live Site](https://img.shields.io/badge/Live-tarocoy.my.id-059669?style=for-the-badge)](https://tarocoy.my.id)
[![PHP](https://img.shields.io/badge/PHP-8.x-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![JavaScript](https://img.shields.io/badge/Vanilla_JS-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/)
[![PWA](https://img.shields.io/badge/PWA-Beta-0f766e?style=for-the-badge)](https://tarocoy.my.id/settings)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate?style=for-the-badge)](LICENSE)

[Open Live Site](https://tarocoy.my.id) · [Highlights](#what-makes-coy-different) · [Desktop](#desktop-preview) · [Mobile](#mobile-preview) · [Course Status](#course-status) · [Security](SECURITY.en.md)

</div>

---

## What Makes COY Different

- **CBT Quizzes & AI Explanations:** Drop a `.json` question file into the basketball hoop (or try the demo set). With an AI API key connected, every review card gets a **Lihat Pembahasan AI** button.
- **Contextual AI Tutor (BYOK):** Slide-out right panel supporting Gemini, OpenAI, Claude, and DeepSeek. Keys stay in your browser, never on the server.
- **Study Heatmap & Flex Card:** Daily study heatmap + local `9:16` share card (`1080×1920`). Toggle it off in Settings to keep things extra light.
- **3 Mobile Navigation Styles:** Pick **Hamburger**, **Floating Capsule**, or **Center Orb**, with auto-hide on scroll.
- **6 Discrete Math Visual Labs:** Propositional logic, truth tables, proofs, matrices, relations, and graph theory.
- **Chapter-Trimmed Videos (Auto-Stop):** Hand-picked videos trimmed to exact chapter timestamps (`start–end`) with lazy loading.
- **Focus Mode & Live Terminal:** True fullscreen on desktop (like `Fn+F11`), plus a "Try it Yourself" terminal (`Ctrl + Enter`).
- **PWA Beta:** Install straight from Settings (no popup spam) with an offline fallback page.

## Desktop Preview

<p align="center">
  <img src="docs/screenshots/en/desktop-quiz-ai.png" alt="CBT Quiz Generator, Study Heatmap, and AI Review" width="100%" />
</p>
<p align="center">
  <img src="docs/screenshots/en/desktop-ai-tutor.png" alt="Contextual AI Tutor with API key connected" width="100%" />
</p>
<p align="center">
  <img src="docs/screenshots/en/desktop-labs-code.png" alt="6 Discrete Math Visual Labs and Multi-Language Curriculum" width="100%" />
</p>

## Mobile Preview

<img src="docs/screenshots/en/mobile-showcase.png" alt="COY Mobile: 9:16 Flex Card, 3 Navigation Styles, and Auto-Stop Video" width="100%" />

## Course Status

| Course / Track | Modules | Video Lessons | Status |
| :--- | :--- | :--- | :--- |
| **Discrete Math** | 12 topics + 6 Visual Labs | None yet | `Live` |
| **Java** | 18 modules (Basics & OOP) | 18 / 18 modules (`Kelas Terbuka`, `PZN`, `Bro Code`) | `Live` |
| **Python** | 15 modules (Basics to File I/O) | 15 / 15 modules (`Kelas Terbuka`, `PZN`) | `Live` |
| **Rust** | 23 modules (Basics to Smart Pointers) | 23 / 23 chapters (`Programmer Zaman Now`) | `Live` |
| **C++** | 5 live modules (10 more in prep) | Coming soon | `Upcoming` |
| **SQL** | 6 live modules (12 more in prep) | Coming soon | `Upcoming` |

## Stack

- **Backend:** PHP 8 (single front controller, no heavy framework)
- **Frontend:** Vanilla JS, modular CSS, CodeMirror (lazy-loaded), Lucide Icons
- **Code Execution:** OnlineCompiler API + local fallback runner (SQLite3 in-memory for SQL)
- **Storage:** Static JSON files + Upstash Redis (optional for stats/config sync)
- **Hosting:** Wasmer Edge + Cloudflare proxy

## Run Locally

```bash
git clone https://github.com/FalhanRD/coy-platform.git
cd coy-platform
cp .env.example .env
php -S localhost:8000 -t public public/index.php
```

Open `http://localhost:8000/home`.  
On Windows, you can double-click `scripts/start.bat`.

With Docker:

```bash
docker build -t coy .
docker run -p 8000:8000 coy
```

On Apache, point `DocumentRoot` to `public/` (`.htaccess` handles rewrites). For **Nginx**:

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

## Code Execution

| Feature | Engine |
| :--- | :--- |
| "Try it Yourself" Terminal (`source: "terminal"`) | OnlineCompiler.io; local runner only as emergency fallback |
| Quiz Mode | Local runner |

Set `COMPILER_API_KEY` in `.env` (requires PHP `curl`), then verify with `php scripts/test-onlinecompiler.php` (uses 5 quota runs). Fallback happens only if the key is empty/`xxx`, cURL fails or times out (15s), HTTP 401/403/429/5xx, or the response is invalid. User code errors never trigger fallback.

The terminal is capped at 15 KB, 20 requests/minute per IP, and accepts Origin/Referer only from `ALLOWED_HOSTS` in `src/api/_common.php`.

## Public Routes

| Path | Page |
| :--- | :--- |
| `/home` | Home: CBT quiz generator, duration picker, Study Activity & Flexing |
| `/course` | Course Hub |
| `/course/programming` | Language list (Grid/List, search, filter, last opened) |
| `/course/programming/<java\|python\|cpp\|sql\|rust>[/<module>]` | Study reader + chapter videos + Terminal |
| `/course/discrete[/<topic>]` | Discrete Math: lessons + 6 Visual Labs |
| `/mode-kuis`, `/quiz`, `/quiz/<slug>` | Quiz Mode & CBT exam |
| `/settings` | Profile, Flexing Beta toggle, PWA Beta, & mobile navigation |
| `/sillabus`, `/course/ddp`, `/course/diskrit` | Legacy aliases (301) |

Any other path renders the 404 page.

## Structure

```text
coy-platform/
│
├── public/                       # web root (browser-accessible)
│   ├── index.php                 # front controller
│   ├── .htaccess                 # clean URLs + security headers (Apache)
│   ├── manifest.webmanifest      # PWA manifest (install on mobile/desktop)
│   ├── sw.js                     # service worker (cache + offline fallback)
│   ├── offline.html              # fallback page when offline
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
├── src/                          # internal code (outside web root)
│   ├── routes.php                # dynamic routes + renderer + 404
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
│   │       course/programming/<lang>/, course/discrete/
│   ├── ratelimit/                # per-IP rate-limit counters
│   └── temp/                     # runner temp dir (auto-cleaned)
│
├── docs/screenshots/             # studio preview banners for README
├── scripts/                      # start.bat, test-onlinecompiler.php
│
├── Dockerfile, .dockerignore, .env.example,
│   .gitignore, .editorconfig, app.yaml, wasmer.toml
└── CHANGELOG.md, LICENSE, SECURITY.md, SECURITY.en.md, README.md, README.en.md
```

## Contributing & License

Pull requests and bug reports are welcome via the `staging` branch before merging into `main`.  
For security vulnerabilities, please read [SECURITY.en.md](SECURITY.en.md) and **do not** open a public issue.

Released under the [MIT License](LICENSE) · Built by [@FalhanRD](https://github.com/FalhanRD).
