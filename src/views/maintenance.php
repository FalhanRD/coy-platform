<?php
/**
 * Halaman Pemeliharaan (HTTP 503) saat situs dimatikan dari /admin atau SITE_MAINTENANCE=1.
 * Variabel: $siteConfig
 */
$mTitle = (string) ($siteConfig['maintenance_title'] ?? 'Sedang Pemeliharaan');
$mMessage = (string) ($siteConfig['maintenance_message'] ?? 'COY sedang dinonaktifkan sementara untuk pembaruan. Coba lagi beberapa saat lagi.');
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
<meta name="theme-color" content="#0f172a">
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 24px;
    font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background:
      radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.14), transparent 40%),
      radial-gradient(circle at 80% 80%, rgba(15, 23, 42, 0.08), transparent 45%),
      #f8fafc;
    color: #0f172a;
  }
  .card {
    width: 100%;
    max-width: 520px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 24px;
    padding: 36px 32px;
    text-align: center;
    box-shadow: 0 24px 50px -24px rgba(15, 23, 42, 0.18);
  }
  .logo { width: 52px; height: 52px; margin: 0 auto 18px; display: block; }
  .badge {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 5px 12px; border-radius: 999px;
    background: #fef3c7; border: 1px solid #fde68a;
    color: #92400e; font-size: 11px; font-weight: 700;
    letter-spacing: 0.06em; text-transform: uppercase;
    margin-bottom: 16px;
  }
  .dot { width: 7px; height: 7px; border-radius: 999px; background: #d97706; }
  h1 { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 10px; }
  p { font-size: 14.5px; line-height: 1.65; color: #475569; margin-bottom: 18px; }
  .eta {
    display: inline-block;
    padding: 8px 14px;
    border-radius: 12px;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    font-size: 13px;
    font-weight: 600;
    color: #334155;
    margin-bottom: 22px;
  }
  .actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center;
    padding: 10px 18px; border-radius: 12px;
    font-size: 13px; font-weight: 700; text-decoration: none;
    border: 1px solid #e2e8f0; background: #fff; color: #334155;
    cursor: pointer; transition: 0.15s ease;
  }
  .btn:hover { border-color: #cbd5e1; background: #f8fafc; }
  .btn-primary { background: #10b981; border-color: #10b981; color: #fff; }
  .btn-primary:hover { background: #059669; border-color: #059669; }
  .foot { margin-top: 22px; font-size: 11.5px; color: #94a3b8; }
</style>
</head>
<body>
  <main class="card" role="main">
    <img src="/assets/img/favicon.svg" alt="COY" class="logo">
    <div class="badge"><span class="dot"></span><span>Offline / Maintenance</span></div>
    <h1><?= $h($mTitle) ?></h1>
    <p><?= nl2br($h($mMessage)) ?></p>
    <?php if ($mEta !== ''): ?>
      <div class="eta">Estimasi kembali: <?= $h($mEta) ?></div>
    <?php endif; ?>
    <div class="actions">
      <button type="button" class="btn btn-primary" onclick="location.reload()">Coba Muat Ulang</button>
    </div>
    <div class="foot">COY — Clone of Yarsuy · HTTP 503</div>
  </main>
</body>
</html>
