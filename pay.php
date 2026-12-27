<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';

$shopId = (int)($config['app']['shop_id'] ?? 1);
$orderNo = trim((string)($_GET['order'] ?? $_POST['order_number'] ?? ''));
if ($orderNo === '') {
    header('Location: index.php', true, 303);
    exit;
}

$stmt = $pdo->prepare('SELECT * FROM pf_orders WHERE order_number = ? AND shop_id = ?');
$stmt->execute([$orderNo, $shopId]);
$order = $stmt->fetch();

if (!$order) {
    http_response_code(404);
    exit('অর্ডারটি পাওয়া যায়নি।');
}

// Fetch shop info for title & optional payment phone
$shopStmt = $pdo->prepare('SELECT name, phone FROM pf_shops WHERE id = ?');
$shopStmt->execute([$shopId]);
$shop = $shopStmt->fetch() ?: ['name' => 'ডকুমেন্ট কম্পিউটার', 'phone' => ''];

$paymentNumber = trim((string)($config['app']['payment_number'] ?? ''));
if ($paymentNumber === '') {
    $paymentNumber = trim((string)($shop['phone'] ?? ''));
}
if ($paymentNumber === '') {
    $paymentNumber = '01840684615';
}
$rocketNumber = trim((string)($config['app']['rocket_number'] ?? ''));

function pf_ensure_rocket_payment_method(PDO $pdo): bool {
    try {
        $col = $pdo->query("SHOW COLUMNS FROM pf_payments LIKE 'method'")->fetch();
        if (!$col || empty($col['Type'])) {
            return true;
        }
        $type = strtolower((string)$col['Type']);
        if (strpos($type, 'enum(') !== 0 || strpos($type, "'rocket'") !== false) {
            return true;
        }
        if (preg_match('/^enum\((.+)\)$/i', (string)$col['Type'], $m)) {
            $newEnum = 'ENUM(' . $m[1] . ",'rocket')";
            $nullSql = strtoupper((string)($col['Null'] ?? 'NO')) === 'YES' ? 'NULL' : 'NOT NULL';
            $defaultSql = ($col['Default'] !== null) ? ' DEFAULT ' . $pdo->quote((string)$col['Default']) : '';
            $pdo->exec("ALTER TABLE pf_payments MODIFY COLUMN method {$newEnum} {$nullSql}{$defaultSql}");
            return true;
        }
    } catch (Throwable $e) {
        return false;
    }
    return false;
}

// Fetch order items (files) so customer can verify their order details
$itemsStmt = $pdo->prepare(
    'SELECT i.copies, i.paper_size, i.color_mode, i.sides, d.original_name, d.status AS doc_status
     FROM pf_order_items i
     LEFT JOIN pf_documents d ON d.id = i.document_id
     WHERE i.order_id = ?
     ORDER BY i.id ASC'
);
$itemsStmt->execute([(int)$order['id']]);
$orderItems = $itemsStmt->fetchAll();

$error = '';
$success = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $method = trim((string)($_POST['method'] ?? 'bkash'));
    $trxId = trim((string)($_POST['provider_reference'] ?? ''));
    $amount = filter_var($_POST['amount'] ?? 0, FILTER_VALIDATE_FLOAT);

    if ($method === 'cash' && $trxId === '') {
        $trxId = 'CASH-' . $order['order_number'] . '-' . strtoupper(bin2hex(random_bytes(2)));
    }

    if (!in_array($method, ['cash', 'bkash', 'nagad', 'rocket', 'sslcommerz', 'other'], true) || $trxId === '' || $amount === false || $amount <= 0) {
        $error = 'সঠিক পেমেন্ট মাধ্যম, TrxID ও টাকার পরিমাণ দিন।';
    } else {
        $dbMethod = $method;
        // Run optional ALTER TABLE outside any transaction (DDL causes implicit commit in MySQL)
        if ($method === 'rocket' && !pf_ensure_rocket_payment_method($pdo)) {
            $dbMethod = 'other';
        }

        try {
            $pdo->beginTransaction();

            $ins = $pdo->prepare(
                'INSERT INTO pf_payments (shop_id, order_id, method, provider_reference, amount, status)
                 VALUES (?, ?, ?, ?, ?, "pending")'
            );
            $ins->execute([(int)$order['shop_id'], (int)$order['id'], $dbMethod, $trxId, $amount]);
            $paymentId = (int)$pdo->lastInsertId();

            $upd = $pdo->prepare('UPDATE pf_orders SET payment_status = "pending" WHERE id = ? AND shop_id = ?');
            $upd->execute([(int)$order['id'], $shopId]);

            $pdo->commit();

            // Immediately check if matching incoming bKash/Nagad/Rocket SMS already arrived
            $autoMatch = pf_sms_try_match_payment(
                $pdo,
                $shopId,
                $paymentId,
                (int)$order['id'],
                $method,
                $trxId,
                (float)$amount
            );

            if ($autoMatch['matched']) {
                $success = 'পেমেন্ট স্বয়ংক্রিয়ভাবে যাচাই ও নিশ্চিত হয়েছে! (TrxID: ' . $trxId . ', ৳' . number_format((float)$autoMatch['amount'], 2) . ')';
            } elseif ($method === 'cash') {
                $success = 'ক্যাশ পেমেন্টের অনুরোধ (রেফারেন্স: ' . $trxId . ') জমা হয়েছে। দোকান থেকে নিশ্চিত করা হবে।';
            } else {
                $success = 'আপনার পেমেন্ট তথ্য (TrxID: ' . $trxId . ') সফলভাবে জমা হয়েছে। SMS মিললে স্বয়ংক্রিয়ভাবে নিশ্চিত হয়ে যাবে অথবা দোকান থেকে যাচাই করা হবে।';
            }

            // Refresh order data
            $refreshStmt = $pdo->prepare('SELECT * FROM pf_orders WHERE id = ? AND shop_id = ?');
            $refreshStmt->execute([(int)$order['id'], $shopId]);
            $order = $refreshStmt->fetch() ?: $order;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $error = 'এই ট্রানজেকশন আইডি ইতিমধ্যে ব্যবহার করা হয়েছে অথবা ত্রুটি ঘটেছে।';
        }
    }
}

// Fetch existing payments for this order
$payStmt = $pdo->prepare('SELECT * FROM pf_payments WHERE order_id = ? ORDER BY created_at DESC');
$payStmt->execute([(int)$order['id']]);
$payments = $payStmt->fetchAll();

$payStatusLabels = [
    'unpaid' => ['বাকি (Unpaid)', '#fef3c7', '#92400e'],
    'pending' => ['যাচাইাধীন (Pending)', '#dbeafe', '#1e40af'],
    'partial' => ['আংশিক পরিশোধিত', '#e0e7ff', '#3730a3'],
    'paid' => ['পরিশোধিত (Paid)', '#d1fae5', '#065f46'],
    'refunded' => ['রিফান্ড', '#f1f5f9', '#334155'],
    'failed' => ['ব্যর্থ (Failed)', '#fee2e2', '#991b1b'],
];
$curStatus = $payStatusLabels[(string)($order['payment_status'] ?? 'unpaid')] ?? ['অজানা', '#f1f5f9', '#334155'];
$methodLabels = [
    'bkash' => 'বিকাশ (bKash)',
    'nagad' => 'নগদ (Nagad)',
    'rocket' => 'রকেট (Rocket)',
    'cash' => 'ক্যাশ (Cash)',
    'sslcommerz' => 'কার্ড / গেটওয়ে',
    'other' => 'অন্যান্য',
];
$paymentRowStatusLabels = [
    'verified' => ['নিশ্চিত (Verified)', '#d1fae5', '#065f46'],
    'paid' => ['পরিশোধিত (Paid)', '#d1fae5', '#065f46'],
    'pending' => ['যাচাইাধীন (Pending)', '#fef3c7', '#92400e'],
    'initiated' => ['শুরু হয়েছে', '#dbeafe', '#1e40af'],
    'refunded' => ['রিফান্ড (Refunded)', '#f1f5f9', '#334155'],
    'failed' => ['ব্যর্থ (Failed)', '#fee2e2', '#991b1b'],
];
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>পেমেন্ট জমা দিন — অর্ডার #<?= h((string)$order['order_number']) ?></title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
main{max-width:600px;margin:35px auto;padding:22px}
.panel{background:#fff;border:1px solid #e4e8ec;border-radius:14px;padding:24px;box-shadow:0 8px 28px #17202a0b}
.head-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}
h1{font-size:22px;margin:0}
.status-pill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
.muted{color:#64748b;font-size:14px;margin:6px 0 0}
label{display:block;font-weight:600;margin:16px 0 7px}
input,select,button{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}
button[type="submit"]{background:#146c43;color:#fff;border:0;font-weight:700;margin-top:20px;cursor:pointer}
button[type="submit"]:hover{background:#0f5132}
.note{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:13px;border-radius:10px;font-size:14px;margin-top:14px;line-height:1.6}
.pay-num-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.pay-num{display:inline-block;background:#fff;border:1px solid #93c5fd;color:#0f172a;padding:5px 10px;border-radius:6px;font-size:17px;font-weight:700;letter-spacing:.5px;user-select:all}
.copy-btn{width:auto;padding:5px 10px;margin:0;border:1px solid #93c5fd;border-radius:6px;background:#fff;color:#1d4ed8;font-size:12px;font-weight:600;cursor:pointer}
.copy-btn:hover{background:#dbeafe}
.files-box{margin-top:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:13px}
.files-box ul{margin:6px 0 0;padding-left:18px}
.files-box li{margin-bottom:3px;color:#334155}
.error{background:#fee2e2;border:1px solid #fecaca;color:#991b1b;padding:12px;border-radius:8px;font-size:14px;margin-top:12px}
.success{background:#d1fae5;border:1px solid #a7f3d0;color:#065f46;padding:12px;border-radius:8px;font-size:14px;margin-top:12px}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left}
th{background:#f8fafc}
.hint{font-size:12px;color:#64748b;margin:4px 0 0}
a{color:#146c43;text-decoration:none;font-weight:600}
a:hover{text-decoration:underline}
</style>
</head>
<body>
<main><section class="panel">
<div class="head-row">
  <div>
    <h1><?= h((string)$shop['name']) ?> — পেমেন্ট</h1>
    <p class="muted">অর্ডার নং: <strong><?= h((string)$order['order_number']) ?></strong> · <?= h((string)$order['customer_name']) ?> (<?= h((string)$order['customer_phone']) ?>)</p>
  </div>
  <span class="status-pill" style="background:<?= $curStatus[1] ?>;color:<?= $curStatus[2] ?>"><?= h($curStatus[0]) ?></span>
</div>

<?php if (!empty($orderItems)): ?>
<div class="files-box">
  <strong>অর্ডারের ফাইলসমূহ (<?= count($orderItems) ?>টি):</strong>
  <ul>
    <?php foreach ($orderItems as $it): ?>
      <li>
        <?= h((string)($it['original_name'] ?? 'ফাইল')) ?>
        <span style="color:#64748b"> — <?= (int)$it['copies'] ?> কপি, <?= h((string)$it['paper_size']) ?>, <?= h($it['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?></span>
      </li>
    <?php endforeach; ?>
  </ul>
</div>
<?php endif; ?>

<div class="note">
  <strong>বিকাশ / নগদ / রকেট পেমেন্ট নম্বর (Send Money / Payment):</strong>
  <div class="pay-num-row">
    <code id="payNumber" class="pay-num"><?= h($paymentNumber) ?></code>
    <button type="button" id="copyNumBtn" class="copy-btn">কপি করুন</button>
  </div>
  <?php if ($rocketNumber !== '' && $rocketNumber !== $paymentNumber): ?>
  <div class="pay-num-row" style="margin-top:8px">
    <span style="font-size:13px;font-weight:600">রকেট:</span>
    <code id="rocketNumber" class="pay-num"><?= h($rocketNumber) ?></code>
    <button type="button" id="copyRocketBtn" class="copy-btn">কপি করুন</button>
  </div>
  <?php endif; ?>
  টাকা পাঠিয়ে নিচের ছকে পেমেন্ট মাধ্যম, ট্রানজেকশন আইডি (TrxID / TxnId) ও টাকার পরিমাণ লিখে জমা দিন।
</div>

<?php if ($error !== ''): ?><div class="error"><?= h($error) ?></div><?php endif; ?>
<?php if ($success !== ''): ?><div class="success"><?= h($success) ?></div><?php endif; ?>

<form action="pay.php?order=<?= urlencode((string)$order['order_number']) ?>" method="post">
  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
  <input type="hidden" name="order_number" value="<?= h((string)$order['order_number']) ?>">

  <label for="method">পেমেন্ট মাধ্যম</label>
  <select id="method" name="method">
    <option value="bkash">বিকাশ (bKash)</option>
    <option value="nagad">নগদ (Nagad)</option>
    <option value="rocket">রকেট (Rocket)</option>
    <option value="cash">ক্যাশ (Cash on Pickup)</option>
    <option value="sslcommerz">অনলাইন কার্ড / গেটওয়ে</option>
  </select>

  <label id="trxLabel" for="provider_reference">ট্রানজেকশন আইডি (TrxID)</label>
  <input id="provider_reference" name="provider_reference" placeholder="যেমন: 9G87H654F32" required>
  <p id="trxHint" class="hint" style="display:none">ক্যাশ পেমেন্টে TrxID দেওয়া বাধ্যতামূলক নয়—ফাঁকা রাখলেও হবে।</p>

  <label for="amount">টাকার পরিমাণ (BDT)</label>
  <input id="amount" type="number" step="0.01" min="1" name="amount" placeholder="যেমন: 50" required>

  <button type="submit">পেমেন্ট তথ্য জমা দিন</button>
</form>

<?php if (!empty($payments)): ?>
<h3 style="margin:24px 0 6px;font-size:16px">জমা দেওয়া পেমেন্টসমূহ</h3>
<table>
<thead><tr><th>মাধ্যম</th><th>TrxID</th><th>পরিমাণ</th><th>স্ট্যাটাস</th></tr></thead>
<tbody>
<?php foreach ($payments as $p): ?>
<?php
  $rowSt = strtolower((string)($p['status'] ?? 'pending'));
  $rowStMeta = $paymentRowStatusLabels[$rowSt] ?? [strtoupper($rowSt), '#f1f5f9', '#334155'];
?>
<tr>
  <td><?= h($methodLabels[(string)$p['method']] ?? strtoupper((string)$p['method'])) ?></td>
  <td><code><?= h((string)$p['provider_reference']) ?></code></td>
  <td>৳ <?= number_format((float)$p['amount'], 2) ?></td>
  <td><span class="status-pill" style="background:<?= $rowStMeta[1] ?>;color:<?= $rowStMeta[2] ?>"><?= h($rowStMeta[0]) ?></span></td>
</tr>
<?php endforeach; ?>
</tbody>
</table>
<?php endif; ?>

<p style="margin-top:20px;text-align:center"><a href="index.php">← নতুন প্রিন্ট অর্ডার করুন</a></p>
</section></main>

<script>
(function () {
  var methodEl = document.getElementById('method');
  var trxEl = document.getElementById('provider_reference');
  var trxLabel = document.getElementById('trxLabel');
  var trxHint = document.getElementById('trxHint');
  var copyBtn = document.getElementById('copyNumBtn');
  var payNumEl = document.getElementById('payNumber');
  var copyRocketBtn = document.getElementById('copyRocketBtn');
  var rocketNumEl = document.getElementById('rocketNumber');

  function syncTrxField() {
    var isCash = methodEl.value === 'cash';
    var isRocket = methodEl.value === 'rocket';
    trxEl.required = !isCash;
    trxLabel.textContent = isCash ? 'রেফারেন্স / নোট (ঐচ্ছিক)' : (isRocket ? 'ট্রানজেকশন আইডি (TxnId)' : 'ট্রানজেকশন আইডি (TrxID)');
    trxEl.placeholder = isCash ? 'যেমন: দোকানে এসে দেব' : (isRocket ? 'যেমন: 1234567890' : 'যেমন: 9G87H654F32');
    trxHint.style.display = isCash ? 'block' : 'none';
  }
  methodEl.addEventListener('change', syncTrxField);
  syncTrxField();

  function bindCopy(btn, el) {
    if (!btn || !el) return;
    btn.addEventListener('click', function () {
      var num = el.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(num).then(function () {
          btn.textContent = 'কপি হয়েছে';
          setTimeout(function () { btn.textContent = 'কপি করুন'; }, 1600);
        });
      }
    });
  }
  bindCopy(copyBtn, payNumEl);
  bindCopy(copyRocketBtn, rocketNumEl);
})();
</script>
</body>
</html>
