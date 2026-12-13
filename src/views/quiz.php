<section id="view-kuis" class="<?= $hiddenUnless('quiz') ?>">
    <div id="quiz-empty" class="hidden bg-white border border-[#dfe6e2] rounded p-8 text-center mt-6 max-w-[520px] mx-auto">
      <p id="quiz-empty-msg" class="mb-3 text-[#586069]">Belum ada soal yang dimuat. Upload file soal di Beranda, atau buat kuis dari modul di Mode Materi.</p>
      <button id="btn-empty-home" class="btn btn-solid">Ke Beranda</button>
    </div>

    <div id="quiz-review" class="hidden" aria-live="polite"></div>

    <div id="quiz-main" class="hidden">
      <h1 id="course-title" class="in-left text-4xl font-bold text-[#212529] mt-4 mb-6 tracking-tight">Kuis Online</h1>
      <button id="btn-back" class="in-left btn ml-1.5 mb-5">Kembali</button>

      <div class="grid gap-x-4 gap-y-4 lg:grid-cols-[84px_minmax(0,1fr)_260px] items-start">
        <div class="in-left lg:col-start-1 lg:row-start-1 bg-[#f1f6f3] border border-[#dbe4df] rounded p-2 text-[11px] text-[#495057]">
          <div>Soal <span id="q-num" class="text-[15px] font-bold text-[#212529]">1</span></div>
          <div id="q-status" class="text-[#6c757d] leading-tight mt-1.5">Belum dijawab</div>
          <div class="mt-1.5">Poin maks 1,00</div>
          <a id="q-flag" class="text-[#2a9d6a] cursor-pointer inline-flex items-center gap-1 mt-1.5 leading-tight hover:underline"></a>
        </div>

        <div class="in-left lg:col-start-2 lg:row-start-1 min-w-0 bg-[var(--panel)] border border-[var(--panel-b)] rounded px-4 py-4 min-h-[220px]">
          <div id="q-body"></div>
          <div id="feedback" class="hidden"></div>
        </div>

        <div class="in-left lg:col-start-1 lg:col-span-2 lg:row-start-2 flex justify-between">
          <button id="btn-prev" class="btn px-3.5 py-2">Halaman sebelumnya</button>
          <button id="btn-next" class="btn btn-solid px-3.5 py-2">Halaman selanjutnya</button>
        </div>

        <aside class="in-right lg:col-start-3 lg:row-start-1 lg:row-span-2">
          <h2 class="text-[15px] font-semibold text-[#212529] mb-2">Navigasi kuis</h2>
          <div id="nav-grid" class="flex flex-wrap gap-[5px] mb-3"></div>
          <a id="btn-finish" class="text-[13px] text-[var(--g)] cursor-pointer hover:underline">Selesaikan kuis...</a>
          <div class="border-t border-[#e3e8e5] mt-5 pt-3">
            <button id="be-badge" class="text-[11px] text-[#586069] inline-flex items-center gap-1.5 hover:underline text-left" title="Klik untuk cek ulang koneksi backend"></button>
          </div>
        </aside>
      </div>
    </div>
  </section>

<div id="modal" class="hidden fixed inset-0 bg-black/50 items-center justify-center z-50">
  <div class="bg-white p-5 rounded-md w-[440px] max-w-[92%]">
    <div id="modal-title" class="text-lg font-bold mb-2">Ringkasan Pengerjaan Kuis</div>
    <div id="modal-body" class="text-[13px] max-h-[300px] overflow-y-auto my-3"></div>
    <div id="modal-actions" class="flex gap-2"></div>
  </div>
</div>
