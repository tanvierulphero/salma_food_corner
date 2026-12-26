<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

// Authenticate print agent via Bearer token in Authorization header
$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
$token = '';
if (preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
    $token = $matches[1];
}

if ($token === '') {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Unauthorized: Missing agent token'], JSON_UNESCAPED_UNICODE);
    exit;
}

$tokenHash = hash('sha256', $token);
$stmt = $pdo->prepare('SELECT * FROM pf_printer_agents WHERE token_hash = ? AND status = "active"');
$stmt->execute([$tokenHash]);
$agent = $stmt->fetch();

if (!$agent) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Forbidden: Invalid or revoked agent token'], JSON_UNESCAPED_UNICODE);
    exit;
}

$shopId = (int)$agent['shop_id'];
$action = $_GET['action'] ?? $_POST['action'] ?? 'poll';

// Update agent last seen timestamp
$stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW() WHERE id = ?');
$stmt->execute([$agent['id']]);

if ($action === 'poll') {
    // Fetch pending print queue items for this shop
    $stmt = $pdo->prepare('
        q.id as queue_id, q.priority, q.status,
        i.id as item_id, i.copies, i.paper_size, i.color_mode, i.sides, i.orientation,
        d.id as doc_id, d.original_name, d.storage_path, d.mime_type
        FROM pf_print_queue q
        JOIN pf_order_items i ON i.id = q.order_item_id
        JOIN pf_documents d ON d.id = i.document_id
        WHERE q.shop_id = ? AND q.status = "waiting"
        ORDER BY q.priority ASC, q.created_at ASC
        LIMIT 10
    ');
    // Wait, let's fix the SQL query syntax:
    $stmt = $pdo->prepare('
        SELECT q.id as queue_id, q.priority, q.status,
               i.id as item_id, i.copies, i.paper_size, i.color_mode, i.sides, i.orientation,
               d.id as doc_id, d.original_name, d.storage_path, d.mime_type
        FROM pf_print_queue q
        JOIN pf_order_items i ON i.id = q.order_item_id
        JOIN pf_documents d ON d.id = i.document_id
        WHERE q.shop_id = ? AND q.status = "waiting"
        ORDER BY q.priority ASC, q.created_at ASC
        LIMIT 10
    ');
    $stmt->execute([$shopId]);
    $jobs = $stmt->fetchAll();

    echo json_encode([
        'ok' => true,
        'agent_id' => $agent['id'],
        'shop_id' => $shopId,
        'jobs' => $jobs
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'claim') {
    $queueId = (int)($_POST['queue_id'] ?? 0);
    if ($queueId <= 0) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'Invalid queue_id'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('UPDATE pf_print_queue SET status = "claimed", claimed_at = NOW() WHERE id = ? AND shop_id = ? AND status = "waiting"');
    $stmt->execute([$queueId, $shopId]);

    echo json_encode(['ok' => true, 'claimed' => $stmt->rowCount() > 0], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'complete') {
    $queueId = (int)($_POST['queue_id'] ?? 0);
    $jobStatus = trim((string)($_POST['status'] ?? 'completed')); // completed or failed

    if ($queueId <= 0 || !in_array($jobStatus, ['completed', 'failed'], true)) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'Invalid parameters'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('UPDATE pf_print_queue SET status = ? WHERE id = ? AND shop_id = ?');
    $stmt->execute([$jobStatus, $queueId, $shopId]);

    echo json_encode(['ok' => true, 'updated' => $stmt->rowCount() > 0], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'download') {
    $docId = (int)($_GET['doc_id'] ?? 0);
    $stmt = $pdo->prepare('SELECT * FROM pf_documents WHERE id = ? AND shop_id = ?');
    $stmt->execute([$docId, $shopId]);
    $doc = $stmt->fetch();

    if (!$doc) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Document not found'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $storage = rtrim($config['app']['storage_path'], DIRECTORY_SEPARATOR);
    $filePath = $storage . DIRECTORY_SEPARATOR . $doc['storage_path'];
    if (!is_file($filePath)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'File missing on storage'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
    header('Content-Disposition: attachment; filename="' . $doc['original_name'] . '"');
    readfile($filePath);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Invalid action'], JSON_UNESCAPED_UNICODE);
