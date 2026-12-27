<?php
declare(strict_types=1);
require __DIR__ . '/bootstrap.php';
require __DIR__ . '/sms_verify_lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

// Restrict browser CORS to expected origins (native Android SMS Forwarder requests have no Origin header)
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
$allowedOrigins = [
    'https://localmarket247.top',
    'https://www.localmarket247.top',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
];
if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Webhook-Token');
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

pf_sms_ensure_tables($pdo);

/**
 * Extract bearer/webhook token reliably across LiteSpeed, Apache, and Nginx.
 */
function pf_extract_sms_token(): string {
    $candidates = [
        $_SERVER['HTTP_AUTHORIZATION'] ?? '',
        $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '',
        $_SERVER['HTTP_X_WEBHOOK_TOKEN'] ?? '',
    ];
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                $lk = strtolower((string)$k);
                if ($lk === 'authorization' || $lk === 'x-webhook-token') {
                    $candidates[] = (string)$v;
                }
            }
        }
    }
    foreach ($candidates as $raw) {
        $raw = trim((string)$raw);
        if ($raw === '') {
            continue;
        }
        if (preg_match('/^Bearer\s+(\S+)$/i', $raw, $m)) {
            return $m[1];
        }
        return $raw;
    }
    return trim((string)($_GET['token'] ?? $_POST['token'] ?? ''));
}

$token = pf_extract_sms_token();
if ($token === '') {
    http_response_code(401);
    echo json_encode([
        'ok' => false,
        'error' => 'টোকেন পাওয়া যায়নি। print.php থেকে একটি SMS টোকেন তৈরি করে ব্যবহার করুন।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$tokenHash = hash('sha256', $token);
$tokStmt = $pdo->prepare('SELECT id, shop_id, token_name FROM pf_sms_tokens WHERE token_hash = ? AND status = "active" LIMIT 1');
$tokStmt->execute([$tokenHash]);
$tokRow = $tokStmt->fetch();

if (!$tokRow) {
    http_response_code(403);
    echo json_encode([
        'ok' => false,
        'error' => 'অবৈধ বা বাতিল করা SMS টোকেন।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$shopId = (int)$tokRow['shop_id'];

$updSeen = $pdo->prepare('UPDATE pf_sms_tokens SET last_used_at = NOW() WHERE id = ?');
$updSeen->execute([(int)$tokRow['id']]);

// GET: return recent SMS logs & pending payment orders (for telecom.html mobile app monitoring)
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $logsStmt = $pdo->prepare(
        'SELECT l.id, l.method, l.trx_id, l.amount, l.sender_phone, l.status, l.received_at, l.matched_at,
                o.order_number
         FROM pf_sms_logs l
         LEFT JOIN pf_orders o ON o.id = l.matched_order_id
         WHERE l.shop_id = ?
         ORDER BY l.received_at DESC
         LIMIT 20'
    );
    $logsStmt->execute([$shopId]);
    $logs = $logsStmt->fetchAll();

    $pendingStmt = $pdo->prepare(
        'SELECT p.id, p.method, p.provider_reference, p.amount, p.status, p.created_at,
                o.order_number, o.customer_name, o.customer_phone
         FROM pf_payments p
         JOIN pf_orders o ON o.id = p.order_id
         WHERE p.shop_id = ? AND p.status IN ("pending", "initiated")
         ORDER BY p.created_at DESC
         LIMIT 20'
    );
    $pendingStmt->execute([$shopId]);
    $pending = $pendingStmt->fetchAll();

    echo json_encode([
        'ok' => true,
        'logs' => $logs,
        'pending_payments' => $pending,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

// Accept JSON body (Android SMS Forwarder / MacroDroid / Telecom app) OR standard form-data
$contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
$payload = [];
if (str_contains($contentType, 'application/json')) {
    $rawBody = file_get_contents('php://input');
    $decoded = is_string($rawBody) ? json_decode($rawBody, true) : null;
    if (is_array($decoded)) {
        $payload = $decoded;
    }
} else {
    $payload = $_POST;
}

// Common SMS Forwarder field aliases
$rawMessage = trim((string)(
    $payload['message']
    ?? $payload['text']
    ?? $payload['sms']
    ?? $payload['body']
    ?? $payload['content']
    ?? $payload['msg']
    ?? ''
));
$rawSender = trim((string)(
    $payload['sender']
    ?? $payload['from']
    ?? $payload['address']
    ?? $payload['title']
    ?? ''
));

if ($rawMessage === '') {
    http_response_code(422);
    echo json_encode([
        'ok' => false,
        'error' => 'SMS টেক্সট (message) খালি রয়েছে।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$result = pf_sms_ingest_and_match($pdo, $shopId, $rawMessage, $rawSender);
if (!$result['ok'] && ($result['status'] ?? '') === 'error') {
    http_response_code(500);
}
echo json_encode($result, JSON_UNESCAPED_UNICODE);
