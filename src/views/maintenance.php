<?php
/**
 * Halaman Pemeliharaan (HTTP 503) saat situs dimatikan dari /admin atau SITE_MAINTENANCE=1.
 * Desain: Studio Split-Screen 44/56 (full-viewport, responsif desktop & mobile).
 * Variabel dari /admin ($siteConfig): maintenance_title, maintenance_message, maintenance_eta.
 */
$mTitle = trim((string) ($siteConfig['maintenance_title'] ?? '')) ?: 'Sedang Pemeliharaan';
$mMessage = trim((string) ($siteConfig['maintenance_message'] ?? '')) ?: 'COY sedang dinonaktifkan sementara untuk pembaruan. Coba lagi beberapa saat lagi.';
$mEta = trim((string) ($siteConfig['maintenance_eta'] ?? ''));
$h = static fn (string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= $h($mTitle) ?> — COY</title>
<link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg">
<meta name="theme-color" content="#0c2921">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@700;800&display=swap">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html { height: auto; }
  body {
    min-height: 100dvh;
    font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    display: grid;
    grid-template-columns: 44% 56%;
    background: #fafaf9;
    color: #18181b;
  }

  /* Left Deep Pine Brand Panel */
  .m3-left {
    background: #0c2921;
    color: #ecfdf5;
    padding: clamp(28px, 4.5vw, 56px);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
  }
  .m3-brand {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    position: relative;
    z-index: 2;
  }
  .m3-brand img { width: 34px; height: 34px; display: block; }
  .m3-brand strong {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: 18px;
    font-weight: 800;
    color: #ffffff;
    display: block;
    line-height: 1.1;
  }
  .m3-brand span { font-size: 11.5px; color: #6ee7b7; }
  .m3-big {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: clamp(92px, 14vw, 180px);
    font-weight: 800;
    letter-spacing: -0.06em;
    line-height: 0.9;
    color: rgba(110, 231, 183, 0.14);
    user-select: none;
    margin: 24px 0;
  }
  .m3-left-foot { position: relative; z-index: 2; max-width: 34ch; }
  .m3-left-foot p { font-size: 14px; line-height: 1.65; color: #a7f3d0; margin-bottom: 14px; }
  .m3-left-foot small {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11px;
    color: rgba(167, 243, 208, 0.65);
  }

  /* Right Warm Off-White Content Panel */
  .m3-right {
    padding: clamp(32px, 6vw, 80px) clamp(24px, 6vw, 76px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    background: #fafaf9;
  }
  .m3-tag {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11.5px;
    font-weight: 600;
    color: #065f46;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 18px;
  }
  .m3-tag::before { content: ''; width: 18px; height: 2px; background: #059669; }
  .m3-right h1 {
    font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    font-size: clamp(32px, 4.4vw, 52px);
    font-weight: 800;
    letter-spacing: -0.035em;
    line-height: 1.08;
    color: #09090b;
    margin-bottom: 18px;
  }
  .m3-msg {
    font-size: 15.5px;
    line-height: 1.72;
    color: #52525b;
    max-width: 50ch;
    margin-bottom: 28px;
  }
  .m3-steps {
    list-style: none;
    border-top: 1px solid #e4e4e7;
    margin-bottom: 30px;
    max-width: 480px;
  }
  .m3-steps li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    border-bottom: 1px solid #e4e4e7;
    font-size: 13.5px;
  }
  .m3-steps strong { color: #18181b; font-weight: 600; }
  .m3-steps span {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 11.5px;
    color: #71717a;
  }
  .m3-steps .is-now { color: #059669; font-weight: 700; }
  .m3-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; }
  .m3-btn {
    padding: 13px 24px;
    border-radius: 9px;
    border: 0;
    background: #0c2921;
    color: #ffffff;
    font-family: inherit;
    font-size: 13.5px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .m3-btn:hover { background: #059669; }
  .m3-eta { font-size: 13px; color: #52525b; }
  .m3-eta b { color: #18181b; }

  @media (max-width: 860px) {
    body { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    .m3-left { padding: 24px 20px; }
    .m3-big { font-size: 64px; margin: 12px 0 8px; }
    .m3-left-foot p { font-size: 13px; margin-bottom: 6px; }
    .m3-right { padding: 28px 20px 36px; justify-content: flex-start; }
    .m3-btn { width: 100%; }
  }
</style>
</head>
<body>
  <section class="m3-left">
    <div class="m3-brand">
      <img src="/assets/img/favicon.svg" alt="COY">
      <div><strong>COY</strong><span>Clone of Yarsuy</span></div>
    </div>
    <div class="m3-big" aria-hidden="true">503</div>
    <div class="m3-left-foot">
      <p>Sedang beres-beres sebentar supaya materi, kuis, dan lab praktik makin lancar saat kamu kembali.</p>
      <small>HTTP 503 · Service Temporarily Unavailable</small>
    </div>
  </section>

  <main class="m3-right" role="main">
    <div class="m3-tag">Pemeliharaan Sistem</div>
    <h1><?= $h($mTitle) ?></h1>
    <p class="m3-msg"><?= nl2br($h($mMessage)) ?></p>

    <ul class="m3-steps">
      <li><strong>01. Pembaruan &amp; sinkronisasi materi</strong><span class="is-now">Berlangsung</span></li>
      <li><strong>02. Pengecekan server &amp; compiler</strong><span>Berikutnya</span></li>
      <li><strong>03. Situs kembali dapat diakses</strong><span><?= $mEta !== '' ? $h($mEta) : 'Segera' ?></span></li>
    </ul>

    <div class="m3-actions">
      <button type="button" class="m3-btn" onclick="location.reload()">Coba Muat Ulang</button>
      <?php if ($mEta !== ''): ?>
      <span class="m3-eta">Estimasi: <b><?= $h($mEta) ?></b></span>
      <?php endif; ?>
    </div>
  </main>
</body>
</html>
