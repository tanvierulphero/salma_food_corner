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

if ((int)($agent['is_enabled'] ?? 1) === 0) {
    echo json_encode([
        'ok' => true,
        'agent_id' => $agent['id'],
        'shop_id' => $shopId,
        'enabled' => false,
        'printer_name' => $agent['printer_name'] ?? 'Default',
        'jobs' => []
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'poll') {
    $printerName = (string)($agent['printer_name'] ?? 'Default');
    $stmt = $pdo->prepare('
        SELECT q.id as queue_id, q.priority, q.status,
               i.id as item_id, i.copies, i.paper_size, i.color_mode, i.sides, i.orientation,
               d.id as doc_id, d.original_name, d.storage_path, d.mime_type,
               ? as printer_name
        FROM pf_print_queue q
        JOIN pf_order_items i ON i.id = q.order_item_id
        JOIN pf_documents d ON d.id = i.document_id
        WHERE q.shop_id = ? AND q.status = "waiting" AND d.status = "active"
        ORDER BY q.priority ASC, q.created_at ASC
        LIMIT 10
    ');
    $stmt->execute([$printerName, $shopId]);
    $jobs = $stmt->fetchAll();

    echo json_encode([
        'ok' => true,
        'agent_id' => $agent['id'],
        'shop_id' => $shopId,
        'enabled' => true,
        'printer_name' => $printerName,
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
    $stmt = $pdo->prepare('SELECT * FROM pf_documents WHERE id = ? AND shop_id = ? AND status = "active"');
    $stmt->execute([$docId, $shopId]);
    $doc = $stmt->fetch();

    if (!$doc) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Document not found or deleted'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $realRoot = realpath(rtrim((string)$config['app']['storage_path'], DIRECTORY_SEPARATOR));
    $relPath = trim((string)($doc['storage_path'] ?? ''));
    $realFile = ($realRoot !== false && $relPath !== '' && !str_contains($relPath, "\0"))
        ? realpath($realRoot . DIRECTORY_SEPARATOR . ltrim($relPath, "/\\"))
        : false;

    if ($realRoot === false || $realFile === false || !is_file($realFile) || !str_starts_with($realFile, rtrim($realRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'File missing on storage'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $safeName = str_replace(['"', "\r", "\n"], '_', basename((string)$doc['original_name']));
    header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
    header('Content-Disposition: attachment; filename="' . $safeName . '"');
    header('Content-Length: ' . filesize($realFile));
    readfile($realFile);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Invalid action'], JSON_UNESCAPED_UNICODE);
