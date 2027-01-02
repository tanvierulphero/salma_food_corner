<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';
pf_ensure_order_edit_columns($pdo);

$shopId = (int)$config['app']['shop_id'];
$stmt = $pdo->prepare('SELECT name FROM pf_shops WHERE id = ? AND status = "active"');
$stmt->execute([$shopId]);
$shop = $stmt->fetch();
if (!$shop) {
    http_response_code(500);
    exit('Shop configuration not found. Check pf_shops and shop_id.');
}
$shopNameVal = trim((string)($shop['name'] ?? ''));
if ($shopNameVal === '' || strcasecmp($shopNameVal, 'My Print Shop') === 0) {
    $shop['name'] = 'ডকুমেন্ট কম্পিউটার';
    try {
        $pdo->prepare('UPDATE pf_shops SET name = ? WHERE id = ? AND (name = "" OR name = "My Print Shop")')->execute(['ডকুমেন্ট কম্পিউটার', $shopId]);
    } catch (Throwable $e) {}
}

$maxBytes = (int)($config['app']['max_upload_bytes'] ?? (20 * 1024 * 1024));
$maxMb = max(1, (int)round($maxBytes / 1024 / 1024));
$maxFiles = 20;

if (isset($_GET['clear_active_order'])) {
    unset($_SESSION['pf_active_order'], $_SESSION['pf_last_order']);
    header('Location: index.php', true, 303);
    exit;
}

if (isset($_GET['order'])) {
    $reqOrder = trim((string)$_GET['order']);
    if ($reqOrder !== '') {
        $_SESSION['pf_active_order'] = $reqOrder;
    }
}

$activeOrderNo = trim((string)($_GET['order'] ?? $_SESSION['pf_active_order'] ?? ''));

if (isset($_GET['check_status'])) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    if ($activeOrderNo === '') {
        echo json_encode(['ok' => true, 'found' => false, 'signature' => ''], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $chkStmt = $pdo->prepare('SELECT order_number, order_status, payment_status FROM pf_orders WHERE order_number = ? AND shop_id = ? LIMIT 1');
    $chkStmt->execute([$activeOrderNo, $shopId]);
    $chkRow = $chkStmt->fetch();
    if (!$chkRow) {
        echo json_encode(['ok' => true, 'found' => false, 'signature' => ''], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $ordSt = (string)($chkRow['order_status'] ?? '');
    $paySt = (string)($chkRow['payment_status'] ?? '');
    echo json_encode([
        'ok' => true,
        'found' => true,
        'order_number' => (string)$chkRow['order_number'],
        'order_status' => $ordSt,
        'payment_status' => $paySt,
        'signature' => $ordSt . '|' . $paySt,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$flashMsg = (string)($_SESSION['pf_flash'] ?? '');
$flashType = (string)($_SESSION['pf_flash_type'] ?? 'info');
$lastOrder = is_array($_SESSION['pf_last_order'] ?? null) ? $_SESSION['pf_last_order'] : null;
unset($_SESSION['pf_flash'], $_SESSION['pf_flash_type'], $_SESSION['pf_last_order']);

if ($activeOrderNo === '' && $lastOrder && !empty($lastOrder['order_number'])) {
    $activeOrderNo = (string)$lastOrder['order_number'];
    $_SESSION['pf_active_order'] = $activeOrderNo;
}

$activeOrder = null;
$activeOrderFileCount = (int)($lastOrder['file_count'] ?? 0);
$orderLookupNotFound = false;
if ($activeOrderNo !== '') {
    try {
        $ordStmt = $pdo->prepare(
            'SELECT o.id, o.order_number, o.customer_name, o.order_status, o.payment_status,
                    COALESCE(o.print_mode, "as_is") AS print_mode, o.customer_note,
                    (SELECT COUNT(*) FROM pf_order_items i WHERE i.order_id = o.id) AS item_count
             FROM pf_orders o
             WHERE o.order_number = ? AND o.shop_id = ?
             LIMIT 1'
        );
        $ordStmt->execute([$activeOrderNo, $shopId]);
    } catch (Throwable $e) {
        $ordStmt = $pdo->prepare(
            'SELECT o.id, o.order_number, o.customer_name, o.order_status, o.payment_status,
                    (SELECT COUNT(*) FROM pf_order_items i WHERE i.order_id = o.id) AS item_count
             FROM pf_orders o
             WHERE o.order_number = ? AND o.shop_id = ?
             LIMIT 1'
        );
        $ordStmt->execute([$activeOrderNo, $shopId]);
    }
    $activeOrder = $ordStmt->fetch() ?: null;
    if ($activeOrder) {
        $activeOrderFileCount = max($activeOrderFileCount, (int)($activeOrder['item_count'] ?? 0));
    } else {
        if (isset($_GET['order']) && trim((string)$_GET['order']) !== '') {
            $orderLookupNotFound = true;
        }
        unset($_SESSION['pf_active_order']);
    }
}

$orderStatusLabels = [
    'pending_payment' => ['অর্ডার: পেমেন্ট বাকি', '#fef3c7', '#92400e'],
    'confirmed' => ['অর্ডার: নিশ্চিত হয়েছে', '#dbeafe', '#1e40af'],
    'queued' => ['অর্ডার: প্রিন্ট সারিতে', '#e0e7ff', '#3730a3'],
    'printing' => ['অর্ডার: প্রিন্ট হচ্ছে', '#fae8ff', '#86198f'],
    'completed' => ['অর্ডার: প্রিন্ট সম্পন্ন', '#d1fae5', '#065f46'],
    'cancelled' => ['অর্ডার: বাতিল হয়েছে', '#fee2e2', '#991b1b'],
];
$payStatusLabels = [
    'unpaid' => ['পেমেন্ট: বাকি', '#fef3c7', '#92400e'],
    'pending' => ['পেমেন্ট: যাচাইাধীন', '#dbeafe', '#1e40af'],
    'partial' => ['পেমেন্ট: আংশিক', '#e0e7ff', '#3730a3'],
    'paid' => ['পেমেন্ট: পরিশোধিত', '#d1fae5', '#065f46'],
    'refunded' => ['পেমেন্ট: রিফান্ড', '#f1f5f9', '#334155'],
    'failed' => ['পেমেন্ট: ব্যর্থ', '#fee2e2', '#991b1b'],
];
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>অনলাইন প্রিন্ট - <?= h($shop['name']) ?></title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #f4f6f8;
    --surface: #ffffff;
    --surface-subtle: #f8fafc;
    --border: #e2e8f0;
    --border-strong: #cbd5e1;
    --text: #0f172a;
    --muted: #475569;
    --accent: #146c43;
    --accent-hover: #0f5132;
    --accent-soft: #ecfdf5;
    --accent-border: #a7f3d0;
    --danger: #b91c1c;
    --danger-soft: #fef2f2;
    --danger-border: #fecaca;
  }

  *, *::before, *::after { box-sizing: border-box; }

  body {
    font-family: "Hind Siliguri", system-ui, -apple-system, "Noto Sans Bengali", sans-serif;
    background: var(--bg);
    color: var(--text);
    margin: 0;
    padding: 0;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }

  main {
    max-width: 620px;
    margin: 24px auto;
    padding: 0 16px 40px;
  }

  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 24px;
    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.05);
  }

  .page-head {
    margin-bottom: 18px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--border);
  }

  h1 {
    font-size: clamp(1.3rem, 2.5vw, 1.55rem);
    font-weight: 700;
    line-height: 1.25;
    margin: 0 0 4px;
    color: var(--text);
    text-wrap: balance;
  }

  .subhead {
    margin: 0;
    font-size: 13.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* Alerts & Status */
  .note {
    padding: 12px 14px;
    border-radius: 12px;
    font-size: 14px;
    margin: 0 0 16px;
    border: 1px solid var(--border);
    background: var(--surface-subtle);
  }
  .note-error {
    background: var(--danger-soft);
    border-color: var(--danger-border);
    color: var(--danger);
  }
  .note-success {
    background: var(--accent-soft);
    border-color: var(--accent-border);
    color: #065f46;
  }

  .status-card {
    background: var(--accent-soft);
    border: 1px solid var(--accent-border);
    border-radius: 14px;
    padding: 14px 16px;
    margin: 0 0 18px;
    color: #064e3b;
  }

  .status-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 6px;
  }
  .status-head strong { font-size: 15px; font-weight: 700; }

  .status-dismiss {
    color: #047857;
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    padding: 2px 6px;
    border-radius: 6px;
  }
  .status-dismiss:hover { background: rgba(4, 120, 87, 0.1); }

  .status-meta {
    margin: 0 0 8px;
    font-size: 13.5px;
    font-variant-numeric: tabular-nums;
  }
  .status-meta code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.8);
    padding: 2px 6px;
    border-radius: 6px;
  }

  .status-tag {
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 700;
  }

  .status-hint {
    margin: 6px 0 0;
    font-size: 12.5px;
    color: #047857;
  }

  /* Form Layout */
  .form-stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .field-label {
    display: block;
    font-size: 13.5px;
    font-weight: 700;
    color: var(--text);
    margin: 0 0 6px;
  }

  input[type="text"],
  input[type="tel"],
  input[type="number"],
  textarea {
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    font: inherit;
    font-size: 15px;
    background: var(--surface);
    color: var(--text);
    transition: border-color 0.15s ease;
  }

  input:focus-visible,
  button:focus-visible,
  textarea:focus-visible,
  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  /* Big Dropzone */
  .dropzone {
    position: relative;
    border: 2px dashed #94a3b8;
    border-radius: 16px;
    background: var(--surface-subtle);
    padding: 28px 18px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s ease, background-color 0.15s ease;
  }

  .dropzone.is-compact {
    padding: 14px 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .dropzone:hover,
  .dropzone.is-dragover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .dropzone input[type="file"] {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .dropzone-icon {
    width: 48px;
    height: 48px;
    margin: 0 auto 10px;
    border-radius: 12px;
    background: #e2e8f0;
    color: var(--text);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background-color 0.15s ease, color 0.15s ease;
  }

  .dropzone.is-compact .dropzone-icon {
    width: 34px;
    height: 34px;
    margin: 0;
    border-radius: 8px;
  }

  .dropzone:hover .dropzone-icon,
  .dropzone.is-dragover .dropzone-icon {
    background: #d1fae5;
    color: var(--accent);
  }

  .dropzone-title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--text);
  }

  .dropzone.is-compact .dropzone-title {
    font-size: 14.5px;
  }

  .dropzone-sub {
    margin: 3px 0 0;
    font-size: 13px;
    color: var(--muted);
  }

  .dropzone.is-compact .dropzone-sub {
    display: none;
  }

  .file-error-box {
    margin-top: 8px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--danger-soft);
    border: 1px solid var(--danger-border);
    color: var(--danger);
    font-size: 13px;
    font-weight: 600;
    display: none;
  }

  /* Selected Files Preview Grid/List */
  .file-list-wrap {
    margin-top: 12px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    overflow: hidden;
    display: none;
  }

  .file-list-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 9px 12px;
    background: var(--surface-subtle);
    border-bottom: 1px solid var(--border);
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .file-head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .mini-btn {
    min-height: 34px;
    padding: 4px 11px;
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  .mini-btn:hover { background: #f1f5f9; }
  .mini-btn-accent {
    border-color: var(--accent-border);
    background: var(--accent-soft);
    color: #065f46;
  }
  .mini-btn-accent:hover { background: #d1fae5; }
  .mini-btn-danger {
    border-color: var(--danger-border);
    background: var(--danger-soft);
    color: var(--danger);
  }
  .mini-btn-danger:hover { background: #fee2e2; }

  .file-list {
    list-style: none;
    margin: 0;
    padding: 10px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
    gap: 10px;
    max-height: 320px;
    overflow-y: auto;
  }

  .file-card {
    position: relative;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-subtle);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .file-card.is-invalid {
    border-color: var(--danger-border);
    background: var(--danger-soft);
  }

  .file-preview-box {
    height: 92px;
    background: #eef2f6;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .file-preview-box img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .file-badge {
    padding: 6px 10px;
    border-radius: 8px;
    background: #ffffff;
    border: 1px solid var(--border-strong);
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
    letter-spacing: 0.02em;
  }

  .file-card-info {
    padding: 7px 9px;
    background: var(--surface);
    border-top: 1px solid var(--border);
  }

  .file-name {
    font-size: 12px;
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .file-size {
    font-size: 11px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .file-card.is-invalid .file-size { color: var(--danger); font-weight: 600; }

  .remove-btn {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 28px;
    height: 28px;
    border: 1px solid rgba(15, 23, 42, 0.14);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    color: var(--text);
    font-size: 17px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
  }
  .remove-btn:hover {
    background: #fee2e2;
    border-color: var(--danger-border);
    color: var(--danger);
  }

  .add-tile-btn {
    min-height: 138px;
    border: 2px dashed var(--border-strong);
    border-radius: 12px;
    background: var(--surface-subtle);
    color: var(--accent);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 12px;
    transition: border-color 0.15s ease, background-color 0.15s ease;
  }
  .add-tile-btn:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .add-tile-plus {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: var(--accent-soft);
    border: 1px solid var(--accent-border);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    line-height: 1;
  }

  /* Quick Print Controls */
  .controls-row {
    display: grid;
    grid-template-columns: 150px 1fr;
    gap: 12px;
    align-items: end;
  }

  .stepper {
    display: flex;
    align-items: center;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    background: var(--surface);
    overflow: hidden;
    height: 44px;
  }

  .step-btn {
    width: 44px;
    height: 44px;
    border: 0;
    background: var(--surface-subtle);
    color: var(--text);
    font: inherit;
    font-size: 19px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .step-btn:hover { background: #e2e8f0; }

  .stepper input[type="number"] {
    min-height: 42px;
    height: 42px;
    border: 0;
    border-radius: 0;
    text-align: center;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding: 0 4px;
    -moz-appearance: textfield;
  }
  .stepper input[type="number"]::-webkit-outer-spin-button,
  .stepper input[type="number"]::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  .seg-group {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
    padding: 4px;
    border-radius: 11px;
    background: #f1f5f9;
    border: 1px solid var(--border);
  }
  .seg-group.cols-3 { grid-template-columns: repeat(3, 1fr); }

  .seg-btn {
    min-height: 36px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .seg-btn:hover { color: var(--text); }
  .seg-btn.is-active {
    background: var(--surface);
    color: var(--accent);
    font-weight: 700;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.1);
  }

  /* Compact Extra Options Bar */
  .extra-bar {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-subtle);
    padding: 10px 14px;
  }
  .extra-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .extra-summary-text {
    font-size: 13px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .extra-summary-text strong { color: var(--text); }

  .extra-toggle-btn {
    min-height: 36px;
    padding: 4px 12px;
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .extra-toggle-btn:hover { background: #f1f5f9; }

  .extra-fields {
    display: none;
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    gap: 12px;
  }
  .extra-fields.is-open {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .submit-btn {
    width: 100%;
    min-height: 48px;
    padding: 12px 18px;
    border: 0;
    border-radius: 12px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.15s ease, transform 0.1s ease;
  }
  .submit-btn:hover { background: var(--accent-hover); }
  .submit-btn:active { transform: scale(0.99); }
  .submit-btn:disabled { opacity: 0.65; cursor: not-allowed; }

  /* Step-2 Name Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(15, 23, 42, 0.52);
    backdrop-filter: blur(2px);
    display: none;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .modal-backdrop.is-open { display: flex; }

  .modal-card {
    width: 100%;
    max-width: 430px;
    background: var(--surface);
    border-radius: 18px;
    border: 1px solid var(--border);
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.22);
    overflow: hidden;
  }

  .modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 18px 20px 14px;
    border-bottom: 1px solid var(--border);
  }
  .modal-head h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
    color: var(--text);
  }
  .modal-summary {
    margin: 2px 0 0;
    font-size: 12.5px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .modal-close {
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 8px;
    background: var(--surface-subtle);
    color: var(--muted);
    font-size: 20px;
    cursor: pointer;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .modal-close:hover { background: #e2e8f0; color: var(--text); }

  .modal-body {
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .modal-body textarea {
    min-height: 64px;
    resize: vertical;
  }

  .modal-foot {
    display: flex;
    gap: 10px;
    padding: 14px 20px;
    border-top: 1px solid var(--border);
    background: var(--surface-subtle);
  }

  .btn-cancel {
    min-height: 46px;
    padding: 0 18px;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 14.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-cancel:hover { background: #f1f5f9; }

  .modal-foot .submit-btn {
    flex: 1;
    min-height: 46px;
  }

  /* Order Tracker Footer */
  .track-box {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .track-title {
    display: block;
    font-size: 13px;
    font-weight: 700;
    color: var(--muted);
    margin-bottom: 8px;
  }
  .track-form {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .track-form input {
    flex: 1;
    min-height: 42px;
    padding: 8px 12px;
    font-size: 14px;
  }
  .track-form button {
    min-height: 42px;
    padding: 0 16px;
    border: 1px solid var(--border-strong);
    border-radius: 10px;
    background: var(--surface-subtle);
    color: var(--text);
    font: inherit;
    font-size: 13.5px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  .track-form button:hover { background: #e2e8f0; }

  @media (max-width: 560px) {
    main { margin: 12px auto; padding: 0 12px 28px; }
    .panel { padding: 18px 16px; border-radius: 16px; }
    .controls-row,
    .extra-fields.is-open {
      grid-template-columns: 1fr;
    }
    .file-list {
      grid-template-columns: repeat(2, 1fr);
    }
    .modal-backdrop {
      align-items: flex-end;
      padding: 0;
    }
    .modal-card {
      max-width: 100%;
      border-radius: 20px 20px 0 0;
    }
  }
</style>
</head>
<body>
<main>
  <section class="panel">
    <header class="page-head">
      <h1><?= h($shop['name']) ?> — অনলাইন প্রিন্ট</h1>
      <p class="subhead">ফাইল বা ছবি জমা দিন · প্রতিটি সর্বোচ্চ <?= $maxMb ?> MB (সর্বোচ্চ <?= $maxFiles ?>টি)</p>
    </header>

    <?php if ($activeOrder):
      $actOrderNo = (string)$activeOrder['order_number'];
      $actOrdSt = (string)($activeOrder['order_status'] ?? 'confirmed');
      $actPaySt = (string)($activeOrder['payment_status'] ?? 'unpaid');
      $actCustomerNote = trim((string)($activeOrder['customer_note'] ?? ''));
      $ordMeta = $orderStatusLabels[$actOrdSt] ?? [$actOrdSt, '#f1f5f9', '#334155'];
      $isJustSubmitted = ($lastOrder && (($lastOrder['order_number'] ?? '') === $actOrderNo));
    ?>
    <div class="status-card" id="liveOrderStatusBox" data-order="<?= h($actOrderNo) ?>" data-sig="<?= h($actOrdSt . '|' . $actPaySt) ?>">
      <div class="status-head">
        <strong><?= $isJustSubmitted ? 'অর্ডার জমা হয়েছে!' : 'অর্ডারের সর্বশেষ স্ট্যাটাস' ?></strong>
        <a class="status-dismiss" href="index.php?clear_active_order=1">বন্ধ করুন ×</a>
      </div>
      <p class="status-meta">
        অর্ডার নম্বর: <code><?= h($actOrderNo) ?></code>
        <?php if ($activeOrderFileCount > 0): ?> · <?= $activeOrderFileCount ?>টি ফাইল<?php endif; ?>
        <?php if (!empty($activeOrder['customer_name'])): ?> · <?= h((string)$activeOrder['customer_name']) ?><?php endif; ?>
      </p>
      <div>
        <span class="status-tag" style="background:<?= $ordMeta[1] ?>;color:<?= $ordMeta[2] ?>"><?= h($ordMeta[0]) ?></span>
      </div>
      <?php if ($actCustomerNote !== ''): ?>
        <p style="margin:6px 0 0;font-size:12.5px;color:#334155"><strong>নোট:</strong> <?= h($actCustomerNote) ?></p>
      <?php endif; ?>
      <p id="statusRefreshHint" class="status-hint">দোকান থেকে প্রিন্টের স্ট্যাটাস আপডেট হলে এখানে দেখতে পাবেন।</p>
    </div>
    <?php elseif ($orderLookupNotFound): ?>
    <p class="note note-error">দুঃখিত, "<?= h($activeOrderNo) ?>" নম্বরের কোনো অর্ডার পাওয়া যায়নি।</p>
    <?php elseif ($flashMsg !== ''): ?>
    <p class="note <?= $flashType === 'error' ? 'note-error' : 'note-success' ?>"><?= h($flashMsg) ?></p>
    <?php endif; ?>

    <form id="printOrderForm" class="form-stack" action="upload.php" method="post" enctype="multipart/form-data">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
      <input type="hidden" name="upload_nonce" value="<?= h(bin2hex(random_bytes(16))) ?>">
      <input type="hidden" id="color_mode" name="color_mode" value="bw">
      <input type="hidden" id="paper_size" name="paper_size" value="A4">
      <input type="hidden" id="sides" name="sides" value="single">
      <input type="hidden" id="print_mode" name="print_mode" value="as_is">

      <!-- 1. Big Tap / Drop Upload Box with Image Previews & + Button -->
      <div>
        <div id="dropZone" class="dropzone">
          <input id="file" type="file" name="documents[]" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" multiple aria-label="প্রিন্টের ফাইল বা ছবি নির্বাচন করুন">
          <div class="dropzone-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="17 8 12 3 7 8"/>
              <line x1="12" y1="3" x2="12" y2="15"/>
            </svg>
          </div>
          <p class="dropzone-title" id="dropZoneTitle">এখানে ট্যাপ করে ফাইল বা ছবি দিন</p>
          <p class="dropzone-sub">PDF, Word, Excel, JPG বা PNG · একসাথে একাধিক ফাইল নেওয়া যাবে</p>
        </div>

        <div id="fileErrorBox" class="file-error-box" role="alert"></div>

        <div id="fileListWrap" class="file-list-wrap">
          <div class="file-list-head">
            <span id="fileSummary">0টি ফাইল</span>
            <div class="file-head-actions">
              <button type="button" id="addMoreFilesBtn" class="mini-btn mini-btn-accent">+ আরও যোগ করুন</button>
              <button type="button" id="clearFilesBtn" class="mini-btn mini-btn-danger">সব মুছুন</button>
            </div>
          </div>
          <ul id="fileList" class="file-list"></ul>
        </div>
      </div>

      <!-- 2. Simple Print Settings -->
      <div class="controls-row">
        <div>
          <label class="field-label" for="copies">কপি সংখ্যা</label>
          <div class="stepper">
            <button type="button" id="copiesMinus" class="step-btn" aria-label="কপি কমান">−</button>
            <input id="copies" type="number" name="copies" min="1" max="100" value="1" required>
            <button type="button" id="copiesPlus" class="step-btn" aria-label="কপি বাড়ান">+</button>
          </div>
        </div>

        <div>
          <span class="field-label">রং</span>
          <div class="seg-group" id="colorGroup" role="group" aria-label="প্রিন্টের রং">
            <button type="button" class="seg-btn is-active" data-target="color_mode" data-val="bw" aria-pressed="true">সাদা-কালো</button>
            <button type="button" class="seg-btn" data-target="color_mode" data-val="color" aria-pressed="false">কালার</button>
          </div>
        </div>
      </div>

      <!-- 3. Paper & Sides (Default A4 Single-sided) -->
      <div class="extra-bar">
        <div class="extra-summary">
          <span class="extra-summary-text">কাগজ ও পাশ: <strong id="extraSummaryLabel">A4 · একপাশে</strong></span>
          <button type="button" id="toggleExtraBtn" class="extra-toggle-btn" aria-expanded="false" aria-controls="extraFieldsPanel">পরিবর্তন</button>
        </div>

        <div id="extraFieldsPanel" class="extra-fields">
          <div>
            <span class="field-label">কাগজের সাইজ</span>
            <div class="seg-group cols-3" id="paperGroup" role="group" aria-label="কাগজের সাইজ">
              <button type="button" class="seg-btn is-active" data-target="paper_size" data-val="A4" aria-pressed="true">A4</button>
              <button type="button" class="seg-btn" data-target="paper_size" data-val="LEGAL" aria-pressed="false">LEGAL</button>
              <button type="button" class="seg-btn" data-target="paper_size" data-val="A3" aria-pressed="false">A3</button>
            </div>
          </div>

          <div>
            <span class="field-label">পৃষ্ঠার পাশ</span>
            <div class="seg-group" id="sidesGroup" role="group" aria-label="পৃষ্ঠার পাশ">
              <button type="button" class="seg-btn is-active" data-target="sides" data-val="single" aria-pressed="true">একপাশে</button>
              <button type="button" class="seg-btn" data-target="sides" data-val="duplex" aria-pressed="false">দুইপাশে</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. Primary Order Button (opens Name & Submit Modal) -->
      <button id="openSubmitModalBtn" class="submit-btn" type="button">অর্ডার জমা দিন</button>

      <!-- Step 2 Modal: Enter Name & Submit -->
      <div id="customerSubmitModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="submitModalTitle">
        <div class="modal-card">
          <div class="modal-head">
            <div>
              <h2 id="submitModalTitle">আপনার নাম লিখে জমা দিন</h2>
              <p id="modalOrderSummary" class="modal-summary">১টি ফাইল · ১ কপি · সাদা-কালো</p>
            </div>
            <button type="button" id="closeSubmitModalBtn" class="modal-close" aria-label="বন্ধ করুন">×</button>
          </div>

          <div class="modal-body">
            <div>
              <label class="field-label" for="customer_name">আপনার নাম *</label>
              <input id="customer_name" name="customer_name" type="text" autocomplete="name" maxlength="120" placeholder="যেমন: মো. রাশেদ" required>
            </div>

            <div>
              <label class="field-label" for="phone">মোবাইল নম্বর (ঐচ্ছিক)</label>
              <input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="30" placeholder="017XXXXXXXX">
            </div>

            <div>
              <label class="field-label" for="customer_note">কোনো কথা থাকলে লিখুন (ঐচ্ছিক)</label>
              <textarea id="customer_note" name="customer_note" maxlength="500" rows="2" placeholder="যেমন: ২ ছবি এক পেজে বসাবেন, বা একটু এডিট লাগবে..."></textarea>
            </div>
          </div>

          <div class="modal-foot">
            <button type="button" id="cancelSubmitModalBtn" class="btn-cancel">বাতিল</button>
            <button id="submitBtn" class="submit-btn" type="submit">অর্ডার কনফার্ম করুন</button>
          </div>
        </div>
      </div>
    </form>

    <div class="track-box">
      <span class="track-title">আগের অর্ডারের অবস্থা দেখতে নম্বর দিন</span>
      <form class="track-form" method="get" action="index.php">
        <input type="text" name="order" placeholder="অর্ডার নম্বর (যেমন: PF261228...)" value="<?= h($activeOrder ? (string)$activeOrder['order_number'] : '') ?>" required>
        <button type="submit">দেখুন</button>
      </form>
    </div>
  </section>
</main>

<script>
(function () {
  var MAX_BYTES = <?= $maxBytes ?>;
  var MAX_MB = <?= $maxMb ?>;
  var MAX_FILES = <?= $maxFiles ?>;
  var ALLOWED_EXT = { pdf: 1, doc: 1, docx: 1, xls: 1, xlsx: 1, jpg: 1, jpeg: 1, png: 1 };
  var IMAGE_EXT = { jpg: 1, jpeg: 1, png: 1 };

  var form = document.getElementById('printOrderForm');
  var dropZone = document.getElementById('dropZone');
  var dropZoneTitle = document.getElementById('dropZoneTitle');
  var fileInput = document.getElementById('file');
  var addMoreBtn = document.getElementById('addMoreFilesBtn');
  var listWrap = document.getElementById('fileListWrap');
  var listEl = document.getElementById('fileList');
  var summaryEl = document.getElementById('fileSummary');
  var clearBtn = document.getElementById('clearFilesBtn');
  var errorBox = document.getElementById('fileErrorBox');

  var openModalBtn = document.getElementById('openSubmitModalBtn');
  var submitModal = document.getElementById('customerSubmitModal');
  var closeModalBtn = document.getElementById('closeSubmitModalBtn');
  var cancelModalBtn = document.getElementById('cancelSubmitModalBtn');
  var modalSummary = document.getElementById('modalOrderSummary');
  var submitBtn = document.getElementById('submitBtn');

  var nameInput = document.getElementById('customer_name');
  var phoneInput = document.getElementById('phone');
  var copiesInput = document.getElementById('copies');
  var copiesMinus = document.getElementById('copiesMinus');
  var copiesPlus = document.getElementById('copiesPlus');

  var colorInput = document.getElementById('color_mode');
  var paperInput = document.getElementById('paper_size');
  var sidesInput = document.getElementById('sides');

  var toggleExtraBtn = document.getElementById('toggleExtraBtn');
  var extraFieldsPanel = document.getElementById('extraFieldsPanel');
  var extraSummaryLabel = document.getElementById('extraSummaryLabel');

  var canAccumulate = typeof DataTransfer !== 'undefined';
  var selectedFiles = [];
  var previewUrls = [];

  var savedName = '';
  var savedPhone = '';
  try {
    savedName = localStorage.getItem('pf_saved_name') || '';
    savedPhone = localStorage.getItem('pf_saved_phone') || '';
    if (nameInput && !nameInput.value && savedName) nameInput.value = savedName;
    if (phoneInput && !phoneInput.value && savedPhone) phoneInput.value = savedPhone;
  } catch (e) {}

  function formatBytes(bytes) {
    if (bytes <= 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getExt(name) {
    var dot = name.lastIndexOf('.');
    return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  }

  function getFileError(file) {
    var ext = getExt(file.name);
    if (!ALLOWED_EXT[ext]) return 'গ্রহণযোগ্য নয় (PDF, Word, Excel, JPG, PNG দিন)';
    if (file.size <= 0) return 'ফাইলটি খালি';
    if (file.size > MAX_BYTES) return MAX_MB + ' MB সীমা অতিক্রম করেছে';
    return '';
  }

  function showError(msg) {
    if (!msg) {
      errorBox.style.display = 'none';
      errorBox.textContent = '';
      return;
    }
    errorBox.textContent = msg;
    errorBox.style.display = 'block';
  }

  function revokePreviews() {
    for (var i = 0; i < previewUrls.length; i++) {
      try { URL.revokeObjectURL(previewUrls[i]); } catch (e) {}
    }
    previewUrls = [];
  }

  function syncInputFiles() {
    if (!canAccumulate) return;
    var dt = new DataTransfer();
    for (var i = 0; i < selectedFiles.length; i++) {
      dt.items.add(selectedFiles[i]);
    }
    fileInput.files = dt.files;
  }

  function renderFiles() {
    revokePreviews();
    listEl.innerHTML = '';

    if (selectedFiles.length === 0) {
      listWrap.style.display = 'none';
      if (dropZone) dropZone.classList.remove('is-compact');
      if (dropZoneTitle) dropZoneTitle.textContent = 'এখানে ট্যাপ করে ফাইল বা ছবি দিন';
      return;
    }

    if (dropZone) dropZone.classList.add('is-compact');
    if (dropZoneTitle) dropZoneTitle.textContent = '+ আরও ফাইল বা ছবি যোগ করুন';

    var totalBytes = 0;
    var hasInvalid = false;

    for (var i = 0; i < selectedFiles.length; i++) {
      (function (idx) {
        var file = selectedFiles[idx];
        var ext = getExt(file.name);
        var err = getFileError(file);
        if (err) hasInvalid = true;
        totalBytes += file.size;

        var li = document.createElement('li');
        li.className = 'file-card' + (err ? ' is-invalid' : '');

        var prevBox = document.createElement('div');
        prevBox.className = 'file-preview-box';
        if (IMAGE_EXT[ext] && typeof URL !== 'undefined' && URL.createObjectURL) {
          var img = document.createElement('img');
          var objUrl = URL.createObjectURL(file);
          previewUrls.push(objUrl);
          img.src = objUrl;
          img.alt = file.name;
          prevBox.appendChild(img);
        } else {
          var badge = document.createElement('span');
          badge.className = 'file-badge';
          badge.textContent = (ext || 'FILE').toUpperCase().slice(0, 4);
          prevBox.appendChild(badge);
        }

        var info = document.createElement('div');
        info.className = 'file-card-info';

        var nameDiv = document.createElement('div');
        nameDiv.className = 'file-name';
        nameDiv.textContent = file.name;

        var sizeDiv = document.createElement('div');
        sizeDiv.className = 'file-size';
        sizeDiv.textContent = err ? err : formatBytes(file.size);

        info.appendChild(nameDiv);
        info.appendChild(sizeDiv);
        li.appendChild(prevBox);
        li.appendChild(info);

        if (canAccumulate) {
          var removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'remove-btn';
          removeBtn.title = 'ফাইল বাদ দিন';
          removeBtn.setAttribute('aria-label', file.name + ' বাদ দিন');
          removeBtn.textContent = '×';
          removeBtn.addEventListener('click', function () {
            selectedFiles.splice(idx, 1);
            syncInputFiles();
            showError('');
            renderFiles();
          });
          li.appendChild(removeBtn);
        }

        listEl.appendChild(li);
      })(i);
    }

    if (canAccumulate && selectedFiles.length < MAX_FILES) {
      var addTileLi = document.createElement('li');
      var addTileBtn = document.createElement('button');
      addTileBtn.type = 'button';
      addTileBtn.className = 'add-tile-btn';
      addTileBtn.setAttribute('aria-label', 'আরও ফাইল যোগ করুন');
      var plusCircle = document.createElement('span');
      plusCircle.className = 'add-tile-plus';
      plusCircle.textContent = '+';
      var plusLabel = document.createElement('span');
      plusLabel.textContent = 'আরও যোগ করুন';
      addTileBtn.appendChild(plusCircle);
      addTileBtn.appendChild(plusLabel);
      addTileBtn.addEventListener('click', function () {
        fileInput.click();
      });
      addTileLi.appendChild(addTileBtn);
      listEl.appendChild(addTileLi);
    }

    summaryEl.textContent = selectedFiles.length + 'টি ফাইল (' + formatBytes(totalBytes) + ')';
    listWrap.style.display = 'block';
    clearBtn.style.display = canAccumulate ? 'inline-block' : 'none';
    if (addMoreBtn) addMoreBtn.style.display = canAccumulate && selectedFiles.length < MAX_FILES ? 'inline-block' : 'none';

    if (hasInvalid) {
      showError('লাল রঙের ফাইলটি বাদ দিয়ে সঠিক ফাইল দিন।');
    }
  }

  function addIncomingFiles(fileListObj) {
    showError('');
    var incoming = Array.prototype.slice.call(fileListObj || []);
    if (!incoming.length) return;

    if (!canAccumulate) {
      selectedFiles = incoming;
      if (selectedFiles.length > MAX_FILES) {
        showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল পাঠানো যাবে।');
      }
      renderFiles();
      return;
    }

    var skippedLimit = false;
    for (var i = 0; i < incoming.length; i++) {
      var f = incoming[i];
      var isDup = selectedFiles.some(function (ex) {
        return ex.name === f.name && ex.size === f.size && ex.lastModified === f.lastModified;
      });
      if (isDup) continue;
      if (selectedFiles.length >= MAX_FILES) {
        skippedLimit = true;
        break;
      }
      selectedFiles.push(f);
    }

    syncInputFiles();
    renderFiles();
    if (skippedLimit) {
      showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল যোগ করা যাবে।');
    }
  }

  fileInput.addEventListener('change', function () {
    addIncomingFiles(fileInput.files);
  });

  if (addMoreBtn) {
    addMoreBtn.addEventListener('click', function () {
      fileInput.click();
    });
  }

  if (dropZone) {
    ['dragenter', 'dragover'].forEach(function (evName) {
      dropZone.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evName) {
      dropZone.addEventListener(evName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('is-dragover');
      });
    });
    dropZone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        addIncomingFiles(e.dataTransfer.files);
      }
    });
  }

  clearBtn.addEventListener('click', function () {
    selectedFiles = [];
    syncInputFiles();
    showError('');
    renderFiles();
  });

  // Copies stepper
  function clampCopies(val) {
    var n = parseInt(val, 10);
    if (isNaN(n) || n < 1) return 1;
    if (n > 100) return 100;
    return n;
  }

  if (copiesMinus && copiesPlus && copiesInput) {
    copiesMinus.addEventListener('click', function () {
      copiesInput.value = String(clampCopies((parseInt(copiesInput.value, 10) || 1) - 1));
    });
    copiesPlus.addEventListener('click', function () {
      copiesInput.value = String(clampCopies((parseInt(copiesInput.value, 10) || 1) + 1));
    });
    copiesInput.addEventListener('blur', function () {
      copiesInput.value = String(clampCopies(copiesInput.value));
    });
  }

  // Segmented 1-tap controls
  var segButtons = document.querySelectorAll('.seg-btn');

  function syncSegmentedUI() {
    var values = {
      color_mode: colorInput ? colorInput.value : 'bw',
      paper_size: paperInput ? paperInput.value : 'A4',
      sides: sidesInput ? sidesInput.value : 'single'
    };

    for (var i = 0; i < segButtons.length; i++) {
      var btn = segButtons[i];
      var t = btn.getAttribute('data-target');
      var v = btn.getAttribute('data-val');
      var active = values[t] === v;
      btn.classList.remove('is-active');
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) btn.classList.add('is-active');
    }

    if (extraSummaryLabel) {
      extraSummaryLabel.textContent = values.paper_size + ' · ' + (values.sides === 'duplex' ? 'দুইপাশে' : 'একপাশে');
    }
  }

  for (var b = 0; b < segButtons.length; b++) {
    segButtons[b].addEventListener('click', function () {
      var targetId = this.getAttribute('data-target');
      var val = this.getAttribute('data-val');
      var hiddenEl = document.getElementById(targetId);
      if (hiddenEl && val) {
        hiddenEl.value = val;
        syncSegmentedUI();
      }
    });
  }
  syncSegmentedUI();

  if (toggleExtraBtn && extraFieldsPanel) {
    toggleExtraBtn.addEventListener('click', function () {
      var open = extraFieldsPanel.classList.toggle('is-open');
      toggleExtraBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggleExtraBtn.textContent = open ? 'বন্ধ করুন' : 'পরিবর্তন';
    });
  }

  function validateSelectedFiles() {
    if (selectedFiles.length === 0 && (!fileInput.files || fileInput.files.length === 0)) {
      showError('অন্তত ১টি ফাইল বা ছবি দিন।');
      if (dropZone && dropZone.scrollIntoView) {
        dropZone.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }

    var filesToCheck = selectedFiles.length > 0 ? selectedFiles : Array.prototype.slice.call(fileInput.files || []);
    if (filesToCheck.length > MAX_FILES) {
      showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল পাঠানো যাবে।');
      return false;
    }

    for (var i = 0; i < filesToCheck.length; i++) {
      var err = getFileError(filesToCheck[i]);
      if (err) {
        showError('"' + filesToCheck[i].name + '": ' + err);
        return false;
      }
    }
    return true;
  }

  function openSubmitModal() {
    if (!validateSelectedFiles()) return;
    var count = selectedFiles.length > 0 ? selectedFiles.length : (fileInput.files ? fileInput.files.length : 0);
    var copies = clampCopies(copiesInput ? copiesInput.value : 1);
    var colorText = (colorInput && colorInput.value === 'color') ? 'কালার' : 'সাদা-কালো';
    var paperText = paperInput ? paperInput.value : 'A4';
    var sidesText = (sidesInput && sidesInput.value === 'duplex') ? 'দুইপাশে' : 'একপাশে';
    if (modalSummary) {
      modalSummary.textContent = count + 'টি ফাইল · ' + copies + ' কপি · ' + colorText + ' · ' + paperText + ' (' + sidesText + ')';
    }
    if (submitModal) {
      submitModal.classList.add('is-open');
      setTimeout(function () {
        if (nameInput) nameInput.focus();
      }, 40);
    }
  }

  function closeSubmitModal() {
    if (submitModal) submitModal.classList.remove('is-open');
  }

  if (openModalBtn) {
    openModalBtn.addEventListener('click', openSubmitModal);
  }
  if (closeModalBtn) {
    closeModalBtn.addEventListener('click', closeSubmitModal);
  }
  if (cancelModalBtn) {
    cancelModalBtn.addEventListener('click', closeSubmitModal);
  }
  if (submitModal) {
    submitModal.addEventListener('click', function (e) {
      if (e.target === submitModal) closeSubmitModal();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && submitModal && submitModal.classList.contains('is-open')) {
      closeSubmitModal();
    }
  });

  form.addEventListener('submit', function (e) {
    if (copiesInput) {
      copiesInput.value = String(clampCopies(copiesInput.value));
    }

    if (!validateSelectedFiles()) {
      e.preventDefault();
      closeSubmitModal();
      return;
    }

    if (!nameInput || !nameInput.value.trim()) {
      e.preventDefault();
      if (submitModal && !submitModal.classList.contains('is-open')) {
        openSubmitModal();
      } else if (nameInput) {
        nameInput.focus();
      }
      return;
    }

    try {
      localStorage.setItem('pf_saved_name', nameInput.value.trim());
      if (phoneInput && phoneInput.value.trim()) {
        localStorage.setItem('pf_saved_phone', phoneInput.value.trim());
      } else {
        localStorage.removeItem('pf_saved_phone');
      }
    } catch (errStore) {}

    submitBtn.disabled = true;
    submitBtn.textContent = 'ফাইল জমা হচ্ছে, অপেক্ষা করুন...';
  });

  // Live order status poller
  var liveBox = document.getElementById('liveOrderStatusBox');
  if (liveBox && window.fetch) {
    var trackedOrder = liveBox.getAttribute('data-order') || '';
    var initialSig = liveBox.getAttribute('data-sig') || '';
    var hintEl = document.getElementById('statusRefreshHint');
    var noteInput = document.getElementById('customer_note');
    var pendingReload = false;

    function isFormDirty() {
      var curName = nameInput ? nameInput.value.trim() : '';
      var curPhone = phoneInput ? phoneInput.value.trim() : '';
      var hasChangedName = curName !== '' && curName !== savedName;
      var hasChangedPhone = curPhone !== '' && curPhone !== savedPhone;
      var hasNote = !!(noteInput && noteInput.value.trim() !== '');
      var hasFile = selectedFiles.length > 0 || !!(fileInput && fileInput.files && fileInput.files.length > 0);
      return hasChangedName || hasChangedPhone || hasNote || hasFile;
    }

    function pollOrderStatus() {
      if (!trackedOrder) return;
      var url = 'index.php?check_status=1&order=' + encodeURIComponent(trackedOrder) + '&_t=' + Date.now();
      fetch(url, { cache: 'no-store', headers: { 'Accept': 'application/json' } })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          if (!data || !data.ok || !data.found) return;
          if (typeof data.signature === 'string' && data.signature !== initialSig) {
            if (!isFormDirty()) {
              window.location.replace('index.php' + (trackedOrder ? '?order=' + encodeURIComponent(trackedOrder) : ''));
            } else if (!pendingReload) {
              pendingReload = true;
              if (hintEl) {
                hintEl.innerHTML = 'অর্ডারের স্ট্যাটাস পরিবর্তিত হয়েছে! <a href="index.php?order=' + encodeURIComponent(trackedOrder) + '" style="color:#065f46;text-decoration:underline;font-weight:700">এখনই রিফ্রেশ করুন</a>';
              }
            }
          }
        })
        .catch(function () {});
    }

    setInterval(pollOrderStatus, 5000);
  }

  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted && submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'অর্ডার কনফার্ম করুন';
    }
    syncSegmentedUI();
  });
})();
</script>
</body>
</html>
