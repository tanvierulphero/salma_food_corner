<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';

function pf_upload_redirect_error(string $message, int $code = 422): never {
    $_SESSION['pf_flash_type'] = 'error';
    $_SESSION['pf_flash'] = $message;
    http_response_code($code);
    header('Location: index.php', true, 303);
    exit;
}

/**
 * Normalize PHP $_FILES entry (supports both single file and multiple file array).
 * Returns list of ['name' => string, 'tmp_name' => string, 'error' => int, 'size' => int].
 */
function pf_collect_uploaded_files(array $files): array {
    $collected = [];

    if (isset($files['documents']) && is_array($files['documents'])) {
        $entry = $files['documents'];
        if (is_array($entry['name'] ?? null)) {
            $count = count($entry['name']);
            for ($i = 0; $i < $count; $i++) {
                $err = (int)($entry['error'][$i] ?? UPLOAD_ERR_NO_FILE);
                if ($err === UPLOAD_ERR_NO_FILE) {
                    continue;
                }
                $collected[] = [
                    'name' => (string)($entry['name'][$i] ?? ''),
                    'tmp_name' => (string)($entry['tmp_name'][$i] ?? ''),
                    'error' => $err,
                    'size' => (int)($entry['size'][$i] ?? 0),
                ];
            }
        } else {
            $err = (int)($entry['error'] ?? UPLOAD_ERR_NO_FILE);
            if ($err !== UPLOAD_ERR_NO_FILE) {
                $collected[] = [
                    'name' => (string)($entry['name'] ?? ''),
                    'tmp_name' => (string)($entry['tmp_name'] ?? ''),
                    'error' => $err,
                    'size' => (int)($entry['size'] ?? 0),
                ];
            }
        }
    } elseif (isset($files['document']) && is_array($files['document'])) {
        // Fallback for older cached single-file form
        $entry = $files['document'];
        $err = (int)($entry['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($err !== UPLOAD_ERR_NO_FILE) {
            $collected[] = [
                'name' => (string)($entry['name'] ?? ''),
                'tmp_name' => (string)($entry['tmp_name'] ?? ''),
                'error' => $err,
                'size' => (int)($entry['size'] ?? 0),
            ];
        }
    }

    return $collected;
}

function pf_upload_error_text(int $errCode): string {
    return match ($errCode) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'ফাইলের সাইজ সার্ভারের অনুমোদিত সীমা অতিক্রম করেছে।',
        UPLOAD_ERR_PARTIAL => 'ফাইলটি সম্পূর্ণ আপলোড হয়নি। আবার চেষ্টা করুন।',
        UPLOAD_ERR_NO_TMP_DIR => 'সার্ভারের টেম্পোরারি ফোল্ডার পাওয়া যায়নি।',
        UPLOAD_ERR_CANT_WRITE => 'সার্ভারে ফাইল সংরক্ষণ করা যায়নি।',
        UPLOAD_ERR_EXTENSION => 'সার্ভার এক্সটেনশন ফাইল আপলোড আটকে দিয়েছে।',
        default => 'ফাইল আপলোড হয়নি। আবার চেষ্টা করুন।',
    };
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php', true, 303);
    exit;
}

// Detect PHP post_max_size overflow cleanly before CSRF check fails with 419
if (empty($_POST) && empty($_FILES) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    pf_upload_redirect_error('ফাইলগুলোর মোট সাইজ সার্ভারের অনুমোদিত সীমা অতিক্রম করেছে। কম সংখ্যক বা ছোট ফাইল একসাথে পাঠান।', 413);
}

verify_csrf();

$uploadNonce = trim((string)($_POST['upload_nonce'] ?? ''));
if (!isset($_SESSION['pf_used_upload_nonces']) || !is_array($_SESSION['pf_used_upload_nonces'])) {
    $_SESSION['pf_used_upload_nonces'] = [];
}
if ($uploadNonce !== '' && isset($_SESSION['pf_used_upload_nonces'][$uploadNonce])) {
    header('Location: index.php', true, 303);
    exit;
}

$shopId = (int)$config['app']['shop_id'];
$name = trim((string)($_POST['customer_name'] ?? ''));
$phone = trim((string)($_POST['phone'] ?? ''));
$copies = filter_var($_POST['copies'] ?? null, FILTER_VALIDATE_INT);
$color = (string)($_POST['color_mode'] ?? 'bw');
$paper = (string)($_POST['paper_size'] ?? 'A4');
$sides = (string)($_POST['sides'] ?? 'single');
$printMode = (string)($_POST['print_mode'] ?? 'as_is');
$customerNote = mb_substr(trim((string)($_POST['customer_note'] ?? '')), 0, 500);

if ($name === '' || mb_strlen($name) > 120 || $phone === '' || mb_strlen($phone) > 30 ||
    !$copies || $copies < 1 || $copies > 100 ||
    !in_array($color, ['bw', 'color'], true) ||
    !in_array($paper, ['A4', 'A3', 'LEGAL'], true) ||
    !in_array($sides, ['single', 'duplex'], true) ||
    !in_array($printMode, ['as_is', 'needs_edit'], true)) {
    pf_upload_redirect_error('নাম, মোবাইল নম্বর ও প্রিন্টের তথ্য সঠিকভাবে পূরণ করুন।', 422);
}

$uploadedFiles = pf_collect_uploaded_files($_FILES);
if (empty($uploadedFiles)) {
    pf_upload_redirect_error('অন্তত ১টি ফাইল সিলেক্ট করুন এবং আবার চেষ্টা করুন।', 422);
}

$maxFiles = 20;
if (count($uploadedFiles) > $maxFiles) {
    pf_upload_redirect_error("এক অর্ডারে সর্বোচ্চ {$maxFiles}টি ফাইল আপলোড করা যাবে।", 422);
}

$maxBytes = (int)$config['app']['max_upload_bytes'];
$allowed = [
    'pdf' => ['application/pdf'],
    'doc' => ['application/msword', 'application/octet-stream'],
    'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
    'xls' => ['application/vnd.ms-excel', 'application/octet-stream'],
    'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'],
    'jpg' => ['image/jpeg'],
    'jpeg' => ['image/jpeg'],
    'png' => ['image/png'],
];

$finfo = new finfo(FILEINFO_MIME_TYPE);
$validatedFiles = [];

// Validate every file before moving or touching the database
foreach ($uploadedFiles as $idx => $file) {
    $displayName = basename($file['name']) ?: ('ফাইল #' . ($idx + 1));

    if ($file['error'] !== UPLOAD_ERR_OK) {
        pf_upload_redirect_error("\"{$displayName}\": " . pf_upload_error_text($file['error']), 422);
    }

    if ($file['size'] <= 0 || $file['size'] > $maxBytes) {
        pf_upload_redirect_error("\"{$displayName}\": ফাইলের সাইজ সীমা অতিক্রম করেছে।", 413);
    }

    if (!is_uploaded_file($file['tmp_name'])) {
        pf_upload_redirect_error("\"{$displayName}\": ফাইল আপলোড যাচাই করা যায়নি।", 422);
    }

    $ext = strtolower(pathinfo($displayName, PATHINFO_EXTENSION));
    if (!isset($allowed[$ext])) {
        pf_upload_redirect_error("\"{$displayName}\": এই ফাইল ফরম্যাট গ্রহণযোগ্য নয়।", 415);
    }

    $mime = $finfo->file($file['tmp_name']) ?: 'application/octet-stream';
    if (!in_array($mime, $allowed[$ext], true)) {
        pf_upload_redirect_error("\"{$displayName}\": ফাইলের ধরন যাচাই করা যায়নি।", 415);
    }

    $validatedFiles[] = [
        'original_name' => $displayName,
        'tmp_name' => $file['tmp_name'],
        'size' => $file['size'],
        'ext' => $ext,
        'mime' => $mime,
    ];
}

$storage = rtrim((string)$config['app']['storage_path'], DIRECTORY_SEPARATOR);
$shopDir = $storage . DIRECTORY_SEPARATOR . 'shop_' . $shopId;
if (!is_dir($shopDir) && !mkdir($shopDir, 0750, true)) {
    throw new RuntimeException('Cannot create private upload directory.');
}

$savedFiles = [];
$destinations = [];

try {
    foreach ($validatedFiles as $vf) {
        $stored = bin2hex(random_bytes(24)) . '.' . $vf['ext'];
        $destination = $shopDir . DIRECTORY_SEPARATOR . $stored;
        if (!move_uploaded_file($vf['tmp_name'], $destination)) {
            throw new RuntimeException('Could not store uploaded file: ' . $vf['original_name']);
        }
        $destinations[] = $destination;
        $savedFiles[] = [
            'original_name' => $vf['original_name'],
            'stored_name' => $stored,
            'relative_path' => 'shop_' . $shopId . '/' . $stored,
            'mime' => $vf['mime'],
            'ext' => $vf['ext'],
            'size' => $vf['size'],
            'sha256' => hash_file('sha256', $destination),
        ];
    }

    pf_ensure_order_edit_columns($pdo);

    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'INSERT INTO pf_customers (shop_id, name, phone) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), id = LAST_INSERT_ID(id)'
    );
    $stmt->execute([$shopId, $name, $phone]);
    $customerId = (int)$pdo->lastInsertId();

    $orderNo = 'PF' . date('ymd') . strtoupper(bin2hex(random_bytes(3)));
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO pf_orders
             (shop_id, customer_id, order_number, customer_name, customer_phone, order_status, print_mode, customer_note, payment_status)
             VALUES (?, ?, ?, ?, ?, "confirmed", ?, ?, "unpaid")'
        );
        $stmt->execute([$shopId, $customerId, $orderNo, $name, $phone, $printMode, $customerNote !== '' ? $customerNote : null]);
    } catch (Throwable $colErr) {
        $stmt = $pdo->prepare(
            'INSERT INTO pf_orders
             (shop_id, customer_id, order_number, customer_name, customer_phone, order_status, payment_status)
             VALUES (?, ?, ?, ?, ?, "confirmed", "unpaid")'
        );
        $stmt->execute([$shopId, $customerId, $orderNo, $name, $phone]);
    }
    $orderId = (int)$pdo->lastInsertId();

    $docStmt = $pdo->prepare(
        'INSERT INTO pf_documents
         (shop_id, customer_id, original_name, stored_name, storage_path, mime_type, extension, file_size, sha256, status, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "active", DATE_ADD(NOW(), INTERVAL 24 HOUR))'
    );
    $itemStmt = $pdo->prepare(
        'INSERT INTO pf_order_items
         (order_id, document_id, copies, paper_size, color_mode, sides, orientation)
         VALUES (?, ?, ?, ?, ?, ?, "auto")'
    );

    foreach ($savedFiles as $sf) {
        $docStmt->execute([
            $shopId,
            $customerId,
            $sf['original_name'],
            $sf['stored_name'],
            $sf['relative_path'],
            $sf['mime'],
            $sf['ext'],
            (int)$sf['size'],
            $sf['sha256'],
        ]);
        $documentId = (int)$pdo->lastInsertId();

        $itemStmt->execute([$orderId, $documentId, $copies, $paper, $color, $sides]);
    }

    $pdo->commit();

    if ($printMode === 'as_is' && pf_has_auto_print_enabled($pdo, $shopId)) {
        pf_enqueue_order_items($pdo, $shopId, $orderId, true, false);
    }

    if ($uploadNonce !== '') {
        $_SESSION['pf_used_upload_nonces'][$uploadNonce] = time();
        if (count($_SESSION['pf_used_upload_nonces']) > 20) {
            $_SESSION['pf_used_upload_nonces'] = array_slice($_SESSION['pf_used_upload_nonces'], -20, null, true);
        }
    }

    $fileCount = count($savedFiles);
    $countTxt = $fileCount > 1 ? " ({$fileCount}টি ফাইল)" : '';
    if ($printMode === 'needs_edit') {
        $_SESSION['pf_flash'] = "অর্ডার জমা হয়েছে{$countTxt}। অর্ডার নম্বর: {$orderNo}। ('এডিট করতে হবে' সিলেক্ট থাকায় অটো প্রিন্ট হয়নি — দোকান থেকে এডিট করে প্রিন্ট করা হবে।)";
    } else {
        $_SESSION['pf_flash'] = "অর্ডার জমা হয়েছে{$countTxt}। অর্ডার নম্বর: {$orderNo}। সরাসরি প্রিন্টের জন্য পাঠানো হয়েছে।";
    }
    $_SESSION['pf_last_order'] = [
        'order_number' => $orderNo,
        'file_count' => $fileCount,
    ];
    $_SESSION['pf_active_order'] = $orderNo;
    $_SESSION['pf_flash_type'] = 'success';
    header('Location: index.php', true, 303);
    exit;
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    foreach ($destinations as $dest) {
        if (is_file($dest)) {
            @unlink($dest);
        }
    }
    error_log('PrintFlow upload/order error: ' . $e->getMessage());
    pf_upload_redirect_error('অর্ডার জমা দেওয়া যায়নি। দোকানের সাথে যোগাযোগ করুন।', 500);
}
