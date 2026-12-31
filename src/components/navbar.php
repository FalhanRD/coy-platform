<header class="coy-header">
  <a href="/home" class="flex items-center shrink-0 ml-1 no-underline" aria-label="COY — Clone of Yarsuy, ke Beranda">
    <img src="/assets/img/favicon.svg" width="56" height="56" alt="" class="coy-logo shrink-0" decoding="async">
    <div class="w-[2px] h-[50px] bg-[#333] mx-2.5 max-sm:hidden brand-t"></div>
    <div class="leading-none max-sm:hidden brand-t">
      <div class="text-[40px] font-bold text-[#1fb5a5] tracking-tight">COY</div>
      <div class="text-[16px] text-[#c2287a] -mt-0.5">Clone of Yarsuy</div>
    </div>
  </a>

  <nav id="topnav" class="ml-auto flex items-center gap-1.5 pr-3">
    <div id="nav-tabs" class="flex items-center gap-1">
      <a class="tab <?= $page === 'home' ? 'tab-on' : '' ?>" id="tab-home" data-view="home" href="/home"><i data-lucide="house" class="w-4 h-4"></i><span>Beranda</span></a>
      <a class="tab <?= $page === 'course' ? 'tab-on' : '' ?>" id="tab-materi" data-view="course" href="/course"><i data-lucide="book-open" class="w-4 h-4"></i><span>Mode Materi</span></a>
      <a class="tab <?= in_array($page, ['mode-kuis', 'quiz'], true) ? 'tab-on' : '' ?>" id="tab-kuis" data-view="mode-kuis" data-also="kuis" href="/mode-kuis"><i data-lucide="clipboard-check" class="w-4 h-4"></i><span>Mode Kuis</span></a>
    </div>
    <div id="exam-bar" class="items-center gap-1.5 text-[13px]">
      <div id="timer-box" class="bg-white border border-[#c9ced3] px-2 py-1.5 rounded-[2px]">Sisa waktu <span id="timer-text">0:45:00</span><span id="timer-hidden" style="display:none">••:••:••</span></div>
      <button id="btn-timer" class="btn timer-eye" aria-pressed="false" aria-label="Sembunyikan timer" title="Sembunyikan timer"><i data-lucide="eye-off" class="w-4 h-4"></i></button>
    </div>
    <button id="btn-ai" type="button" class="btn btn-solid coy-ai-btn" aria-controls="ai-panel" aria-label="AI Tutor" title="AI Tutor"><i data-lucide="bot" class="w-4 h-4"></i><span class="coy-ai-label">AI Tutor</span></button>

    <!-- Hamburger Console: selalu paling kanan. Desktop: profil + Settings. Mobile (mode Hamburger): + Beranda/Materi/Kuis/Flexing. -->
    <div id="console-wrap" class="coy-console">
      <button type="button" id="btn-console" class="coy-console-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="console-menu" aria-label="Menu akun dan navigasi" title="Menu"><i data-lucide="menu" class="w-5 h-5" data-default-icon></i><img class="nav-pfp-avatar" alt="Profile" hidden></button>
      <div id="console-menu" class="coy-console-menu" role="menu" aria-labelledby="btn-console" hidden>
        <div class="coy-mini-profile">
          <span class="coy-avatar coy-avatar-sm" data-profile-avatar aria-hidden="true">C</span>
          <span class="coy-handle is-guest" data-profile-name>@coy_guest</span>
        </div>
        <div class="coy-console-primary">
          <a href="/home" class="coy-console-item" role="menuitem" data-nav="home"><i data-lucide="house" class="w-4 h-4"></i><span>Beranda</span></a>
          <a href="/course" class="coy-console-item" role="menuitem" data-nav="course"><i data-lucide="book-open" class="w-4 h-4"></i><span>Mode Materi</span></a>
          <a href="/mode-kuis" class="coy-console-item" role="menuitem" data-nav="mode-kuis" data-nav-also="kuis"><i data-lucide="clipboard-check" class="w-4 h-4"></i><span>Mode Kuis</span></a>
          <a href="/flexing" class="coy-console-item flexing-only" role="menuitem" data-nav="flexing"><i data-lucide="flame" class="w-4 h-4"></i><span>Flexing &amp; Study Activity</span></a>
          <hr class="coy-console-sep">
        </div>
        <a href="/settings" class="coy-console-item" role="menuitem" data-nav="settings"><i data-lucide="settings" class="w-4 h-4"></i><span>Settings &amp; Profil</span></a>
      </div>
    </div>
  </nav>
</header>

<!-- Mobile mode "Floating": kapsul neumorphism melayang — Home, Materi, Kuis, More (…) -->
<div id="coy-dock-wrap" class="coy-dock-wrap">
  <div id="coy-dock-more" class="coy-dock-more" role="menu" aria-label="Menu lainnya" hidden>
    <a href="/flexing" class="coy-console-item flexing-only" role="menuitem" data-nav="flexing"><i data-lucide="flame" class="w-4 h-4"></i><span>Flexing &amp; Study Activity</span></a>
    <a href="/settings" class="coy-console-item" role="menuitem" data-nav="settings"><i data-lucide="settings" class="w-4 h-4"></i><span>Settings &amp; Profil</span></a>
  </div>
  <nav id="coy-dock" class="coy-dock" aria-label="Navigasi utama">
    <span id="coy-dock-pill" class="coy-dock-pill" aria-hidden="true"></span>
    <a href="/home" class="coy-dock-item" data-nav="home" data-dock="home" aria-label="Beranda"><i data-lucide="house" class="w-5 h-5"></i></a>
    <a href="/course" class="coy-dock-item" data-nav="course" data-dock="course" aria-label="Mode Materi"><i data-lucide="book-open" class="w-5 h-5"></i></a>
    <a href="/mode-kuis" class="coy-dock-item" data-nav="mode-kuis" data-nav-also="kuis" data-dock="mode-kuis" aria-label="Mode Kuis"><i data-lucide="clipboard-check" class="w-5 h-5"></i></a>
    <button type="button" id="coy-dock-more-btn" class="coy-dock-item" data-dock="more" aria-haspopup="menu" aria-expanded="false" aria-controls="coy-dock-more" aria-label="Menu lainnya"><i data-lucide="ellipsis" class="w-5 h-5"></i></button>
  </nav>
</div>

<!-- Mobile mode "Center Orb": bilah bawah terang, 5 ikon simetris dengan Home bulat hijau di tengah -->
<div id="coy-orb-wrap" class="coy-orb-wrap">
  <nav class="coy-orb" aria-label="Navigasi utama">
    <a href="/course" class="coy-orb-item" data-nav="course" aria-label="Mode Materi"><i data-lucide="book-open" class="w-5 h-5"></i></a>
    <a href="/flexing" class="coy-orb-item coy-orb-flex flexing-only" data-nav="flexing" aria-label="Flexing &amp; Study Activity"><i data-lucide="flame" class="w-5 h-5"></i></a>
    <a href="/home" class="coy-orb-home" data-nav="home" aria-label="Beranda" title="Beranda"><i data-lucide="house" class="w-6 h-6"></i></a>
    <a href="/mode-kuis" class="coy-orb-item" data-nav="mode-kuis" data-nav-also="kuis" aria-label="Mode Kuis"><i data-lucide="clipboard-check" class="w-5 h-5"></i></a>
    <a href="/settings" class="coy-orb-item" data-nav="settings" aria-label="Profil &amp; Settings"><span class="coy-avatar coy-avatar-xs" data-profile-avatar aria-hidden="true">C</span></a>
  </nav>
</div>

<aside id="ai-panel" data-theme="light" aria-label="AI Tutor" aria-hidden="true">
  <div class="ai-head">
    <div class="ai-brand">
      <span class="ai-brand-ico"><i data-lucide="sparkles" class="w-4 h-4"></i></span>
      <div class="ai-brand-text">
        <strong>AI Tutor</strong>
        <button type="button" id="ai-source" class="ai-source" title="Buka Settings"></button>
      </div>
    </div>
    <button type="button" id="ai-close" class="icon-btn" aria-label="Tutup panel AI"><i data-lucide="x" class="w-4 h-4"></i></button>
  </div>

  <nav class="ai-nav" aria-label="Menu AI Tutor">
    <button type="button" data-ai-nav="settings" aria-pressed="false" title="Settings"><i data-lucide="settings" class="w-4 h-4"></i><span>Settings</span></button>
    <button type="button" data-ai-nav="history" aria-pressed="false" title="Chat History"><i data-lucide="history" class="w-4 h-4"></i><span>History</span></button>
    <button type="button" data-ai-nav="new" title="New Conversation"><i data-lucide="square-pen" class="w-4 h-4"></i><span>New</span></button>
    <button type="button" data-ai-nav="usage" aria-pressed="false" title="Token Usage &amp; Cost"><i data-lucide="gauge" class="w-4 h-4"></i><span>Usage</span></button>
  </nav>

  <section id="ai-view-chat" class="ai-view ai-view-chat">
    <div id="ai-ctx" class="ai-ctx">Konteks: —</div>
    <div id="ai-banner" class="ai-banner" hidden>
      <i data-lucide="info" class="w-4 h-4"></i>
      <span>API key belum diisi, jadi AI memakai mode simulasi.</span>
      <button type="button" data-ai-nav="settings">Isi sekarang</button>
    </div>
    <div id="ai-log" class="ai-log" aria-live="polite"></div>
    <button type="button" id="ai-sel-pop" class="ai-sel-pop" hidden><i data-lucide="message-square-quote" class="w-3.5 h-3.5"></i><span>Tanyakan ke AI</span></button>
    <div class="ai-chips">
      <button type="button" data-q="Jelaskan konsep yang sedang saya buka dengan bahasa sederhana.">Jelaskan konsep</button>
      <button type="button" data-q="Beri saya petunjuk bertahap tanpa memberikan jawaban langsung.">Beri petunjuk</button>
      <button type="button" data-q="Jelaskan error terakhir pada kode saya.">Jelaskan error</button>
      <button type="button" id="ai-quiz-chip" class="ai-chip-quiz" title="Minta AI membuat bank soal Kuis CBT dalam format .json">+ Buat Soal .json</button>
    </div>
    <div id="ai-reply" class="ai-reply" hidden>
      <i data-lucide="corner-up-left" class="w-3.5 h-3.5"></i>
      <div class="ai-reply-main"><b id="ai-reply-label"></b><span id="ai-reply-text"></span></div>
      <button type="button" id="ai-reply-clear" class="icon-btn" aria-label="Batalkan balasan" title="Batalkan balasan"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
    </div>
    <div class="ai-input">
      <textarea id="ai-text" rows="2" placeholder="Tanya sesuatu… (Enter untuk kirim)"></textarea>
      <button type="button" id="ai-send" class="btn btn-solid" aria-label="Kirim"><i data-lucide="send" class="w-4 h-4"></i></button>
    </div>
  </section>

  <section id="ai-view-settings" class="ai-view ai-scroll" hidden>
    <div class="ai-view-head"><button type="button" class="ai-back" data-ai-nav="settings"><i data-lucide="arrow-left" class="w-4 h-4"></i>Chat</button><h2>Settings</h2></div>

    <h3 class="ai-h">Tampilan Panel</h3>
    <div id="ai-theme-options" class="ai-seg" role="radiogroup" aria-label="Tema panel AI">
      <button type="button" class="ai-seg-btn" role="radio" aria-checked="true" data-theme-choice="light" title="Putih solid dan bersih">
        <i data-lucide="sun" class="w-4 h-4"></i><span>Light Mode</span>
      </button>
      <button type="button" class="ai-seg-btn" role="radio" aria-checked="false" data-theme-choice="glass" title="Kaca buram dengan blur">
        <i data-lucide="droplets" class="w-4 h-4"></i><span>Glassmorphism</span>
      </button>
    </div>

    <h3 class="ai-h">Provider AI</h3>
    <div id="ai-provider-tabs" class="ai-ptabs" role="tablist" aria-label="Provider AI"></div>

    <div id="ai-endpoint-box" hidden>
      <h3 class="ai-h">Endpoint URL (Custom API)</h3>
      <div class="ai-key-row">
        <input id="ai-endpoint" type="url" placeholder="https://api.example.com/v1 atau .../chat/completions" autocomplete="off" spellcheck="false">
      </div>
      <p class="ai-note">Mendukung API OpenAI-compatible (OpenRouter, Groq, Together, Mistral, proxy sendiri, dll.). Jika diakhiri <code>/v1</code> atau <code>/v1/api/</code>, otomatis diarahkan ke <code>/chat/completions</code>.</p>
    </div>

    <h3 class="ai-h">Model</h3>
    <div class="ai-model-box">
      <button type="button" id="ai-model-toggle" class="ai-model-toggle" aria-expanded="false" aria-controls="ai-model-list" title="Pilih model AI"></button>
      <div id="ai-model-list" class="ai-model-list" role="radiogroup" aria-label="Pilih model AI" hidden></div>
    </div>

    <h3 class="ai-h">API Key</h3>
    <div class="ai-key-row">
      <input id="ai-key" type="password" placeholder="Tempel API key milik Anda" autocomplete="off" spellcheck="false">
      <button type="button" id="ai-key-toggle" class="icon-btn" aria-label="Tampilkan API key"><i data-lucide="eye" class="w-4 h-4"></i></button>
    </div>
    <div class="ai-key-actions">
      <button type="button" id="ai-save" class="btn btn-solid">Simpan Key</button>
      <button type="button" id="ai-reset" class="btn"><i data-lucide="trash-2" class="w-3 h-3"></i>Hapus Key</button>
      <a id="ai-key-link" class="ai-link" href="#" target="_blank" rel="noopener">Dapatkan API key ↗</a>
    </div>
    <p id="ai-key-state" class="ai-note"></p>
    <p class="ai-note">API key disimpan di browser Anda (localStorage) dan dikirim lewat backend hanya saat Anda bertanya. Server tidak menyimpannya.</p>
  </section>

  <section id="ai-view-history" class="ai-view ai-scroll" hidden>
    <div class="ai-view-head"><button type="button" class="ai-back" data-ai-nav="history"><i data-lucide="arrow-left" class="w-4 h-4"></i>Chat</button><h2>Chat History</h2></div>
    <div id="ai-history-list" class="ai-history"></div>
    <button type="button" id="ai-history-clear" class="btn ai-danger"><i data-lucide="trash-2" class="w-3 h-3"></i>Hapus semua riwayat</button>
  </section>

  <section id="ai-view-usage" class="ai-view ai-scroll" hidden>
    <div class="ai-view-head"><button type="button" class="ai-back" data-ai-nav="usage"><i data-lucide="arrow-left" class="w-4 h-4"></i>Chat</button><h2>Token Usage &amp; Cost</h2></div>
    <div id="ai-usage-summary" class="ai-usage-cards"></div>
    <h3 class="ai-h">Per model</h3>
    <div id="ai-usage-table" class="ai-usage-table"></div>

    <h3 class="ai-h">Tarif model aktif (USD per 1 juta token)</h3>
    <p id="ai-price-model" class="ai-note"></p>
    <div class="ai-price-row">
      <label>Input <input id="ai-price-in" type="number" min="0" step="0.001" inputmode="decimal"></label>
      <label>Output <input id="ai-price-out" type="number" min="0" step="0.001" inputmode="decimal"></label>
      <button type="button" id="ai-price-save" class="btn">Simpan</button>
      <button type="button" id="ai-price-default" class="btn" hidden title="Kembalikan ke tarif bawaan model ini">Tarif bawaan</button>
    </div>
    <div class="ai-price-row">
      <label>Kurs Rupiah per 1 USD <input id="ai-kurs" type="number" min="1" step="1" inputmode="numeric"></label>
    </div>
    <p class="ai-note">Kolom Input dan Output terisi otomatis dari tarif bawaan model aktif setiap kali provider atau model berganti (tetap bisa diubah untuk model kustom); Kurs diisi manual. Estimasi dihitung dari jumlah token dikali tarif. Tarif bawaan adalah perkiraan dari halaman harga resmi per November 2026 dan dapat berubah, jadi ubah di sini bila berbeda. Jika Anda memakai kuota gratis, biaya sebenarnya Rp 0.</p>
    <button type="button" id="ai-usage-reset" class="btn ai-danger"><i data-lucide="rotate-ccw" class="w-3 h-3"></i>Reset penghitung</button>
  </section>
</aside>
