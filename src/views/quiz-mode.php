<section id="view-mode-kuis" class="<?= $hiddenUnless('mode-kuis') ?> max-w-5xl mx-auto w-full px-2 sm:px-6 py-10">

  <div class="text-center max-w-2xl mx-auto mb-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-3">Selamat Datang di Mode Kuis!</h1>
    <p class="text-sm text-gray-500 leading-relaxed">
      Kenali pilihan belajarmu, baca panduannya, lalu mulai berlatih.<br>
      Satu langkah kecil untuk persiapan yang lebih baik.
    </p>
  </div>

  <div id="resumeBanner" class="hidden mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
    <div>
      <p class="text-sm font-bold text-gray-900">Kuis kamu belum selesai</p>
      <p class="text-xs text-gray-600 mt-0.5"><span id="resumeTitle"></span> · <span id="resumeTime"></span></p>
    </div>
    <a id="resumeLink" href="/quiz" class="w-full sm:w-auto text-center bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs flex-shrink-0">
      Lanjutkan Kuis
    </a>
  </div>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">

    <div class="clean-card bg-white border border-gray-200/90 rounded-2xl p-8 flex flex-col justify-between shadow-xs">
      <div>
        <div class="flex items-center justify-between mb-4">
          <span class="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-md tracking-wider">01</span>
          <span class="text-[11px] font-bold text-emerald-700 tracking-widest uppercase">CBT Engine</span>
        </div>
        <h3 class="text-lg font-bold text-gray-900 mb-2">Generator Kuis &amp; Upload JSON</h3>
        <p class="text-sm text-gray-600 leading-relaxed">
          Unduh file soal berformat .json dari arsip Drive di bawah, lalu masuk ke halaman Beranda dan seret file tersebut ke area ring basket, atau klik tombol "Upload File .json" untuk memilihnya dari perangkat.
        </p>
      </div>
      <div class="mt-8 pt-4 border-t border-gray-100 flex items-center justify-between">
        <span class="text-xs text-gray-400">Pusat Ujian</span>
        <div class="flex items-center gap-2">
          <a href="/quiz" class="bg-white hover:bg-emerald-50 text-emerald-700 font-semibold text-xs px-4 py-2.5 rounded-xl border border-emerald-300 transition shadow-xs inline-flex items-center">
            Mulai Soal Demo
          </a>
          <a href="/home" class="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition shadow-sm inline-flex items-center gap-1.5">
            Buka Generator CBT →
          </a>
        </div>
      </div>
    </div>

    <div class="clean-card bg-white border border-gray-200/90 rounded-2xl p-8 flex flex-col justify-between shadow-xs">
      <div>
        <div class="flex items-center justify-between mb-4">
          <span class="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-md tracking-wider">02</span>
          <span class="text-[11px] font-bold text-emerald-700 tracking-widest uppercase">Referensi Belajar</span>
        </div>
        <h3 class="text-lg font-bold text-gray-900 mb-2">Arsip Bank Soal (Google Drive)</h3>
        <p class="text-sm text-gray-600 leading-relaxed">
          Jelajahi kumpulan dokumen soal dan file .json cadangan langsung pada pratinjau direktori cloud di bawah halaman ini.
        </p>
      </div>
      <div class="mt-8 pt-4 border-t border-gray-100 flex items-center justify-between">
        <span class="text-xs text-gray-400">Cloud Repository</span>
        <button type="button" data-action="drive-toggle" class="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl transition shadow-xs cursor-pointer">
          Preview 📂
        </button>
      </div>
    </div>

  </div>

  <div id="previewContainer" class="glass-box hidden-box mb-6 rounded-2xl shadow-lg overflow-hidden border border-gray-200">

    <div class="bg-gray-100 px-4 py-3 border-b border-gray-200 flex items-center justify-between select-none">
      <div class="flex items-center space-x-2">
        <button type="button" data-action="drive-close" class="window-dot bg-red-400 hover:bg-red-500" title="Tutup Preview" aria-label="Tutup Preview"></button>
        <button type="button" data-action="drive-minimize" class="window-dot bg-yellow-400 hover:bg-yellow-500" title="Minimize" aria-label="Minimize"></button>
        <button type="button" data-action="drive-restore" class="window-dot bg-emerald-400 hover:bg-emerald-500" title="Restore / Normal" aria-label="Restore"></button>
        <span class="text-xs font-mono text-gray-500 ml-2 hidden sm:inline">coy-repository</span>
      </div>

      <a href="https://drive.google.com/drive/folders/1n0wqG7uzTIo96OGAmT_omaim5YtwMxSH" target="_blank" rel="noopener" class="text-xs text-gray-600 hover:text-emerald-700 font-medium transition flex items-center gap-1">
        Buka di Tab Baru ↗
      </a>
    </div>

    <div id="driveBody" class="drive-body p-5 sm:p-6 bg-white">
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <h3 class="font-bold text-gray-800 text-sm sm:text-base">Direktori File &amp; Materi (.json / PDF)</h3>

        <div class="bg-gray-100 p-1 rounded-xl border border-gray-200 flex">
          <button type="button" id="btnGrid" data-action="drive-view" data-mode="grid" class="text-xs font-semibold px-3.5 py-1.5 rounded-lg bg-white text-gray-800 shadow-xs transition">Grid</button>
          <button type="button" id="btnList" data-action="drive-view" data-mode="list" class="text-xs font-semibold px-3.5 py-1.5 rounded-lg text-gray-500 hover:text-gray-800 transition">List</button>
        </div>
      </div>

      <div class="w-full h-96 rounded-xl overflow-hidden border border-gray-200 bg-white shadow-inner">
        <iframe id="driveFrame" data-src="https://drive.google.com/embeddedfolderview?id=1n0wqG7uzTIo96OGAmT_omaim5YtwMxSH#grid" loading="lazy" class="w-full h-full border-0" title="Drive Preview"></iframe>
      </div>
    </div>
  </div>

  <div class="mb-20 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
    <div class="flex items-center gap-4">
      <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold flex-shrink-0 shadow-xs">+</div>
      <div>
        <h4 class="text-sm font-bold text-gray-900">Punya soal atau kuis buatan sendiri?</h4>
        <p class="text-xs text-gray-600 mt-0.5">Kamu bisa langsung upload atau <i>drag</i> file <code>.json</code> buatanmu ke dalam folder Google Drive di atas agar bisa dipakai bersama!</p>
      </div>
    </div>
    <a href="https://drive.google.com/drive/folders/1n0wqG7uzTIo96OGAmT_omaim5YtwMxSH" target="_blank" rel="noopener" class="w-full sm:w-auto text-center bg-white hover:bg-emerald-50 text-emerald-700 font-semibold text-xs px-5 py-2.5 rounded-xl border border-emerald-300 transition shadow-xs flex-shrink-0">
      Buka Folder &amp; Upload Langsung ↗
    </a>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start border-t border-gray-200/80 pt-16">

    <div class="lg:col-span-4">
      <span class="text-[11px] font-bold text-emerald-700 uppercase tracking-widest">FAQ</span>
      <h2 class="text-2xl font-bold text-gray-900 mt-1 mb-3">Hal yang Sering ditanyakan</h2>
      <p class="text-xs text-gray-500 leading-relaxed">Biar nggak bingung, cek dulu beberapa info penting seputar web COY ini.</p>
    </div>

    <div class="lg:col-span-8 space-y-3">
<?php
$faqs = [
    ['Kenapa web COY ini dibuat?', 'Web COY ini dibuat sebagai sarana latihan mandiri yang fleksibel dan praktis bagi mahasiswa untuk menguji pemahaman materi pemrograman, memudahkan pengerjaan tugas, serta menyediakan lingkungan simulasi ujian yang nyaman tanpa batasan sistem yang kaku.'],
    ['Apa saja keunggulan web quiz CBT COY ini?', 'Web quiz ini mendukung berbagai bahasa pemrograman seperti Java, C++, Python, dan SQL (tergantung isi file .json yang dimuat). Dilengkapi fitur pengecekan pengujian <i>expect and got</i> dengan terminal real, syntax highlighting berwarna, auto-closing bracket (ketik kurung buka langsung tertutup otomatis ala VS Code), pencarian dan <i>replace all</i> dengan opsi <i>match case</i>, serta dukungan penuh shortcut umum seperti <i>copy-paste</i>.'],
    ['Bagaimana cara menggunakan fitur AI Tutor di web ini?', 'AI Tutor memakai API Key pribadi Anda agar aman dan fleksibel. Buka panel AI Tutor, pilih provider (Google Gemini, OpenAI, Anthropic Claude, atau DeepSeek), ketik nama model yang ingin dipakai, lalu tempel API Key Anda. Key disimpan di browser Anda (localStorage), bukan di server.'],
    ['Bagaimana cara menyumbang atau mengupload soal baru?', 'Anda dapat mengklik tombol "Buka Folder &amp; Upload Langsung" di atas untuk membuka direktori Google Drive secara penuh, lalu tambahkan file berformat .json buatan Anda ke dalam folder tersebut agar bisa diakses bersama.'],
    ['Bagaimana cara menggunakan file .json dari Drive ke kuis?', 'Unduh file .json dari pratinjau di atas, lalu klik "Buka Generator CBT" untuk kembali ke halaman Beranda. Di sana, seret (drag) file tersebut ke area ring basket, atau klik tombol "Upload File .json" di bawah ring basket lalu pilih file dari perangkat Anda.'],
    ['Apakah hasil pengerjaan kuis disimpan ke server?', 'Tidak. Sesi latihan demo atau ujian berjalan murni di browser Anda tanpa ada penyimpanan data ke dalam server basis data.'],
];
foreach ($faqs as [$question, $answer]):
?>
      <div class="faq-item bg-white rounded-xl border border-gray-200/80 transition shadow-xs">
        <button type="button" data-action="faq-toggle" class="w-full text-left p-5 flex justify-between items-center font-semibold text-gray-900 text-sm focus:outline-none">
          <span><?= $question ?></span>
          <svg class="w-4 h-4 text-gray-400 flex-shrink-0 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
        </button>
        <div class="faq-content px-5 text-sm text-gray-600"><?= $answer ?></div>
      </div>
<?php endforeach; ?>
    </div>

  </div>
</section>
