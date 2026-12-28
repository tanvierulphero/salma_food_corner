<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

// Ensure printer selection columns exist on pf_printer_agents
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
} catch (Throwable $e) {
    // Ignore if ALTER privilege is restricted
}

function pf_agent_match_installed(array $printers, string $pattern): ?string {
    foreach ($printers as $p) {
        if (preg_match($pattern, (string)$p)) {
            return (string)$p;
        }
    }
    return null;
}

function pf_agent_resolve_printers(array $agent, array $availPrinters): array {
    $bw = trim((string)($agent['bw_printer_name'] ?? ''));
    if ($bw === '' || strcasecmp($bw, 'auto') === 0) {
        $bw = pf_agent_match_installed($availPrinters, '/ir\s*2525|2525/i') ?? 'Canon iR2525';
    }

    $color = trim((string)($agent['color_printer_name'] ?? ''));
    if ($color === '' || strcasecmp($color, 'auto') === 0) {
        $color = pf_agent_match_installed($availPrinters, '/l\s*130/i') ?? 'L130';
    }

    return ['bw' => $bw, 'color' => $color];
}

// Authenticate print agent via Bearer token in Authorization header (Apache/LiteSpeed safe)
$authCandidates = [
    $_SERVER['HTTP_AUTHORIZATION'] ?? '',
    $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '',
];
if (function_exists('getallheaders')) {
    $hdrs = getallheaders();
    if (is_array($hdrs)) {
        foreach ($hdrs as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $authCandidates[] = (string)$v;
            }
        }
    }
}
$token = '';
foreach ($authCandidates as $rawAuth) {
    if (preg_match('/Bearer\s+(\S+)/i', (string)$rawAuth, $matches)) {
        $token = $matches[1];
        break;
    }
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

// Parse optional JSON body (used by print_agent.py to report PC name & installed printers)
$jsonBody = [];
$contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
if ($_SERVER['REQUEST_METHOD'] === 'POST' && str_contains($contentType, 'application/json')) {
    $rawBody = file_get_contents('php://input');
    $decoded = is_string($rawBody) ? json_decode($rawBody, true) : null;
    if (is_array($decoded)) {
        $jsonBody = $decoded;
    }
}

$reportedComputer = trim((string)($jsonBody['computer_name'] ?? $_POST['computer_name'] ?? ''));
$reportedPrintersRaw = $jsonBody['printers'] ?? $_POST['printers'] ?? null;
if (is_string($reportedPrintersRaw)) {
    $decodedPrinters = json_decode($reportedPrintersRaw, true);
    $reportedPrintersRaw = is_array($decodedPrinters) ? $decodedPrinters : null;
}

$cleanPrinters = null;
if (is_array($reportedPrintersRaw)) {
    $seen = [];
    $cleanPrinters = [];
    foreach ($reportedPrintersRaw as $pName) {
        if (!is_string($pName) && !is_numeric($pName)) {
            continue;
        }
        $trimmed = mb_substr(trim((string)$pName), 0, 150);
        if ($trimmed !== '' && !isset($seen[$trimmed])) {
            $seen[$trimmed] = true;
            $cleanPrinters[] = $trimmed;
            if (count($cleanPrinters) >= 50) {
                break;
            }
        }
    }
}

// Update agent last seen timestamp (+ computer_name & available_printers when provided)
try {
    if ($cleanPrinters !== null && $reportedComputer !== '') {
        $stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW(), computer_name = ?, available_printers = ? WHERE id = ?');
        $stmt->execute([mb_substr($reportedComputer, 0, 150), json_encode($cleanPrinters, JSON_UNESCAPED_UNICODE), $agent['id']]);
    } elseif ($cleanPrinters !== null) {
        $stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW(), available_printers = ? WHERE id = ?');
        $stmt->execute([json_encode($cleanPrinters, JSON_UNESCAPED_UNICODE), $agent['id']]);
    } elseif ($reportedComputer !== '') {
        $stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW(), computer_name = ? WHERE id = ?');
        $stmt->execute([mb_substr($reportedComputer, 0, 150), $agent['id']]);
    } else {
        $stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW() WHERE id = ?');
        $stmt->execute([$agent['id']]);
    }
} catch (Throwable $e) {
    $stmt = $pdo->prepare('UPDATE pf_printer_agents SET last_seen_at = NOW() WHERE id = ?');
    $stmt->execute([$agent['id']]);
}

if ($action === 'poll') {
    $availPrinters = $cleanPrinters;
    if ($availPrinters === null) {
        $decodedAvail = json_decode((string)($agent['available_printers'] ?? '[]'), true);
        $availPrinters = is_array($decodedAvail) ? $decodedAvail : [];
    }
    $resolvedPrinters = pf_agent_resolve_printers($agent, $availPrinters);
    $bwPrinter = $resolvedPrinters['bw'];
    $colorPrinter = $resolvedPrinters['color'];

    if ((int)($agent['is_enabled'] ?? 1) === 0) {
        echo json_encode([
            'ok' => true,
            'agent_id' => $agent['id'],
            'shop_id' => $shopId,
            'enabled' => false,
            'printer_name' => $bwPrinter,
            'bw_printer_name' => $bwPrinter,
            'color_printer_name' => $colorPrinter,
            'jobs' => []
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Recover any stale claimed jobs older than 5 minutes (e.g. if print_agent.py restarted mid-job)
    try {
        $pdo->prepare(
            'UPDATE pf_print_queue
             SET status = "waiting", claimed_at = NULL
             WHERE shop_id = ? AND status IN ("claimed","processing") AND claimed_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE)'
        )->execute([$shopId]);
    } catch (Throwable $e) {}

    $stmt = $pdo->prepare('
        SELECT q.id as queue_id, q.priority, q.status,
               i.id as item_id, i.copies, i.paper_size, i.color_mode, i.sides, i.orientation,
               d.id as doc_id, d.original_name, d.storage_path, d.mime_type
        FROM pf_print_queue q
        JOIN pf_order_items i ON i.id = q.order_item_id
        JOIN pf_documents d ON d.id = i.document_id
        WHERE q.shop_id = ? AND q.status = "waiting" AND d.status = "active"
        ORDER BY q.priority ASC, q.created_at ASC
        LIMIT 10
    ');
    $stmt->execute([$shopId]);
    $jobs = $stmt->fetchAll();

    foreach ($jobs as &$job) {
        $isColor = strtolower(trim((string)($job['color_mode'] ?? 'bw'))) === 'color';
        $job['printer_name'] = $isColor ? $colorPrinter : $bwPrinter;
    }
    unset($job);

    echo json_encode([
        'ok' => true,
        'agent_id' => $agent['id'],
        'shop_id' => $shopId,
        'enabled' => true,
        'printer_name' => $bwPrinter,
        'bw_printer_name' => $bwPrinter,
        'color_printer_name' => $colorPrinter,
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
    $claimed = $stmt->rowCount() > 0;

    if ($claimed) {
        try {
            $pdo->prepare(
                'UPDATE pf_orders o
                 JOIN pf_order_items i ON i.order_id = o.id
                 JOIN pf_print_queue q ON q.order_item_id = i.id
                 SET o.order_status = "printing"
                 WHERE q.id = ? AND o.shop_id = ? AND o.order_status NOT IN ("completed", "cancelled")'
            )->execute([$queueId, $shopId]);
        } catch (Throwable $e) {}
    }

    echo json_encode(['ok' => true, 'claimed' => $claimed], JSON_UNESCAPED_UNICODE);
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

    try {
        if ($jobStatus === 'completed') {
            $stmt = $pdo->prepare('UPDATE pf_print_queue SET status = ?, completed_at = NOW() WHERE id = ? AND shop_id = ?');
        } else {
            $stmt = $pdo->prepare('UPDATE pf_print_queue SET status = ? WHERE id = ? AND shop_id = ?');
        }
        $stmt->execute([$jobStatus, $queueId, $shopId]);
    } catch (Throwable $e) {
        $stmt = $pdo->prepare('UPDATE pf_print_queue SET status = ? WHERE id = ? AND shop_id = ?');
        $stmt->execute([$jobStatus, $queueId, $shopId]);
    }
    $updated = $stmt->rowCount() > 0;

    if ($jobStatus === 'completed') {
        try {
            $ordStmt = $pdo->prepare(
                'SELECT i.order_id
                 FROM pf_print_queue q
                 JOIN pf_order_items i ON i.id = q.order_item_id
                 WHERE q.id = ? AND q.shop_id = ? LIMIT 1'
            );
            $ordStmt->execute([$queueId, $shopId]);
            $orderId = (int)($ordStmt->fetchColumn() ?: 0);

            if ($orderId > 0) {
                $pendingStmt = $pdo->prepare(
                    'SELECT COUNT(*)
                     FROM pf_print_queue q
                     JOIN pf_order_items i ON i.id = q.order_item_id
                     WHERE i.order_id = ? AND q.shop_id = ? AND q.status IN ("waiting", "claimed", "processing", "failed")'
                );
                $pendingStmt->execute([$orderId, $shopId]);
                $remaining = (int)$pendingStmt->fetchColumn();

                if ($remaining === 0) {
                    $pdo->prepare(
                        'UPDATE pf_orders
                         SET order_status = "completed"
                         WHERE id = ? AND shop_id = ? AND order_status NOT IN ("cancelled")'
                    )->execute([$orderId, $shopId]);
                }
            }
        } catch (Throwable $e) {}
    }

    echo json_encode(['ok' => true, 'updated' => $updated], JSON_UNESCAPED_UNICODE);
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
