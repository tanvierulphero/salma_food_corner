<?php
declare(strict_types=1);

// Enable error reporting for debugging if needed, or handle gracefully
error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/bootstrap.php';

// Ensure pf_printer_agents table exists automatically to prevent 500 errors
try {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pf_printer_agents (
         id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
         shop_id BIGINT UNSIGNED NOT NULL,
         agent_name VARCHAR(120) NOT NULL,
         token_hash CHAR(64) NOT NULL UNIQUE,
         computer_name VARCHAR(150) NULL,
         last_seen_at DATETIME NULL,
         status ENUM('active','revoked') NOT NULL DEFAULT 'active',
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
} catch (Throwable $e) {
    // ignore if table creation fails or already exists
}

// Handle order status update, print queue enqueue, and agent creation
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    try {
        verify_csrf();
        $action = $_POST['action'];

        if ($action === 'update_status') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $orderStatus = trim((string)($_POST['order_status'] ?? 'pending_payment'));
            $paymentStatus = trim((string)($_POST['payment_status'] ?? 'unpaid'));

            $allowedOrderStatuses = ['pending_payment', 'confirmed', 'queued', 'printing', 'completed', 'cancelled'];
            $allowedPaymentStatuses = ['unpaid', 'pending', 'partial', 'paid', 'refunded', 'failed'];

            if ($orderId > 0 && in_array($orderStatus, $allowedOrderStatuses, true) && in_array($paymentStatus, $allowedPaymentStatuses, true)) {
                $stmt = $pdo->prepare('UPDATE pf_orders SET order_status = ?, payment_status = ? WHERE id = ?');
                $stmt->execute([$orderStatus, $paymentStatus, $orderId]);
                $_SESSION['pf_flash'] = "অর্ডার #{$orderId} সফলভাবে আপডেট করা হয়েছে।";
            }
        } elseif ($action === 'enqueue_print') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $stmt = $pdo->prepare('SELECT id FROM pf_order_items WHERE order_id = ?');
            $stmt->execute([$orderId]);
            $items = $stmt->fetchAll();

            foreach ($items as $item) {
                $chk = $pdo->prepare('SELECT id FROM pf_print_queue WHERE order_item_id = ? AND status IN ("waiting","claimed","processing")');
                $chk->execute([$item['id']]);
                if (!$chk->fetch()) {
                    $ins = $pdo->prepare('INSERT INTO pf_print_queue (shop_id, order_item_id, priority, status) VALUES (?, ?, 100, "waiting")');
                    $ins->execute([$config['app']['shop_id'], $item['id']]);
                }
            }
            $stmt = $pdo->prepare('UPDATE pf_orders SET order_status = "queued" WHERE id = ?');
            $stmt->execute([$orderId]);
            $_SESSION['pf_flash'] = "অর্ডার #{$orderId} প্রিন্ট সারিতে (Queue) পাঠানো হয়েছে।";
        } elseif ($action === 'create_agent') {
            $agentName = trim((string)($_POST['agent_name'] ?? 'Shop PC Agent'));
            if ($agentName === '') $agentName = 'Shop PC Agent';

            $plainToken = 'pf_ag_' . bin2hex(random_bytes(16));
            $tokenHash = hash('sha256', $plainToken);

            $stmt = $pdo->prepare('INSERT INTO pf_printer_agents (shop_id, agent_name, token_hash, status) VALUES (?, ?, ?, "active")');
            $stmt->execute([$config['app']['shop_id'], $agentName, $tokenHash]);

            $_SESSION['pf_new_plain_token'] = $plainToken;
            $_SESSION['pf_flash'] = "নতুন প্রিন্টার এজেন্ট সফলভাবে তৈরি হয়েছে! নিচ থেকে টোকেনটি কপি করে নিন।";
        } elseif ($action === 'revoke_agent') {
            $agentId = (int)($_POST['agent_id'] ?? 0);
            if ($agentId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_printer_agents SET status = "revoked" WHERE id = ? AND shop_id = ?');
                $stmt->execute([$agentId, $config['app']['shop_id']]);
                $_SESSION['pf_flash'] = "প্রিন্টার এজেন্ট বাতিল (Revoked) করা হয়েছে।";
            }
        }
    } catch (Throwable $e) {
        $_SESSION['pf_flash'] = "ত্রুটি: " . $e->getMessage();
    }

    header('Location: print.php', true, 303);
    exit;
}

// Handle secure file download
if (isset($_GET['download_doc'])) {
    try {
        $docId = (int)$_GET['download_doc'];
        $stmt = $pdo->prepare('SELECT * FROM pf_documents WHERE id = ?');
        $stmt->execute([$docId]);
        $doc = $stmt->fetch();

        if ($doc) {
            $storage = rtrim($config['app']['storage_path'], DIRECTORY_SEPARATOR);
            $filePath = $storage . DIRECTORY_SEPARATOR . $doc['storage_path'];
            if (is_file($filePath)) {
                header('Content-Description: File Transfer');
                header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
                header('Content-Disposition: attachment; filename="' . addslashes($doc['original_name']) . '"');
                header('Expires: 0');
                header('Cache-Control: must-revalidate');
                header('Pragma: public');
                header('Content-Length: ' . filesize($filePath));
                readfile($filePath);
                exit;
            }
        }
    } catch (Throwable $e) {}
    http_response_code(404);
    exit('ફાઇલ পাওয়া যায়নি।');
}

// Fetch orders safely
$orders = [];
try {
    $stmt = $pdo->query('
        SELECT o.*, i.id as item_id, i.copies, i.paper_size, i.color_mode, i.sides, 
               d.original_name, d.file_size, d.id as doc_id, d.storage_path,
               p.method as pay_method, p.provider_reference as pay_trx, p.status as pay_status
        FROM pf_orders o
        LEFT JOIN pf_order_items i ON i.order_id = o.id
        LEFT JOIN pf_documents d ON d.id = i.document_id
        LEFT JOIN pf_payments p ON p.order_id = o.id
        ORDER BY o.created_at DESC
        LIMIT 100
    ');
    $orders = $stmt->fetchAll();
} catch (Throwable $e) {}

// Fetch registered printer agents safely
$agents = [];
try {
    $agentsStmt = $pdo->prepare('SELECT * FROM pf_printer_agents WHERE shop_id = ? ORDER BY created_at DESC');
    $agentsStmt->execute([$config['app']['shop_id']]);
    $agents = $agentsStmt.fetchAll();
} catch (Throwable $e) {}

$newPlainToken = $_SESSION['pf_new_plain_token'] ?? '';
unset($_SESSION['pf_new_plain_token']);
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>প্রিন্ট অর্ডার, পেমেন্ট ও এজেন্ট ড্যাশবোর্ড</title>
<style>
*{box-sizing:border-box}body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
header{background:#146c43;color:#fff;padding:16px 24px;display:flex;justify-content:space-between;align-items:center}
main{max-width:1250px;margin:24px auto;padding:0 16px}
.card{background:#fff;border:1px solid #e4e8ec;border-radius:12px;padding:20px;box-shadow:0 4px 20px #17202a0a;margin-bottom:20px}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
th,td{padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:left}
th{background:#f8fafc;font-weight:600}
select,input,button{padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px}
button{background:#146c43;color:#fff;border:0;font-weight:600;cursor:pointer}
button:hover{background:#0f5132}
.note{background:#eff6ff;padding:10px 14px;border-radius:8px;font-size:14px;margin-bottom:16px}
.alert-token{background:#d1fae5;border:1px solid #a7f3d0;color:#065f46;padding:14px;border-radius:8px;font-size:14px;margin-bottom:16px}
a{color:#146c43;text-decoration:none;font-weight:600}
a:hover{text-decoration:underline}
.btn-print{background:#0369a1;margin-top:4px}
.btn-print:hover{background:#075985}
.btn-danger{background:#dc2626}
.btn-danger:hover{background:#b91c1c}
</style>
</head>
<body>
<header>
  <h2>ডকুমেন্ট কম্পিউটার — প্রিন্ট অর্ডার ও অটো প্রিন্ট এজেন্ট</h2>
  <div><a href="index.php" style="color:#fff">গ্রাহক পেজ</a></div>
</header>
<main>

<?php if ($newPlainToken): ?>
<div class="alert-token">
  <strong>অভিনন্দন! নতুন প্রিন্টার এজেন্ট সফলভাবে তৈরি হয়েছে।</strong><br>
  নিচের গোপন টোকেনটি কপি করে আপনার পাইথন স্ক্রিপ্টের (`print_agent.py`) `AGENT_TOKEN` ভেরিয়েবলে বসিয়ে দিন। <em>(এই টোকেনটি আর কখনো সম্পূর্ণ দেখানো হবে না, তাই এখনই কপি করে নিন!)</em><br>
  <code style="display:block;background:#fff;padding:10px;margin-top:8px;font-size:15px;color:#111;user-select:all"><?= h($newPlainToken) ?></code>
</div>
<?php endif; ?>

<!-- Printer Agents Management Card -->
<div class="card">
  <h3>অটো প্রিন্টার এজেন্ট ও টোকেন ম্যানেজমেন্ট</h3>
  <p style="color:#64748b;font-size:13px">সিপ্যানেলে না ঢুকে সরাসরি এখান থেকে নতুন প্রিন্টার এজেন্টের জন্য গোপন টোকেন তৈরি করুন।</p>
  
  <form action="print.php" method="post" style="display:flex;gap:10px;align-items:center;margin-top:12px;max-width:500px">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
    <input type="hidden" name="action" value="create_agent">
    <input type="text" name="agent_name" placeholder="এজেন্টের নাম (যেমন: Shop PC Printer)" value="Shop PC Agent" required style="flex:1">
    <button type="submit">নতুন এজেন্ট টোকেন তৈরি করুন</button>
  </form>

  <?php if (!empty($agents)): ?>
  <table style="margin-top:16px">
    <thead>
      <tr>
        <th>এজেন্টের নাম</th>
        <th>স্ট্যাটাস</th>
        <th>সর্বশেষ কানেক্ট (Last Seen)</th>
        <th>তৈরির তারিখ</th>
        <th>অ্যাকশন</th>
      </tr>
    </thead>
    <tbody>
      <?php foreach ($agents as $ag): ?>
      <tr>
        <td><strong><?= h($ag['agent_name']) ?></strong></td>
        <td>
          <?php if ($ag['status'] === 'active'): ?>
            <span style="color:#059669;font-weight:700">সক্রিয় (Active)</span>
          <?php else: ?>
            <span style="color:#dc2626;font-weight:700">বাতিল (Revoked)</span>
          <?php endif; ?>
        </td>
        <td style="font-size:12px;color:#64748b"><?= h($ag['last_seen_at'] ?? 'কখনো নয়') ?></td>
        <td style="font-size:12px;color:#64748b"><?= h($ag['created_at']) ?></td>
        <td>
          <?php if ($ag['status'] === 'active'): ?>
          <form action="print.php" method="post" onsubmit="return confirm('আপনি কি এই এজেন্টটি বাতিল করতে চান?')">
            <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
            <input type="hidden" name="action" value="revoke_agent">
            <input type="hidden" name="agent_id" value="<?= (int)$ag['id'] ?>">
            <button type="submit" class="btn-danger" style="padding:4px 8px;font-size:11px">বাতিল করুন</button>
          </form>
          <?php endif; ?>
        </td>
      </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
  <?php endif; ?>
</div>

<!-- Orders and Payments Management Card -->
<div class="card">
  <h3>সকল প্রিন্ট অর্ডার ও পেমেন্ট তালিকা</h3>
  <p style="color:#64748b;font-size:13px">গ্রাহকদের অর্ডার, বিকাশ/নগদ পেমেন্ট ট্রানজেকশন আইডি এবং অটো প্রিন্ট কিউ পরিচালনা করুন।</p>

  <?php if (!empty($_SESSION['pf_flash'])): ?>
    <div class="note"><?= h($_SESSION['pf_flash']) ?></div>
    <?php unset($_SESSION['pf_flash']); endif; ?>

  <div style="overflow-x:auto">
    <table>
      <thead>
        <tr>
          <th>অর্ডার নং</th>
          <th>তারিখ</th>
          <th>গ্রাহক</th>
          <th>ফাইল ও বিবরণ</th>
          <th>পেমেন্ট তথ্য</th>
          <th>স্ট্যাটাস</th>
          <th>অ্যাকশন</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($orders)): ?>
          <tr><td colspan="7" style="text-align:center;color:#64748b;padding:30px">এখনো কোনো অর্ডার জমা হয়নি।</td></tr>
        <?php else: ?>
          <?php foreach ($orders as $o): ?>
            <tr>
              <td><strong><?= h($o['order_number']) ?></strong></td>
              <td style="font-size:12px;color:#64748b"><?= h($o['created_at']) ?></td>
              <td>
                <div><strong><?= h($o['customer_name'] ?? 'অজানা') ?></strong></div>
                <div style="font-size:12px;color:#64748b"><?= h($o['customer_phone'] ?? '') ?></div>
                <div style="font-size:11px"><a href="pay.php?order=<?= h($o['order_number']) ?>" target="_blank">পেমেন্ট লিংক</a></div>
              </td>
              <td>
                <?php if (!empty($o['original_name'])): ?>
                  <a href="print.php?download_doc=<?= (int)$o['doc_id'] ?>"><?= h($o['original_name']) ?></a>
                  <div style="font-size:11px;color:#64748b">
                    <?= (int)$o['copies'] ?> কপি · <?= h($o['paper_size']) ?> · <?= h($o['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?>
                  </div>
                <?php else: ?>
                  <span style="color:#94a3b8">ফাইল নেই</span>
                <?php endif; ?>
              </td>
              <td>
                <?php if (!empty($o['pay_trx'])): ?>
                  <div><strong><?= h(strtoupper($o['pay_method'])) ?></strong></div>
                  <div style="font-size:12px">TrxID: <code><?= h($o['pay_trx']) ?></code></div>
                  <div style="font-size:11px;color:#64748b">স্ট্যাটাস: <?= h($o['pay_status']) ?></div>
                <?php else: ?>
                  <span style="color:#94a3b8;font-size:12px">পেমেন্ট জমা হয়নি</span>
                <?php endif; ?>
              </td>
              <td>
                <form action="print.php" method="post" style="display:inline-flex;flex-direction:column;gap:6px">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                  <input type="hidden" name="action" value="update_status">
                  <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                  <select name="order_status" style="font-size:12px">
                    <option value="pending_payment" <?= $o['order_status']==='pending_payment'?'selected':'' ?>>পেমেন্ট বাকি</option>
                    <option value="confirmed" <?= $o['order_status']==='confirmed'?'selected':'' ?>>নিশ্চিত</option>
                    <option value="queued" <?= $o['order_status']==='queued'?'selected':'' ?>>সারিতে আছে (Queued)</option>
                    <option value="printing" <?= $o['order_status']==='printing'?'selected':'' ?>>প্রিন্ট হচ্ছে</option>
                    <option value="completed" <?= $o['order_status']==='completed'?'selected':'' ?>>সম্পন্ন</option>
                    <option value="cancelled" <?= $o['order_status']==='cancelled'?'selected':'' ?>>বাতিল</option>
                  </select>
                  <select name="payment_status" style="font-size:12px">
                    <option value="unpaid" <?= $o['payment_status']==='unpaid'?'selected':'' ?>>বাকি (Unpaid)</option>
                    <option value="pending" <?= $o['payment_status']==='pending'?'selected':'' ?>>যাচাইাধীন (Pending)</option>
                    <option value="paid" <?= $o['payment_status']==='paid'?'selected':'' ?>>পরিশোধিত (Paid)</option>
                    <option value="refunded" <?= $o['payment_status']==='refunded'?'selected':'' ?>>রিফান্ড</option>
                  </select>
                  <button type="submit" style="padding:6px;font-size:11px">আপডেট</button>
                </form>
              </td>
              <td>
                <?php if (!empty($o['original_name'])): ?>
                  <a href="print.php?download_doc=<?= (int)$o['doc_id'] ?>" style="display:block;background:#e0f2fe;color:#0369a1;padding:6px 10px;border-radius:6px;font-size:12px;text-align:center;margin-bottom:4px">ডাউনলোড</a>
                <?php endif; ?>
                <form action="print.php" method="post">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                  <input type="hidden" name="action" value="enqueue_print">
                  <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                  <button type="submit" class="btn-print" style="width:100%;padding:6px;font-size:11px">প্রিন্ট কিউ-তে পাঠান</button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>
</main>
</body>
</html>
