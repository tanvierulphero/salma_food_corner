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
$originAllowed = ($origin !== '' && in_array($origin, $allowedOrigins, true));
if ($originAllowed) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Webhook-Token, X-Requested-With');
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

pf_sms_ensure_tables($pdo);

function pf_set_sms_token_cookie(string $token): void {
    $expires = gmdate('D, d M Y H:i:s T', time() + 180 * 86400);
    header(
        'Set-Cookie: PF_SMS_TOKEN=' . rawurlencode($token)
        . '; Expires=' . $expires
        . '; Max-Age=' . (180 * 86400)
        . '; Path=/print/; HttpOnly; Secure; SameSite=None; Partitioned',
        false
    );
}

function pf_clear_sms_token_cookie(): void {
    header(
        'Set-Cookie: PF_SMS_TOKEN=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/print/; HttpOnly; Secure; SameSite=None; Partitioned',
        false
    );
}

/**
 * Parse JSON or form payload once so action routing and SMS fields work consistently.
 */
function pf_read_request_payload(): array {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        return [];
    }
    $contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
    if (str_contains($contentType, 'application/json')) {
        $rawBody = file_get_contents('php://input');
        $decoded = is_string($rawBody) ? json_decode($rawBody, true) : null;
        return is_array($decoded) ? $decoded : [];
    }
    return is_array($_POST) ? $_POST : [];
}

$payload = pf_read_request_payload();
$reqAction = trim((string)($payload['action'] ?? $_GET['action'] ?? ''));
$customHeader = trim((string)($_SERVER['HTTP_X_REQUESTED_WITH'] ?? ''));

// Handle clearing saved HttpOnly cookie token (require allowed origin or custom header against CSRF)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $reqAction === 'clear_token') {
    if (!$originAllowed && $customHeader === '') {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Forbidden request'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    pf_clear_sms_token_cookie();
    echo json_encode([
        'ok' => true,
        'saved' => false,
        'message' => 'সংরক্ষিত টোকেন মুছে ফেলা হয়েছে।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Extract bearer/webhook token reliably across LiteSpeed, Apache, Nginx, and saved HttpOnly cookie.
 * Returns ['token' => string, 'source' => 'header'|'param'|'cookie'|'none'].
 */
function pf_extract_sms_token(): array {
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
            return ['token' => $m[1], 'source' => 'header'];
        }
        return ['token' => $raw, 'source' => 'header'];
    }
    $paramTok = trim((string)($_GET['token'] ?? $_POST['token'] ?? ''));
    if ($paramTok !== '') {
        return ['token' => $paramTok, 'source' => 'param'];
    }
    $cookieTok = trim((string)($_COOKIE['PF_SMS_TOKEN'] ?? ''));
    if ($cookieTok !== '') {
        return ['token' => $cookieTok, 'source' => 'cookie'];
    }
    return ['token' => '', 'source' => 'none'];
}

$auth = pf_extract_sms_token();
$token = $auth['token'];
$authSource = $auth['source'];

if ($token === '') {
    http_response_code(401);
    echo json_encode([
        'ok' => false,
        'token_saved' => false,
        'error' => 'টোকেন পাওয়া যায়নি। print.php থেকে একটি SMS টোকেন তৈরি করে সেভ করুন।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// Guard cookie-authenticated state-changing requests against cross-site POST forgery
if ($authSource === 'cookie' && $_SERVER['REQUEST_METHOD'] === 'POST' && !$originAllowed && $customHeader === '') {
    http_response_code(403);
    echo json_encode([
        'ok' => false,
        'error' => 'নিরাপত্তার কারণে অনুরোধটি বাতিল হয়েছে।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$tokenHash = hash('sha256', $token);
$tokStmt = $pdo->prepare('SELECT id, shop_id, token_name FROM pf_sms_tokens WHERE token_hash = ? AND status = "active" LIMIT 1');
$tokStmt->execute([$tokenHash]);
$tokRow = $tokStmt->fetch();

if (!$tokRow) {
    if ($authSource === 'cookie') {
        pf_clear_sms_token_cookie();
    }
    http_response_code(403);
    echo json_encode([
        'ok' => false,
        'token_saved' => false,
        'error' => 'অবৈধ বা বাতিল করা SMS টোকেন।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$shopId = (int)$tokRow['shop_id'];

$updSeen = $pdo->prepare('UPDATE pf_sms_tokens SET last_used_at = NOW() WHERE id = ?');
$updSeen->execute([(int)$tokRow['id']]);

// POST action=save_token: persist verified token in HttpOnly; Secure cookie for 180 days
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $reqAction === 'save_token') {
    pf_set_sms_token_cookie($token);
    echo json_encode([
        'ok' => true,
        'saved' => true,
        'token_name' => (string)$tokRow['token_name'],
        'message' => 'SMS টোকেন নিরাপদে সেভ হয়েছে! এখন থেকে আর বারবার বসাতে হবে না।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST action=delete_sms_log: permanently delete a single SMS log row from cPanel pf_sms_logs
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $reqAction === 'delete_sms_log') {
    $logId = (int)($payload['log_id'] ?? 0);
    if ($logId <= 0) {
        http_response_code(422);
        echo json_encode([
            'ok' => false,
            'error' => 'অবৈধ SMS লগ আইডি।',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $delStmt = $pdo->prepare('DELETE FROM pf_sms_logs WHERE id = ? AND shop_id = ?');
    $delStmt->execute([$logId, $shopId]);
    echo json_encode([
        'ok' => true,
        'deleted' => $delStmt->rowCount() > 0,
        'message' => 'পেমেন্ট SMS লগটি cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST action=clear_sms_logs: permanently delete all SMS logs for this shop from cPanel pf_sms_logs
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $reqAction === 'clear_sms_logs') {
    $delStmt = $pdo->prepare('DELETE FROM pf_sms_logs WHERE shop_id = ?');
    $delStmt->execute([$shopId]);
    $count = $delStmt->rowCount();
    echo json_encode([
        'ok' => true,
        'deleted_count' => $count,
        'message' => "সকল ({$count}টি) পেমেন্ট SMS লগ cPanel ডাটাবেজ থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।",
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

function pf_normalize_bd_phone(string $raw): string {
    $bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    $enDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    $ascii = str_replace($bnDigits, $enDigits, trim($raw));
    $digits = preg_replace('/\D+/', '', $ascii) ?? '';
    if (str_starts_with($digits, '8801')) {
        $digits = substr($digits, 2);
    } elseif (str_starts_with($digits, '88') && strlen($digits) > 11) {
        $digits = substr($digits, 2);
    } elseif (str_starts_with($digits, '1') && strlen($digits) === 10) {
        $digits = '0' . $digits;
    }
    return substr($digits, 0, 11);
}

// GET ?action=print_customers: return deduplicated customers from pf_orders & pf_customers
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $reqAction === 'print_customers') {
    $customerMap = [];

    $addPrintEntry = static function (
        string $rawName,
        string $rawPhone,
        string $orderDate,
        string $orderNumber,
        string $note
    ) use (&$customerMap): void {
        $cleanName = trim($rawName);
        $normPhone = pf_normalize_bd_phone($rawPhone);
        if ($cleanName === '' && $normPhone === '') {
            return;
        }
        $key = ($normPhone !== '' && strlen($normPhone) >= 8)
            ? ('phone:' . $normPhone)
            : ('name:' . (function_exists('mb_strtolower') ? mb_strtolower($cleanName, 'UTF-8') : strtolower($cleanName)));

        if (!isset($customerMap[$key])) {
            $customerMap[$key] = [
                'name' => $cleanName !== '' ? $cleanName : $normPhone,
                'phone' => $normPhone,
                'orderCount' => 1,
                'lastOrderDate' => $orderDate !== '' ? $orderDate : null,
                'lastOrderNumber' => $orderNumber !== '' ? $orderNumber : null,
                'note' => $note !== '' ? $note : null,
            ];
            return;
        }

        $customerMap[$key]['orderCount']++;
        if ($customerMap[$key]['name'] === $customerMap[$key]['phone'] && $cleanName !== '') {
            $customerMap[$key]['name'] = $cleanName;
        }
        if ($orderDate !== '' && ($customerMap[$key]['lastOrderDate'] === null || $orderDate > $customerMap[$key]['lastOrderDate'])) {
            $customerMap[$key]['lastOrderDate'] = $orderDate;
            if ($orderNumber !== '') {
                $customerMap[$key]['lastOrderNumber'] = $orderNumber;
            }
        }
        if ($customerMap[$key]['note'] === null && $note !== '') {
            $customerMap[$key]['note'] = $note;
        }
    };

    try {
        try {
            $ordStmt = $pdo->prepare(
                'SELECT customer_name, customer_phone, order_number, COALESCE(customer_note, "") AS customer_note, DATE(created_at) AS order_date
                 FROM pf_orders
                 WHERE shop_id = ?
                 ORDER BY created_at DESC, id DESC
                 LIMIT 1000'
            );
            $ordStmt->execute([$shopId]);
        } catch (Throwable $colErr) {
            $ordStmt = $pdo->prepare(
                'SELECT customer_name, customer_phone, order_number, "" AS customer_note, DATE(created_at) AS order_date
                 FROM pf_orders
                 WHERE shop_id = ?
                 ORDER BY created_at DESC, id DESC
                 LIMIT 1000'
            );
            $ordStmt->execute([$shopId]);
        }

        foreach ($ordStmt->fetchAll() as $row) {
            $addPrintEntry(
                (string)($row['customer_name'] ?? ''),
                (string)($row['customer_phone'] ?? ''),
                (string)($row['order_date'] ?? ''),
                (string)($row['order_number'] ?? ''),
                (string)($row['customer_note'] ?? '')
            );
        }

        $custStmt = $pdo->prepare(
            'SELECT name, phone, DATE(created_at) AS created_date
             FROM pf_customers
             WHERE shop_id = ? AND TRIM(phone) <> ""
             ORDER BY created_at DESC, id DESC
             LIMIT 500'
        );
        $custStmt->execute([$shopId]);
        foreach ($custStmt->fetchAll() as $crow) {
            $norm = pf_normalize_bd_phone((string)($crow['phone'] ?? ''));
            if ($norm === '' || strlen($norm) < 8) {
                continue;
            }
            $k = 'phone:' . $norm;
            if (!isset($customerMap[$k])) {
                $addPrintEntry(
                    (string)($crow['name'] ?? ''),
                    $norm,
                    (string)($crow['created_date'] ?? ''),
                    '',
                    ''
                );
            }
        }
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'error' => 'প্রিন্ট কাস্টমার তালিকা লোড করা যায়নি।',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $customersList = array_values($customerMap);
    echo json_encode([
        'ok' => true,
        'token_saved' => ($authSource === 'cookie'),
        'token_name' => (string)$tokRow['token_name'],
        'total' => count($customersList),
        'customers' => $customersList,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// GET: return saved-token metadata, recent SMS logs & pending payment orders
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
        'token_saved' => ($authSource === 'cookie'),
        'token_name' => (string)$tokRow['token_name'],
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
