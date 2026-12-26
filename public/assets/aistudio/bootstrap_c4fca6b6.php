<?php
declare(strict_types=1);

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    http_response_code(500);
    exit('PrintFlow setup incomplete: config.php missing.');
}
$config = require $configFile;
date_default_timezone_set($config['app']['timezone'] ?? 'Asia/Dhaka');

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_name('PRINTFLOWSESSID');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/print/',
        'secure' => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

$storage = rtrim((string)$config['app']['storage_path'], DIRECTORY_SEPARATOR);
if ($storage === '' || !is_dir($storage) || !is_writable($storage)) {
    http_response_code(500);
    exit('PrintFlow private storage path is missing or not writable.');
}

try {
    $db = $config['db'];
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=%s',
        $db['host'], $db['name'], $db['charset'] ?? 'utf8mb4'
    );
    $pdo = new PDO($dsn, $db['user'], $db['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
} catch (Throwable $e) {
    error_log('PrintFlow DB error: ' . $e->getMessage());
    http_response_code(500);
    exit('PrintFlow database connection failed.');
}

function h(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string {
    if (empty($_SESSION['pf_csrf'])) {
        $_SESSION['pf_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['pf_csrf'];
}

function verify_csrf(): void {
    $sent = $_POST['csrf_token'] ?? '';
    if (!is_string($sent) || !hash_equals($_SESSION['pf_csrf'] ?? '', $sent)) {
        http_response_code(419);
        exit('Invalid request token. Please reload the page.');
    }
}

function pf_config(): array {
    global $config;
    return $config;
}

function pf_db(): PDO {
    global $pdo;
    return $pdo;
}
