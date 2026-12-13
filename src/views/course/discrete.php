<?php
/**
 * Mode Materi: Matematika Diskrit (materi + Discrete Math Visual Lab).
 * Kerangka pembaca (sidebar, Mode Fokus, breadcrumb, prev/next) memakai partial yang sama dengan Programming.
 * Teks topik dimuat lazy per file dari storage/data/course/discrete/ lewat /api/content.
 * Tanpa onclick/style inline: interaksi memakai data-action + event delegation.
 */
?>
<div id="course-discrete" class="dl <?= $courseHidden('discrete') ?>" data-course-section="discrete">
<?php
$readerKind = 'discrete';
$readerNoun = 'Topik';
include __DIR__ . '/_reader-start.php';
?>
      <!-- Pemilih lab -->
      <div class="dl-labbar">
        <div id="dl-lab-tabs" class="dl-lab-tabs" role="tablist" aria-label="Pilih Visual Lab"></div>
        <button type="button" class="btn dl-labbar-ai" data-action="askAi"><i data-lucide="bot" class="w-3.5 h-3.5"></i>Tanya AI tentang lab ini</button>
      </div>

      <!-- ============ LAB 1: Logic Compiler & Truth Table ============ -->
      <section id="dl-lab-logic" class="dl-lab" data-lab-panel="logic">
        <div class="dl-grid dl-grid-5-7">
          <div class="dl-card dl-stack">
            <div class="dl-card-head">
              <h2><i data-lucide="code-xml" class="w-4 h-4"></i>Logic Compiler &amp; Truth Table</h2>
              <span id="dl-logic-class" class="dl-pill dl-pill-info">Kontingensi</span>
            </div>

            <div>
              <span class="dl-label">Jumlah variabel (2–5 variabel, 4–32 baris)</span>
              <div class="dl-seg dl-seg-4" role="group" aria-label="Jumlah variabel">
                <button type="button" class="dl-segbtn" data-action="setVarCount" data-count="2" data-var-btn="2">2 Var<small>4 baris</small></button>
                <button type="button" class="dl-segbtn" data-action="setVarCount" data-count="3" data-var-btn="3">3 Var<small>8 baris</small></button>
                <button type="button" class="dl-segbtn" data-action="setVarCount" data-count="4" data-var-btn="4">4 Var<small>16 baris</small></button>
                <button type="button" class="dl-segbtn" data-action="setVarCount" data-count="5" data-var-btn="5">5 Var<small>32 baris</small></button>
              </div>
            </div>

            <div>
              <div class="dl-label-row"><label for="dl-logic-e1" class="dl-label">Ekspresi utama (E₁)</label><span class="dl-mono dl-small dl-muted">! &amp;&amp; || -&gt; &lt;-&gt; ^</span></div>
              <input id="dl-logic-e1" class="dl-input dl-mono" type="text" value="(p && (q || r)) -> s" data-bind="logic" autocomplete="off" spellcheck="false" placeholder="Contoh: (p -> q) && (q -> r)">
              <div class="dl-tokens" aria-label="Sisipkan token">
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="p">p</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="q">q</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="r">r</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="s">s</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="t">t</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token="!">! NOT</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token=" && ">&amp;&amp; AND</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token=" || ">|| OR</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token=" -> ">-&gt; IMPLIKASI</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token=" <-> ">&lt;-&gt; BIIMPLIKASI</button>
                <button type="button" class="dl-token dl-token-op" data-action="insertLogicToken" data-token=" ^ ">^ XOR</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token="(">(</button>
                <button type="button" class="dl-token" data-action="insertLogicToken" data-token=")">)</button>
              </div>
            </div>

            <div class="dl-sep">
              <div class="dl-label-row"><label for="dl-logic-e2" class="dl-label">Bandingkan ekuivalensi (E₂, opsional)</label><span id="dl-logic-eq" class="dl-mono dl-small dl-strong"></span></div>
              <input id="dl-logic-e2" class="dl-input dl-mono" type="text" value="" data-bind="logic" autocomplete="off" spellcheck="false" placeholder="Contoh: !(p && q) vs !p || !q (De Morgan)">
            </div>

            <div class="dl-sep">
              <span class="dl-label">Preset kasus pengkondisionalan</span>
              <div class="dl-presets">
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="auth"><strong>Akses Server (3 var)</strong><code>(p &amp;&amp; (q || r)) -&gt; p</code></button>
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="modusPonens"><strong>Modus Ponens (tautologi)</strong><code>((p -&gt; q) &amp;&amp; p) -&gt; q</code></button>
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="deMorgan"><strong>Hukum De Morgan</strong><code>!(p &amp;&amp; q) ≡ !p || !q</code></button>
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="contrapositive"><strong>Kontraposisi</strong><code>p -&gt; q ≡ !q -&gt; !p</code></button>
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="5varRule"><strong>5 variabel (32 baris)</strong><code>((p -&gt; q) &amp;&amp; (r || s)) -&gt; t</code></button>
                <button type="button" class="dl-preset" data-action="applyLogicPreset" data-preset="contradiction"><strong>Kontradiksi</strong><code>p &amp;&amp; !p</code></button>
              </div>
            </div>

            <div id="dl-logic-error" class="dl-alert dl-alert-error dl-mono" role="alert" hidden></div>
          </div>

          <div class="dl-card dl-stack">
            <div class="dl-toolbar">
              <div class="dl-seg" role="group" aria-label="Filter baris">
                <button type="button" class="dl-segbtn dl-segbtn-sm" data-action="setRowFilter" data-filter="all" data-filter-btn="all">Semua baris</button>
                <button type="button" class="dl-segbtn dl-segbtn-sm" data-action="setRowFilter" data-filter="true" data-filter-btn="true">Hanya True</button>
                <button type="button" class="dl-segbtn dl-segbtn-sm" data-action="setRowFilter" data-filter="false" data-filter-btn="false">Hanya False</button>
              </div>
              <div class="dl-toolbar-right">
                <span id="dl-practice-score" class="dl-mono dl-small dl-strong" role="status"></span>
                <button type="button" id="dl-practice-btn" class="btn" data-action="togglePractice" aria-pressed="false"><i data-lucide="pencil" class="w-3.5 h-3.5"></i>Mode Latihan: OFF</button>
                <button type="button" id="dl-practice-check" class="btn btn-solid" data-action="checkPractice" hidden><i data-lucide="check" class="w-3.5 h-3.5"></i>Cek Jawaban</button>
              </div>
            </div>

            <div class="dl-table-wrap dl-table-tall">
              <table class="dl-table dl-mono">
                <thead id="dl-tt-head"></thead>
                <tbody id="dl-tt-body"></tbody>
              </table>
            </div>

            <div class="dl-inspector">
              <div class="dl-label-row">
                <span class="dl-label dl-label-accent"><i data-lucide="search" class="w-3.5 h-3.5"></i>Live Row Inspector (klik baris tabel)</span>
                <span id="dl-row-label" class="dl-mono dl-small dl-muted">Baris #1</span>
              </div>
              <div id="dl-row-steps" class="dl-steps"></div>
            </div>

            <div class="dl-certainty">
              <div class="dl-label-row">
                <span class="dl-label dl-label-accent"><i data-lucide="shield-check" class="w-3.5 h-3.5"></i>Certainty Solver (uji kepastian)</span>
                <span class="dl-inline">
                  <label for="dl-certainty-target" class="dl-small dl-muted">Target:</label>
                  <select id="dl-certainty-target" class="dl-select dl-mono" data-bind="certaintyTarget"></select>
                </span>
              </div>
              <div id="dl-certainty-body" class="dl-small"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ LAB 2: Premise & Argument Validity ============ -->
      <section id="dl-lab-validity" class="dl-lab" data-lab-panel="validity" hidden>
        <div class="dl-grid dl-grid-5-7">
          <div class="dl-card dl-stack">
            <div class="dl-card-head">
              <h2><i data-lucide="scale" class="w-4 h-4"></i>Premise &amp; Argument Checker</h2>
              <span class="dl-inline">
                <label for="dl-premise-count" class="dl-small dl-muted">Premis:</label>
                <select id="dl-premise-count" class="dl-select dl-mono" data-bind="premiseCount">
                  <option value="1">1</option><option value="2" selected>2</option><option value="3">3</option>
                  <option value="4">4</option><option value="5">5</option><option value="6">6</option>
                </select>
              </span>
            </div>

            <div>
              <span class="dl-label">Preset argumen</span>
              <div class="dl-presets">
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="hypothetical"><strong>Silogisme Hipotetis</strong><code>p-&gt;q, q-&gt;r ⊢ p-&gt;r</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="modusPonens"><strong>Modus Ponens</strong><code>p-&gt;q, p ⊢ q</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="modusTollens"><strong>Modus Tollens</strong><code>p-&gt;q, !q ⊢ !p</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="disjunctive"><strong>Silogisme Disjungtif</strong><code>p||q, !p ⊢ q</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="denyingAntecedent"><strong>Fallacy: menyangkal anteseden</strong><code>p-&gt;q, !p ⊢ !q</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="affirmingConsequent"><strong>Fallacy: mengafirmasi konsekuen</strong><code>p-&gt;q, q ⊢ p</code></button>
                <button type="button" class="dl-preset" data-action="applyValidityPreset" data-preset="chain5"><strong>Rantai 5 premis (p..t)</strong><code>p-&gt;q … s-&gt;t, p ⊢ t</code></button>
              </div>
            </div>

            <div id="dl-premise-list" class="dl-stack-sm"></div>

            <div>
              <label for="dl-conclusion" class="dl-label">Kesimpulan / target (⊢)</label>
              <input id="dl-conclusion" class="dl-input dl-mono" type="text" data-bind="conclusion" autocomplete="off" spellcheck="false" placeholder="Contoh: p -> r atau !q">
            </div>
            <div id="dl-validity-error" class="dl-alert dl-alert-error dl-mono" role="alert" hidden></div>
          </div>

          <div class="dl-card dl-stack">
            <div id="dl-validity-verdict" class="dl-verdict" role="status"></div>
            <div id="dl-validity-ce" class="dl-small"></div>
            <div>
              <div class="dl-label-row"><span class="dl-label">Tabel kebenaran premis &amp; kesimpulan</span><span class="dl-small dl-muted">hijau = semua premis TRUE</span></div>
              <div class="dl-table-wrap dl-table-tall">
                <table class="dl-table dl-mono">
                  <thead id="dl-validity-head"></thead>
                  <tbody id="dl-validity-body"></tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ LAB 3: Quantifier Evaluator ============ -->
      <section id="dl-lab-quantifier" class="dl-lab" data-lab-panel="quantifier" hidden>
        <div class="dl-grid dl-grid-5-7">
          <div class="dl-card dl-stack">
            <div class="dl-card-head"><h2><i data-lucide="infinity" class="w-4 h-4"></i>Quantifier Evaluator (∀ &amp; ∃)</h2></div>
            <div>
              <label for="dl-quant-domain" class="dl-label">Domain himpunan (D)</label>
              <select id="dl-quant-domain" class="dl-select dl-select-block dl-mono" data-bind="quantDomain">
                <option value="1,2,3,4">D = {1, 2, 3, 4}</option>
                <option value="1,2,3,4,5,6" selected>D = {1, 2, 3, 4, 5, 6}</option>
                <option value="-2,-1,0,1,2,3">D = {-2, -1, 0, 1, 2, 3}</option>
              </select>
            </div>
            <div>
              <label for="dl-quant-pattern" class="dl-label">Bentuk kuantor &amp; predikat</label>
              <select id="dl-quant-pattern" class="dl-select dl-select-block dl-mono" data-bind="quantPattern"></select>
            </div>
            <div id="dl-quant-summary" class="dl-verdict" role="status"></div>
          </div>
          <div class="dl-card dl-stack">
            <h3 class="dl-h3">Evaluasi per elemen domain (witness &amp; counterexample)</h3>
            <div id="dl-quant-breakdown" class="dl-cards-grid"></div>
          </div>
        </div>
      </section>

      <!-- ============ LAB 4: Matriks Relasi, Fungsi & Himpunan ============ -->
      <section id="dl-lab-relation" class="dl-lab" data-lab-panel="relation" hidden>
        <div class="dl-grid dl-grid-2">
          <div class="dl-card dl-stack">
            <div class="dl-card-head dl-wrap">
              <div>
                <h2><i data-lucide="git-fork" class="w-4 h-4"></i>Matriks Relasi Biner &amp; Sifat Relasi</h2>
                <p class="dl-small dl-muted">A = {1, 2, 3, 4}. Klik sel matriks (0/1) untuk mengubah relasi.</p>
              </div>
              <div class="dl-btnrow">
                <button type="button" class="dl-chipbtn" data-action="presetRelation" data-preset="equivalence">Ekuivalensi</button>
                <button type="button" class="dl-chipbtn" data-action="presetRelation" data-preset="poset">Poset (≤)</button>
                <button type="button" class="dl-chipbtn" data-action="presetRelation" data-preset="clear">Reset</button>
              </div>
            </div>
            <div class="dl-rel-visual">
              <div>
                <span class="dl-label">Matriks M<sub>R</sub> (4 × 4)</span>
                <div id="dl-rel-grid" class="dl-matrix"></div>
              </div>
              <div>
                <span class="dl-label">Digraf relasi R pada A</span>
                <svg id="dl-rel-svg" class="dl-svg" viewBox="0 0 240 210" role="img" aria-label="Digraf relasi"></svg>
              </div>
            </div>
            <div id="dl-rel-props" class="dl-cards-grid dl-cards-grid-2"></div>
          </div>

          <div class="dl-card dl-stack">
            <div class="dl-card-head dl-wrap">
              <div>
                <h2><i data-lucide="arrow-right-left" class="w-4 h-4"></i>Pemetaan Fungsi f : A → B</h2>
                <p class="dl-small dl-muted">Ubah target tiap elemen domain untuk menguji sifat fungsi.</p>
              </div>
              <div class="dl-btnrow">
                <button type="button" class="dl-chipbtn" data-action="presetFunction" data-preset="bijective">Bijektif</button>
                <button type="button" class="dl-chipbtn" data-action="presetFunction" data-preset="nonInjective">Non-Injektif</button>
                <button type="button" class="dl-chipbtn" data-action="presetFunction" data-preset="nonSurjective">Non-Surjektif</button>
              </div>
            </div>
            <div class="dl-fn-visual">
              <div id="dl-fn-controls" class="dl-stack-sm"></div>
              <svg id="dl-fn-svg" class="dl-svg" viewBox="0 0 260 220" role="img" aria-label="Diagram panah fungsi"></svg>
            </div>
            <div id="dl-fn-props" class="dl-cards-grid dl-cards-grid-3"></div>
          </div>
        </div>

        <div class="dl-card dl-stack" id="dl-sets-panel">
          <div class="dl-card-head">
            <h2><i data-lucide="combine" class="w-4 h-4"></i>Operasi Himpunan (semesta U = {1..8})</h2>
            <button type="button" class="dl-chipbtn" data-action="presetSets">Contoh: A={1,2,3,4}, B={3,4,5}</button>
          </div>
          <div class="dl-grid dl-grid-2">
            <div><span class="dl-label">Himpunan A (klik untuk memasukkan/mengeluarkan)</span><div id="dl-set-a" class="dl-chips"></div></div>
            <div><span class="dl-label">Himpunan B</span><div id="dl-set-b" class="dl-chips"></div></div>
          </div>
          <div id="dl-set-result" class="dl-cards-grid dl-cards-grid-3"></div>
        </div>
      </section>

      <!-- ============ LAB 5: Kombinatorika, Rekurens & Induksi ============ -->
      <section id="dl-lab-combinatorics" class="dl-lab" data-lab-panel="combinatorics" hidden>
        <div class="dl-grid dl-grid-2">
          <div class="dl-card dl-stack">
            <div class="dl-card-head"><h2><i data-lucide="dices" class="w-4 h-4"></i>Simulator Permutasi P(n, r) vs Kombinasi C(n, r)</h2></div>
            <div class="dl-grid dl-grid-2 dl-gap-sm">
              <div>
                <div class="dl-label-row"><label for="dl-comb-n" class="dl-label">Total objek (n)</label><span id="dl-comb-n-val" class="dl-mono dl-strong">4</span></div>
                <input id="dl-comb-n" class="dl-range" type="range" min="2" max="5" value="4" data-bind="combN">
              </div>
              <div>
                <div class="dl-label-row"><label for="dl-comb-r" class="dl-label">Dipilih (r)</label><span id="dl-comb-r-val" class="dl-mono dl-strong">2</span></div>
                <input id="dl-comb-r" class="dl-range" type="range" min="1" max="4" value="2" data-bind="combR">
              </div>
            </div>
            <div class="dl-grid dl-grid-2 dl-gap-sm">
              <div class="dl-stat dl-stat-a"><span class="dl-small">Permutasi P(n, r), urutan penting</span><strong id="dl-perm-count" class="dl-mono">12</strong></div>
              <div class="dl-stat dl-stat-b"><span class="dl-small">Kombinasi C(n, r), kelompok sama</span><strong id="dl-comb-count" class="dl-mono">6</strong></div>
            </div>
            <p id="dl-comb-formula" class="dl-small dl-muted dl-mono"></p>
            <div>
              <span class="dl-label">Daftar permutasi (AB ≠ BA)</span>
              <div id="dl-perm-list" class="dl-badges-list dl-mono"></div>
            </div>
            <div>
              <span class="dl-label">Daftar kombinasi ({A,B} = {B,A})</span>
              <div id="dl-comb-list" class="dl-badges-list dl-mono"></div>
            </div>
          </div>

          <div class="dl-card dl-stack">
            <div class="dl-card-head"><h2><i data-lucide="repeat" class="w-4 h-4"></i>Stepper Rekurens &amp; Induksi Matematika</h2></div>
            <div class="dl-toolbar">
              <label for="dl-rec-select" class="dl-sr-only">Pilih rekurens</label>
              <select id="dl-rec-select" class="dl-select dl-select-block" data-bind="recurrence">
                <option value="fib">Fibonacci: a_n = a_(n-1) + a_(n-2), a_0=0, a_1=1</option>
                <option value="hanoi">Menara Hanoi: H_n = 2·H_(n-1) + 1, H_1=1</option>
                <option value="inductionSum">Induksi deret: 1 + 2 + ... + n = n(n+1)/2</option>
                <option value="inductionOdd">Induksi deret ganjil: 1 + 3 + ... + (2n-1) = n²</option>
              </select>
              <div class="dl-btnrow">
                <button type="button" class="btn btn-solid" data-action="stepRecurrence"><i data-lucide="plus" class="w-3.5 h-3.5"></i>Langkah berikutnya</button>
                <button type="button" class="btn" data-action="resetRecurrence"><i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>Reset</button>
              </div>
            </div>
            <div id="dl-rec-steps" class="dl-stack-sm"></div>
          </div>
        </div>
      </section>

      <!-- ============ LAB 6: Interactive Graph Playground ============ -->
      <section id="dl-lab-graph" class="dl-lab" data-lab-panel="graph" hidden>
        <div class="dl-grid dl-grid-7-5">
          <div class="dl-card dl-stack">
            <div class="dl-card-head dl-wrap">
              <div>
                <h2><i data-lucide="waypoints" class="w-4 h-4"></i>Interactive Graph Playground</h2>
                <p class="dl-small dl-muted">Klik area kosong untuk menambah simpul (maks. 8). Klik dua simpul berurutan untuk membuat atau menghapus sisi. Simpul terpilih menjadi titik awal penelusuran.</p>
              </div>
              <div class="dl-btnrow">
                <button type="button" id="dl-graph-mode" class="btn" data-action="toggleGraphDirected" aria-pressed="false"><i data-lucide="share-2" class="w-3.5 h-3.5"></i><span>Mode: Tak Berarah</span></button>
                <button type="button" class="btn btn-solid" data-action="runTraversal" data-algo="BFS"><i data-lucide="play" class="w-3.5 h-3.5"></i>BFS</button>
                <button type="button" class="btn btn-solid" data-action="runTraversal" data-algo="DFS"><i data-lucide="play" class="w-3.5 h-3.5"></i>DFS</button>
                <button type="button" class="btn" data-action="resetGraph"><i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>Reset</button>
              </div>
            </div>
            <div id="dl-graph-banner" class="dl-alert dl-alert-info dl-mono" role="status">Urutan penelusuran: klik BFS atau DFS (mulai dari simpul A).</div>
            <svg id="dl-graph-svg" class="dl-svg dl-svg-graph" viewBox="0 0 600 340" role="img" aria-label="Kanvas graf interaktif"></svg>
            <div id="dl-graph-trace" class="dl-trace dl-mono dl-small"></div>
          </div>

          <div class="dl-card dl-stack">
            <h3 class="dl-h3">Representasi real-time</h3>
            <div>
              <span class="dl-label">Adjacency Matrix</span>
              <div id="dl-graph-matrix" class="dl-table-wrap"></div>
            </div>
            <div>
              <span class="dl-label">Adjacency List &amp; derajat simpul</span>
              <div id="dl-graph-list" class="dl-mono dl-small dl-stack-xs"></div>
            </div>
            <p id="dl-graph-facts" class="dl-small dl-muted"></p>
          </div>
        </div>
      </section>

<?php include __DIR__ . '/_reader-end.php'; ?>
</div>
