<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

$orderNo = trim((string)($_GET['order'] ?? $_POST['order_number'] ?? ''));
if ($orderNo === '') {
    header('Location: index.php', true, 303);
    exit;
}

$stmt = $pdo->prepare('SELECT * FROM pf_orders WHERE order_number = ?');
$stmt->execute([$orderNo]);
$order = $stmt->fetch();

if (!$order) {
    http_response_code(404);
    exit('অর্ডারটি পাওয়া যায়নি।');
}

$error = '';
$success = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $method = trim((string)($_POST['method'] ?? 'bkash'));
    $trxId = trim((string)($_POST['provider_reference'] ?? ''));
    $amount = filter_var($_POST['amount'] ?? 0, FILTER_VALIDATE_FLOAT);

    if (!in_array($method, ['cash', 'bkash', 'nagad', 'sslcommerz', 'other'], true) || $trxId === '' || !$amount || $amount <= 0) {
        $error = 'সঠিক পেমেন্ট মাধ্যম, TrxID ও টাকার পরিমাণ দিন।';
    } else {
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO pf_payments (shop_id, order_id, method, provider_reference, amount, status)
                 VALUES (?, ?, ?, ?, ?, "pending")'
            );
            $stmt->execute([$order['shop_id'], $order['id'], $method, $trxId, $amount]);

            // Update order payment status to pending verification
            $stmt = $pdo->prepare('UPDATE pf_orders SET payment_status = "pending" WHERE id = ?');
            $stmt->execute([$order['id']]);

            $success = 'আপনার পেমেন্ট তথ্য (TrxID: ' . h($trxId) . ') সফলভাবে জমা হয়েছে। দোকান থেকে যাচাই করে কনফার্ম করা হবে।';
            
            // Refresh order data
            $stmt = $pdo->prepare('SELECT * FROM pf_orders WHERE id = ?');
            $stmt->execute([$order['id']]);
            $order = $stmt->fetch();
        } catch (Throwable $e) {
            $error = 'এই ট্রানজেকশন আইডি ইতিমধ্যে ব্যবহার করা হয়েছে অথবা ত্রুটি ঘটেছে।';
        }
    }
}

// Fetch existing payments for this order
$stmt = $pdo->prepare('SELECT * FROM pf_payments WHERE order_id = ? ORDER BY created_at DESC');
$stmt->execute([$order['id']]);
$payments = $stmt->fetchAll();
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>পেমেন্ট জমা দিন — অর্ডার #<?= h($order['order_number']) ?></title>
<style>
*{box-sizing:border-box}body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
main{max-width:600px;margin:35px auto;padding:22px}.panel{background:#fff;border:1px solid #e4e8ec;border-radius:14px;padding:24px;box-shadow:0 8px 28px #17202a0b}
h1{font-size:22px;margin-top:0}.muted{color:#64748b;font-size:14px}label{display:block;font-weight:600;margin:16px 0 7px}
input,select,button{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}
button{background:#146c43;color:#fff;border:0;font-weight:700;margin-top:20px;cursor:pointer}
.note{background:#eff6ff;padding:12px;border-radius:8px;font-size:14px;margin-top:12px}
.error{background:#fee2e2;color:#991b1b;padding:12px;border-radius:8px;font-size:14px;margin-top:12px}
.success{background:#d1fae5;color:#065f46;padding:12px;border-radius:8px;font-size:14px;margin-top:12px}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left}
th{background:#f8fafc}
</style>
</head>
<body>
<main><section class="panel">
<h1>অর্ডার পেমেন্ট — <?= h($order['order_number']) ?></h1>
<p class="muted">গ্রাহক: <?= h($order['customer_name']) ?> (<?= h($order['customer_phone']) ?>)</p>

<div class="note">
  <strong>মার्चেন্ট বিকাশ / নগদ পার্সোনাল/মার्चেন্ট নম্বর:</strong> 01711223344 (Send Money / Payment)<br>
  টাকা পাঠিয়ে নিচের ছকে পেমেন্ট মাধ্যম ও ট্রানজেকশন আইডি (TrxID) সাবমিট করুন।
</div>

<?php if ($error): ?><div class="error"><?= h($error) ?></div><?php endif; ?>
<?php if ($success): ?><div class="success"><?= h($success) ?></div><?php endif; ?>

<form action="pay.php" method="post">
<input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
<input type="hidden" name="order_number" value="<?= h($order['order_number']) ?>">

<label for="method">পেমেন্ট মাধ্যম</label>
<select id="method" name="method">
  <option value="bkash">বিকাশ (bKash)</option>
  <option value="nagad">নগদ (Nagad)</option>
  <option value="cash">ক্যাশ (Cash on Pickup)</option>
  <option value="sslcommerz">অনলাইন কার্ড / গেটওয়ে</option>
</select>

<label for="provider_reference">ট্রানজেকশন আইডি (TrxID)</label>
<input id="provider_reference" name="provider_reference" placeholder="যেমন: 9G87H654F32" required>

<label for="amount">টাকার পরিমাণ (BDT)</label>
<input id="amount" type="number" step="0.01" name="amount" placeholder="যেমন: 50" required>

<button type="submit">পেমেন্ট তথ্য জমা দিন</button>
</form>

<?php if (!empty($payments)): ?>
<h3 style="margin-top:24px">জমা দেওয়া পেমেন্টসমূহ</h3>
<table>
<thead><tr><th>মাধ্যম</th><th>TrxID</th><th>পরিমাণ</th><th>স্ট্যাটাস</th></tr></thead>
<tbody>
<?php foreach ($payments as $p): ?>
<tr>
  <td><?= h(strtoupper($p['method'])) ?></td>
  <td><code><?= h($p['provider_reference']) ?></code></td>
  <td>৳ <?= number_format((float)$p['amount'], 2) ?></td>
  <td><strong><?= h($p['status']) ?></strong></td>
</tr>
<?php endforeach; ?>
</tbody>
</table>
<?php endif; ?>

<p style="margin-top:20px;text-align:center"><a href="index.php">← হোম পেজে ফিরে যান</a></p>
</section></main>
</body>
</html>
