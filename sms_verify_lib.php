<?php
declare(strict_types=1);

/**
 * Shared helpers for PrintFlow SMS payment verification (bKash, Nagad, Rocket).
 * Used by sms_verify.php, pay.php, and print.php.
 */

function pf_sms_ensure_tables(PDO $pdo): void {
    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS pf_sms_tokens (
             id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
             shop_id BIGINT UNSIGNED NOT NULL,
             token_name VARCHAR(120) NOT NULL,
             token_hash CHAR(64) NOT NULL UNIQUE,
             token_enc VARCHAR(255) NULL,
             last_used_at DATETIME NULL,
             status ENUM('active','revoked') NOT NULL DEFAULT 'active',
             created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS pf_sms_logs (
             id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
             shop_id BIGINT UNSIGNED NOT NULL,
             method ENUM('bkash','nagad','rocket','other') NOT NULL,
             trx_id VARCHAR(64) NOT NULL,
             amount DECIMAL(12,2) NOT NULL,
             sender_phone VARCHAR(30) NULL,
             raw_sender VARCHAR(60) NULL,
             raw_message TEXT NULL,
             status ENUM('unmatched','matched','ignored') NOT NULL DEFAULT 'unmatched',
             matched_order_id BIGINT UNSIGNED NULL,
             matched_payment_id BIGINT UNSIGNED NULL,
             received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
             matched_at DATETIME NULL,
             UNIQUE KEY uq_pf_sms_trx (shop_id, method, trx_id),
             KEY idx_pf_sms_status (shop_id, status, received_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    } catch (Throwable $e) {
        // Ignore if user lacks DDL privilege after tables already exist
    }
}

function pf_sms_normalize_trx(string $raw): string {
    return strtoupper(trim($raw));
}

function pf_sms_parse_amount(string $raw): float {
    $clean = str_replace([',', ' '], '', trim($raw));
    if (!is_numeric($clean)) {
        return 0.0;
    }
    $val = (float)$clean;
    return $val > 0 ? round($val, 2) : 0.0;
}

/**
 * Parse incoming Bangladeshi MFS credit SMS (bKash, Nagad, Rocket).
 * Returns:
 *   ['ok' => true, 'method' => 'bkash'|'nagad'|'rocket', 'trx_id' => string, 'amount' => float, 'sender_phone' => ?string]
 * or:
 *   ['ok' => false, 'reason' => string]
 */
function pf_sms_parse_message(string $rawMessage, string $rawSender = ''): array {
    $msg = trim((string)preg_replace('/\s+/', ' ', $rawMessage));
    $sender = strtoupper(trim($rawSender));

    if ($msg === '') {
        return ['ok' => false, 'reason' => 'মেসেজ খালি রয়েছে।'];
    }

    $lower = strtolower($msg);

    // Reject outgoing / debit messages so transfers sent by the shop never verify customer orders
    $debitPatterns = [
        '/\bcash[\s\-]*out\b/i',
        '/\bsend\s+money\b/i',
        '/\byou\s+have\s+sent\b/i',
        '/\bmobile\s+recharge\b/i',
        '/\bpayment\s+of\s+tk\b/i',
        '/\bpaid\s+tk\b/i',
        '/\bwithdraw\b/i',
        '/\btransferred\s+to\b/i',
    ];
    foreach ($debitPatterns as $dp) {
        if (preg_match($dp, $msg)) {
            return ['ok' => false, 'reason' => 'এটি টাকা পাঠানোর (Outgoing) মেসেজ—পেমেন্ট রিসিভ হিসেবে ধরা হয়নি।'];
        }
    }

    // Require clear incoming / received wording
    $isIncoming = (bool)preg_match(
        '/(you\s+have\s+received|cash[\s\-]*in|money\s+received|payment\s+received|received\s+(?:tk|bdt)|received\s+from|received\s+payment)/i',
        $msg
    );
    if (!$isIncoming) {
        return ['ok' => false, 'reason' => 'এটি টাকা গ্রহণের (Incoming Payment) SMS হিসেবে শনাক্ত করা যায়নি।'];
    }

    // Detect payment method from sender ID or SMS text
    $method = '';
    if (str_contains($sender, 'BKASH') || str_contains($lower, 'bkash') || preg_match('/\btrxid\b/i', $msg)) {
        $method = 'bkash';
    }
    if (str_contains($sender, 'NAGAD') || str_contains($lower, 'nagad') || preg_match('/\btxnid\s*:/i', $msg)) {
        // Distinguish Rocket TxnId:123456 vs Nagad TxnID: 72AB...
        if (str_contains($sender, 'NAGAD') || str_contains($lower, 'nagad') || str_contains($lower, 'money received') || str_contains($lower, 'cash in successful') || str_contains($lower, 'payment received')) {
            $method = 'nagad';
        }
    }
    if (str_contains($sender, '16216') || str_contains($sender, 'ROCKET') || str_contains($sender, 'DBBL') || str_contains($lower, 'rocket') || str_contains($lower, 'a/c:')) {
        $method = 'rocket';
    }
    if ($method === '') {
        return ['ok' => false, 'reason' => 'বিকাশ, নগদ বা রকেট মাধ্যম শনাক্ত করা যায়নি।'];
    }

    // Extract TrxID / TxnID
    $trxId = '';
    if (preg_match('/\b(?:TrxID|TxnID|Txn\s*Id|Trx\s*Id|Trans(?:action)?\s*ID)\s*[:#]?\s*([A-Za-z0-9]{6,32})\b/i', $msg, $mTrx)) {
        $trxId = pf_sms_normalize_trx($mTrx[1]);
    }
    if ($trxId === '') {
        return ['ok' => false, 'reason' => 'SMS থেকে TrxID / TxnID পাওয়া যায়নি।'];
    }

    // Extract received amount (prioritize Amount: Tk X or Cash In / Received Tk X before Fee/Balance)
    $amount = 0.0;
    $amountPatterns = [
        '/(?:amount|received(?:\s+payment)?|cash[\s\-]*in(?:\s+of)?)\s*[:\-]?\s*(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)/i',
        '/(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)\s+received/i',
        '/\b(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)/i',
    ];
    foreach ($amountPatterns as $ap) {
        if (preg_match($ap, $msg, $mAmt)) {
            $amount = pf_sms_parse_amount($mAmt[1]);
            if ($amount > 0) {
                break;
            }
        }
    }
    if ($amount <= 0) {
        return ['ok' => false, 'reason' => 'SMS থেকে টাকার পরিমাণ পাওয়া যায়নি।'];
    }

    // Optional sender mobile number
    $senderPhone = null;
    if (preg_match('/(?:from|sender|customer|a\/c)\s*[:\-]?\s*(?:\+?88)?(01[3-9]\d{8,9})/i', $msg, $mPhone)) {
        $senderPhone = $mPhone[1];
    } elseif (preg_match('/(?:\+?88)?(01[3-9]\d{8})/', $msg, $mPhone)) {
        $senderPhone = $mPhone[1];
    }

    return [
        'ok' => true,
        'method' => $method,
        'trx_id' => $trxId,
        'amount' => $amount,
        'sender_phone' => $senderPhone,
    ];
}

function pf_has_auto_print_enabled(PDO $pdo, int $shopId): bool {
    try {
        $stmt = $pdo->prepare(
            'SELECT COUNT(*) FROM pf_printer_agents WHERE shop_id = ? AND status = "active" AND COALESCE(is_enabled, 1) = 1'
        );
        $stmt->execute([$shopId]);
        return ((int)$stmt->fetchColumn()) > 0;
    } catch (Throwable $e) {
        return false;
    }
}

function pf_has_upload_auto_queue(PDO $pdo, int $shopId): bool {
    try {
        $stmt = $pdo->prepare(
            'SELECT COUNT(*) FROM pf_printer_agents WHERE shop_id = ? AND status = "active" AND COALESCE(is_enabled, 1) = 1 AND queue_trigger = "on_upload"'
        );
        $stmt->execute([$shopId]);
        return ((int)$stmt->fetchColumn()) > 0;
    } catch (Throwable $e) {
        return false;
    }
}

function pf_ensure_order_edit_columns(PDO $pdo): void {
    try {
        $chk1 = $pdo->query("SHOW COLUMNS FROM `pf_orders` LIKE 'print_mode'");
        if ($chk1 && !$chk1->fetch()) {
            $pdo->exec("ALTER TABLE `pf_orders` ADD COLUMN `print_mode` VARCHAR(20) NOT NULL DEFAULT 'as_is' AFTER `order_status`");
        }
        $chk2 = $pdo->query("SHOW COLUMNS FROM `pf_orders` LIKE 'customer_note'");
        if ($chk2 && !$chk2->fetch()) {
            $pdo->exec("ALTER TABLE `pf_orders` ADD COLUMN `customer_note` VARCHAR(500) NULL AFTER `print_mode`");
        }
    } catch (Throwable $e) {
        // Ignore if table lacks ALTER privilege
    }
}

function pf_enqueue_order_items(PDO $pdo, int $shopId, int $orderId, bool $skipAlreadyCompleted = true, bool $forceManual = false): int {
    try {
        if (!$forceManual) {
            try {
                $pmStmt = $pdo->prepare('SELECT COALESCE(print_mode, "as_is") FROM pf_orders WHERE id = ? AND shop_id = ? LIMIT 1');
                $pmStmt->execute([$orderId, $shopId]);
                $pm = strtolower(trim((string)($pmStmt->fetchColumn() ?: 'as_is')));
                if ($pm === 'needs_edit') {
                    return 0;
                }
            } catch (Throwable $e) {}
        }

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
        $skipSql = $skipAlreadyCompleted
            ? '("waiting","claimed","processing","completed")'
            : '("waiting","claimed","processing")';

        foreach ($items as $item) {
            if (($item['doc_status'] ?? '') !== 'active') {
                continue;
            }
            $itemId = (int)$item['id'];
            $chk = $pdo->prepare("SELECT id FROM pf_print_queue WHERE order_item_id = ? AND status IN {$skipSql} LIMIT 1");
            $chk->execute([$itemId]);
            if (!$chk->fetch()) {
                $ins = $pdo->prepare('INSERT INTO pf_print_queue (shop_id, order_item_id, priority, status) VALUES (?, ?, 100, "waiting")');
                $ins->execute([$shopId, $itemId]);
                $queuedCount++;
            }
        }

        if ($queuedCount > 0) {
            $upd = $pdo->prepare(
                'UPDATE pf_orders
                 SET order_status = "queued"
                 WHERE id = ? AND shop_id = ? AND order_status NOT IN ("printing", "completed", "cancelled")'
            );
            $upd->execute([$orderId, $shopId]);
        }

        return $queuedCount;
    } catch (Throwable $e) {
        return 0;
    }
}

/**
 * Mark a payment and its parent order as verified/paid inside an active DB transaction.
 */
function pf_sms_mark_order_paid(PDO $pdo, int $shopId, int $smsLogId, int $paymentId, int $orderId, float $verifiedAmount): void {
    $uPay = $pdo->prepare(
        'UPDATE pf_payments
         SET status = "verified", verified_at = NOW()
         WHERE id = ? AND shop_id = ?'
    );
    $uPay->execute([$paymentId, $shopId]);

    $uSms = $pdo->prepare(
        'UPDATE pf_sms_logs
         SET status = "matched", matched_order_id = ?, matched_payment_id = ?, matched_at = NOW()
         WHERE id = ? AND shop_id = ?'
    );
    $uSms->execute([$orderId, $paymentId, $smsLogId, $shopId]);

    // Update paid_amount from total verified payments and promote pending_payment -> confirmed
    $sumStmt = $pdo->prepare(
        'SELECT COALESCE(SUM(amount), 0) FROM pf_payments
         WHERE order_id = ? AND shop_id = ? AND status = "verified"'
    );
    $sumStmt->execute([$orderId, $shopId]);
    $totalVerified = max((float)$sumStmt->fetchColumn(), $verifiedAmount);

    $uOrd = $pdo->prepare(
        'UPDATE pf_orders
         SET payment_status = "paid",
             paid_amount = ?,
             order_status = IF(order_status = "pending_payment", "confirmed", order_status)
         WHERE id = ? AND shop_id = ?'
    );
    $uOrd->execute([$totalVerified, $orderId, $shopId]);

    if (pf_has_auto_print_enabled($pdo, $shopId)) {
        pf_enqueue_order_items($pdo, $shopId, $orderId, true);
    }
}

/**
 * Ingest a parsed SMS (from sms_verify.php or print.php manual paste) and auto-match any pending payment.
 */
function pf_sms_ingest_and_match(
    PDO $pdo,
    int $shopId,
    string $rawMessage,
    string $rawSender = ''
): array {
    pf_sms_ensure_tables($pdo);

    $parsed = pf_sms_parse_message($rawMessage, $rawSender);
    if (!$parsed['ok']) {
        return [
            'ok' => false,
            'status' => 'ignored',
            'message' => $parsed['reason'],
        ];
    }

    $method = $parsed['method'];
    $trxId = $parsed['trx_id'];
    $amount = (float)$parsed['amount'];
    $senderPhone = $parsed['sender_phone'];
    $trimmedMsg = mb_substr(trim($rawMessage), 0, 1000);
    $trimmedSender = mb_substr(trim($rawSender), 0, 60);

    try {
        $pdo->beginTransaction();

        // Check if this TrxID SMS already exists
        $chkStmt = $pdo->prepare(
            'SELECT * FROM pf_sms_logs
             WHERE shop_id = ? AND method = ? AND trx_id = ?
             LIMIT 1 FOR UPDATE'
        );
        $chkStmt->execute([$shopId, $method, $trxId]);
        $existing = $chkStmt->fetch();

        if ($existing) {
            if (($existing['status'] ?? '') === 'matched') {
                $ordNum = '';
                if (!empty($existing['matched_order_id'])) {
                    $oStmt = $pdo->prepare('SELECT order_number FROM pf_orders WHERE id = ? AND shop_id = ?');
                    $oStmt->execute([(int)$existing['matched_order_id'], $shopId]);
                    $ordNum = (string)($oStmt->fetchColumn() ?: '');
                }
                $pdo->commit();
                return [
                    'ok' => true,
                    'status' => 'duplicate',
                    'parsed' => $parsed,
                    'matched_order_number' => $ordNum,
                    'message' => "এই TrxID ({$trxId}) আগেই যাচাই হয়ে গেছে" . ($ordNum !== '' ? " (অর্ডার: {$ordNum})" : '') . '।',
                ];
            }
            $smsLogId = (int)$existing['id'];
            $amount = (float)$existing['amount'];
        } else {
            $ins = $pdo->prepare(
                'INSERT INTO pf_sms_logs
                 (shop_id, method, trx_id, amount, sender_phone, raw_sender, raw_message, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, "unmatched")'
            );
            $ins->execute([
                $shopId,
                $method,
                $trxId,
                $amount,
                $senderPhone,
                $trimmedSender !== '' ? $trimmedSender : null,
                $trimmedMsg,
            ]);
            $smsLogId = (int)$pdo->lastInsertId();
        }

        // Look for a pending customer payment matching this TrxID (case-insensitive)
        $payStmt = $pdo->prepare(
            'SELECT p.id, p.order_id, p.method, p.amount, o.order_number
             FROM pf_payments p
             JOIN pf_orders o ON o.id = p.order_id
             WHERE p.shop_id = ?
               AND p.status IN ("pending", "initiated")
               AND UPPER(TRIM(p.provider_reference)) = ?
             ORDER BY (p.method = ?) DESC, p.created_at DESC
             LIMIT 1 FOR UPDATE'
        );
        $payStmt->execute([$shopId, $trxId, $method]);
        $pendingPay = $payStmt->fetch();

        if ($pendingPay) {
            $expected = (float)$pendingPay['amount'];
            if ($amount + 0.01 >= $expected) {
                $orderId = (int)$pendingPay['order_id'];
                $paymentId = (int)$pendingPay['id'];
                $orderNumber = (string)$pendingPay['order_number'];

                pf_sms_mark_order_paid($pdo, $shopId, $smsLogId, $paymentId, $orderId, $amount);
                $pdo->commit();

                return [
                    'ok' => true,
                    'status' => 'matched',
                    'parsed' => $parsed,
                    'matched_order_number' => $orderNumber,
                    'matched_payment_id' => $paymentId,
                    'message' => "পেমেন্ট যাচাই সফল! অর্ডার {$orderNumber} স্বয়ংক্রিয়ভাবে Paid ও Confirmed করা হয়েছে। (৳{$amount}, TrxID: {$trxId})",
                ];
            }

            // Amount is less than submitted amount — leave unmatched for manual review
            $pdo->commit();
            return [
                'ok' => true,
                'status' => 'amount_mismatch',
                'parsed' => $parsed,
                'matched_order_number' => (string)$pendingPay['order_number'],
                'message' => "TrxID ({$trxId}) মিলেছে, কিন্তু SMS-এ প্রাপ্ত টাকা (৳{$amount}) গ্রাহকের জমা দেওয়া টাকার (৳{$expected}) চেয়ে কম! ম্যানুয়ালি যাচাই করুন।",
            ];
        }

        $pdo->commit();
        return [
            'ok' => true,
            'status' => 'unmatched',
            'parsed' => $parsed,
            'message' => "SMS সংরক্ষণ হয়েছে (৳{$amount}, TrxID: {$trxId})। গ্রাহক pay.php-এ এই TrxID জমা দিলেই স্বয়ংক্রিয়ভাবে Paid হয়ে যাবে।",
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('PrintFlow SMS verify error: ' . $e->getMessage());
        return [
            'ok' => false,
            'status' => 'error',
            'message' => 'SMS যাচাই করার সময় সার্ভার ত্রুটি ঘটেছে।',
        ];
    }
}

/**
 * Called from pay.php right after a customer submits a TrxID.
 * Checks if a matching incoming SMS already arrived in pf_sms_logs and auto-verifies immediately.
 */
function pf_sms_try_match_payment(
    PDO $pdo,
    int $shopId,
    int $paymentId,
    int $orderId,
    string $method,
    string $trxId,
    float $expectedAmount
): array {
    $normTrx = pf_sms_normalize_trx($trxId);
    if ($method === 'cash' || $normTrx === '') {
        return ['matched' => false];
    }

    try {
        pf_sms_ensure_tables($pdo);
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'SELECT id, amount, method
             FROM pf_sms_logs
             WHERE shop_id = ?
               AND status = "unmatched"
               AND trx_id = ?
             ORDER BY (method = ?) DESC, received_at DESC
             LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([$shopId, $normTrx, $method]);
        $sms = $stmt->fetch();

        if ($sms && (float)$sms['amount'] + 0.01 >= $expectedAmount) {
            pf_sms_mark_order_paid($pdo, $shopId, (int)$sms['id'], $paymentId, $orderId, (float)$sms['amount']);
            $pdo->commit();
            return [
                'matched' => true,
                'amount' => (float)$sms['amount'],
                'method' => (string)$sms['method'],
            ];
        }

        $pdo->commit();
        return ['matched' => false];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['matched' => false];
    }
}
