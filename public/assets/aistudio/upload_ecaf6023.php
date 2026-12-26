<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php', true, 303);
    exit;
}
verify_csrf();

$shopId = (int)$config['app']['shop_id'];
$name = trim((string)($_POST['customer_name'] ?? ''));
$phone = trim((string)($_POST['phone'] ?? ''));
$copies = filter_var($_POST['copies'] ?? null, FILTER_VALIDATE_INT);
$color = (string)($_POST['color_mode'] ?? 'bw');
$paper = (string)($_POST['paper_size'] ?? 'A4');
$sides = (string)($_POST['sides'] ?? 'single');

if ($name === '' || mb_strlen($name) > 120 || $phone === '' || mb_strlen($phone) > 30 ||
    !$copies || $copies < 1 || $copies > 100 ||
    !in_array($color, ['bw','color'], true) ||
    !in_array($paper, ['A4','A3','LEGAL'], true) ||
    !in_array($sides, ['single','duplex'], true)) {
    http_response_code(422);
    exit('তথ্য সঠিকভাবে পূরণ করুন।');
}

if (!isset($_FILES['document']) || $_FILES['document']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(422);
    exit('ফাইল আপলোড হয়নি। আবার চেষ্টা করুন।');
}

$file = $_FILES['document'];
if ($file['size'] <= 0 || $file['size'] > (int)$config['app']['max_upload_bytes']) {
    http_response_code(413);
    exit('ফাইলের সাইজ সীমা অতিক্রম করেছে।');
}

$original = basename((string)$file['name']);
$ext = strtolower(pathinfo($original, PATHINFO_EXTENSION));
$allowed = [
    'pdf' => ['application/pdf'],
    'doc' => ['application/msword','application/octet-stream'],
    'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/zip','application/octet-stream'],
    'xls' => ['application/vnd.ms-excel','application/octet-stream'],
    'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/zip','application/octet-stream'],
    'jpg' => ['image/jpeg'],
    'jpeg' => ['image/jpeg'],
    'png' => ['image/png'],
];
if (!isset($allowed[$ext])) {
    http_response_code(415);
    exit('এই ফাইল ফরম্যাট গ্রহণযোগ্য নয়।');
}
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']) ?: 'application/octet-stream';
if (!in_array($mime, $allowed[$ext], true)) {
    http_response_code(415);
    exit('ফাইলের ধরন যাচাই করা যায়নি।');
}

$storage = rtrim($config['app']['storage_path'], DIRECTORY_SEPARATOR);
$shopDir = $storage . DIRECTORY_SEPARATOR . 'shop_' . $shopId;
if (!is_dir($shopDir) && !mkdir($shopDir, 0750, true)) {
    throw new RuntimeException('Cannot create private upload directory.');
}
$stored = bin2hex(random_bytes(24)) . '.' . $ext;
$destination = $shopDir . DIRECTORY_SEPARATOR . $stored;
if (!move_uploaded_file($file['tmp_name'], $destination)) {
    throw new RuntimeException('Could not store uploaded file.');
}
$sha = hash_file('sha256', $destination);
$relativePath = 'shop_' . $shopId . '/' . $stored;

try {
    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'INSERT INTO pf_customers (shop_id,name,phone) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), id=LAST_INSERT_ID(id)'
    );
    $stmt->execute([$shopId,$name,$phone]);
    $customerId = (int)$pdo->lastInsertId();

    $stmt = $pdo->prepare(
        'INSERT INTO pf_documents
        (shop_id,customer_id,original_name,stored_name,storage_path,mime_type,extension,file_size,sha256,status,expires_at)
        VALUES (?,?,?,?,?,?,?,?,?,"active",DATE_ADD(NOW(), INTERVAL 24 HOUR))'
    );
    $stmt->execute([$shopId,$customerId,$original,$stored,$relativePath,$mime,$ext,(int)$file['size'],$sha]);
    $documentId = (int)$pdo->lastInsertId();

    $orderNo = 'PF' . date('ymd') . strtoupper(bin2hex(random_bytes(3)));
    $stmt = $pdo->prepare(
        'INSERT INTO pf_orders
        (shop_id,customer_id,order_number,customer_name,customer_phone,order_status,payment_status)
        VALUES (?,?,?,?,?,"pending_payment","unpaid")'
    );
    $stmt->execute([$shopId,$customerId,$orderNo,$name,$phone]);
    $orderId = (int)$pdo->lastInsertId();

    $stmt = $pdo->prepare(
        'INSERT INTO pf_order_items
        (order_id,document_id,copies,paper_size,color_mode,sides,orientation)
        VALUES (?,?,?,?,?,?,"auto")'
    );
    $stmt->execute([$orderId,$documentId,$copies,$paper,$color,$sides]);

    $pdo->commit();
    $_SESSION['pf_flash'] = 'অর্ডার জমা হয়েছে। অর্ডার নম্বর: ' . $orderNo . '। দোকান থেকে মূল্য নিশ্চিত করা হবে।';
    header('Location: index.php', true, 303);
    exit;
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    if (is_file($destination)) unlink($destination);
    error_log('PrintFlow upload/order error: ' . $e->getMessage());
    http_response_code(500);
    exit('অর্ডার জমা দেওয়া যায়নি। দোকানের সাথে যোগাযোগ করুন।');
}
