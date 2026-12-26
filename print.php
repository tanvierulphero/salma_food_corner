<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/bootstrap.php';

$shopId = (int)($config['app']['shop_id'] ?? 1);
$storageRoot = rtrim((string)($config['app']['storage_path'] ?? ''), DIRECTORY_SEPARATOR);

/**
 * Resolve a stored relative file path safely inside storageRoot.
 * Returns the absolute real path if the file exists inside storageRoot, otherwise null.
 */
function pf_resolve_storage_file(string $storageRoot, string $relativePath): ?string {
    $relativePath = trim($relativePath);
    if ($storageRoot === '' || $relativePath === '' || str_contains($relativePath, "\0")) {
        return null;
    }
    $realRoot = realpath($storageRoot);
    if ($realRoot === false || !is_dir($realRoot)) {
        return null;
    }
    $candidate = $realRoot . DIRECTORY_SEPARATOR . ltrim($relativePath, "/\\");
    $realFile = realpath($candidate);
    if ($realFile === false || !is_file($realFile)) {
        return null;
    }
    $prefix = rtrim($realRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    if (!str_starts_with($realFile, $prefix)) {
        return null;
    }
    return $realFile;
}

/**
 * Safely delete a physical file from cPanel private storage.
 * Returns ['existed' => bool, 'deleted' => bool].
 */
function pf_delete_storage_file(string $storageRoot, string $relativePath): array {
    $realFile = pf_resolve_storage_file($storageRoot, $relativePath);
    if ($realFile === null) {
        return ['existed' => false, 'deleted' => false];
    }
    $ok = @unlink($realFile);
    return ['existed' => true, 'deleted' => $ok];
}

function pf_format_bytes(int $bytes): string {
    if ($bytes <= 0) return '0 B';
    if ($bytes < 1024) return $bytes . ' B';
    if ($bytes < 1024 * 1024) return number_format($bytes / 1024, 1) . ' KB';
    return number_format($bytes / (1024 * 1024), 2) . ' MB';
}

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

// Handle POST actions
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    try {
        verify_csrf();
        $action = (string)$_POST['action'];

        if ($action === 'update_status') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $orderStatus = trim((string)($_POST['order_status'] ?? 'pending_payment'));
            $paymentStatus = trim((string)($_POST['payment_status'] ?? 'unpaid'));

            $allowedOrderStatuses = ['pending_payment', 'confirmed', 'queued', 'printing', 'completed', 'cancelled'];
            $allowedPaymentStatuses = ['unpaid', 'pending', 'partial', 'paid', 'refunded', 'failed'];

            if ($orderId > 0 && in_array($orderStatus, $allowedOrderStatuses, true) && in_array($paymentStatus, $allowedPaymentStatuses, true)) {
                $stmt = $pdo->prepare('UPDATE pf_orders SET order_status = ?, payment_status = ? WHERE id = ? AND shop_id = ?');
                $stmt->execute([$orderStatus, $paymentStatus, $orderId, $shopId]);
                $_SESSION['pf_flash'] = "অর্ডার #{$orderId} সফলভাবে আপডেট করা হয়েছে।";
            }
        } elseif ($action === 'enqueue_print') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $stmt = $pdo->prepare(
                'SELECT i.id, d.status AS doc_status
                 FROM pf_order_items i
                 JOIN pf_orders o ON o.id = i.order_id
                 JOIN pf_documents d ON d.id = i.document_id
                 WHERE i.order_id = ? AND o.shop_id = ?'
            );
            $stmt->execute([$orderId, $shopId]);
            $items = $stmt->fetchAll();

            $queuedCount = 0;
            foreach ($items as $item) {
                if (($item['doc_status'] ?? '') !== 'active') {
                    continue;
                }
                $chk = $pdo->prepare('SELECT id FROM pf_print_queue WHERE order_item_id = ? AND status IN ("waiting","claimed","processing")');
                $chk->execute([$item['id']]);
                if (!$chk->fetch()) {
                    $ins = $pdo->prepare('INSERT INTO pf_print_queue (shop_id, order_item_id, priority, status) VALUES (?, ?, 100, "waiting")');
                    $ins->execute([$shopId, $item['id']]);
                }
                $queuedCount++;
            }

            if ($queuedCount > 0) {
                $stmt = $pdo->prepare('UPDATE pf_orders SET order_status = "queued" WHERE id = ? AND shop_id = ?');
                $stmt->execute([$orderId, $shopId]);
                $_SESSION['pf_flash'] = "অর্ডার #{$orderId} প্রিন্ট সারিতে (Queue) পাঠানো হয়েছে।";
            } else {
                $_SESSION['pf_flash_type'] = 'error';
                $_SESSION['pf_flash'] = "এই অর্ডারের ফাইলটি মুছে ফেলা হয়েছে, তাই প্রিন্ট কিউ-তে পাঠানো যায়নি।";
            }
        } elseif ($action === 'delete_file') {
            $docId = (int)($_POST['doc_id'] ?? 0);
            if ($docId > 0) {
                $stmt = $pdo->prepare('SELECT id, original_name, storage_path, status FROM pf_documents WHERE id = ? AND shop_id = ?');
                $stmt->execute([$docId, $shopId]);
                $doc = $stmt->fetch();

                if (!$doc) {
                    $_SESSION['pf_flash_type'] = 'error';
                    $_SESSION['pf_flash'] = 'ফাইলটি খুঁজে পাওয়া যায়নি।';
                } else {
                    $fileResult = pf_delete_storage_file($storageRoot, (string)($doc['storage_path'] ?? ''));

                    if ($fileResult['existed'] && !$fileResult['deleted']) {
                        $_SESSION['pf_flash_type'] = 'error';
                        $_SESSION['pf_flash'] = 'cPanel স্টোরেজ থেকে ফাইলটি মুছে ফেলা যায়নি (পারমিশন চেক করুন)।';
                    } else {
                        $pdo->beginTransaction();
                        // Cancel any active queue jobs pointing to this document
                        $cancelQueue = $pdo->prepare(
                            'UPDATE pf_print_queue q
                             JOIN pf_order_items i ON i.id = q.order_item_id
                             SET q.status = "cancelled"
                             WHERE i.document_id = ? AND q.shop_id = ? AND q.status IN ("waiting","claimed","processing")'
                        );
                        $cancelQueue->execute([$docId, $shopId]);

                        $upd = $pdo->prepare(
                            'UPDATE pf_documents
                             SET status = "deleted", storage_path = "", file_size = 0
                             WHERE id = ? AND shop_id = ?'
                        );
                        $upd->execute([$docId, $shopId]);
                        $pdo->commit();

                        $_SESSION['pf_flash'] = 'ফাইল "' . $doc['original_name'] . '" সফলভাবে cPanel স্টোরেজ ও তালিকা থেকে মুছে ফেলা হয়েছে।';
                    }
                }
            }
        } elseif ($action === 'delete_order') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            if ($orderId > 0) {
                $ordStmt = $pdo->prepare('SELECT id, order_number FROM pf_orders WHERE id = ? AND shop_id = ?');
                $ordStmt->execute([$orderId, $shopId]);
                $order = $ordStmt->fetch();

                if (!$order) {
                    $_SESSION['pf_flash_type'] = 'error';
                    $_SESSION['pf_flash'] = 'অর্ডারটি খুঁজে পাওয়া যায়নি।';
                } else {
                    // Gather item IDs and document IDs linked to this order
                    $itemsStmt = $pdo->prepare(
                        'SELECT i.id AS item_id, i.document_id, d.storage_path
                         FROM pf_order_items i
                         LEFT JOIN pf_documents d ON d.id = i.document_id
                         WHERE i.order_id = ?'
                    );
                    $itemsStmt->execute([$orderId]);
                    $items = $itemsStmt->fetchAll();

                    $docPathsToDelete = [];
                    $docIds = [];
                    foreach ($items as $it) {
                        if (!empty($it['document_id'])) {
                            $docIds[(int)$it['document_id']] = (string)($it['storage_path'] ?? '');
                        }
                    }

                    $pdo->beginTransaction();

                    // 1) Delete queue items for this order
                    $delQueue = $pdo->prepare(
                        'DELETE q FROM pf_print_queue q
                         JOIN pf_order_items i ON i.id = q.order_item_id
                         WHERE i.order_id = ? AND q.shop_id = ?'
                    );
                    $delQueue->execute([$orderId, $shopId]);

                    // 2) Delete payments for this order
                    $delPay = $pdo->prepare('DELETE FROM pf_payments WHERE order_id = ? AND shop_id = ?');
                    $delPay->execute([$orderId, $shopId]);

                    // 3) Delete order items
                    $delItems = $pdo->prepare('DELETE FROM pf_order_items WHERE order_id = ?');
                    $delItems->execute([$orderId]);

                    // 4) Delete the order itself
                    $delOrder = $pdo->prepare('DELETE FROM pf_orders WHERE id = ? AND shop_id = ?');
                    $delOrder->execute([$orderId, $shopId]);

                    // 5) Delete orphaned documents & collect their cPanel file paths
                    foreach ($docIds as $dId => $dPath) {
                        $refChk = $pdo->prepare('SELECT COUNT(*) FROM pf_order_items WHERE document_id = ?');
                        $refChk->execute([$dId]);
                        if ((int)$refChk->fetchColumn() === 0) {
                            $delDoc = $pdo->prepare('DELETE FROM pf_documents WHERE id = ? AND shop_id = ?');
                            $delDoc->execute([$dId, $shopId]);
                            if ($dPath !== '') {
                                $docPathsToDelete[] = $dPath;
                            }
                        }
                    }

                    $pdo->commit();

                    $deletedFiles = 0;
                    $failedFiles = 0;
                    foreach ($docPathsToDelete as $relPath) {
                        $res = pf_delete_storage_file($storageRoot, $relPath);
                        if ($res['deleted']) {
                            $deletedFiles++;
                        } elseif ($res['existed'] && !$res['deleted']) {
                            $failedFiles++;
                        }
                    }

                    if ($failedFiles > 0) {
                        $_SESSION['pf_flash_type'] = 'error';
                        $_SESSION['pf_flash'] = "অর্ডার {$order['order_number']} ডাটাবেজ থেকে মুছে ফেলা হয়েছে, তবে {$failedFiles}টি ফাইল স্টোরেজ থেকে মোছা যায়নি।";
                    } else {
                        $_SESSION['pf_flash'] = "অর্ডার {$order['order_number']} ও সংশ্লিষ্ট ফাইল ({$deletedFiles}টি) cPanel থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।";
                    }
                }
            }
        } elseif ($action === 'bulk_delete_completed_files') {
            $stmt = $pdo->prepare(
                'SELECT DISTINCT d.id, d.storage_path
                 FROM pf_documents d
                 JOIN pf_order_items i ON i.document_id = d.id
                 JOIN pf_orders o ON o.id = i.order_id
                 WHERE d.shop_id = ? AND d.status = "active"
                   AND o.order_status IN ("completed", "cancelled")
                   AND NOT EXISTS (
                       SELECT 1 FROM pf_order_items i2
                       JOIN pf_orders o2 ON o2.id = i2.order_id
                       WHERE i2.document_id = d.id
                         AND o2.order_status NOT IN ("completed", "cancelled")
                   )'
            );
            $stmt->execute([$shopId]);
            $docsToDelete = $stmt->fetchAll();

            $deletedCount = 0;
            $failedCount = 0;

            foreach ($docsToDelete as $doc) {
                $docId = (int)$doc['id'];
                $fileResult = pf_delete_storage_file($storageRoot, (string)($doc['storage_path'] ?? ''));

                if ($fileResult['existed'] && !$fileResult['deleted']) {
                    $failedCount++;
                    continue;
                }

                $pdo->beginTransaction();
                $cancelQueue = $pdo->prepare(
                    'UPDATE pf_print_queue q
                     JOIN pf_order_items i ON i.id = q.order_item_id
                     SET q.status = "cancelled"
                     WHERE i.document_id = ? AND q.shop_id = ? AND q.status IN ("waiting","claimed","processing")'
                );
                $cancelQueue->execute([$docId, $shopId]);

                $upd = $pdo->prepare(
                    'UPDATE pf_documents
                     SET status = "deleted", storage_path = "", file_size = 0
                     WHERE id = ? AND shop_id = ?'
                );
                $upd->execute([$docId, $shopId]);
                $pdo->commit();
                $deletedCount++;
            }

            if ($deletedCount === 0 && $failedCount === 0) {
                $_SESSION['pf_flash'] = 'সম্পন্ন বা বাতিল অর্ডারের কোনো অতিরিক্ত ফাইল স্টোরেজে নেই।';
            } elseif ($failedCount > 0) {
                $_SESSION['pf_flash_type'] = 'error';
                $_SESSION['pf_flash'] = "{$deletedCount}টি ফাইল মুছে ফেলা হয়েছে, {$failedCount}টি ফাইল মোছা যায়নি।";
            } else {
                $_SESSION['pf_flash'] = "সম্পন্ন/বাতিল অর্ডারের মোট {$deletedCount}টি ফাইল cPanel স্টোরেজ থেকে মুছে ফেলা হয়েছে।";
            }
        } elseif ($action === 'create_agent') {
            $agentName = trim((string)($_POST['agent_name'] ?? 'Shop PC Agent'));
            if ($agentName === '') $agentName = 'Shop PC Agent';

            $plainToken = 'pf_ag_' . bin2hex(random_bytes(16));
            $tokenHash = hash('sha256', $plainToken);

            $stmt = $pdo->prepare('INSERT INTO pf_printer_agents (shop_id, agent_name, token_hash, status) VALUES (?, ?, ?, "active")');
            $stmt->execute([$shopId, $agentName, $tokenHash]);

            $_SESSION['pf_new_plain_token'] = $plainToken;
            $_SESSION['pf_flash'] = "নতুন প্রিন্টার এজেন্ট সফলভাবে তৈরি হয়েছে! নিচ থেকে টোকেনটি কপি করে নিন।";
        } elseif ($action === 'revoke_agent') {
            $agentId = (int)($_POST['agent_id'] ?? 0);
            if ($agentId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_printer_agents SET status = "revoked" WHERE id = ? AND shop_id = ?');
                $stmt->execute([$agentId, $shopId]);
                $_SESSION['pf_flash'] = "প্রিন্টার এজেন্ট বাতিল (Revoked) করা হয়েছে।";
            }
        }
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $_SESSION['pf_flash_type'] = 'error';
        $_SESSION['pf_flash'] = "ত্রুটি: " . $e->getMessage();
    }

    header('Location: print.php', true, 303);
    exit;
}

// Handle secure file download
if (isset($_GET['download_doc'])) {
    try {
        $docId = (int)$_GET['download_doc'];
        $stmt = $pdo->prepare('SELECT id, original_name, storage_path, mime_type, status FROM pf_documents WHERE id = ? AND shop_id = ?');
        $stmt->execute([$docId, $shopId]);
        $doc = $stmt->fetch();

        if ($doc && ($doc['status'] ?? '') === 'active') {
            $realFile = pf_resolve_storage_file($storageRoot, (string)($doc['storage_path'] ?? ''));
            if ($realFile !== null) {
                $safeName = str_replace(['"', "\r", "\n"], '_', basename((string)$doc['original_name']));
                header('Content-Description: File Transfer');
                header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
                header('Content-Disposition: attachment; filename="' . $safeName . '"');
                header('Expires: 0');
                header('Cache-Control: must-revalidate');
                header('Pragma: public');
                header('Content-Length: ' . filesize($realFile));
                readfile($realFile);
                exit;
            }
        }
    } catch (Throwable $e) {}
    http_response_code(404);
    exit('ফাইল পাওয়া যায়নি বা মুছে ফেলা হয়েছে।');
}

// Fetch orders safely (using subqueries for latest payment to avoid duplicate rows)
$orders = [];
$completedFilesCount = 0;
try {
    $stmt = $pdo->prepare('
        SELECT o.*, i.id AS item_id, i.copies, i.paper_size, i.color_mode, i.sides,
               d.original_name, d.file_size, d.id AS doc_id, d.storage_path, d.status AS doc_status,
               (SELECT p.method FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_method,
               (SELECT p.provider_reference FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_trx,
               (SELECT p.status FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_status
        FROM pf_orders o
        LEFT JOIN pf_order_items i ON i.order_id = o.id
        LEFT JOIN pf_documents d ON d.id = i.document_id
        WHERE o.shop_id = ?
        ORDER BY o.created_at DESC
        LIMIT 100
    ');
    $stmt->execute([$shopId]);
    $orders = $stmt->fetchAll();

    $cleanupCountStmt = $pdo->prepare(
        'SELECT COUNT(DISTINCT d.id)
         FROM pf_documents d
         JOIN pf_order_items i ON i.document_id = d.id
         JOIN pf_orders o ON o.id = i.order_id
         WHERE d.shop_id = ? AND d.status = "active"
           AND o.order_status IN ("completed", "cancelled")
           AND NOT EXISTS (
               SELECT 1 FROM pf_order_items i2
               JOIN pf_orders o2 ON o2.id = i2.order_id
               WHERE i2.document_id = d.id
                 AND o2.order_status NOT IN ("completed", "cancelled")
           )'
    );
    $cleanupCountStmt->execute([$shopId]);
    $completedFilesCount = (int)$cleanupCountStmt->fetchColumn();
} catch (Throwable $e) {}

// Storage summary across active files
$activeFileCount = 0;
$activeFileBytes = 0;
try {
    $statStmt = $pdo->prepare('SELECT COUNT(*) AS cnt, COALESCE(SUM(file_size), 0) AS bytes FROM pf_documents WHERE shop_id = ? AND status = "active"');
    $statStmt->execute([$shopId]);
    $statRow = $statStmt->fetch();
    if ($statRow) {
        $activeFileCount = (int)$statRow['cnt'];
        $activeFileBytes = (int)$statRow['bytes'];
    }
} catch (Throwable $e) {}

// Fetch registered printer agents safely
$agents = [];
try {
    $agentsStmt = $pdo->prepare('SELECT * FROM pf_printer_agents WHERE shop_id = ? ORDER BY created_at DESC');
    $agentsStmt->execute([$shopId]);
    $agents = $agentsStmt->fetchAll();
} catch (Throwable $e) {}

$newPlainToken = $_SESSION['pf_new_plain_token'] ?? '';
unset($_SESSION['pf_new_plain_token']);

$flashMsg = $_SESSION['pf_flash'] ?? '';
$flashType = $_SESSION['pf_flash_type'] ?? 'info';
unset($_SESSION['pf_flash'], $_SESSION['pf_flash_type']);
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>প্রিন্ট অর্ডার, পেমেন্ট ও এজেন্ট ড্যাশবোর্ড</title>
<style>
*{box-sizing:border-box}body{font-family:system-ui,"Noto Sans Bengali",sans-serif;background:#f4f6f8;margin:0;color:#17202a}
header{background:#146c43;color:#fff;padding:16px 24px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
main{max-width:1280px;margin:24px auto;padding:0 16px}
.card{background:#fff;border:1px solid #e4e8ec;border-radius:12px;padding:20px;box-shadow:0 4px 20px #17202a0a;margin-bottom:20px}
.card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.stats-pill{display:inline-flex;align-items:center;gap:8px;background:#f1f5f9;border:1px solid #cbd5e1;color:#334155;padding:7px 12px;border-radius:8px;font-size:12px;font-weight:600}
table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
th,td{padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top}
th{background:#f8fafc;font-weight:600}
select,input,button{padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px}
button{background:#146c43;color:#fff;border:0;font-weight:600;cursor:pointer}
button:hover{background:#0f5132}
button:disabled{opacity:.5;cursor:not-allowed}
.note{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:10px 14px;border-radius:8px;font-size:14px;margin:14px 0}
.note-error{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}
.alert-token{background:#d1fae5;border:1px solid #a7f3d0;color:#065f46;padding:14px;border-radius:8px;font-size:14px;margin-bottom:16px}
.badge-deleted{display:inline-block;background:#f1f5f9;color:#64748b;border:1px solid #cbd5e1;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600}
a{color:#146c43;text-decoration:none;font-weight:600}
a:hover{text-decoration:underline}
.btn-print{background:#0369a1}
.btn-print:hover{background:#075985}
.btn-warn{background:#b45309}
.btn-warn:hover{background:#92400e}
.btn-danger{background:#dc2626}
.btn-danger:hover{background:#b91c1c}
.action-stack{display:flex;flex-direction:column;gap:5px;min-width:136px}
.btn-sm{display:block;width:100%;padding:6px 8px;font-size:11px;text-align:center;border-radius:6px}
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
  <h3 style="margin:0 0 4px">অটো প্রিন্টার এজেন্ট ও টোকেন ম্যানেজমেন্ট</h3>
  <p style="margin:0;color:#64748b;font-size:13px">সিপ্যানেলে না ঢুকে সরাসরি এখান থেকে নতুন প্রিন্টার এজেন্টের জন্য গোপন টোকেন তৈরি করুন।</p>

  <form action="print.php" method="post" style="display:flex;gap:10px;align-items:center;margin-top:12px;max-width:500px;flex-wrap:wrap">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
    <input type="hidden" name="action" value="create_agent">
    <input type="text" name="agent_name" placeholder="এজেন্টের নাম (যেমন: Shop PC Printer)" value="Shop PC Agent" required style="flex:1;min-width:200px">
    <button type="submit">নতুন এজেন্ট টোকেন তৈরি করুন</button>
  </form>

  <?php if (!empty($agents)): ?>
  <div style="overflow-x:auto">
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
        <td><strong><?= h((string)$ag['agent_name']) ?></strong></td>
        <td>
          <?php if ($ag['status'] === 'active'): ?>
            <span style="color:#059669;font-weight:700">সক্রিয় (Active)</span>
          <?php else: ?>
            <span style="color:#dc2626;font-weight:700">বাতিল (Revoked)</span>
          <?php endif; ?>
        </td>
        <td style="font-size:12px;color:#64748b"><?= h((string)($ag['last_seen_at'] ?? 'কখনো নয়')) ?></td>
        <td style="font-size:12px;color:#64748b"><?= h((string)$ag['created_at']) ?></td>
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
  </div>
  <?php endif; ?>
</div>

<!-- Orders and Payments Management Card -->
<div class="card">
  <div class="card-head">
    <div>
      <h3 style="margin:0 0 4px">সকল প্রিন্ট অর্ডার ও পেমেন্ট তালিকা</h3>
      <p style="margin:0;color:#64748b;font-size:13px">কাজ শেষে গ্রাহকের পাঠানো ফাইল বা সম্পূর্ণ অর্ডার এখান থেকে মুছে দিলে cPanel স্টোরেজ ও ডাটাবেজ থেকেও মুছে যাবে।</p>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <span class="stats-pill">
        সংরক্ষিত ফাইল: <?= $activeFileCount ?>টি (<?= h(pf_format_bytes($activeFileBytes)) ?>)
      </span>
      <?php if ($completedFilesCount > 0): ?>
      <form action="print.php" method="post" onsubmit="return confirm('সম্পন্ন ও বাতিল হওয়া সব অর্ডারের <?= $completedFilesCount ?>টি ফাইল cPanel স্টোরেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান? অর্ডার রেকর্ড সংরক্ষিত থাকবে।')">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
        <input type="hidden" name="action" value="bulk_delete_completed_files">
        <button type="submit" class="btn-warn">সম্পন্ন অর্ডারের সব ফাইল মুছুন (<?= $completedFilesCount ?>টি)</button>
      </form>
      <?php endif; ?>
    </div>
  </div>

  <?php if ($flashMsg !== ''): ?>
    <div class="note <?= $flashType === 'error' ? 'note-error' : '' ?>"><?= h($flashMsg) ?></div>
  <?php endif; ?>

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
          <?php foreach ($orders as $o):
            $hasDoc = !empty($o['doc_id']);
            $isDocActive = $hasDoc && (($o['doc_status'] ?? '') === 'active');
            $isDocDeleted = $hasDoc && (($o['doc_status'] ?? '') === 'deleted');
          ?>
            <tr>
              <td><strong><?= h((string)$o['order_number']) ?></strong></td>
              <td style="font-size:12px;color:#64748b;white-space:nowrap"><?= h((string)$o['created_at']) ?></td>
              <td>
                <div><strong><?= h((string)($o['customer_name'] ?? 'অজানা')) ?></strong></div>
                <div style="font-size:12px;color:#64748b"><?= h((string)($o['customer_phone'] ?? '')) ?></div>
                <div style="font-size:11px"><a href="pay.php?order=<?= h((string)$o['order_number']) ?>" target="_blank">পেমেন্ট লিংক</a></div>
              </td>
              <td>
                <?php if ($isDocActive): ?>
                  <a href="print.php?download_doc=<?= (int)$o['doc_id'] ?>"><?= h((string)$o['original_name']) ?></a>
                  <div style="font-size:11px;color:#64748b;margin-top:2px">
                    <?= (int)$o['copies'] ?> কপি · <?= h((string)$o['paper_size']) ?> · <?= h($o['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?> · <?= h(pf_format_bytes((int)($o['file_size'] ?? 0))) ?>
                  </div>
                <?php elseif ($isDocDeleted): ?>
                  <div style="color:#64748b;font-size:12px;text-decoration:line-through"><?= h((string)$o['original_name']) ?></div>
                  <div style="margin-top:3px"><span class="badge-deleted">ফাইল cPanel থেকে মুছে ফেলা হয়েছে</span></div>
                  <div style="font-size:11px;color:#64748b;margin-top:2px">
                    <?= (int)$o['copies'] ?> কপি · <?= h((string)$o['paper_size']) ?> · <?= h($o['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?>
                  </div>
                <?php else: ?>
                  <span style="color:#94a3b8">ফাইল নেই</span>
                <?php endif; ?>
              </td>
              <td>
                <?php if (!empty($o['pay_trx'])): ?>
                  <div><strong><?= h(strtoupper((string)$o['pay_method'])) ?></strong></div>
                  <div style="font-size:12px">TrxID: <code><?= h((string)$o['pay_trx']) ?></code></div>
                  <div style="font-size:11px;color:#64748b">স্ট্যাটাস: <?= h((string)$o['pay_status']) ?></div>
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
                  <button type="submit" class="btn-sm">আপডেট</button>
                </form>
              </td>
              <td>
                <div class="action-stack">
                  <?php if ($isDocActive): ?>
                    <a href="print.php?download_doc=<?= (int)$o['doc_id'] ?>" class="btn-sm" style="background:#e0f2fe;color:#0369a1">ডাউনলোড</a>
                    <form action="print.php" method="post">
                      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                      <input type="hidden" name="action" value="enqueue_print">
                      <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                      <button type="submit" class="btn-print btn-sm">প্রিন্ট কিউ-তে পাঠান</button>
                    </form>
                    <form action="print.php" method="post" onsubmit="return confirm('শুধু এই ফাইলটি cPanel স্টোরেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান? অর্ডারের হিসাব সংরক্ষিত থাকবে।')">
                      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                      <input type="hidden" name="action" value="delete_file">
                      <input type="hidden" name="doc_id" value="<?= (int)$o['doc_id'] ?>">
                      <button type="submit" class="btn-warn btn-sm">ফাইল মুছুন</button>
                    </form>
                  <?php endif; ?>
                  <form action="print.php" method="post" onsubmit="return confirm('সতর্কতা: অর্ডার <?= h((string)$o['order_number']) ?> এবং এর সাথে থাকা ফাইল ও সব ডাটা cPanel থেকে স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?')">
                    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                    <input type="hidden" name="action" value="delete_order">
                    <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                    <button type="submit" class="btn-danger btn-sm">অর্ডার ডিলিট</button>
                  </form>
                </div>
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
