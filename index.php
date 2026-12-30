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
<title>অনলাইন প্রিন্ট অর্ডার - <?= h($shop['name']) ?></title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
main{max-width:680px;margin:35px auto;padding:22px}
.panel{background:#fff;border:1px solid #e4e8ec;border-radius:14px;padding:24px;box-shadow:0 8px 28px #17202a0b}
h1{font-size:25px;margin-top:0;margin-bottom:8px}
.muted{color:#64748b;font-size:14px;line-height:1.5}
label{display:block;font-weight:600;margin:16px 0 7px}
input,select,button{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;background:#fff}
input[type="file"]{padding:10px;background:#f8fafc;cursor:pointer}
input[type="file"]:hover{border-color:#146c43;background:#f0fdf4}
button[type="submit"]{background:#146c43;color:#fff;border:0;font-weight:700;margin-top:20px;cursor:pointer;transition:background .15s}
button[type="submit"]:hover{background:#0f5132}
button[type="submit"]:disabled{opacity:.65;cursor:not-allowed}
.note{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:12px;border-radius:8px;font-size:14px;margin:12px 0}
.note-error{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}
.note-success{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}
.pay-cta-box{background:#ecfdf5;border:1px solid #6ee7b7;color:#065f46;padding:16px;border-radius:10px;margin:14px 0}
.pay-cta-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px}
.pay-cta-dismiss{color:#047857;font-size:12px;text-decoration:none;font-weight:600;white-space:nowrap}
.pay-cta-dismiss:hover{text-decoration:underline}
.status-badges{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px}
.status-pill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
.pay-cta-box p{margin:0 0 10px;font-size:14px;line-height:1.5}
.pay-cta-btn{display:inline-block;background:#146c43;color:#fff;text-decoration:none;font-weight:700;padding:10px 16px;border-radius:8px;font-size:14px}
.pay-cta-btn:hover{background:#0f5132}
.track-box{margin-top:18px;padding-top:14px;border-top:1px solid #e2e8f0}
.track-form{display:flex;gap:8px;align-items:center;margin-top:8px}
.track-form input{flex:1;padding:9px 11px;font-size:14px}
.track-form button{width:auto;margin:0;padding:9px 14px;background:#0f766e;color:#fff;border:0;border-radius:8px;font-weight:600;cursor:pointer;white-space:nowrap}
.track-form button:hover{background:#115e59}
.file-hint{margin:6px 0 0;font-size:12px;color:#64748b}
.file-list-wrap{margin-top:10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;overflow:hidden;display:none}
.file-list-head{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#f1f5f9;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;color:#334155}
.clear-btn{width:auto;padding:2px 8px;margin:0;border:1px solid #fca5a5;border-radius:6px;background:#fef2f2;color:#b91c1c;font-size:11px;font-weight:600;cursor:pointer}
.clear-btn:hover{background:#fee2e2}
.file-list{list-style:none;margin:0;padding:0;max-height:240px;overflow-y:auto}
.file-item{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px}
.file-item:last-child{border-bottom:0}
.file-item.is-invalid{background:#fef2f2;color:#991b1b}
.file-meta{min-width:0;flex:1}
.file-name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.file-size{font-size:11px;color:#64748b;margin-top:2px}
.file-item.is-invalid .file-size{color:#b91c1c}
.remove-btn{width:auto;min-width:28px;height:28px;padding:0 8px;margin:0;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#475569;font-size:14px;line-height:1;cursor:pointer;flex-shrink:0}
.remove-btn:hover{background:#fee2e2;border-color:#fca5a5;color:#b91c1c}
.file-error-box{margin-top:8px;padding:8px 12px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px;display:none}
.mode-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px}
@media (max-width:540px){.mode-grid{grid-template-columns:1fr}}
.mode-card{display:flex;align-items:flex-start;gap:10px;margin:0;padding:12px;border:2px solid #cbd5e1;border-radius:10px;background:#f8fafc;cursor:pointer;transition:border-color .15s,background .15s;font-weight:400}
.mode-card input[type="radio"]{width:auto;margin:3px 0 0;padding:0;accent-color:#146c43;flex-shrink:0}
.mode-card strong{display:block;font-size:14px;color:#0f172a;margin-bottom:2px}
.mode-card span{display:block;font-size:12px;color:#475569;line-height:1.4}
.mode-card.is-selected{border-color:#146c43;background:#f0fdf4}
.mode-card.is-selected-edit{border-color:#d97706;background:#fffbeb}
.edit-note-box{margin-top:10px;padding:12px;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:13px;display:none}
.edit-note-box textarea{width:100%;margin-top:8px;padding:10px;border:1px solid #fcd34d;border-radius:8px;font:inherit;background:#fff;resize:vertical}
</style>
</head>
<body>
<main><section class="panel">
<h1><?= h($shop['name']) ?> — অনলাইন প্রিন্ট অর্ডার</h1>
<p class="muted">PDF, Word, Excel অথবা ছবি আপলোড করে প্রিন্ট অর্ডার দিন।</p>
<p class="note">
  প্রতিটি ফাইল সর্বোচ্চ <?= $maxMb ?> MB (এক অর্ডারে সর্বোচ্চ <?= $maxFiles ?>টি ফাইল)।
  সরাসরি প্রিন্টের জন্য <strong>"যা আছে তাই প্রিন্ট"</strong> সিলেক্ট করুন (অটো প্রিন্ট হবে)।
  আর কম্পিউটারে কোনো এডিট করার প্রয়োজন হলে অবশ্যই <strong>"এডিট করতে হবে"</strong> সিলেক্ট করে আপলোড করুন — তাহলে অটো প্রিন্ট হবে না, দোকান থেকে এডিট করে প্রিন্ট করা হবে।
</p>

<?php if ($activeOrder):
  $actOrderNo = (string)$activeOrder['order_number'];
  $actOrdSt = (string)($activeOrder['order_status'] ?? 'confirmed');
  $actPaySt = (string)($activeOrder['payment_status'] ?? 'unpaid');
  $actPrintMode = (string)($activeOrder['print_mode'] ?? 'as_is');
  $actCustomerNote = trim((string)($activeOrder['customer_note'] ?? ''));
  $ordMeta = $orderStatusLabels[$actOrdSt] ?? [$actOrdSt, '#f1f5f9', '#334155'];
  $isJustSubmitted = ($lastOrder && (($lastOrder['order_number'] ?? '') === $actOrderNo));
?>
<div class="pay-cta-box" id="liveOrderStatusBox" data-order="<?= h($actOrderNo) ?>" data-sig="<?= h($actOrdSt . '|' . $actPaySt) ?>">
  <div class="pay-cta-head">
    <strong><?= $isJustSubmitted ? 'অর্ডার সফলভাবে জমা হয়েছে!' : 'আপনার অর্ডারের সর্বশেষ স্ট্যাটাস' ?></strong>
    <a class="pay-cta-dismiss" href="index.php?clear_active_order=1">বন্ধ করুন ×</a>
  </div>
  <p style="margin-bottom:6px">
    অর্ডার নম্বর: <code><?= h($actOrderNo) ?></code>
    <?php if ($activeOrderFileCount > 0): ?> · মোট <?= $activeOrderFileCount ?>টি ফাইল<?php endif; ?>
    <?php if (!empty($activeOrder['customer_name'])): ?> · <?= h((string)$activeOrder['customer_name']) ?><?php endif; ?>
  </p>
  <div class="status-badges">
    <span class="status-pill" style="background:<?= $ordMeta[1] ?>;color:<?= $ordMeta[2] ?>"><?= h($ordMeta[0]) ?></span>
    <?php if ($actPrintMode === 'needs_edit'): ?>
      <span class="status-pill" style="background:#fef3c7;color:#92400e">✂️ এডিট করতে হবে (অটো প্রিন্ট নয়)</span>
    <?php else: ?>
      <span class="status-pill" style="background:#dcfce7;color:#166534">🖨️ যা আছে তাই প্রিন্ট</span>
    <?php endif; ?>
  </div>
  <?php if ($actCustomerNote !== ''): ?>
    <p style="margin:0 0 6px;font-size:12px;color:#334155"><strong>এডিট/নোট:</strong> <?= h($actCustomerNote) ?></p>
  <?php endif; ?>
  <p id="statusRefreshHint" class="muted" style="margin:6px 0 0;font-size:12px;color:#047857">
    <?= $actPrintMode === 'needs_edit'
      ? 'এডিট প্রয়োজন হওয়ায় ফাইলটি অটো প্রিন্ট হয়নি — দোকানদার এডিট করে প্রিন্ট করবেন। স্ট্যাটাস পরিবর্তন হলে ৫ সেকেন্ডে আপডেট হবে।'
      : 'দোকান থেকে প্রিন্ট স্ট্যাটাস পরিবর্তন হলে ৫ সেকেন্ডের মধ্যে পেজটি অটো রিফ্রেশ হবে।' ?>
  </p>
</div>
<?php elseif ($orderLookupNotFound): ?>
<p class="note note-error">দুঃখিত, "<?= h($activeOrderNo) ?>" নম্বরের কোনো অর্ডার পাওয়া যায়নি।</p>
<?php elseif ($flashMsg !== ''): ?>
<p class="note <?= $flashType === 'error' ? 'note-error' : 'note-success' ?>"><?= h($flashMsg) ?></p>
<?php endif; ?>

<form id="printOrderForm" action="upload.php" method="post" enctype="multipart/form-data">
  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
  <input type="hidden" name="upload_nonce" value="<?= h(bin2hex(random_bytes(16))) ?>">

  <label for="customer_name">আপনার নাম</label>
  <input id="customer_name" name="customer_name" maxlength="120" required>

  <label for="phone">মোবাইল নম্বর</label>
  <input id="phone" name="phone" maxlength="30" required>

  <label for="file">প্রিন্টের ফাইল (একাধিক ফাইল দেওয়া যাবে)</label>
  <input id="file" type="file" name="documents[]" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" multiple required>
  <p class="file-hint">একসাথে একাধিক ফাইল সিলেক্ট করুন, অথবা বারবার "Choose File" চেপে আরও ফাইল যোগ করুন।</p>

  <div id="fileErrorBox" class="file-error-box" role="alert"></div>

  <div id="fileListWrap" class="file-list-wrap">
    <div class="file-list-head">
      <span id="fileSummary">নির্বাচিত ফাইল: 0টি</span>
      <button type="button" id="clearFilesBtn" class="clear-btn">সব মুছুন</button>
    </div>
    <ul id="fileList" class="file-list"></ul>
  </div>

  <label for="copies">কপি সংখ্যা (প্রতিটি ফাইল)</label>
  <input id="copies" type="number" name="copies" min="1" max="100" value="1" required>

  <label for="color_mode">প্রিন্টের ধরন</label>
  <select id="color_mode" name="color_mode">
    <option value="bw">সাদা-কালো</option>
    <option value="color">কালার</option>
  </select>

  <label for="paper_size">কাগজের সাইজ</label>
  <select id="paper_size" name="paper_size">
    <option>A4</option>
    <option>LEGAL</option>
    <option>A3</option>
  </select>

  <label for="sides">প্রিন্ট</label>
  <select id="sides" name="sides">
    <option value="single">একপাশে</option>
    <option value="duplex">দুইপাশে</option>
  </select>

  <label>ফাইলটি কিভাবে প্রিন্ট হবে? (অবশ্যই সিলেক্ট করুন)</label>
  <div class="mode-grid" id="printModeGroup">
    <label class="mode-card is-selected" data-mode="as_is">
      <input type="radio" name="print_mode" value="as_is" checked>
      <div>
        <strong>যা আছে তাই প্রিন্ট</strong>
        <span>ফাইলে কোনো এডিট করতে হবে না — সরাসরি অটো প্রিন্ট হবে।</span>
      </div>
    </label>
    <label class="mode-card" data-mode="needs_edit">
      <input type="radio" name="print_mode" value="needs_edit">
      <div>
        <strong>এডিট করতে হবে</strong>
        <span>কম্পিউটারে এডিট করে প্রিন্ট করতে হবে (অটো প্রিন্ট হবে না)।</span>
      </div>
    </label>
  </div>

  <div id="editNoteBox" class="edit-note-box">
    <strong>এডিট নির্দেশনা (অটো প্রিন্ট বন্ধ থাকবে):</strong>
    এই ফাইলটি অটো প্রিন্ট হবে না। কী কী এডিট করতে হবে তা চাইলে সংক্ষেপে লিখুন:
    <textarea id="customer_note" name="customer_note" maxlength="500" rows="2" placeholder="যেমন: নাম/তারিখ পরিবর্তন, ২ ছবি এক পেজে বসানো, পেজ ক্রপ করা..."></textarea>
  </div>

  <button id="submitBtn" type="submit">অর্ডার জমা দিন</button>
</form>

<p class="muted" style="margin-top:16px">একই অর্ডারে একাধিক ফাইল পাঠালে সবগুলো ফাইল একটি অর্ডার নম্বরেই দোকানে পৌঁছে যাবে।</p>

<div class="track-box">
  <strong style="font-size:13px;color:#334155">অর্ডার নম্বর দিয়ে স্ট্যাটাস দেখুন</strong>
  <form class="track-form" method="get" action="index.php">
    <input type="text" name="order" placeholder="অর্ডার নম্বর লিখুন (যেমন: PF261228...)" value="<?= h($activeOrder ? (string)$activeOrder['order_number'] : '') ?>" required>
    <button type="submit">স্ট্যাটাস দেখুন</button>
  </form>
</div>
</section></main>

<script>
(function () {
  var MAX_BYTES = <?= $maxBytes ?>;
  var MAX_MB = <?= $maxMb ?>;
  var MAX_FILES = <?= $maxFiles ?>;
  var ALLOWED_EXT = { pdf: 1, doc: 1, docx: 1, xls: 1, xlsx: 1, jpg: 1, jpeg: 1, png: 1 };

  var form = document.getElementById('printOrderForm');
  var fileInput = document.getElementById('file');
  var listWrap = document.getElementById('fileListWrap');
  var listEl = document.getElementById('fileList');
  var summaryEl = document.getElementById('fileSummary');
  var clearBtn = document.getElementById('clearFilesBtn');
  var errorBox = document.getElementById('fileErrorBox');
  var submitBtn = document.getElementById('submitBtn');

  var canAccumulate = typeof DataTransfer !== 'undefined';
  var selectedFiles = [];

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
    if (!ALLOWED_EXT[ext]) return 'এই ফরম্যাট গ্রহণযোগ্য নয় (PDF, Word, Excel, JPG, PNG দিন)';
    if (file.size <= 0) return 'ফাইলটি খালি';
    if (file.size > MAX_BYTES) return 'ফাইল ' + MAX_MB + ' MB সীমা অতিক্রম করেছে';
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

  function syncInputFiles() {
    if (!canAccumulate) return;
    var dt = new DataTransfer();
    for (var i = 0; i < selectedFiles.length; i++) {
      dt.items.add(selectedFiles[i]);
    }
    fileInput.files = dt.files;
  }

  function renderFiles() {
    listEl.innerHTML = '';
    if (selectedFiles.length === 0) {
      listWrap.style.display = 'none';
      return;
    }

    var totalBytes = 0;
    var hasInvalid = false;

    for (var i = 0; i < selectedFiles.length; i++) {
      (function (idx) {
        var file = selectedFiles[idx];
        var err = getFileError(file);
        if (err) hasInvalid = true;
        totalBytes += file.size;

        var li = document.createElement('li');
        li.className = 'file-item' + (err ? ' is-invalid' : '');

        var meta = document.createElement('div');
        meta.className = 'file-meta';

        var nameDiv = document.createElement('div');
        nameDiv.className = 'file-name';
        nameDiv.textContent = (idx + 1) + '. ' + file.name;

        var sizeDiv = document.createElement('div');
        sizeDiv.className = 'file-size';
        sizeDiv.textContent = formatBytes(file.size) + (err ? ' — ' + err : '');

        meta.appendChild(nameDiv);
        meta.appendChild(sizeDiv);
        li.appendChild(meta);

        if (canAccumulate) {
          var removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'remove-btn';
          removeBtn.title = 'ফাইল বাদ দিন';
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

    summaryEl.textContent = 'মোট ' + selectedFiles.length + 'টি ফাইল নির্বাচিত (' + formatBytes(totalBytes) + ')';
    listWrap.style.display = 'block';
    clearBtn.style.display = canAccumulate ? 'inline-block' : 'none';

    if (hasInvalid) {
      showError('লাল রঙের ফাইলটি বাদ দিন অথবা সঠিক ফাইল সিলেক্ট করুন।');
    }
  }

  fileInput.addEventListener('change', function () {
    showError('');
    var incoming = Array.prototype.slice.call(fileInput.files || []);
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
  });

  clearBtn.addEventListener('click', function () {
    selectedFiles = [];
    syncInputFiles();
    showError('');
    renderFiles();
  });

  form.addEventListener('submit', function (e) {
    if (selectedFiles.length === 0 && (!fileInput.files || fileInput.files.length === 0)) {
      e.preventDefault();
      showError('অন্তত ১টি ফাইল সিলেক্ট করুন।');
      return;
    }

    var filesToCheck = selectedFiles.length > 0 ? selectedFiles : Array.prototype.slice.call(fileInput.files || []);
    if (filesToCheck.length > MAX_FILES) {
      e.preventDefault();
      showError('এক অর্ডারে সর্বোচ্চ ' + MAX_FILES + 'টি ফাইল পাঠানো যাবে।');
      return;
    }

    for (var i = 0; i < filesToCheck.length; i++) {
      var err = getFileError(filesToCheck[i]);
      if (err) {
        e.preventDefault();
        showError('"' + filesToCheck[i].name + '": ' + err);
        return;
      }
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'ফাইল আপলোড হচ্ছে, অপেক্ষা করুন...';
  });

  var liveBox = document.getElementById('liveOrderStatusBox');
  if (liveBox && window.fetch) {
    var trackedOrder = liveBox.getAttribute('data-order') || '';
    var initialSig = liveBox.getAttribute('data-sig') || '';
    var nameInput = document.getElementById('customer_name');
    var phoneInput = document.getElementById('phone');
    var hintEl = document.getElementById('statusRefreshHint');
    var pendingReload = false;

    var noteInput = document.getElementById('customer_note');

    function isFormDirty() {
      var hasName = !!(nameInput && nameInput.value.trim() !== '');
      var hasPhone = !!(phoneInput && phoneInput.value.trim() !== '');
      var hasNote = !!(noteInput && noteInput.value.trim() !== '');
      var hasFile = selectedFiles.length > 0 || !!(fileInput && fileInput.files && fileInput.files.length > 0);
      return hasName || hasPhone || hasNote || hasFile;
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

  var modeRadios = document.querySelectorAll('input[name="print_mode"]');
  var modeCards = document.querySelectorAll('.mode-card');
  var editNoteBox = document.getElementById('editNoteBox');

  function syncPrintModeUI() {
    var selectedMode = 'as_is';
    for (var r = 0; r < modeRadios.length; r++) {
      if (modeRadios[r].checked) {
        selectedMode = modeRadios[r].value;
      }
    }
    for (var c = 0; c < modeCards.length; c++) {
      var cardMode = modeCards[c].getAttribute('data-mode');
      modeCards[c].classList.remove('is-selected', 'is-selected-edit');
      if (cardMode === selectedMode) {
        modeCards[c].classList.add(selectedMode === 'needs_edit' ? 'is-selected-edit' : 'is-selected');
      }
    }
    if (editNoteBox) {
      editNoteBox.style.display = selectedMode === 'needs_edit' ? 'block' : 'none';
    }
  }

  for (var m = 0; m < modeRadios.length; m++) {
    modeRadios[m].addEventListener('change', syncPrintModeUI);
  }
  syncPrintModeUI();

  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted && submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'অর্ডার জমা দিন';
    }
    syncPrintModeUI();
  });
})();
</script>
</body>
</html>
