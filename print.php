<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';

$shopId = (int)($config['app']['shop_id'] ?? 1);
$storageRoot = rtrim((string)($config['app']['storage_path'] ?? ''), DIRECTORY_SEPARATOR);

$shopName = trim((string)($config['app']['shop_name'] ?? ''));
try {
    $shopStmt = $pdo->prepare('SELECT name FROM pf_shops WHERE id = ?');
    $shopStmt->execute([$shopId]);
    $dbShopName = trim((string)($shopStmt->fetchColumn() ?: ''));
    if ($dbShopName !== '') {
        $shopName = $dbShopName;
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
    } catch (Throwable $e) {}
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

                // Keep pf_payments.status in sync so both print.php and pay.php reflect the updated payment status
                try {
                    if ($paymentStatus === 'paid') {
                        $pStmt = $pdo->prepare(
                            'UPDATE pf_payments
                             SET status = "verified", verified_at = COALESCE(verified_at, NOW())
                             WHERE order_id = ? AND shop_id = ? AND status IN ("pending", "initiated", "failed")'
                        );
                        $pStmt->execute([$orderId, $shopId]);
                    } elseif ($paymentStatus === 'pending' || $paymentStatus === 'unpaid') {
                        $pStmt = $pdo->prepare(
                            'UPDATE pf_payments
                             SET status = "pending", verified_at = NULL
                             WHERE order_id = ? AND shop_id = ? AND status = "verified"'
                        );
                        $pStmt->execute([$orderId, $shopId]);
                    } elseif ($paymentStatus === 'refunded' || $paymentStatus === 'failed') {
                        $pStmt = $pdo->prepare(
                            'UPDATE pf_payments
                             SET status = ?
                             WHERE order_id = ? AND shop_id = ?'
                        );
                        $pStmt->execute([$paymentStatus, $orderId, $shopId]);
                    }
                } catch (Throwable $e) {
                    // Ignore ENUM differences on legacy pf_payments schemas
                }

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
            $printerName = trim((string)($_POST['printer_name'] ?? 'Default'));
            if ($printerName === '__custom__') {
                $customPrinter = trim((string)($_POST['custom_printer_name'] ?? ''));
                $printerName = $customPrinter !== '' ? $customPrinter : 'Default';
            }
            if ($printerName === '') $printerName = 'Default';
            $printerName = mb_substr($printerName, 0, 150);
            $isEnabled = isset($_POST['is_enabled']) ? 1 : 0;

            if ($agentId > 0) {
                $stmt = $pdo->prepare('UPDATE pf_printer_agents SET agent_name = ?, printer_name = ?, is_enabled = ? WHERE id = ? AND shop_id = ?');
                $stmt->execute([$agentName, $printerName, $isEnabled, $agentId, $shopId]);
                $_SESSION['pf_flash'] = "প্রিন্টার এজেন্টের সেটিংস ও প্রিন্টার ({$printerName}) সফলভাবে আপডেট করা হয়েছে।";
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
                   d.original_name, d.file_size, d.id AS doc_id, d.storage_path, d.status AS doc_status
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
try {
    $agentsStmt = $pdo->prepare('SELECT * FROM pf_printer_agents WHERE shop_id = ? ORDER BY created_at DESC');
    $agentsStmt->execute([$shopId]);
    $agents = $agentsStmt->fetchAll();
    foreach ($agents as $agItem) {
        if (($agItem['status'] ?? '') === 'active') {
            $activeAgentsCount++;
        } else {
            $revokedAgentsCount++;
        }
    }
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
</style>
</head>
<body>
<header>
  <h2><?= h($shopName) ?> — প্রিন্ট অর্ডার ও অটো প্রিন্ট এজেন্ট</h2>
  <div><a href="index.php" style="color:#fff">গ্রাহক পেজ</a></div>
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

<!-- Printer Agents Management Card -->
<div class="card">
  <div class="card-head">
    <div>
      <h3 style="margin:0 0 4px">অটো প্রিন্টার এজেন্ট ও টোকেন ম্যানেজমেন্ট</h3>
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
    </div>
  </div>

  <form action="print.php" method="post" style="display:flex;gap:10px;align-items:center;margin-top:12px;max-width:500px;flex-wrap:wrap">
    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
    <input type="hidden" name="action" value="create_agent">
    <input type="text" name="agent_name" placeholder="এজেন্টের নাম (যেমন: <?= h($shopName) ?>)" value="<?= h($shopName) ?>" required style="flex:1;min-width:200px">
    <button type="submit">নতুন এজেন্ট টোকেন তৈরি করুন</button>
  </form>

  <div class="note" style="margin-top:12px;margin-bottom:0;font-size:12px;line-height:1.6">
    <strong>কম্পিউটারে ইন্সটল করা প্রিন্টার যেভাবে সিলেক্ট করবেন:</strong>
    ১) দোকানের পিসিতে আপডেট করা <code>print_agent.py</code> চালু করলেই পিসিতে ইন্সটল থাকা <strong>সব প্রিন্টারের নাম অটোমেটিক নিচের প্রিন্টার তালিকায় চলে আসবে</strong>।
    ২) অথবা ড্রপডাউন থেকে <strong>"অন্য প্রিন্টারের নাম লিখুন..."</strong> বেছে নিয়ে Windows-এর <em>Settings → Printers &amp; scanners</em>-এ থাকা প্রিন্টারের হুবহু নাম লিখে <strong>সেটিংস ও প্রিন্টার সেভ</strong> চাপুন।
  </div>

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
        $agPrinter = trim((string)($ag['printer_name'] ?? 'Default'));
        if ($agPrinter === '') $agPrinter = 'Default';
        $agDisplayName = trim((string)($ag['agent_name'] ?? ''));
        if ($agDisplayName === '' || strcasecmp($agDisplayName, 'Shop PC Agent') === 0) {
          $agDisplayName = $shopName;
        }
        $agComputer = trim((string)($ag['computer_name'] ?? ''));
        $detectedPrinters = json_decode((string)($ag['available_printers'] ?? '[]'), true);
        if (!is_array($detectedPrinters)) $detectedPrinters = [];
        $detectedPrinters = array_values(array_unique(array_filter(array_map('trim', $detectedPrinters), static fn($v) => $v !== '')));
        $hasDetected = count($detectedPrinters) > 0;
        $knownOptions = array_merge(['Default'], $detectedPrinters);
      ?>
      <tr>
        <td style="min-width:265px">
          <form action="print.php" method="post" style="display:flex;flex-direction:column;gap:6px">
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
                অটো প্রিন্টার তালিকা পেতে পিসিতে <code>print_agent.py</code> রান করুন (অথবা নিচে নিজে নাম লিখুন)
              </div>
            <?php endif; ?>
            <select name="printer_name" class="js-printer-select" style="font-size:12px;padding:5px 8px" title="আপনার কম্পিউটারে ইন্সটল করা প্রিন্টার সিলেক্ট করুন">
              <option value="Default" <?= $agPrinter==='Default'?'selected':'' ?>>উইন্ডোজ ডিফল্ট প্রিন্টার (Default)</option>
              <?php if ($hasDetected): ?>
                <optgroup label="কম্পিউটারে ইন্সটল থাকা প্রিন্টার">
                  <?php foreach ($detectedPrinters as $dp): ?>
                    <option value="<?= h($dp) ?>" <?= $agPrinter===$dp?'selected':'' ?>><?= h($dp) ?></option>
                  <?php endforeach; ?>
                </optgroup>
              <?php endif; ?>
              <?php if (!in_array($agPrinter, $knownOptions, true)): ?>
                <option value="<?= h($agPrinter) ?>" selected><?= h($agPrinter) ?> (কাস্টম)</option>
              <?php endif; ?>
              <option value="__custom__">+ অন্য প্রিন্টারের নাম লিখুন...</option>
            </select>
            <input type="text" name="custom_printer_name" class="js-custom-printer-input" placeholder="Windows প্রিন্টারের হুবহু নাম (যেমন: Canon LBP2900)" style="display:none;font-size:12px;padding:5px 8px">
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

<!-- Auto SMS Payment Verification Card -->
<div class="card">
  <div class="card-head">
    <div>
      <h3 style="margin:0 0 4px">অটো SMS পেমেন্ট ভেরিফিকেশন (বিকাশ / নগদ / রকেট)</h3>
      <p style="margin:0;color:#64748b;font-size:13px">মোবাইলে আসা টাকা রিসিভের SMS স্বয়ংক্রিয়ভাবে অথবা <strong>document-computer.html</strong> থেকে পেস্ট করে পেমেন্ট যাচাই করুন—TrxID মিললে অর্ডার নিজে থেকেই <strong>Paid</strong> ও <strong>Confirmed</strong> হয়ে যাবে।</p>
    </div>
    <span class="stats-pill">Webhook: <code>sms_verify.php</code></span>
  </div>

  <?php if ($newSmsToken !== ''): ?>
  <div class="alert-token" style="margin-top:12px">
    <strong>নতুন SMS ভেরিফিকেশন টোকেন তৈরি হয়েছে!</strong><br>
    এই টোকেনটি আপনার Android SMS Forwarder অ্যাপে বা <strong>document-computer.html</strong>-এর <strong>SMS যাচাই</strong> প্যানেলে বসান। <em>(নিচের তালিকা থেকেও যেকোনো সময় কপি করতে পারবেন।)</em>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px">
      <code style="flex:1;min-width:220px;background:#fff;padding:10px;border-radius:6px;font-size:14px;color:#111;user-select:all;word-break:break-all"><?= h($newSmsToken) ?></code>
      <button type="button" class="btn-copy js-copy-btn" data-copy="<?= h($newSmsToken) ?>">কপি করুন</button>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;margin-top:8px">
      <span>Webhook URL: <code style="user-select:all">https://localmarket247.top/print/sms_verify.php</code></span>
      <button type="button" class="btn-copy btn-xs js-copy-btn" data-copy="https://localmarket247.top/print/sms_verify.php">URL কপি</button>
    </div>
  </div>
  <?php endif; ?>

  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-top:14px">
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px">
      <h4 style="margin:0 0 8px;font-size:14px">১. দ্রুত SMS পেস্ট করে যাচাই করুন</h4>
      <form action="print.php" method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
        <input type="hidden" name="action" value="manual_sms_verify">
        <input type="text" name="sms_sender" placeholder="প্রেরক (ঐচ্ছিক, যেমন: bKash / NAGAD / 16216)" style="width:100%;margin-bottom:8px">
        <textarea name="sms_message" rows="3" placeholder="বিকাশ/নগদ/রকেটের আসা SMS এখানে পেস্ট করুন..." required style="width:100%;padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px"></textarea>
        <button type="submit" style="margin-top:8px">SMS যাচাই ও স্ট্যাটাস আপডেট করুন</button>
      </form>
    </div>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px">
      <h4 style="margin:0 0 8px;font-size:14px">২. SMS ফরওয়ার্ডার / মোবাইল অ্যাপ টোকেন</h4>
      <form action="print.php" method="post" style="display:flex;gap:8px;flex-wrap:wrap">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
        <input type="hidden" name="action" value="create_sms_token">
        <input type="text" name="token_name" value="Android SMS Forwarder" required style="flex:1;min-width:160px">
        <button type="submit">নতুন টোকেন তৈরি</button>
      </form>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;font-size:12px;color:#64748b">
        <span>Webhook URL: <code style="user-select:all">https://localmarket247.top/print/sms_verify.php</code></span>
        <button type="button" class="btn-copy btn-xs js-copy-btn" data-copy="https://localmarket247.top/print/sms_verify.php">URL কপি</button>
      </div>
      <?php if (!empty($smsTokens)): ?>
      <div style="overflow-x:auto">
      <table style="margin-top:10px;font-size:12px">
        <thead><tr><th>নাম</th><th>টোকেন (কপি করুন)</th><th>স্ট্যাটাস</th><th>শেষ ব্যবহার</th><th>অ্যাকশন</th></tr></thead>
        <tbody>
          <?php foreach ($smsTokens as $tk):
            $tkPlain = pf_decrypt_token($tk['token_enc'] ?? null, $tokenVaultKey);
          ?>
          <tr>
            <td><strong><?= h((string)$tk['token_name']) ?></strong></td>
            <td>
              <?php if ($tkPlain !== null): ?>
                <div class="token-cell">
                  <code class="token-code js-token-display" data-masked="<?= h(pf_mask_token($tkPlain)) ?>" data-full="<?= h($tkPlain) ?>" data-shown="0"><?= h(pf_mask_token($tkPlain)) ?></code>
                  <button type="button" class="btn-view btn-xs js-toggle-token">দেখুন</button>
                  <button type="button" class="btn-copy btn-xs js-copy-btn" data-copy="<?= h($tkPlain) ?>">কপি করুন</button>
                </div>
              <?php else: ?>
                <span style="font-size:11px;color:#94a3b8">পুরাতন টোকেন — নতুন ১টি তৈরি করুন</span>
              <?php endif; ?>
            </td>
            <td>
              <?php if (($tk['status'] ?? '') === 'active'): ?>
                <span style="color:#059669;font-weight:700">সক্রিয়</span>
              <?php else: ?>
                <span style="color:#dc2626;font-weight:700">বাতিল</span>
              <?php endif; ?>
            </td>
            <td style="color:#64748b"><?= h((string)($tk['last_used_at'] ?? 'কখনো নয়')) ?></td>
            <td>
              <div style="display:flex;gap:4px;flex-wrap:wrap">
                <?php if (($tk['status'] ?? '') === 'active'): ?>
                <form action="print.php" method="post">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                  <input type="hidden" name="action" value="revoke_sms_token">
                  <input type="hidden" name="token_id" value="<?= (int)$tk['id'] ?>">
                  <button type="submit" class="btn-warn" style="padding:3px 7px;font-size:11px">বাতিল</button>
                </form>
                <?php endif; ?>
                <form action="print.php" method="post" onsubmit="return confirm('এই SMS টোকেনটি স্থায়ীভাবে মুছে ফেলতে চান?')">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                  <input type="hidden" name="action" value="delete_sms_token">
                  <input type="hidden" name="token_id" value="<?= (int)$tk['id'] ?>">
                  <button type="submit" class="btn-danger" style="padding:3px 7px;font-size:11px">ডিলিট</button>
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
  </div>

  <?php if (!empty($smsLogs)): ?>
  <div style="overflow-x:auto;margin-top:14px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px">
      <h4 style="margin:0;font-size:14px">
        সর্বশেষ প্রাপ্ত পেমেন্ট SMS লগ
        <span class="badge-count"><?= $totalSmsLogsCount ?>টি</span>
      </h4>
      <form action="print.php" method="post" onsubmit="return confirm('সতর্কতা: সকল <?= $totalSmsLogsCount ?>টি পেমেন্ট SMS লগ cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান? পেমেন্ট হওয়া অর্ডারের কোনো ক্ষতি হবে না।')">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
        <input type="hidden" name="action" value="bulk_delete_sms_logs">
        <button type="submit" class="btn-danger btn-xs">সব SMS লগ মুছুন (<?= $totalSmsLogsCount ?>টি)</button>
      </form>
    </div>
    <table style="margin-top:6px;font-size:13px">
      <thead><tr><th>মাধ্যম</th><th>TrxID</th><th>পরিমাণ</th><th>প্রেরক নম্বর</th><th>স্ট্যাটাস</th><th>সময়</th><th>অ্যাকশন</th></tr></thead>
      <tbody>
        <?php foreach ($smsLogs as $sl): ?>
        <tr>
          <td><strong><?= h(strtoupper((string)$sl['method'])) ?></strong></td>
          <td><code><?= h((string)$sl['trx_id']) ?></code></td>
          <td>৳ <?= number_format((float)$sl['amount'], 2) ?></td>
          <td style="font-size:12px;color:#64748b"><?= h((string)($sl['sender_phone'] ?? '—')) ?></td>
          <td>
            <?php if (($sl['status'] ?? '') === 'matched'): ?>
              <span style="color:#059669;font-weight:700">যাচাই হয়েছে<?= !empty($sl['order_number']) ? ' (' . h((string)$sl['order_number']) . ')' : '' ?></span>
            <?php else: ?>
              <span style="color:#b45309;font-weight:700">অপেক্ষমাণ</span>
            <?php endif; ?>
          </td>
          <td style="font-size:12px;color:#64748b"><?= h((string)$sl['received_at']) ?></td>
          <td>
            <form action="print.php" method="post" onsubmit="return confirm('এই SMS লগটি (<?= h((string)$sl['trx_id']) ?>) cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলতে চান?')">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
              <input type="hidden" name="action" value="delete_sms_log">
              <input type="hidden" name="log_id" value="<?= (int)$sl['id'] ?>">
              <button type="submit" class="btn-danger btn-xs">ডিলিট</button>
            </form>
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
            $orderItems = $o['items'] ?? [];
            $totalItems = count($orderItems);
            $activeItemsCount = 0;
            foreach ($orderItems as $chkItem) {
              if (!empty($chkItem['doc_id']) && ($chkItem['doc_status'] ?? '') === 'active') {
                $activeItemsCount++;
              }
            }
          ?>
            <tr>
              <td>
                <strong><?= h((string)$o['order_number']) ?></strong>
                <?php if ($totalItems > 1): ?>
                  <div><span class="badge-count" style="margin-left:0;margin-top:4px"><?= $totalItems ?>টি ফাইল</span></div>
                <?php endif; ?>
              </td>
              <td style="font-size:12px;color:#64748b;white-space:nowrap"><?= h((string)$o['created_at']) ?></td>
              <td>
                <div><strong><?= h((string)($o['customer_name'] ?? 'অজানা')) ?></strong></div>
                <div style="font-size:12px;color:#64748b"><?= h((string)($o['customer_phone'] ?? '')) ?></div>
                <div style="font-size:11px"><a href="pay.php?order=<?= h((string)$o['order_number']) ?>" target="_blank">পেমেন্ট লিংক</a></div>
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
                          </div>
                          <div class="order-file-actions">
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
                <?php if (!empty($o['pay_trx'])): ?>
                  <?php
                    $ps = strtolower((string)($o['pay_status'] ?? 'pending'));
                    $psMeta = [
                        'verified' => ['নিশ্চিত (Verified)', '#d1fae5', '#065f46'],
                        'paid' => ['পরিশোধিত (Paid)', '#d1fae5', '#065f46'],
                        'pending' => ['যাচাইাধীন (Pending)', '#fef3c7', '#92400e'],
                        'initiated' => ['শুরু হয়েছে', '#dbeafe', '#1e40af'],
                        'refunded' => ['রিফান্ড (Refunded)', '#f1f5f9', '#334155'],
                        'failed' => ['ব্যর্থ (Failed)', '#fee2e2', '#991b1b'],
                    ][$ps] ?? [strtoupper((string)$o['pay_status']), '#f1f5f9', '#334155'];
                  ?>
                  <div><strong><?= h(strtoupper((string)$o['pay_method'])) ?></strong></div>
                  <div style="font-size:12px">TrxID: <code><?= h((string)$o['pay_trx']) ?></code></div>
                  <div style="margin-top:3px">
                    <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:<?= $psMeta[1] ?>;color:<?= $psMeta[2] ?>">
                      <?= h($psMeta[0]) ?>
                    </span>
                  </div>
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
    var form = sel.closest('form');
    var customInput = form ? form.querySelector('.js-custom-printer-input') : null;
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
})();
</script>
</body>
</html>
