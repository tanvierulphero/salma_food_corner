<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';

$shopId = (int)($config['app']['shop_id'] ?? 1);
$storageRoot = rtrim((string)($config['app']['storage_path'] ?? ''), DIRECTORY_SEPARATOR);

$shopName = trim((string)($config['app']['shop_name'] ?? ''));
if (strcasecmp($shopName, 'My Print Shop') === 0) {
    $shopName = '';
}
try {
    $shopStmt = $pdo->prepare('SELECT name FROM pf_shops WHERE id = ?');
    $shopStmt->execute([$shopId]);
    $dbShopName = trim((string)($shopStmt->fetchColumn() ?: ''));
    if ($dbShopName !== '' && strcasecmp($dbShopName, 'My Print Shop') !== 0) {
        $shopName = $dbShopName;
    } elseif (strcasecmp($dbShopName, 'My Print Shop') === 0 || $dbShopName === '') {
        $defaultShopName = $shopName !== '' ? $shopName : 'ডকুমেন্ট কম্পিউটার';
        try {
            $updShop = $pdo->prepare('UPDATE pf_shops SET name = ? WHERE id = ? AND (name = "" OR name = "My Print Shop")');
            $updShop->execute([$defaultShopName, $shopId]);
        } catch (Throwable $e2) {}
        $shopName = $defaultShopName;
    }
} catch (Throwable $e) {}
if ($shopName === '') {
    $shopName = 'ডকুমেন্ট কম্পিউটার';
}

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

function pf_token_cipher_key(array $config): string {
    $configured = trim((string)($config['app']['token_key'] ?? ''));
    if ($configured !== '') {
        return hash('sha256', $configured, true);
    }
    $db = is_array($config['db'] ?? null) ? $config['db'] : [];
    $seed = ($db['pass'] ?? '') . '|' . ($db['name'] ?? '') . '|' . ($db['user'] ?? '') . '|pf_token_vault_v1';
    return hash('sha256', $seed, true);
}

function pf_encrypt_token(string $plain, string $key): ?string {
    if ($plain === '' || !function_exists('openssl_encrypt')) {
        return null;
    }
    try {
        $iv = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($cipher === false || strlen($tag) !== 16) {
            return null;
        }
        return base64_encode($iv . $tag . $cipher);
    } catch (Throwable $e) {
        return null;
    }
}

function pf_decrypt_token(?string $encoded, string $key): ?string {
    if (!$encoded || !function_exists('openssl_decrypt')) {
        return null;
    }
    $raw = base64_decode($encoded, true);
    if ($raw === false || strlen($raw) < 29) {
        return null;
    }
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $cipher = substr($raw, 28);
    $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    return ($plain !== false && $plain !== '') ? $plain : null;
}

function pf_mask_token(string $plain): string {
    $len = strlen($plain);
    if ($len <= 10) {
        return str_repeat('•', max(4, $len));
    }
    return substr($plain, 0, 6) . '••••••' . substr($plain, -4);
}

function pf_ensure_token_enc_column(PDO $pdo, string $table): void {
    if (!in_array($table, ['pf_printer_agents', 'pf_sms_tokens'], true)) {
        return;
    }
    try {
        $chk = $pdo->query("SHOW COLUMNS FROM `{$table}` LIKE 'token_enc'");
        if ($chk && !$chk->fetch()) {
            $pdo->exec("ALTER TABLE `{$table}` ADD COLUMN `token_enc` VARCHAR(255) NULL AFTER `token_hash`");
        }
    } catch (Throwable $e) {
        // Ignore if table lacks ALTER privilege
    }
}

$tokenVaultKey = pf_token_cipher_key($config);

function pf_ensure_printer_columns(PDO $pdo): void {
    try {
        $chk1 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'printer_name'");
        if ($chk1 && !$chk1->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `printer_name` VARCHAR(150) NULL AFTER `computer_name`");
        }
        $chk2 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'is_enabled'");
        if ($chk2 && !$chk2->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `is_enabled` TINYINT NOT NULL DEFAULT 1 AFTER `printer_name`");
        }
        $chk3 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'available_printers'");
        if ($chk3 && !$chk3->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `available_printers` TEXT NULL AFTER `is_enabled`");
        }
        $chk4 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'bw_printer_name'");
        if ($chk4 && !$chk4->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `bw_printer_name` VARCHAR(150) NULL AFTER `available_printers`");
        }
        $chk5 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'color_printer_name'");
        if ($chk5 && !$chk5->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `color_printer_name` VARCHAR(150) NULL AFTER `bw_printer_name`");
        }
        $chk6 = $pdo->query("SHOW COLUMNS FROM `pf_printer_agents` LIKE 'queue_trigger'");
        if ($chk6 && !$chk6->fetch()) {
            $pdo->exec("ALTER TABLE `pf_printer_agents` ADD COLUMN `queue_trigger` VARCHAR(20) NOT NULL DEFAULT 'paid_only' AFTER `color_printer_name`");
        }
    } catch (Throwable $e) {}
}

function pf_match_installed_printer(array $printers, string $pattern): ?string {
    foreach ($printers as $p) {
        if (preg_match($pattern, (string)$p)) {
            return (string)$p;
        }
    }
    return null;
}

function pf_resolve_agent_printers(array $ag): array {
    $detected = json_decode((string)($ag['available_printers'] ?? '[]'), true);
    if (!is_array($detected)) {
        $detected = [];
    }
    $detected = array_values(array_unique(array_filter(array_map('trim', $detected), static fn($v) => $v !== '')));

    $autoBw = pf_match_installed_printer($detected, '/ir\s*2525|2525/i') ?? 'Canon iR2525';
    $autoColor = pf_match_installed_printer($detected, '/l\s*130/i') ?? 'L130';

    $rawBw = trim((string)($ag['bw_printer_name'] ?? ''));
    $rawColor = trim((string)($ag['color_printer_name'] ?? ''));

    $bwResolved = ($rawBw === '' || strcasecmp($rawBw, 'auto') === 0) ? $autoBw : $rawBw;
    $colorResolved = ($rawColor === '' || strcasecmp($rawColor, 'auto') === 0) ? $autoColor : $rawColor;

    return [
        'detected' => $detected,
        'auto_bw' => $autoBw,
        'auto_color' => $autoColor,
        'raw_bw' => ($rawBw === '' ? 'auto' : $rawBw),
        'raw_color' => ($rawColor === '' ? 'auto' : $rawColor),
        'bw' => $bwResolved,
        'color' => $colorResolved,
    ];
}

// Ensure pf_printer_agents table exists automatically to prevent 500 errors
try {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pf_printer_agents (
         id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
         shop_id BIGINT UNSIGNED NOT NULL,
         agent_name VARCHAR(120) NOT NULL,
         token_hash CHAR(64) NOT NULL UNIQUE,
         token_enc VARCHAR(255) NULL,
         computer_name VARCHAR(150) NULL,
         printer_name VARCHAR(150) NULL,
         is_enabled TINYINT NOT NULL DEFAULT 1,
         available_printers TEXT NULL,
         bw_printer_name VARCHAR(150) NULL,
         color_printer_name VARCHAR(150) NULL,
         last_seen_at DATETIME NULL,
         status ENUM('active','revoked') NOT NULL DEFAULT 'active',
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
} catch (Throwable $e) {
    // ignore if table creation fails or already exists
}
pf_sms_ensure_tables($pdo);
pf_ensure_token_enc_column($pdo, 'pf_printer_agents');
pf_ensure_token_enc_column($pdo, 'pf_sms_tokens');
pf_ensure_printer_columns($pdo);
pf_ensure_order_edit_columns($pdo);

// Handle POST actions
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    try {
        verify_csrf();
        $action = (string)$_POST['action'];

        if ($action === 'update_status') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $orderStatus = trim((string)($_POST['order_status'] ?? 'confirmed'));

            $allowedOrderStatuses = ['pending_payment', 'confirmed', 'queued', 'printing', 'completed', 'cancelled'];

            if ($orderId > 0 && in_array($orderStatus, $allowedOrderStatuses, true)) {
                $stmt = $pdo->prepare('UPDATE pf_orders SET order_status = ? WHERE id = ? AND shop_id = ?');
                $stmt->execute([$orderStatus, $orderId, $shopId]);

                $autoEnqueued = 0;
                $forceManualEnqueue = ($orderStatus === 'queued');
                $shouldEnqueue = $forceManualEnqueue
                    || (pf_has_auto_print_enabled($pdo, $shopId)
                        && $orderStatus === 'confirmed');
                if ($shouldEnqueue) {
                    $autoEnqueued = pf_enqueue_order_items($pdo, $shopId, $orderId, true, $forceManualEnqueue);
                }

                if ($autoEnqueued > 0) {
                    $_SESSION['pf_flash'] = "অর্ডার #{$orderId} আপডেট হয়েছে এবং {$autoEnqueued}টি ফাইল প্রিন্ট কিউ-তে পাঠানো হয়েছে।";
                } else {
                    $_SESSION['pf_flash'] = "অর্ডার #{$orderId} সফলভাবে আপডেট করা হয়েছে।";
                }
            }
        } elseif ($action === 'enqueue_print') {
            $orderId = (int)($_POST['order_id'] ?? 0);
            $queuedCount = pf_enqueue_order_items($pdo, $shopId, $orderId, false, true);

            if ($queuedCount > 0) {
                if (!pf_has_auto_print_enabled($pdo, $shopId)) {
                    $_SESSION['pf_flash'] = "অর্ডার #{$orderId} প্রিন্ট কিউ-তে পাঠানো হয়েছে, তবে আপনার এজেন্টে 'অটো প্রিন্ট অন' বন্ধ আছে—উপরে চেকবক্সে টিক দিয়ে সেভ করুন।";
                } else {
                    $_SESSION['pf_flash'] = "অর্ডার #{$orderId} প্রিন্ট কিউ-তে পাঠানো হয়েছে ({$queuedCount}টি ফাইল)। পিসিতে print_agent.py চালু থাকলে কয়েক সেকেন্ডেই প্রিন্ট হবে।";
                }
            } else {
                // Check if items are already waiting in queue vs deleted
                $chkActive = $pdo->prepare(
                    'SELECT COUNT(*) FROM pf_order_items i
                     JOIN pf_orders o ON o.id = i.order_id
                     JOIN pf_documents d ON d.id = i.document_id
                     WHERE i.order_id = ? AND o.shop_id = ? AND d.status = "active"'
                );
                $chkActive->execute([$orderId, $shopId]);
                if ((int)$chkActive->fetchColumn() > 0) {
                    $_SESSION['pf_flash'] = "অর্ডার #{$orderId} ইতিমধ্যেই প্রিন্ট কিউ-তে অপেক্ষমাণ আছে।";
                } else {
                    $_SESSION['pf_flash_type'] = 'error';
                    $_SESSION['pf_flash'] = "এই অর্ডারের ফাইলটি মুছে ফেলা হয়েছে, তাই প্রিন্ট কিউ-তে পাঠানো যায়নি।";
                }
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
        } elseif ($action === 'update_shop_name') {
            $newShopName = trim((string)($_POST['shop_name'] ?? ''));
            if ($newShopName === '') {
                $_SESSION['pf_flash_type'] = 'error';
                $_SESSION['pf_flash'] = 'দোকানের নাম খালি হতে পারে না।';
            } else {
                $newShopName = mb_substr($newShopName, 0, 120);
                $stmt = $pdo->prepare('UPDATE pf_shops SET name = ? WHERE id = ?');
                $stmt->execute([$newShopName, $shopId]);
                $_SESSION['pf_flash'] = 'দোকানের নাম "' . $newShopName . '" হিসেবে আপডেট করা হয়েছে।';
            }
        } elseif ($action === 'create_agent') {
            $agentName = trim((string)($_POST['agent_name'] ?? $shopName));
            if ($agentName === '') $agentName = $shopName;

            $plainToken = 'pf_ag_' . bin2hex(random_bytes(16));
            $tokenHash = hash('sha256', $plainToken);
            $tokenEnc = pf_encrypt_token($plainToken, $tokenVaultKey);

            try {
                $stmt = $pdo->prepare('INSERT INTO pf_printer_agents (shop_id, agent_name, token_hash, token_enc, status) VALUES (?, ?, ?, ?, "active")');
                $stmt->execute([$shopId, $agentName, $tokenHash, $tokenEnc]);
            } catch (Throwable $colErr) {
                $stmt = $pdo->prepare('INSERT INTO pf_printer_agents (shop_id, agent_name, token_hash, status) VALUES (?, ?, ?, "active")');
                $stmt->execute([$shopId, $agentName, $tokenHash]);
            }

            $_SESSION['pf_new_plain_token'] = $plainToken;
            $_SESSION['pf_flash'] = "নতুন প্রিন্টার এজেন্ট সফলভাবে তৈরি হয়েছে! যেকোনো সময় কপি করতে পারবেন।";
        } elseif ($action === 'update_agent_settings') {
            $agentId = (int)($_POST['agent_id'] ?? 0);
            $agentName = trim((string)($_POST['agent_name'] ?? $shopName));
            if ($agentName === '') $agentName = $shopName;

            $bwPrinter = trim((string)($_POST['bw_printer_name'] ?? 'auto'));
            if ($bwPrinter === '__custom__') {
                $customBw = trim((string)($_POST['custom_bw_printer_name'] ?? ''));
                $bwPrinter = $customBw !== '' ? $customBw : 'auto';
            }
            if ($bwPrinter === '') $bwPrinter = 'auto';
            $bwPrinter = mb_substr($bwPrinter, 0, 150);

            $colorPrinter = trim((string)($_POST['color_printer_name'] ?? 'auto'));
            if ($colorPrinter === '__custom__') {
                $customColor = trim((string)($_POST['custom_color_printer_name'] ?? ''));
                $colorPrinter = $customColor !== '' ? $customColor : 'auto';
            }
            if ($colorPrinter === '') $colorPrinter = 'auto';
            $colorPrinter = mb_substr($colorPrinter, 0, 150);

            $isEnabled = isset($_POST['is_enabled']) ? 1 : 0;

            if ($agentId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_printer_agents SET agent_name = ?, printer_name = ?, bw_printer_name = ?, color_printer_name = ?, is_enabled = ? WHERE id = ? AND shop_id = ?');
                $stmt->execute([$agentName, $bwPrinter, $bwPrinter, $colorPrinter, $isEnabled, $agentId, $shopId]);

                $autoSyncedOrders = 0;
                if ($isEnabled === 1) {
                    $qStmt = $pdo->prepare(
                        'SELECT id FROM pf_orders
                         WHERE shop_id = ?
                           AND order_status IN ("queued", "confirmed")
                           AND COALESCE(print_mode, "as_is") <> "needs_edit"'
                    );
                    $qStmt->execute([$shopId]);
                    foreach ($qStmt->fetchAll() as $qOrd) {
                        if (pf_enqueue_order_items($pdo, $shopId, (int)$qOrd['id'], true, false) > 0) {
                            $autoSyncedOrders++;
                        }
                    }
                }

                $enabledText = $isEnabled === 1 ? 'অটো প্রিন্ট অন' : 'অটো প্রিন্ট অফ';
                $extraSync = $autoSyncedOrders > 0 ? " এবং {$autoSyncedOrders}টি অপেক্ষমাণ অর্ডার প্রিন্ট কিউ-তে যোগ হয়েছে" : '';
                $_SESSION['pf_flash'] = "সেটিংস সেভ হয়েছে ({$enabledText} · সাদাকালো: {$bwPrinter}, রঙিন: {$colorPrinter}){$extraSync}।";
            }
        } elseif ($action === 'quick_toggle_autoprint') {
            $targetEnabled = ((int)($_POST['target_enabled'] ?? 1) === 1) ? 1 : 0;
            $stmt = $pdo->prepare('UPDATE pf_printer_agents SET is_enabled = ? WHERE shop_id = ? AND status = "active"');
            $stmt->execute([$targetEnabled, $shopId]);

            $autoSyncedOrders = 0;
            if ($targetEnabled === 1) {
                $qStmt = $pdo->prepare(
                    'SELECT id FROM pf_orders
                     WHERE shop_id = ?
                       AND order_status IN ("queued", "confirmed")
                       AND COALESCE(print_mode, "as_is") <> "needs_edit"'
                );
                $qStmt->execute([$shopId]);
                foreach ($qStmt->fetchAll() as $qOrd) {
                    if (pf_enqueue_order_items($pdo, $shopId, (int)$qOrd['id'], true, false) > 0) {
                        $autoSyncedOrders++;
                    }
                }
            }
            if ($targetEnabled === 1) {
                $extraSync = $autoSyncedOrders > 0 ? " ({$autoSyncedOrders}টি অর্ডার প্রিন্ট কিউ-তে পাঠানো হয়েছে)" : '';
                $_SESSION['pf_flash'] = "অটো প্রিন্ট চালু (ON) করা হয়েছে{$extraSync}।";
            } else {
                $_SESSION['pf_flash'] = 'অটো প্রিন্ট বন্ধ (OFF) করা হয়েছে।';
            }
        } elseif ($action === 'revoke_agent') {
            $agentId = (int)($_POST['agent_id'] ?? 0);
            if ($agentId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_printer_agents SET status = "revoked" WHERE id = ? AND shop_id = ?');
                $stmt->execute([$agentId, $shopId]);
                $_SESSION['pf_flash'] = "প্রিন্টার এজেন্ট বাতিল (Revoked) করা হয়েছে।";
            }
        } elseif ($action === 'delete_agent') {
            $agentId = (int)($_POST['agent_id'] ?? 0);
            if ($agentId > 0) {
                $chk = $pdo->prepare('SELECT id, agent_name FROM pf_printer_agents WHERE id = ? AND shop_id = ?');
                $chk->execute([$agentId, $shopId]);
                $agRow = $chk->fetch();

                if (!$agRow) {
                    $_SESSION['pf_flash_type'] = 'error';
                    $_SESSION['pf_flash'] = 'প্রিন্টার এজেন্ট টোকেনটি খুঁজে পাওয়া যায়নি।';
                } else {
                    $pdo->beginTransaction();
                    // Detach any printers linked to this agent to satisfy foreign key constraints
                    $detach = $pdo->prepare('UPDATE pf_printers SET agent_id = NULL WHERE agent_id = ? AND shop_id = ?');
                    $detach->execute([$agentId, $shopId]);

                    $del = $pdo->prepare('DELETE FROM pf_printer_agents WHERE id = ? AND shop_id = ?');
                    $del->execute([$agentId, $shopId]);
                    $pdo->commit();

                    $_SESSION['pf_flash'] = 'এজেন্ট টোকেন "' . $agRow['agent_name'] . '" ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।';
                }
            }
        } elseif ($action === 'bulk_delete_revoked_agents') {
            $pdo->beginTransaction();
            $detach = $pdo->prepare(
                'UPDATE pf_printers p
                 JOIN pf_printer_agents a ON a.id = p.agent_id
                 SET p.agent_id = NULL
                 WHERE p.shop_id = ? AND a.shop_id = ? AND a.status = "revoked"'
            );
            $detach->execute([$shopId, $shopId]);

            $del = $pdo->prepare('DELETE FROM pf_printer_agents WHERE shop_id = ? AND status = "revoked"');
            $del->execute([$shopId]);
            $deletedAgents = $del->rowCount();
            $pdo->commit();

            if ($deletedAgents > 0) {
                $_SESSION['pf_flash'] = "পুরাতন ও বাতিল {$deletedAgents}টি এজেন্ট টোকেন ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।";
            } else {
                $_SESSION['pf_flash'] = 'মুছে ফেলার মতো কোনো বাতিল এজেন্ট টোকেন নেই।';
            }
        } elseif ($action === 'create_sms_token') {
            $tokenName = trim((string)($_POST['token_name'] ?? 'Mobile SMS Forwarder'));
            if ($tokenName === '') $tokenName = 'Mobile SMS Forwarder';

            $plainSmsToken = 'pf_sms_' . bin2hex(random_bytes(16));
            $tokenHash = hash('sha256', $plainSmsToken);
            $tokenEnc = pf_encrypt_token($plainSmsToken, $tokenVaultKey);

            try {
                $stmt = $pdo->prepare('INSERT INTO pf_sms_tokens (shop_id, token_name, token_hash, token_enc, status) VALUES (?, ?, ?, ?, "active")');
                $stmt->execute([$shopId, $tokenName, $tokenHash, $tokenEnc]);
            } catch (Throwable $colErr) {
                $stmt = $pdo->prepare('INSERT INTO pf_sms_tokens (shop_id, token_name, token_hash, status) VALUES (?, ?, ?, "active")');
                $stmt->execute([$shopId, $tokenName, $tokenHash]);
            }

            $_SESSION['pf_new_sms_token'] = $plainSmsToken;
            $_SESSION['pf_flash'] = 'নতুন SMS ভেরিফিকেশন টোকেন তৈরি হয়েছে! যেকোনো সময় কপি করতে পারবেন।';
        } elseif ($action === 'revoke_sms_token') {
            $tokenId = (int)($_POST['token_id'] ?? 0);
            if ($tokenId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_sms_tokens SET status = "revoked" WHERE id = ? AND shop_id = ?');
                $stmt->execute([$tokenId, $shopId]);
                $_SESSION['pf_flash'] = 'SMS টোকেন বাতিল (Revoked) করা হয়েছে।';
            }
        } elseif ($action === 'delete_sms_token') {
            $tokenId = (int)($_POST['token_id'] ?? 0);
            if ($tokenId > 0) {
                $stmt = $pdo->prepare('DELETE FROM pf_sms_tokens WHERE id = ? AND shop_id = ?');
                $stmt->execute([$tokenId, $shopId]);
                $_SESSION['pf_flash'] = 'SMS টোকেন ডাটাবেজ থেকে মুছে ফেলা হয়েছে।';
            }
        } elseif ($action === 'manual_sms_verify') {
            $smsText = trim((string)($_POST['sms_message'] ?? ''));
            $smsSender = trim((string)($_POST['sms_sender'] ?? ''));
            if ($smsText === '') {
                $_SESSION['pf_flash_type'] = 'error';
                $_SESSION['pf_flash'] = 'পেমেন্ট SMS-এর লেখা পেস্ট করুন।';
            } else {
                $res = pf_sms_ingest_and_match($pdo, $shopId, $smsText, $smsSender);
                if (!$res['ok']) {
                    $_SESSION['pf_flash_type'] = 'error';
                }
                $_SESSION['pf_flash'] = (string)($res['message'] ?? 'SMS যাচাই সম্পন্ন।');
            }
        } elseif ($action === 'delete_sms_log') {
            $logId = (int)($_POST['log_id'] ?? 0);
            if ($logId > 0) {
                $stmt = $pdo->prepare('DELETE FROM pf_sms_logs WHERE id = ? AND shop_id = ?');
                $stmt->execute([$logId, $shopId]);
                if ($stmt->rowCount() > 0) {
                    $_SESSION['pf_flash'] = 'পেমেন্ট SMS লগটি cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।';
                } else {
                    $_SESSION['pf_flash_type'] = 'error';
                    $_SESSION['pf_flash'] = 'SMS লগটি খুঁজে পাওয়া যায়নি।';
                }
            }
        } elseif ($action === 'bulk_delete_sms_logs') {
            $stmt = $pdo->prepare('DELETE FROM pf_sms_logs WHERE shop_id = ?');
            $stmt->execute([$shopId]);
            $deletedLogs = $stmt->rowCount();
            if ($deletedLogs > 0) {
                $_SESSION['pf_flash'] = "সকল ({$deletedLogs}টি) পেমেন্ট SMS লগ cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।";
            } else {
                $_SESSION['pf_flash'] = 'মুছে ফেলার মতো কোনো পেমেন্ট SMS লগ নেই।';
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

function pf_render_configured_agent_py(PDO $pdo, int $agId, int $shopId, string $tokenVaultKey): ?string {
    $agStmt = $pdo->prepare('SELECT id, agent_name, token_enc, status FROM pf_printer_agents WHERE id = ? AND shop_id = ?');
    $agStmt->execute([$agId, $shopId]);
    $agRow = $agStmt->fetch();
    $agPlain = $agRow ? pf_decrypt_token($agRow['token_enc'] ?? null, $tokenVaultKey) : null;
    $agentTplPath = __DIR__ . '/print_agent.py';

    if (!$agRow || ($agRow['status'] ?? '') !== 'active' || $agPlain === null || !is_file($agentTplPath)) {
        return null;
    }

    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = (string)($_SERVER['HTTP_HOST'] ?? 'localmarket247.top');
    $dirPath = rtrim(str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/print/print.php'))), '/');
    $apiUrl = $scheme . '://' . $host . ($dirPath !== '' ? $dirPath : '') . '/agent_api.php';

    $pyContent = (string)file_get_contents($agentTplPath);
    $pyContent = preg_replace(
        '/^SERVER_API_URL\s*=\s*"[^"]*"/m',
        'SERVER_API_URL = "' . str_replace('"', '\"', $apiUrl) . '"',
        $pyContent,
        1
    ) ?? $pyContent;
    $pyContent = preg_replace(
        '/^AGENT_TOKEN\s*=\s*"[^"]*"[^\r\n]*/m',
        'AGENT_TOKEN = "' . str_replace('"', '\"', $agPlain) . '"  # Auto-configured from print.php',
        $pyContent,
        1
    ) ?? $pyContent;

    return $pyContent;
}

function pf_build_zip_archive(array $files): string {
    $t = getdate();
    $dosTime = (($t['hours'] & 0x1F) << 11) | (($t['minutes'] & 0x3F) << 5) | (($t['seconds'] >> 1) & 0x1F);
    $dosDate = ((max(1980, $t['year']) - 1980) << 9) | (($t['mon'] & 0x0F) << 5) | ($t['mday'] & 0x1F);
    $hasDeflate = function_exists('gzdeflate');

    $body = '';
    $cd = '';
    $offset = 0;
    $count = 0;

    foreach ($files as $name => $rawData) {
        $name = str_replace('\\', '/', (string)$name);
        $rawData = (string)$rawData;
        $uncLen = strlen($rawData);
        $crc = crc32($rawData);
        $method = 0;
        $compData = $rawData;

        if ($hasDeflate && $uncLen > 0) {
            $deflated = @gzdeflate($rawData, 6);
            if ($deflated !== false && strlen($deflated) < $uncLen) {
                $method = 8;
                $compData = $deflated;
            }
        }
        $compLen = strlen($compData);
        $nameLen = strlen($name);

        $localHeader = pack(
            'VvvvvvVVVvv',
            0x04034b50,
            20,
            0x0800,
            $method,
            $dosTime,
            $dosDate,
            $crc,
            $compLen,
            $uncLen,
            $nameLen,
            0
        );
        $body .= $localHeader . $name . $compData;

        $cd .= pack(
            'VvvvvvvVVVvvvvvVV',
            0x02014b50,
            20,
            20,
            0x0800,
            $method,
            $dosTime,
            $dosDate,
            $crc,
            $compLen,
            $uncLen,
            $nameLen,
            0,
            0,
            0,
            0,
            0,
            $offset
        ) . $name;

        $offset += strlen($localHeader) + $nameLen + $compLen;
        $count++;
    }

    $eocd = pack(
        'VvvvvVVv',
        0x06054b50,
        0,
        0,
        $count,
        $count,
        strlen($cd),
        strlen($body),
        0
    );

    return $body . $cd . $eocd;
}

function pf_build_windows_installer_zip(string $pyContent): string {
    $runLoopBat = implode("\r\n", [
        '@echo off',
        'cd /d "%~dp0"',
        ':loop',
        'set "PY_EXE="',
        'for /f "delims=" %%I in (\'py -3 -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if not defined PY_EXE for /f "delims=" %%I in (\'python -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if not defined PY_EXE for /f "delims=" %%I in (\'python3 -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if not defined PY_EXE (',
        '  for /d %%D in ("%LOCALAPPDATA%\\Programs\\Python\\Python3*") do (',
        '    if not defined PY_EXE if exist "%%~fD\\python.exe" set "PY_EXE=%%~fD\\python.exe"',
        '  )',
        ')',
        'if not defined PY_EXE (',
        '  for /d %%D in ("%ProgramFiles%\\Python3*") do (',
        '    if not defined PY_EXE if exist "%%~fD\\python.exe" set "PY_EXE=%%~fD\\python.exe"',
        '  )',
        ')',
        'if defined PY_EXE (',
        '  "%PY_EXE%" -u "%~dp0print_agent.py"',
        '  if errorlevel 42 if not errorlevel 43 exit /b 0',
        ') else (',
        '  echo [%DATE% %TIME%] ERROR: Python 3 not found.>>"%~dp0agent.log"',
        ')',
        'timeout /t 5 /nobreak >nul',
        'goto loop',
        '',
    ]);

    $startSilentVbs = implode("\r\n", [
        'Set fso = CreateObject("Scripting.FileSystemObject")',
        'Set shell = CreateObject("WScript.Shell")',
        'dir = fso.GetParentFolderName(WScript.ScriptFullName)',
        'shell.CurrentDirectory = dir',
        'shell.Run Chr(34) & dir & "\\Run_Agent_Loop.bat" & Chr(34), 0, False',
        '',
    ]);

    $viewLogBat = implode("\r\n", [
        '@echo off',
        'title PrintFlow Auto-Print Agent - Live Status & Log',
        'cd /d "%~dp0"',
        'set "LOG_PATH=%~dp0agent.log"',
        'echo PrintFlow Auto-Print Agent Log (%LOG_PATH%)',
        'echo Press Ctrl+C or close this window anytime (the agent keeps running in background).',
        'echo ================================================================================',
        'if not exist "%LOG_PATH%" (',
        '  echo Waiting for agent log to be created...',
        '  timeout /t 2 /nobreak >nul',
        ')',
        'if exist "%LOG_PATH%" (',
        '  powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -LiteralPath $env:LOG_PATH -Encoding UTF8 -Tail 30 -Wait"',
        ') else (',
        '  echo agent.log not found yet. Try launching "Start PrintFlow Agent" from Start Menu.',
        '  pause',
        ')',
        '',
    ]);

    $uninstallBat = implode("\r\n", [
        '@echo off',
        'title Uninstall PrintFlow Auto-Print Agent',
        'echo Stopping PrintFlow Auto-Print Agent and removing startup entry...',
        'reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" /v "PrintFlowAutoPrint" /f >nul 2>nul',
        'del /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\PrintFlow*" >nul 2>nul',
        'rmdir /s /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\PrintFlow Agent" >nul 2>nul',
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*PrintFlowAgent*\' -or $_.CommandLine -like \'*print_agent.py*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul',
        'timeout /t 1 /nobreak >nul',
        'echo.',
        'echo PrintFlow Auto-Print Agent has been uninstalled successfully.',
        'cd /d "%TEMP%"',
        'start "" /b cmd /c "ping -n 2 127.0.0.1 >nul & rmdir /s /q "%LOCALAPPDATA%\\PrintFlowAgent""',
        'timeout /t 2 /nobreak >nul',
        'exit /b 0',
        '',
    ]);

    $installBat = implode("\r\n", [
        '@echo off',
        'title PrintFlow Auto-Print Agent Installer',
        'color 0A',
        'setlocal',
        '',
        'set "SRC_DIR=%~dp0files"',
        'set "INSTALL_DIR=%LOCALAPPDATA%\\PrintFlowAgent"',
        'set "SM_DIR=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\PrintFlow Agent"',
        '',
        'echo ========================================================',
        'echo   PrintFlow Auto-Print Agent - Windows Installer',
        'echo ========================================================',
        'echo.',
        'if not exist "%SRC_DIR%\\print_agent.py" (',
        '  echo ERROR: "files\\print_agent.py" not found!',
        '  echo.',
        '  echo Please EXTRACT / UNZIP "PrintFlow_Agent_Installer.zip" first:',
        '  echo   1. Right-click PrintFlow_Agent_Installer.zip',
        '  echo   2. Click "Extract All..."',
        '  echo   3. Open the extracted folder and double-click Install_PrintFlow_Agent.bat',
        '  echo.',
        '  pause',
        '  exit /b 1',
        ')',
        '',
        'echo Install folder: %INSTALL_DIR%',
        'echo.',
        '',
        'echo [1/6] Stopping any running PrintFlow agent...',
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like \'*PrintFlowAgent*\' -or $_.CommandLine -like \'*print_agent.py*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul',
        'timeout /t 1 /nobreak >nul',
        '',
        'echo [2/6] Preparing installation directory...',
        'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"',
        'if not exist "%INSTALL_DIR%\\print_temp" mkdir "%INSTALL_DIR%\\print_temp"',
        '',
        'echo [3/6] Checking Python 3 installation...',
        'call :find_python',
        'if not defined PY_EXE (',
        '  echo Python 3 was not detected. Trying automatic install via winget...',
        '  where winget >nul 2>nul',
        '  if not errorlevel 1 (',
        '    winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements --silent',
        '    call :find_python',
        '  )',
        ')',
        'if not defined PY_EXE (',
        '  echo.',
        '  echo ERROR: Python 3 is required but could not be installed automatically.',
        '  echo Please install Python 3 from https://www.python.org/downloads/ ^(check "Add Python to PATH"^)',
        '  echo and run this installer again.',
        '  echo.',
        '  pause',
        '  exit /b 1',
        ')',
        'echo Found Python: %PY_EXE%',
        '',
        'echo [4/6] Checking silent PDF print engine ^(SumatraPDF^)...',
        'set "PDF_FOUND="',
        'if exist "%LOCALAPPDATA%\\SumatraPDF\\SumatraPDF.exe" set "PDF_FOUND=1"',
        'if exist "%ProgramFiles%\\SumatraPDF\\SumatraPDF.exe" set "PDF_FOUND=1"',
        'if exist "%ProgramFiles(x86)%\\SumatraPDF\\SumatraPDF.exe" set "PDF_FOUND=1"',
        'if exist "%INSTALL_DIR%\\SumatraPDF.exe" set "PDF_FOUND=1"',
        'if not defined PDF_FOUND (',
        '  where winget >nul 2>nul',
        '  if not errorlevel 1 (',
        '    echo Installing SumatraPDF for 100%% silent PDF auto-printing...',
        '    winget install -e --id SumatraPDF.SumatraPDF --scope user --accept-package-agreements --accept-source-agreements --silent >nul 2>nul',
        '  )',
        ')',
        '',
        'echo [5/6] Copying configured PrintFlow agent files...',
        'copy /y "%SRC_DIR%\\print_agent.py" "%INSTALL_DIR%\\print_agent.py" >nul',
        'copy /y "%SRC_DIR%\\Run_Agent_Loop.bat" "%INSTALL_DIR%\\Run_Agent_Loop.bat" >nul',
        'copy /y "%SRC_DIR%\\Start_Silent.vbs" "%INSTALL_DIR%\\Start_Silent.vbs" >nul',
        'copy /y "%SRC_DIR%\\View_Live_Log.bat" "%INSTALL_DIR%\\View_Live_Log.bat" >nul',
        'copy /y "%SRC_DIR%\\Uninstall_PrintFlow_Agent.bat" "%INSTALL_DIR%\\Uninstall_PrintFlow_Agent.bat" >nul',
        'if not exist "%INSTALL_DIR%\\print_agent.py" (',
        '  echo ERROR: Failed to copy PrintFlow agent files to %INSTALL_DIR%',
        '  pause',
        '  exit /b 1',
        ')',
        '',
        'echo [6/6] Enabling Windows auto-start on boot and starting agent now...',
        'del /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\PrintFlow*" >nul 2>nul',
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "Set-ItemProperty -Path \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\' -Name \'PrintFlowAutoPrint\' -Value (\'wscript.exe \' + [char]34 + (Join-Path $env:INSTALL_DIR \'Start_Silent.vbs\') + [char]34)" >nul 2>nul',
        'if errorlevel 1 (',
        '  set "FALLBACK_LNK=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\PrintFlowAutoPrint.lnk"',
        '  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut($env:FALLBACK_LNK); $s.TargetPath = \'wscript.exe\'; $s.Arguments = [char]34 + (Join-Path $env:INSTALL_DIR \'Start_Silent.vbs\') + [char]34; $s.WorkingDirectory = $env:INSTALL_DIR; $s.Save()"',
        ')',
        'if not exist "%SM_DIR%" mkdir "%SM_DIR%"',
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $d = $env:INSTALL_DIR; $sm = $env:SM_DIR; $s1 = $ws.CreateShortcut((Join-Path $sm \'Start PrintFlow Agent.lnk\')); $s1.TargetPath = \'wscript.exe\'; $s1.Arguments = [char]34 + (Join-Path $d \'Start_Silent.vbs\') + [char]34; $s1.WorkingDirectory = $d; $s1.Save(); $s2 = $ws.CreateShortcut((Join-Path $sm \'View PrintFlow Agent Log.lnk\')); $s2.TargetPath = (Join-Path $d \'View_Live_Log.bat\'); $s2.WorkingDirectory = $d; $s2.Save(); $s3 = $ws.CreateShortcut((Join-Path $sm \'Uninstall PrintFlow Agent.lnk\')); $s3.TargetPath = (Join-Path $d \'Uninstall_PrintFlow_Agent.bat\'); $s3.WorkingDirectory = $d; $s3.Save()" >nul 2>nul',
        '',
        'wscript.exe "%INSTALL_DIR%\\Start_Silent.vbs"',
        'timeout /t 3 /nobreak >nul',
        'if exist "%INSTALL_DIR%\\agent.log" (',
        '  echo.',
        '  echo --- Latest Agent Log ---',
        '  set "LOG_FILE=%INSTALL_DIR%\\agent.log"',
        '  powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -LiteralPath $env:LOG_FILE -Encoding UTF8 -Tail 6"',
        '  echo ------------------------',
        ')',
        'echo.',
        'echo SUCCESS! PrintFlow Auto-Print Agent is installed and running in the background.',
        'echo It will now start AUTOMATICALLY every time Windows boots up.',
        'echo Start Menu shortcuts created under: Start Menu ^> PrintFlow Agent',
        'echo.',
        'pause',
        'exit /b 0',
        '',
        ':find_python',
        'set "PY_EXE="',
        'for /f "delims=" %%I in (\'py -3 -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if defined PY_EXE goto :eof',
        'for /f "delims=" %%I in (\'python -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if defined PY_EXE goto :eof',
        'for /f "delims=" %%I in (\'python3 -c "import sys; print(sys.executable)" 2^>nul\') do if not defined PY_EXE set "PY_EXE=%%I"',
        'if defined PY_EXE goto :eof',
        'for /d %%D in ("%LOCALAPPDATA%\\Programs\\Python\\Python3*") do (',
        '  if not defined PY_EXE if exist "%%~fD\\python.exe" set "PY_EXE=%%~fD\\python.exe"',
        ')',
        'if defined PY_EXE goto :eof',
        'for /d %%D in ("%ProgramFiles%\\Python3*") do (',
        '  if not defined PY_EXE if exist "%%~fD\\python.exe" set "PY_EXE=%%~fD\\python.exe"',
        ')',
        'goto :eof',
        '',
    ]);

    $readmeTxt = implode("\r\n", [
        'PrintFlow Auto-Print Agent (Windows Auto-Start Installer)',
        '========================================================',
        '',
        '1. Right-click "PrintFlow_Agent_Installer.zip" and choose "Extract All...".',
        '2. Open the extracted folder and double-click "Install_PrintFlow_Agent.bat".',
        '   (If Windows Defender SmartScreen appears, click "More info" -> "Run anyway".)',
        '3. Done! The agent starts immediately in the background and will auto-start',
        '   every time Windows boots up.',
        '',
        'Start Menu shortcuts added:',
        '  - View PrintFlow Agent Log',
        '  - Start PrintFlow Agent',
        '  - Uninstall PrintFlow Agent',
        '',
    ]);

    return pf_build_zip_archive([
        'Install_PrintFlow_Agent.bat' => $installBat,
        'README.txt' => $readmeTxt,
        'files/print_agent.py' => $pyContent,
        'files/Run_Agent_Loop.bat' => $runLoopBat,
        'files/Start_Silent.vbs' => $startSilentVbs,
        'files/View_Live_Log.bat' => $viewLogBat,
        'files/Uninstall_PrintFlow_Agent.bat' => $uninstallBat,
    ]);
}

// Handle pre-configured print_agent.py, 1-click Windows Auto-Start Installer (.zip) & portable .bat launcher downloads
if (isset($_GET['download_agent_installer'])) {
    try {
        $agId = (int)$_GET['download_agent_installer'];
        $pyContent = pf_render_configured_agent_py($pdo, $agId, $shopId, $tokenVaultKey);
        if ($pyContent !== null) {
            $zipData = pf_build_windows_installer_zip($pyContent);
            while (ob_get_level() > 0) {
                @ob_end_clean();
            }
            header('Content-Type: application/zip');
            header('Content-Disposition: attachment; filename="PrintFlow_Agent_Installer.zip"');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: no-store');
            header('Content-Length: ' . strlen($zipData));
            echo $zipData;
            exit;
        }
    } catch (Throwable $e) {}
    http_response_code(404);
    exit('ইন্সটলার ফাইল তৈরি করা যায়নি।');
}

if (isset($_GET['download_agent_py'])) {
    try {
        $agId = (int)$_GET['download_agent_py'];
        $pyContent = pf_render_configured_agent_py($pdo, $agId, $shopId, $tokenVaultKey);
        if ($pyContent !== null) {
            header('Content-Type: text/x-python; charset=utf-8');
            header('Content-Disposition: attachment; filename="print_agent.py"');
            header('Cache-Control: no-store');
            header('Content-Length: ' . strlen($pyContent));
            echo $pyContent;
            exit;
        }
    } catch (Throwable $e) {}
    http_response_code(404);
    exit('এজেন্ট কনফিগারেশন তৈরি করা যায়নি।');
}

if (isset($_GET['download_agent_bat'])) {
    try {
        $agId = (int)$_GET['download_agent_bat'];
        $agStmt = $pdo->prepare('SELECT id, agent_name, status FROM pf_printer_agents WHERE id = ? AND shop_id = ?');
        $agStmt->execute([$agId, $shopId]);
        $agRow = $agStmt->fetch();
        if ($agRow && ($agRow['status'] ?? '') === 'active') {
            $bat = "@echo off\r\n"
                 . "title PrintFlow Auto Print Agent\r\n"
                 . "cd /d \"%~dp0\"\r\n"
                 . "if not exist \"print_agent.py\" (\r\n"
                 . "  echo ERROR: print_agent.py not found in this folder!\r\n"
                 . "  echo Please download both print_agent.py and Start_Auto_Print.bat into the SAME folder.\r\n"
                 . "  pause\r\n"
                 . "  exit /b 1\r\n"
                 . ")\r\n"
                 . ":loop\r\n"
                 . "where py >nul 2>nul && (py -3 \"%~dp0print_agent.py\") || (where python >nul 2>nul && (python \"%~dp0print_agent.py\") || (python3 \"%~dp0print_agent.py\"))\r\n"
                 . "if errorlevel 1 (\r\n"
                 . "  echo Python not found or agent stopped. Retrying in 5 seconds...\r\n"
                 . "  timeout /t 5 /nobreak >nul\r\n"
                 . ")\r\n"
                 . "goto loop\r\n";

            header('Content-Type: application/octet-stream');
            header('Content-Disposition: attachment; filename="Start_Auto_Print.bat"');
            header('Cache-Control: no-store');
            header('Content-Length: ' . strlen($bat));
            echo $bat;
            exit;
        }
    } catch (Throwable $e) {}
    http_response_code(404);
    exit('লঞ্চার ফাইল পাওয়া যায়নি।');
}

// Handle inline file view (for 1-click browser direct printing) or download
if (isset($_GET['download_doc']) || isset($_GET['view_doc'])) {
    $isInlineView = isset($_GET['view_doc']);
    try {
        $docId = (int)($isInlineView ? $_GET['view_doc'] : $_GET['download_doc']);
        $stmt = $pdo->prepare('SELECT id, original_name, storage_path, mime_type, status FROM pf_documents WHERE id = ? AND shop_id = ?');
        $stmt->execute([$docId, $shopId]);
        $doc = $stmt->fetch();

        if ($doc && ($doc['status'] ?? '') === 'active') {
            $realFile = pf_resolve_storage_file($storageRoot, (string)($doc['storage_path'] ?? ''));
            if ($realFile !== null) {
                $safeName = str_replace(['"', "\r", "\n"], '_', basename((string)$doc['original_name']));
                $disp = $isInlineView ? 'inline' : 'attachment';
                if (!$isInlineView) {
                    header('Content-Description: File Transfer');
                }
                header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
                header('Content-Disposition: ' . $disp . '; filename="' . $safeName . '"');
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

function pf_compute_orders_signature(PDO $pdo, int $shopId): array {
    $orderRows = [];
    try {
        $stmt = $pdo->prepare('
            SELECT id, order_status
            FROM pf_orders
            WHERE shop_id = ?
            ORDER BY created_at DESC, id DESC
            LIMIT 100
        ');
        $stmt->execute([$shopId]);
        $orderRows = $stmt->fetchAll();
    } catch (Throwable $e) {
        $orderRows = [];
    }

    $maxOrderId = 0;
    $parts = [];
    foreach ($orderRows as $row) {
        $oid = (int)($row['id'] ?? 0);
        if ($oid > $maxOrderId) {
            $maxOrderId = $oid;
        }
        $parts[] = $oid . ':' . (string)($row['order_status'] ?? '');
    }

    $qSummary = '0:0:0:0:0:0';
    try {
        $qStmt = $pdo->prepare('
            SELECT COUNT(*) AS cnt,
                   COALESCE(MAX(id), 0) AS max_id,
                   COALESCE(SUM(status = "waiting"), 0) AS w,
                   COALESCE(SUM(status IN ("claimed","processing")), 0) AS p,
                   COALESCE(SUM(status = "completed"), 0) AS c,
                   COALESCE(SUM(status = "failed"), 0) AS f
            FROM pf_print_queue
            WHERE shop_id = ?
        ');
        $qStmt->execute([$shopId]);
        $qRow = $qStmt->fetch();
        if ($qRow) {
            $qSummary = (int)$qRow['cnt'] . ':' . (int)$qRow['max_id'] . ':'
                . (int)$qRow['w'] . ':' . (int)$qRow['p'] . ':'
                . (int)$qRow['c'] . ':' . (int)$qRow['f'];
        }
    } catch (Throwable $e) {}

    $rawSig = count($orderRows) . '|' . $maxOrderId . '|' . $qSummary . '|' . implode(',', $parts);
    return [
        'signature' => sha1($rawSig),
        'order_count' => count($orderRows),
        'max_order_id' => $maxOrderId,
    ];
}

// Lightweight live-polling endpoint for instant order refresh on print.php
if (isset($_GET['check_orders'])) {
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    $sigData = pf_compute_orders_signature($pdo, $shopId);
    echo json_encode([
        'ok' => true,
        'signature' => $sigData['signature'],
        'order_count' => $sigData['order_count'],
        'max_order_id' => $sigData['max_order_id'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Fetch orders safely (using subqueries for latest payment to avoid duplicate rows)
$orders = [];
$completedFilesCount = 0;
try {
    $stmt = $pdo->prepare('
        SELECT o.*,
               (SELECT p.method FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_method,
               (SELECT p.provider_reference FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_trx,
               (SELECT p.status FROM pf_payments p WHERE p.order_id = o.id ORDER BY p.created_at DESC LIMIT 1) AS pay_status
        FROM pf_orders o
        WHERE o.shop_id = ?
        ORDER BY o.created_at DESC
        LIMIT 100
    ');
    $stmt->execute([$shopId]);
    $orders = $stmt->fetchAll();

    if (!empty($orders)) {
        $orderIds = array_map(static fn(array $row): int => (int)$row['id'], $orders);
        $placeholders = implode(',', array_fill(0, count($orderIds), '?'));
        $itemsStmt = $pdo->prepare("
            SELECT i.order_id, i.id AS item_id, i.copies, i.paper_size, i.color_mode, i.sides,
                   d.original_name, d.file_size, d.id AS doc_id, d.storage_path, d.status AS doc_status,
                   (SELECT q.status FROM pf_print_queue q WHERE q.order_item_id = i.id ORDER BY q.id DESC LIMIT 1) AS queue_status
            FROM pf_order_items i
            LEFT JOIN pf_documents d ON d.id = i.document_id
            WHERE i.order_id IN ($placeholders)
            ORDER BY i.id ASC
        ");
        $itemsStmt->execute($orderIds);
        $itemsByOrder = [];
        foreach ($itemsStmt->fetchAll() as $it) {
            $oid = (int)$it['order_id'];
            $itemsByOrder[$oid][] = $it;
        }
        foreach ($orders as &$ord) {
            $ord['items'] = $itemsByOrder[(int)$ord['id']] ?? [];
        }
        unset($ord);
    }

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

$liveOrdersMeta = pf_compute_orders_signature($pdo, $shopId);
$initialOrdersSig = $liveOrdersMeta['signature'];
$initialMaxOrderId = $liveOrdersMeta['max_order_id'];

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
$activeAgentsCount = 0;
$revokedAgentsCount = 0;
$autoPrintEnabledAgentsCount = 0;
$onlineAgentsCount = 0;
$waitingQueueCount = 0;
$orderDefaultBwPrinter = 'Canon iR2525';
$orderDefaultColorPrinter = 'L130';
try {
    $agentsStmt = $pdo->prepare('SELECT * FROM pf_printer_agents WHERE shop_id = ? ORDER BY created_at DESC');
    $agentsStmt->execute([$shopId]);
    $agents = $agentsStmt->fetchAll();
    foreach ($agents as $agItem) {
        if (($agItem['status'] ?? '') === 'active') {
            $activeAgentsCount++;
            if ((int)($agItem['is_enabled'] ?? 1) === 1) {
                $autoPrintEnabledAgentsCount++;
            }
            if (!empty($agItem['last_seen_at']) && strtotime((string)$agItem['last_seen_at']) >= (time() - 90)) {
                $onlineAgentsCount++;
            }
            if ($activeAgentsCount === 1) {
                $resPrinters = pf_resolve_agent_printers($agItem);
                $orderDefaultBwPrinter = $resPrinters['bw'];
                $orderDefaultColorPrinter = $resPrinters['color'];
            }
        } else {
            $revokedAgentsCount++;
        }
    }
    $wqStmt = $pdo->prepare('SELECT COUNT(*) FROM pf_print_queue WHERE shop_id = ? AND status IN ("waiting","claimed","processing")');
    $wqStmt->execute([$shopId]);
    $waitingQueueCount = (int)$wqStmt->fetchColumn();
} catch (Throwable $e) {}

$newPlainToken = $_SESSION['pf_new_plain_token'] ?? '';
unset($_SESSION['pf_new_plain_token']);

$newSmsToken = $_SESSION['pf_new_sms_token'] ?? '';
unset($_SESSION['pf_new_sms_token']);

// Fetch SMS tokens & latest incoming SMS logs safely
$smsTokens = [];
$smsLogs = [];
$totalSmsLogsCount = 0;
try {
    $stStmt = $pdo->prepare('SELECT * FROM pf_sms_tokens WHERE shop_id = ? ORDER BY created_at DESC');
    $stStmt->execute([$shopId]);
    $smsTokens = $stStmt->fetchAll();

    $slCountStmt = $pdo->prepare('SELECT COUNT(*) FROM pf_sms_logs WHERE shop_id = ?');
    $slCountStmt->execute([$shopId]);
    $totalSmsLogsCount = (int)$slCountStmt->fetchColumn();

    $slStmt = $pdo->prepare(
        'SELECT l.*, o.order_number
         FROM pf_sms_logs l
         LEFT JOIN pf_orders o ON o.id = l.matched_order_id
         WHERE l.shop_id = ?
         ORDER BY l.received_at DESC
         LIMIT 20'
    );
    $slStmt->execute([$shopId]);
    $smsLogs = $slStmt->fetchAll();
} catch (Throwable $e) {}

$flashMsg = $_SESSION['pf_flash'] ?? '';
$flashType = $_SESSION['pf_flash_type'] ?? 'info';
unset($_SESSION['pf_flash'], $_SESSION['pf_flash_type']);
?>
<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>প্রিন্ট অর্ডার ও এজেন্ট ড্যাশবোর্ড</title>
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
.badge-count{display:inline-block;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;margin-left:4px}
.order-file-list{display:flex;flex-direction:column;gap:8px;min-width:240px}
.order-file-row{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px}
.order-file-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:5px}
.btn-xs{display:inline-block;width:auto;padding:3px 8px;font-size:11px;border-radius:5px;font-weight:600}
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
.btn-copy{background:#0f766e}
.btn-copy:hover{background:#115e59}
.btn-view{background:#475569}
.btn-view:hover{background:#334155}
.token-cell{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.token-code{display:inline-block;background:#f1f5f9;border:1px solid #cbd5e1;color:#0f172a;padding:3px 7px;border-radius:5px;font-size:11px;user-select:all;word-break:break-all;max-width:260px}
.btn-settings{display:inline-flex;align-items:center;gap:6px;background:#0f5132;color:#fff;border:1px solid #a7f3d0;padding:7px 14px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer}
.btn-settings:hover{background:#0b3d26}
.btn-settings.is-open{background:#fff;color:#0f5132;border-color:#fff}
.status-dot{width:8px;height:8px;border-radius:999px;display:inline-block}
</style>
</head>
<body>
<header>
  <h2><?= h($shopName) ?> — প্রিন্ট অর্ডার ড্যাশবোর্ড</h2>
  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
    <form action="print.php" method="post" style="display:flex;align-items:center;gap:6px">
      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
      <input type="hidden" name="action" value="update_shop_name">
      <input type="text" name="shop_name" value="<?= h($shopName) ?>" placeholder="দোকানের নাম" required style="padding:4px 8px;font-size:12px;border-radius:6px;border:1px solid #a7f3d0;background:#fff;color:#111;width:170px">
      <button type="submit" style="padding:5px 10px;font-size:12px;background:#0f5132;border:1px solid #a7f3d0;border-radius:6px">নাম সেভ</button>
    </form>
    <?php
      $dotColor = '#94a3b8';
      if ($activeAgentsCount > 0) {
        if ($autoPrintEnabledAgentsCount === 0) {
          $dotColor = '#f87171';
        } elseif ($onlineAgentsCount > 0) {
          $dotColor = '#4ade80';
        } else {
          $dotColor = '#fbbf24';
        }
      }
    ?>
    <button type="button" id="toggleSettingsBtn" class="btn-settings" aria-expanded="<?= $newPlainToken ? 'true' : 'false' ?>" aria-controls="agentSettingsCard">
      <span class="status-dot" style="background:<?= $dotColor ?>"></span>
      ⚙ সেটিংস
    </button>
    <a href="index.php" style="color:#fff">গ্রাহক পেজ</a>
  </div>
</header>
<main>

<?php if ($flashMsg !== ''): ?>
  <div class="note <?= $flashType === 'error' ? 'note-error' : '' ?>" style="margin-top:0"><?= h($flashMsg) ?></div>
<?php endif; ?>

<?php if ($newPlainToken): ?>
<div class="alert-token">
  <strong>অভিনন্দন! নতুন প্রিন্টার এজেন্ট সফলভাবে তৈরি হয়েছে।</strong><br>
  নিচের টোকেনটি কপি করে আপনার পাইথন স্ক্রিপ্টের (<code>print_agent.py</code>) <code>AGENT_TOKEN</code>-এ বসিয়ে দিন। <em>(নিচের তালিকা থেকেও যেকোনো সময় কপি করতে পারবেন।)</em>
  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px">
    <code style="flex:1;min-width:220px;background:#fff;padding:10px;border-radius:6px;font-size:14px;color:#111;user-select:all;word-break:break-all"><?= h($newPlainToken) ?></code>
    <button type="button" class="btn-copy js-copy-btn" data-copy="<?= h($newPlainToken) ?>">কপি করুন</button>
  </div>
</div>
<?php endif; ?>

<?php if ($activeAgentsCount > 0 && $autoPrintEnabledAgentsCount === 0): ?>
<div class="note note-error" style="margin-top:0;margin-bottom:14px;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
  <div>
    <strong>অটো প্রিন্ট বন্ধ (OFF) আছে!</strong> চালু থাকলে অর্ডার হওয়ার সাথে সাথেই প্রিন্ট হবে।
  </div>
  <form action="print.php" method="post" style="margin:0">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
    <input type="hidden" name="action" value="quick_toggle_autoprint">
    <input type="hidden" name="target_enabled" value="1">
    <button type="submit" style="background:#146c43;padding:7px 14px;font-size:13px">১-ক্লিকে অটো প্রিন্ট চালু করুন (ON)</button>
  </form>
</div>
<?php endif; ?>

<?php if ($waitingQueueCount > 0): ?>
<div class="note" style="margin-top:0;margin-bottom:14px;font-size:12px;background:#ecfdf5;border-color:#a7f3d0;color:#065f46">
  বর্তমানে প্রিন্ট কিউ-তে <strong><?= $waitingQueueCount ?>টি ফাইল</strong> প্রিন্ট হওয়ার অপেক্ষায় আছে।
</div>
<?php endif; ?>

<!-- Printer Agents Management Card (inside Settings toggle) -->
<div class="card" id="agentSettingsCard" style="<?= $newPlainToken ? '' : 'display:none' ?>">
  <div class="card-head">
    <div>
      <h3 style="margin:0 0 4px">অটো প্রিন্টার এজেন্ট ও টোকেন ম্যানেজমেন্ট (সেটিংস)</h3>
      <p style="margin:0;color:#64748b;font-size:13px">সিপ্যানেলে না ঢুকে সরাসরি এখান থেকে নতুন টোকেন তৈরি, বাতিল বা পুরাতন টোকেন স্থায়ীভাবে মুছে ফেলুন।</p>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <?php if (!empty($agents)): ?>
      <span class="stats-pill">
        মোট: <?= count($agents) ?>টি · সক্রিয়: <?= $activeAgentsCount ?>টি · বাতিল: <?= $revokedAgentsCount ?>টি
      </span>
      <?php endif; ?>
      <?php if ($revokedAgentsCount > 0): ?>
      <form action="print.php" method="post" onsubmit="return confirm('বাতিল (Revoked) হয়ে থাকা সব <?= $revokedAgentsCount ?>টি পুরাতন এজেন্ট টোকেন ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান?')">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
        <input type="hidden" name="action" value="bulk_delete_revoked_agents">
        <button type="submit" class="btn-danger">বাতিল সব টোকেন মুছুন (<?= $revokedAgentsCount ?>টি)</button>
      </form>
      <?php endif; ?>
      <button type="button" id="closeSettingsBtn" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;padding:6px 12px;font-size:12px">বন্ধ করুন ×</button>
    </div>
  </div>

  <form action="print.php" method="post" style="display:flex;gap:10px;align-items:center;margin-top:12px;max-width:500px;flex-wrap:wrap">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
    <input type="hidden" name="action" value="create_agent">
    <input type="text" name="agent_name" placeholder="এজেন্টের নাম (যেমন: <?= h($shopName) ?>)" value="<?= h($shopName) ?>" required style="flex:1;min-width:200px">
    <button type="submit">নতুন এজেন্ট টোকেন তৈরি করুন</button>
  </form>

  <div class="note" style="margin-top:12px;margin-bottom:0;font-size:12px;line-height:1.6">
    <strong>১-ক্লিক অটো-স্টার্ট ইন্সটলার:</strong>
    টোকেনের নিচ থেকে <strong>PrintFlow_Agent_Installer.zip</strong> ডাউনলোড করে Extract (Unzip) করুন এবং <code>Install_PrintFlow_Agent.bat</code>-এ একবার ডাবল-ক্লিক করুন — কোনো কোড এডিট বা <code>pip install</code> ছাড়াই এজেন্ট ইন্সটল হয়ে যাবে এবং <strong>কম্পিউটার চালু হলেই ব্যাকগ্রাউন্ডে অটোমেটিক চালু হবে</strong>!
  </div>

  <?php if ($activeAgentsCount > 0 && $autoPrintEnabledAgentsCount > 0 && $onlineAgentsCount === 0): ?>
  <div class="note note-error" style="margin-top:10px;margin-bottom:0;font-size:13px">
    <strong>দোকানের পিসির প্রিন্ট এজেন্ট (print_agent.py) এই মুহূর্তে কানেক্টেড নয়!</strong> নিচের তালিকা থেকে <code>PrintFlow_Agent_Installer.zip</code> ইন্সটলার ডাউনলোড করে Extract দিয়ে একবার <code>Install_PrintFlow_Agent.bat</code> চালু করুন।
  </div>
  <?php endif; ?>

  <?php if (!empty($agents)): ?>
  <div style="overflow-x:auto">
  <table style="margin-top:16px">
    <thead>
      <tr>
        <th>এজেন্ট ও প্রিন্টার সেটিংস</th>
        <th>টোকেন (কপি করুন)</th>
        <th>স্ট্যাটাস</th>
        <th>সর্বশেষ কানেক্ট (Last Seen)</th>
        <th>তৈরির তারিখ</th>
        <th>অ্যাকশন</th>
      </tr>
    </thead>
    <tbody>
      <?php foreach ($agents as $ag):
        $agPlain = pf_decrypt_token($ag['token_enc'] ?? null, $tokenVaultKey);
        $agEnabled = (int)($ag['is_enabled'] ?? 1) === 1;
        $agDisplayName = trim((string)($ag['agent_name'] ?? ''));
        if ($agDisplayName === '' || strcasecmp($agDisplayName, 'Shop PC Agent') === 0 || strcasecmp($agDisplayName, 'My Print Shop') === 0) {
          $agDisplayName = $shopName;
        }
        $agComputer = trim((string)($ag['computer_name'] ?? ''));
        $prInfo = pf_resolve_agent_printers($ag);
        $detectedPrinters = $prInfo['detected'];
        $hasDetected = count($detectedPrinters) > 0;
        $knownOptions = array_merge(['auto', 'Default'], $detectedPrinters);
        $rawBw = $prInfo['raw_bw'];
        $rawColor = $prInfo['raw_color'];
      ?>
      <tr>
        <td style="min-width:290px">
          <form action="print.php" method="post" style="display:flex;flex-direction:column;gap:7px">
            <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
            <input type="hidden" name="action" value="update_agent_settings">
            <input type="hidden" name="agent_id" value="<?= (int)$ag['id'] ?>">
            <input type="text" name="agent_name" value="<?= h($agDisplayName) ?>" placeholder="<?= h($shopName) ?>" required style="font-size:12px;padding:5px 8px">
            <?php if ($agComputer !== '' || $hasDetected): ?>
              <div style="font-size:11px;color:#0f766e;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:6px;padding:4px 7px">
                <?= $agComputer !== '' ? 'পিসি: <strong>' . h($agComputer) . '</strong>' : 'পিসি যুক্ত' ?>
                <?= $hasDetected ? ' · পিসিতে পাওয়া প্রিন্টার: <strong>' . count($detectedPrinters) . 'টি</strong>' : '' ?>
              </div>
            <?php else: ?>
              <div style="font-size:11px;color:#64748b">
                অটো প্রিন্টার তালিকা পেতে পিসিতে <code>print_agent.py</code> রান করুন
              </div>
            <?php endif; ?>

            <div class="printer-field-group" style="display:flex;flex-direction:column;gap:4px">
              <label style="font-size:11px;font-weight:700;color:#334155">সাদাকালো (B&amp;W) অর্ডারের প্রিন্টার:</label>
              <select name="bw_printer_name" class="js-printer-select" style="font-size:12px;padding:5px 8px">
                <option value="auto" <?= strcasecmp($rawBw, 'auto')===0?'selected':'' ?>>অটো: <?= h($prInfo['auto_bw']) ?></option>
                <option value="Default" <?= $rawBw==='Default'?'selected':'' ?>>উইন্ডোজ ডিফল্ট প্রিন্টার (Default)</option>
                <?php if ($hasDetected): ?>
                  <optgroup label="কম্পিউটারে ইন্সটল থাকা প্রিন্টার">
                    <?php foreach ($detectedPrinters as $dp): ?>
                      <option value="<?= h($dp) ?>" <?= $rawBw===$dp?'selected':'' ?>><?= h($dp) ?></option>
                    <?php endforeach; ?>
                  </optgroup>
                <?php endif; ?>
                <?php if (!in_array($rawBw, $knownOptions, true)): ?>
                  <option value="<?= h($rawBw) ?>" selected><?= h($rawBw) ?> (কাস্টম)</option>
                <?php endif; ?>
                <option value="__custom__">+ অন্য প্রিন্টারের নাম লিখুন...</option>
              </select>
              <input type="text" name="custom_bw_printer_name" class="js-custom-printer-input" placeholder="সাদাকালো প্রিন্টারের হুবহু নাম (যেমন: Canon iR2525)" style="display:none;font-size:12px;padding:5px 8px">
            </div>

            <div class="printer-field-group" style="display:flex;flex-direction:column;gap:4px">
              <label style="font-size:11px;font-weight:700;color:#0369a1">রঙিন (Color) অর্ডারের প্রিন্টার:</label>
              <select name="color_printer_name" class="js-printer-select" style="font-size:12px;padding:5px 8px">
                <option value="auto" <?= strcasecmp($rawColor, 'auto')===0?'selected':'' ?>>অটো: <?= h($prInfo['auto_color']) ?></option>
                <option value="Default" <?= $rawColor==='Default'?'selected':'' ?>>উইন্ডোজ ডিফল্ট প্রিন্টার (Default)</option>
                <?php if ($hasDetected): ?>
                  <optgroup label="কম্পিউটারে ইন্সটল থাকা প্রিন্টার">
                    <?php foreach ($detectedPrinters as $dp): ?>
                      <option value="<?= h($dp) ?>" <?= $rawColor===$dp?'selected':'' ?>><?= h($dp) ?></option>
                    <?php endforeach; ?>
                  </optgroup>
                <?php endif; ?>
                <?php if (!in_array($rawColor, $knownOptions, true)): ?>
                  <option value="<?= h($rawColor) ?>" selected><?= h($rawColor) ?> (কাস্টম)</option>
                <?php endif; ?>
                <option value="__custom__">+ অন্য প্রিন্টারের নাম লিখুন...</option>
              </select>
              <input type="text" name="custom_color_printer_name" class="js-custom-printer-input" placeholder="রঙিন প্রিন্টারের হুবহু নাম (যেমন: EPSON L130 Series)" style="display:none;font-size:12px;padding:5px 8px">
            </div>

            <div style="display:flex;align-items:center;gap:6px;font-size:12px">
              <label style="display:flex;align-items:center;gap:5px;cursor:pointer">
                <input type="checkbox" name="is_enabled" value="1" <?= $agEnabled ? 'checked' : '' ?>>
                <span style="font-weight:700;color:<?= $agEnabled ? '#059669' : '#dc2626' ?>"><?= $agEnabled ? 'অটো প্রিন্ট অন (সক্রিয়)' : 'অটো প্রিন্ট অফ (বন্ধ)' ?></span>
              </label>
            </div>
            <button type="submit" class="btn-xs" style="background:#0369a1;padding:4px 8px;margin-top:2px">সেটিংস ও প্রিন্টার সেভ</button>
          </form>
        </td>
        <td>
          <?php if ($agPlain !== null): ?>
            <div class="token-cell">
              <code class="token-code js-token-display" data-masked="<?= h(pf_mask_token($agPlain)) ?>" data-full="<?= h($agPlain) ?>" data-shown="0"><?= h(pf_mask_token($agPlain)) ?></code>
              <button type="button" class="btn-view btn-xs js-toggle-token">দেখুন</button>
              <button type="button" class="btn-copy btn-xs js-copy-btn" data-copy="<?= h($agPlain) ?>">কপি করুন</button>
            </div>
            <?php if (($ag['status'] ?? '') === 'active'): ?>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px">
                <a href="print.php?download_agent_installer=<?= (int)$ag['id'] ?>" download="PrintFlow_Agent_Installer.zip" class="btn-xs" style="background:#0369a1;color:#fff;text-decoration:none">⬇ উইন্ডোজ ইন্সটলার (.zip অটো-স্টার্ট)</a>
                <a href="print.php?download_agent_py=<?= (int)$ag['id'] ?>" download="print_agent.py" class="btn-xs" style="background:#146c43;color:#fff;text-decoration:none">⬇ print_agent.py</a>
                <a href="print.php?download_agent_bat=<?= (int)$ag['id'] ?>" download="Start_Auto_Print.bat" class="btn-xs" style="background:#0f766e;color:#fff;text-decoration:none">▶ Start_Auto_Print.bat</a>
              </div>
            <?php endif; ?>
          <?php else: ?>
            <span style="font-size:11px;color:#94a3b8">পুরাতন টোকেন — কপি করতে নতুন ১টি তৈরি করুন</span>
          <?php endif; ?>
        </td>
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
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <?php if ($ag['status'] === 'active'): ?>
            <form action="print.php" method="post" onsubmit="return confirm('আপনি কি এই এজেন্টটি বাতিল (Revoke) করতে চান?')">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
              <input type="hidden" name="action" value="revoke_agent">
              <input type="hidden" name="agent_id" value="<?= (int)$ag['id'] ?>">
              <button type="submit" class="btn-warn" style="padding:4px 8px;font-size:11px">বাতিল করুন</button>
            </form>
            <?php endif; ?>
            <form action="print.php" method="post" onsubmit="return confirm('এই এজেন্ট টোকেনটি ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান?')">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
              <input type="hidden" name="action" value="delete_agent">
              <input type="hidden" name="agent_id" value="<?= (int)$ag['id'] ?>">
              <button type="submit" class="btn-danger" style="padding:4px 8px;font-size:11px">ডিলিট</button>
            </form>
          </div>
        </td>
      </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
  </div>
  <?php endif; ?>
</div>

<!-- Orders Management Card -->
<div class="card" id="ordersCard" data-orders-sig="<?= h($initialOrdersSig) ?>" data-max-order-id="<?= (int)$initialMaxOrderId ?>">
  <div id="newOrderBanner" class="note" style="display:none;margin-top:0;margin-bottom:12px;background:#dcfce7;border-color:#86efac;color:#166534;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
    <strong id="newOrderBannerText">নতুন অর্ডার বা স্ট্যাটাস আপডেট এসেছে!</strong>
    <a href="print.php" style="display:inline-block;background:#146c43;color:#fff;padding:6px 12px;border-radius:6px;text-decoration:none;font-size:12px;font-weight:700">এখনই রিফ্রেশ করুন</a>
  </div>
  <div class="card-head">
    <div>
      <h3 style="margin:0 0 4px">সকল প্রিন্ট অর্ডার তালিকা</h3>
      <p style="margin:0;color:#64748b;font-size:13px">কাজ শেষে গ্রাহকের পাঠানো ফাইল বা সম্পূর্ণ অর্ডার এখান থেকে মুছে দিলে cPanel স্টোরেজ ও ডাটাবেজ থেকেও মুছে যাবে। (নতুন অর্ডার এলে পেজটি অটো রিফ্রেশ হবে।)</p>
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

  <div style="overflow-x:auto">
    <table>
      <thead>
        <tr>
          <th>অর্ডার নং</th>
          <th>তারিখ</th>
          <th>গ্রাহক</th>
          <th>ফাইল ও বিবরণ</th>
          <th>স্ট্যাটাস</th>
          <th>অ্যাকশন</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($orders)): ?>
          <tr><td colspan="6" style="text-align:center;color:#64748b;padding:30px">এখনো কোনো অর্ডার জমা হয়নি।</td></tr>
        <?php else: ?>
          <?php foreach ($orders as $o):
            $orderItems = $o['items'] ?? [];
            $totalItems = count($orderItems);
            $activeItemsCount = 0;
            foreach ($orderItems as $chkItem) {
              if (!empty($chkItem['doc_id']) && ($chkItem['doc_status'] ?? '') === 'active') {
                $activeItemsCount++;
              }
            }
            $ordPrintMode = strtolower(trim((string)($o['print_mode'] ?? 'as_is')));
            $ordCustomerNote = trim((string)($o['customer_note'] ?? ''));
          ?>
            <tr>
              <td>
                <strong><?= h((string)$o['order_number']) ?></strong>
                <?php if ($ordPrintMode === 'needs_edit'): ?>
                  <div><span class="badge-count" style="margin-left:0;margin-top:4px;background:#fef3c7;color:#92400e;border-color:#fcd34d">✂️ এডিট করতে হবে (অটো প্রিন্ট নয়)</span></div>
                <?php else: ?>
                  <div><span class="badge-count" style="margin-left:0;margin-top:4px;background:#dcfce7;color:#166534;border-color:#bbf7d0">🖨️ যা আছে তাই প্রিন্ট</span></div>
                <?php endif; ?>
                <?php if ($totalItems > 1): ?>
                  <div><span class="badge-count" style="margin-left:0;margin-top:4px"><?= $totalItems ?>টি ফাইল</span></div>
                <?php endif; ?>
              </td>
              <td style="font-size:12px;color:#64748b;white-space:nowrap"><?= h((string)$o['created_at']) ?></td>
              <td>
                <div><strong><?= h((string)($o['customer_name'] ?? 'অজানা')) ?></strong></div>
                <div style="font-size:12px;color:#64748b"><?= h((string)($o['customer_phone'] ?? '')) ?></div>
                <?php if ($ordCustomerNote !== ''): ?>
                  <div style="margin-top:5px;font-size:11px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:4px 7px;border-radius:6px;max-width:210px">
                    <strong>নোট:</strong> <?= h($ordCustomerNote) ?>
                  </div>
                <?php endif; ?>
              </td>
              <td>
                <?php if (empty($orderItems)): ?>
                  <span style="color:#94a3b8">ফাইল নেই</span>
                <?php else: ?>
                  <div class="order-file-list">
                    <?php foreach ($orderItems as $fIdx => $it):
                      $hasDoc = !empty($it['doc_id']);
                      $isDocActive = $hasDoc && (($it['doc_status'] ?? '') === 'active');
                      $isDocDeleted = $hasDoc && (($it['doc_status'] ?? '') === 'deleted');
                    ?>
                      <div class="order-file-row">
                        <?php if ($isDocActive): ?>
                          <div>
                            <?php if ($totalItems > 1): ?><span style="color:#64748b;font-size:12px"><?= ($fIdx + 1) ?>.</span> <?php endif; ?>
                            <a href="print.php?download_doc=<?= (int)$it['doc_id'] ?>"><?= h((string)$it['original_name']) ?></a>
                          </div>
                          <div style="font-size:11px;color:#64748b;margin-top:2px">
                            <?= (int)$it['copies'] ?> কপি · <?= h((string)$it['paper_size']) ?> · <?= h($it['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?> · <?= h(pf_format_bytes((int)($it['file_size'] ?? 0))) ?>
                            <span class="badge-count" style="margin-left:4px;background:<?= $it['color_mode'] === 'color' ? '#fef3c7' : '#f1f5f9' ?>;color:<?= $it['color_mode'] === 'color' ? '#92400e' : '#334155' ?>;border-color:<?= $it['color_mode'] === 'color' ? '#fde68a' : '#cbd5e1' ?>">
                              প্রিন্টার: <?= h($it['color_mode'] === 'color' ? $orderDefaultColorPrinter : $orderDefaultBwPrinter) ?>
                            </span>
                            <?php
                              $qSt = strtolower(trim((string)($it['queue_status'] ?? '')));
                              if ($qSt !== ''):
                                $qBadge = [
                                  'waiting' => ['কিউ: অপেক্ষমাণ', '#dbeafe', '#1e40af', '#bfdbfe'],
                                  'claimed' => ['পিসিতে প্রিন্ট হচ্ছে', '#fae8ff', '#86198f', '#f5d0fe'],
                                  'processing' => ['পিসিতে প্রিন্ট হচ্ছে', '#fae8ff', '#86198f', '#f5d0fe'],
                                  'completed' => ['প্রিন্ট সম্পন্ন', '#d1fae5', '#065f46', '#a7f3d0'],
                                  'failed' => ['প্রিন্ট ব্যর্থ', '#fee2e2', '#991b1b', '#fecaca'],
                                  'cancelled' => ['কিউ বাতিল', '#f1f5f9', '#475569', '#cbd5e1'],
                                ][$qSt] ?? [$qSt, '#f1f5f9', '#334155', '#cbd5e1'];
                            ?>
                            <span class="badge-count" style="margin-left:4px;background:<?= $qBadge[1] ?>;color:<?= $qBadge[2] ?>;border-color:<?= $qBadge[3] ?>">
                              <?= h($qBadge[0]) ?>
                            </span>
                            <?php endif; ?>
                          </div>
                          <div class="order-file-actions">
                            <?php
                              $fileExt = strtolower(pathinfo((string)($it['original_name'] ?? ''), PATHINFO_EXTENSION));
                              $canDirectBrowserPrint = in_array($fileExt, ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'], true);
                            ?>
                            <?php if ($canDirectBrowserPrint): ?>
                              <button type="button" class="btn-print btn-xs js-direct-print" data-url="print.php?view_doc=<?= (int)$it['doc_id'] ?>">ডাইরেক্ট প্রিন্ট</button>
                            <?php endif; ?>
                            <a href="print.php?download_doc=<?= (int)$it['doc_id'] ?>" class="btn-xs" style="background:#e0f2fe;color:#0369a1">ডাউনলোড</a>
                            <form action="print.php" method="post" style="display:inline" onsubmit="return confirm('শুধু এই ফাইলটি cPanel স্টোরেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান? অর্ডারের হিসাব সংরক্ষিত থাকবে।')">
                              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                              <input type="hidden" name="action" value="delete_file">
                              <input type="hidden" name="doc_id" value="<?= (int)$it['doc_id'] ?>">
                              <button type="submit" class="btn-warn btn-xs">ফাইল মুছুন</button>
                            </form>
                          </div>
                        <?php elseif ($isDocDeleted): ?>
                          <div style="color:#64748b;font-size:12px;text-decoration:line-through">
                            <?php if ($totalItems > 1): ?><?= ($fIdx + 1) ?>. <?php endif; ?><?= h((string)$it['original_name']) ?>
                          </div>
                          <div style="margin-top:3px"><span class="badge-deleted">ফাইল cPanel থেকে মুছে ফেলা হয়েছে</span></div>
                          <div style="font-size:11px;color:#64748b;margin-top:2px">
                            <?= (int)$it['copies'] ?> কপি · <?= h((string)$it['paper_size']) ?> · <?= h($it['color_mode'] === 'color' ? 'কালার' : 'সাদা-কালো') ?>
                          </div>
                        <?php else: ?>
                          <span style="color:#94a3b8">ফাইল নেই</span>
                        <?php endif; ?>
                      </div>
                    <?php endforeach; ?>
                  </div>
                <?php endif; ?>
              </td>
              <td>
                <form action="print.php" method="post" style="display:inline-flex;flex-direction:column;gap:6px">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                  <input type="hidden" name="action" value="update_status">
                  <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                  <select name="order_status" style="font-size:12px">
                    <option value="confirmed" <?= ($o['order_status']==='confirmed' || $o['order_status']==='pending_payment')?'selected':'' ?>>নিশ্চিত</option>
                    <option value="queued" <?= $o['order_status']==='queued'?'selected':'' ?>>সারিতে আছে (Queued)</option>
                    <option value="printing" <?= $o['order_status']==='printing'?'selected':'' ?>>প্রিন্ট হচ্ছে</option>
                    <option value="completed" <?= $o['order_status']==='completed'?'selected':'' ?>>সম্পন্ন</option>
                    <option value="cancelled" <?= $o['order_status']==='cancelled'?'selected':'' ?>>বাতিল</option>
                  </select>
                  <button type="submit" class="btn-sm">আপডেট</button>
                </form>
              </td>
              <td>
                <div class="action-stack">
                  <?php if ($activeItemsCount > 0): ?>
                    <form action="print.php" method="post">
                      <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                      <input type="hidden" name="action" value="enqueue_print">
                      <input type="hidden" name="order_id" value="<?= (int)$o['id'] ?>">
                      <button type="submit" class="btn-print btn-sm">
                        <?= $activeItemsCount > 1 ? "সব প্রিন্ট কিউ-তে পাঠান ({$activeItemsCount}টি)" : 'প্রিন্ট কিউ-তে পাঠান' ?>
                      </button>
                    </form>
                  <?php endif; ?>
                  <form action="print.php" method="post" onsubmit="return confirm('সতর্কতা: অর্ডার <?= h((string)$o['order_number']) ?> এবং এর সাথে থাকা সব ফাইল ও ডাটা cPanel থেকে স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?')">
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
<script>
(function () {
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  document.addEventListener('click', function (e) {
    var copyBtn = e.target.closest('.js-copy-btn');
    if (copyBtn) {
      var val = copyBtn.getAttribute('data-copy') || '';
      if (!val) return;
      var orig = copyBtn.textContent;
      var done = function () {
        copyBtn.textContent = 'কপি হয়েছে!';
        setTimeout(function () { copyBtn.textContent = orig; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(done).catch(function () {
          fallbackCopy(val);
          done();
        });
      } else {
        fallbackCopy(val);
        done();
      }
      return;
    }

    var toggleBtn = e.target.closest('.js-toggle-token');
    if (toggleBtn) {
      var cell = toggleBtn.closest('.token-cell');
      var codeEl = cell ? cell.querySelector('.js-token-display') : null;
      if (!codeEl) return;
      var shown = codeEl.getAttribute('data-shown') === '1';
      if (shown) {
        codeEl.textContent = codeEl.getAttribute('data-masked') || '';
        codeEl.setAttribute('data-shown', '0');
        toggleBtn.textContent = 'দেখুন';
      } else {
        codeEl.textContent = codeEl.getAttribute('data-full') || '';
        codeEl.setAttribute('data-shown', '1');
        toggleBtn.textContent = 'লুকান';
      }
    }
  });

  document.addEventListener('change', function (e) {
    var sel = e.target.closest('.js-printer-select');
    if (!sel) return;
    var group = sel.closest('.printer-field-group') || sel.closest('form');
    var customInput = group ? group.querySelector('.js-custom-printer-input') : null;
    if (!customInput) return;
    if (sel.value === '__custom__') {
      customInput.style.display = 'block';
      customInput.required = true;
      customInput.focus();
    } else {
      customInput.style.display = 'none';
      customInput.required = false;
      customInput.value = '';
    }
  });

  var isDirectPrinting = false;

  document.addEventListener('click', function (e) {
    var dpBtn = e.target.closest('.js-direct-print');
    if (dpBtn) {
      var url = dpBtn.getAttribute('data-url') || '';
      var frame = document.getElementById('directPrintFrame');
      if (!url || !frame) return;
      var origText = dpBtn.textContent;
      isDirectPrinting = true;
      dpBtn.disabled = true;
      dpBtn.textContent = 'লোড হচ্ছে...';
      frame.onload = function () {
        isDirectPrinting = false;
        dpBtn.disabled = false;
        dpBtn.textContent = origText;
        try {
          if (frame.contentWindow) {
            frame.contentWindow.focus();
            frame.contentWindow.print();
          }
        } catch (err) {}
      };
      frame.src = url + '&_t=' + Date.now();
    }
  });

  var settingsCard = document.getElementById('agentSettingsCard');
  var toggleSettingsBtn = document.getElementById('toggleSettingsBtn');
  var closeSettingsBtn = document.getElementById('closeSettingsBtn');
  var hasNewToken = <?= $newPlainToken ? 'true' : 'false' ?>;

  function setSettingsOpen(open) {
    if (!settingsCard || !toggleSettingsBtn) return;
    settingsCard.style.display = open ? 'block' : 'none';
    toggleSettingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggleSettingsBtn.classList.toggle('is-open', open);
    try {
      sessionStorage.setItem('pf_settings_open', open ? '1' : '0');
    } catch (e) {}
  }

  if (toggleSettingsBtn && settingsCard) {
    var savedOpen = false;
    try {
      savedOpen = sessionStorage.getItem('pf_settings_open') === '1';
    } catch (e) {}
    if (hasNewToken || savedOpen) {
      setSettingsOpen(true);
    }

    toggleSettingsBtn.addEventListener('click', function () {
      var isCurrentlyOpen = settingsCard.style.display !== 'none';
      setSettingsOpen(!isCurrentlyOpen);
    });
  }

  if (closeSettingsBtn) {
    closeSettingsBtn.addEventListener('click', function () {
      setSettingsOpen(false);
    });
  }

  // Live auto-refresh when customer uploads a new order on index.php (or status/queue updates)
  var ordersCard = document.getElementById('ordersCard');
  var newOrderBanner = document.getElementById('newOrderBanner');
  var newOrderBannerText = document.getElementById('newOrderBannerText');
  if (ordersCard && window.fetch) {
    var initialOrdersSig = ordersCard.getAttribute('data-orders-sig') || '';
    var initialMaxOrderId = parseInt(ordersCard.getAttribute('data-max-order-id') || '0', 10) || 0;
    var pollInFlight = false;
    var pendingOrderRefresh = false;

    function isUserBusy() {
      if (isDirectPrinting) return true;
      var active = document.activeElement;
      if (active) {
        var tag = (active.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          return true;
        }
      }
      return false;
    }

    function performSafeReload(isNewOrder) {
      if (!isUserBusy()) {
        window.location.replace('print.php');
        return;
      }
      pendingOrderRefresh = true;
      if (newOrderBanner) {
        newOrderBanner.style.display = 'flex';
      }
      if (newOrderBannerText) {
        newOrderBannerText.textContent = isNewOrder
          ? 'নতুন প্রিন্ট অর্ডার এসেছে! কাজ শেষ হলে রিফ্রেশ করুন।'
          : 'অর্ডার বা প্রিন্ট স্ট্যাটাস আপডেট হয়েছে!';
      }
    }

    function pollOrders() {
      if (pollInFlight || document.hidden) return;
      pollInFlight = true;
      fetch('print.php?check_orders=1&_t=' + Date.now(), {
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          if (!data || !data.ok || typeof data.signature !== 'string') return;
          if (data.signature !== initialOrdersSig) {
            var isNew = (parseInt(data.max_order_id || '0', 10) || 0) > initialMaxOrderId;
            performSafeReload(isNew);
          }
        })
        .catch(function () {})
        .finally(function () {
          pollInFlight = false;
        });
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        if (pendingOrderRefresh && !isUserBusy()) {
          window.location.replace('print.php');
        } else {
          pollOrders();
        }
      }
    });

    setInterval(pollOrders, 2000);
  }
})();
</script>
<iframe id="directPrintFrame" style="position:fixed;width:0;height:0;border:0;visibility:hidden" aria-hidden="true"></iframe>
</body>
</html>
