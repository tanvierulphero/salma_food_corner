<?php
/**
 * ============================================================================
 * সালমা ফুড কর্ণার (Salma Food Corner) - cPanel phpMyAdmin & MySQL API (api.php)
 * ============================================================================
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Cache-Control, X-BazarPay-Timestamp, X-BazarPay-Signature');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// cPanel MySQL কনফিগারেশন: সোর্স কোডে পাসওয়ার্ড হার্ডকোড না করে সার্ভার Environment Variables অথবা বাইরের salma_db_config.php / db_config.php থেকে লোড হয়
$DB_HOST = getenv('DB_HOST') ?: ($_SERVER['DB_HOST'] ?? 'localhost');
$DB_NAME = getenv('DB_NAME') ?: ($_SERVER['DB_NAME'] ?? '');
$DB_USER = getenv('DB_USER') ?: ($_SERVER['DB_USER'] ?? '');
$DB_PASS = getenv('DB_PASS') !== false ? (string)getenv('DB_PASS') : (isset($_SERVER['DB_PASS']) ? (string)$_SERVER['DB_PASS'] : '');

// public_html অথবা তার উপরের ফোল্ডারে .env থাকলে সেটি থেকেও DB_HOST/DB_NAME/DB_USER/DB_PASS ও BAZARPAY_SECRET পড়া
$configSource = ($DB_NAME !== '' && $DB_USER !== '') ? 'env' : 'none';
foreach ([dirname(__DIR__) . '/.env', __DIR__ . '/.env'] as $envCandidate) {
    if (@is_file($envCandidate) && @is_readable($envCandidate)) {
        $envLines = @file($envCandidate, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($envLines)) {
            $loadedFromEnv = false;
            foreach ($envLines as $line) {
                $trimmed = trim($line);
                if ($trimmed === '' || $trimmed[0] === '#' || strpos($trimmed, '=') === false) continue;
                list($ek, $ev) = explode('=', $trimmed, 2);
                $ek = trim($ek);
                $ev = trim($ev, " \t\n\r\0\x0B\"'");
                if ($ek === 'DB_HOST' && $ev !== '') $DB_HOST = $ev;
                if ($ek === 'DB_NAME' && $DB_NAME === '' && $ev !== '') { $DB_NAME = $ev; $loadedFromEnv = true; }
                if ($ek === 'DB_USER' && $DB_USER === '' && $ev !== '') { $DB_USER = $ev; $loadedFromEnv = true; }
                if ($ek === 'DB_PASS' && $DB_PASS === '' && $ev !== '') $DB_PASS = $ev;
                if ($ek === 'BAZARPAY_SECRET' && $ev !== '' && !getenv('BAZARPAY_SECRET')) {
                    @putenv("BAZARPAY_SECRET=$ev");
                }
            }
            if ($loadedFromEnv && $configSource === 'none') {
                $configSource = ($envCandidate === __DIR__ . '/.env') ? 'local_env' : 'parent_env';
            }
        }
    }
}

// BazarPay ওয়েবহুক সিক্রেট ও পেমেন্ট রিসিভার নম্বর (চাইলে সার্ভার env অথবা public_html/db_config.php ফাইলে পরিবর্তন করতে পারেন)
$BAZARPAY_SECRET = getenv('BAZARPAY_SECRET') ?: 'bp_test_e4f767322bc64af2';
$BAZARPAY_RECEIVER_NUMBERS = [
    'BKASH'     => '01840684615',
    'NAGAD'     => '01840684615',
    'ROCKET'    => '01840684615',
    'BANGLA_QR' => '01840684615',
];

$inlineDbHost = '';
$inlineDbName = '';
$inlineDbUser = '';
$inlineDbPass = '';

// db_config লোড ও ভ্যালিডেশন (হোম/উপরের ফোল্ডার ও public_html সব নিরাপদ লোকেশন চেক করে এবং নষ্ট ফাইল অটো-স্কিপ/রিপেয়ার করে)
$configFileLocal = __DIR__ . '/db_config.php';
$configFileLocalAlt = __DIR__ . '/salma_db_config.php';
$configFileParent = dirname(__DIR__) . '/salma_db_config.php';
$configFileParentAlt = dirname(__DIR__) . '/db_config.php';
$configFileGrandParent = dirname(dirname(__DIR__)) . '/salma_db_config.php';
$homeDir = getenv('HOME') ?: ($_SERVER['HOME'] ?? '');

function isValidDbConfigValues($host, $name, $user) {
    $host = trim((string)$host);
    $name = trim((string)$name);
    $user = trim((string)$user);
    if ($name === '' || $user === '' || $name === 'cpaneluser_salmafood') return false;
    if ($host === '') $host = 'localhost';
    foreach ([$host, $name, $user] as $val) {
        if (strpos($val, 'var_export') !== false || strpos($val, '$DB_') !== false || strpos($val, '<?') !== false) {
            return false;
        }
    }
    if (!preg_match('/^[a-zA-Z0-9._:\-]+$/', $host)) return false;
    return true;
}

function loadDbConfigFromFile($filePath) {
    if (!$filePath || !@is_file($filePath) || !@is_readable($filePath)) return null;
    $rawText = @file_get_contents($filePath);
    if (!is_string($rawText) || strpos($rawText, 'var_export(') !== false) {
        return null;
    }

    $DB_HOST = '';
    $DB_NAME = '';
    $DB_USER = '';
    $DB_PASS = '';
    $db_host = '';
    $db_name = '';
    $db_user = '';
    $db_pass = '';

    @ob_start();
    @include $filePath;
    @ob_end_clean();

    $host = $DB_HOST !== '' ? $DB_HOST : ($db_host !== '' ? $db_host : (defined('DB_HOST') ? (string)constant('DB_HOST') : 'localhost'));
    $name = $DB_NAME !== '' ? $DB_NAME : ($db_name !== '' ? $db_name : (defined('DB_NAME') ? (string)constant('DB_NAME') : ''));
    $user = $DB_USER !== '' ? $DB_USER : ($db_user !== '' ? $db_user : (defined('DB_USER') ? (string)constant('DB_USER') : ''));
    $pass = $DB_PASS !== '' ? $DB_PASS : ($db_pass !== '' ? $db_pass : (defined('DB_PASS') ? (string)constant('DB_PASS') : ''));

    if (!isValidDbConfigValues($host, $name, $user)) {
        return null;
    }
    return [
        'host' => trim((string)$host) ?: 'localhost',
        'name' => trim((string)$name),
        'user' => trim((string)$user),
        'pass' => (string)$pass,
    ];
}

if (!isValidDbConfigValues($DB_HOST, $DB_NAME, $DB_USER)) {
    $candidates = [
        ['label' => 'parent_salma_db_config', 'path' => $configFileParent],
        ['label' => 'parent_db_config', 'path' => $configFileParentAlt],
        ['label' => 'grandparent_salma_db_config', 'path' => $configFileGrandParent],
        ['label' => 'local_salma_db_config', 'path' => $configFileLocalAlt],
        ['label' => 'local_db_config', 'path' => $configFileLocal],
    ];
    if ($homeDir !== '') {
        array_splice($candidates, 3, 0, [
            ['label' => 'home_salma_db_config', 'path' => rtrim($homeDir, '/\\') . '/salma_db_config.php'],
        ]);
    }

    $localCfg = loadDbConfigFromFile($configFileLocal);
    foreach ($candidates as $cand) {
        $cfg = loadDbConfigFromFile($cand['path']);
        if ($cfg !== null) {
            $DB_HOST = $cfg['host'];
            $DB_NAME = $cfg['name'];
            $DB_USER = $cfg['user'];
            $DB_PASS = $cfg['pass'];
            $configSource = $cand['label'];
            // নষ্ট বা অনুপস্থিত লোকাল db_config.php স্বয়ংক্রিয়ভাবে রিপেয়ার করা
            if ($cand['path'] !== $configFileLocal && $localCfg === null) {
                @copy($cand['path'], $configFileLocal);
                @chmod($configFileLocal, 0600);
            }
            if ($cand['path'] !== $configFileParent && !@file_exists($configFileParent)) {
                @copy($cand['path'], $configFileParent);
                @chmod($configFileParent, 0600);
            }
            break;
        }
    }
}

// যদি ইউজার সরাসরি api.php ফাইলের উপরে ডাটাবেস তথ্য বসিয়ে থাকেন, তবে সেটি প্রাধান্য পাবে এবং স্বয়ংক্রিয়ভাবে ব্যাকআপ হয়ে থাকবে
if (isValidDbConfigValues($inlineDbHost ?: 'localhost', $inlineDbName, $inlineDbUser)) {
    $DB_HOST = $inlineDbHost ?: 'localhost';
    $DB_NAME = $inlineDbName;
    $DB_USER = $inlineDbUser;
    $DB_PASS = $inlineDbPass;

    $autoPhpConfig = "<?php\n"
        . "\$DB_HOST = " . var_export($DB_HOST, true) . ";\n"
        . "\$DB_NAME = " . var_export($DB_NAME, true) . ";\n"
        . "\$DB_USER = " . var_export($DB_USER, true) . ";\n"
        . "\$DB_PASS = " . var_export($DB_PASS, true) . ";\n";
    @file_put_contents($configFileLocal, $autoPhpConfig, LOCK_EX);
    @chmod($configFileLocal, 0600);
    @file_put_contents($configFileParent, $autoPhpConfig, LOCK_EX);
    @chmod($configFileParent, 0600);
}

// সার্ভারের ফাইল-বেসড ব্যাকআপ ডাটাবেস (public_html এবং parent ফোল্ডারে দ্বৈত ব্যাকআপ)
$serverDbFile = __DIR__ . '/salma_server_db.json';
$serverDbFileBackup = dirname(__DIR__) . '/salma_server_db.json';
$uploadsDirLocal = __DIR__ . '/uploads';
$uploadsDirBackup = dirname(__DIR__) . '/salma_uploads';

if (!is_dir($uploadsDirLocal)) {
    @mkdir($uploadsDirLocal, 0755, true);
}
if (!is_dir($uploadsDirBackup)) {
    @mkdir($uploadsDirBackup, 0755, true);
}

// যদি Git/FTP ডিপ্লয়ের কারণে public_html/uploads থেকে কোনো ছবি মুছে যায়, ব্যাকআপ ফোল্ডার থেকে স্বয়ংক্রিয়ভাবে রিস্টোর করবে
if (is_dir($uploadsDirBackup) && is_dir($uploadsDirLocal)) {
    $backupFiles = @scandir($uploadsDirBackup);
    if (is_array($backupFiles)) {
        foreach ($backupFiles as $bf) {
            if ($bf === '.' || $bf === '..') continue;
            $src = $uploadsDirBackup . '/' . $bf;
            $dst = $uploadsDirLocal . '/' . $bf;
            if (is_file($src) && !file_exists($dst)) {
                @copy($src, $dst);
            }
        }
    }
}

function isNonEmptyVal($val) {
    if ($val === null || $val === '') return false;
    if (is_array($val)) return count($val) > 0;
    if (is_string($val)) {
        $t = trim($val);
        return $t !== '' && $t !== '[]' && $t !== '{}' && $t !== 'null';
    }
    return true;
}

function readSingleJsonFile($file) {
    if (!file_exists($file)) return [];
    $content = @file_get_contents($file);
    if (!$content) return [];
    $decoded = json_decode($content, true);
    return is_array($decoded) ? $decoded : [];
}

function readServerDbFile($localFile, $backupFile = null) {
    $localData = readSingleJsonFile($localFile);
    $backupData = $backupFile ? readSingleJsonFile($backupFile) : [];

    if (empty($localData) && !empty($backupData)) {
        $encoded = json_encode((object)$backupData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        @file_put_contents($localFile, $encoded, LOCK_EX);
        @chmod($localFile, 0644);
        return $backupData;
    }

    if (!empty($backupData)) {
        $localMeta = (isset($localData['_salma_meta']) && is_array($localData['_salma_meta'])) ? $localData['_salma_meta'] : [];
        $backupMeta = (isset($backupData['_salma_meta']) && is_array($backupData['_salma_meta'])) ? $backupData['_salma_meta'] : [];
        $healed = false;

        foreach ($backupData as $k => $v) {
            if ($k === '_salma_meta') continue;
            $localTs = isset($localMeta[$k]) ? floatval($localMeta[$k]) : 0;
            $backupTs = isset($backupMeta[$k]) ? floatval($backupMeta[$k]) : 0;

            if (!array_key_exists($k, $localData) || $backupTs > $localTs) {
                $localData[$k] = $v;
                if ($backupTs > 0) {
                    $localMeta[$k] = $backupTs;
                }
                $healed = true;
            }
        }
        if (!empty($localMeta)) {
            $localData['_salma_meta'] = $localMeta;
        }
        if ($healed) {
            $encoded = json_encode((object)$localData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
            @file_put_contents($localFile, $encoded, LOCK_EX);
            @chmod($localFile, 0644);
        }
    }
    return $localData;
}

function writeServerDbFile($localFile, $data, $backupFile = null) {
    $encoded = json_encode((object)$data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    @file_put_contents($localFile, $encoded, LOCK_EX);
    @chmod($localFile, 0644);
    if ($backupFile) {
        @file_put_contents($backupFile, $encoded, LOCK_EX);
    }
}

function safeSubstr($str, $len) {
    $s = (string)$str;
    if (function_exists('mb_substr')) {
        return mb_substr($s, 0, $len, 'UTF-8');
    }
    return substr($s, 0, $len);
}

@mysqli_report(MYSQLI_REPORT_OFF);
$conn = null;
$mysqlConnected = false;
$mysqlError = null;

if (isValidDbConfigValues($DB_HOST ?: 'localhost', $DB_NAME, $DB_USER)) {
    $hostsToTry = [$DB_HOST ?: 'localhost'];
    if (($DB_HOST ?: 'localhost') === 'localhost') {
        $hostsToTry[] = '127.0.0.1';
    }
    foreach ($hostsToTry as $tryHost) {
        try {
            $conn = @new mysqli($tryHost, $DB_USER, $DB_PASS, $DB_NAME);
            if ($conn && !$conn->connect_error) {
                @$conn->set_charset('utf8mb4');
                @$conn->query("SET SESSION sql_mode = ''");
                $mysqlConnected = true;
                $mysqlError = null;
                break;
            } else {
                $mysqlError = $conn ? $conn->connect_error : 'MySQL connection failed';
            }
        } catch (\Throwable $e) {
            $mysqlConnected = false;
            $mysqlError = $e->getMessage();
        }
    }
} else {
    $mysqlError = 'cPanel-এ salma_db_config.php অথবা public_html/db_config.php ফাইলে সঠিক Database Name, Username ও Password পাওয়া যায়নি।';
}

function ensureColumn($conn, $table, $column, $definition) {
    $res = @$conn->query("SHOW COLUMNS FROM `$table` LIKE '$column'");
    if ($res && $res->num_rows === 0) {
        @$conn->query("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }
}

function initMysqlTables($conn) {
    if (!$conn) return;

    $conn->query("CREATE TABLE IF NOT EXISTS `salma_app_store` (
      `store_key` varchar(100) NOT NULL,
      `store_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
      `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (`store_key`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    @$conn->query("ALTER TABLE `salma_app_store` MODIFY `store_value` LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;");

    $conn->query("CREATE TABLE IF NOT EXISTS `menu_items` (
      `id` varchar(64) NOT NULL,
      `name_bn` varchar(255) NOT NULL,
      `name_en` varchar(255) DEFAULT NULL,
      `category` varchar(50) NOT NULL DEFAULT 'popular',
      `price` decimal(10,2) NOT NULL DEFAULT 0.00,
      `original_price` decimal(10,2) DEFAULT NULL,
      `image` longtext,
      `rating` decimal(3,1) DEFAULT 5.0,
      `reviews_count` int(11) DEFAULT 1,
      `description_bn` text,
      `description_en` text,
      `spicy_level` tinyint(4) DEFAULT 1,
      `is_veg` tinyint(1) DEFAULT 0,
      `is_bundle` tinyint(1) DEFAULT 0,
      `bundle_items` text,
      `bundle_savings` decimal(10,2) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    @$conn->query("ALTER TABLE `menu_items` MODIFY `image` LONGTEXT;");
    @$conn->query("ALTER TABLE `menu_items` MODIFY `category` varchar(100) NOT NULL DEFAULT 'popular';");
    ensureColumn($conn, 'menu_items', 'is_bundle', "tinyint(1) DEFAULT 0");
    ensureColumn($conn, 'menu_items', 'bundle_items', "text");
    ensureColumn($conn, 'menu_items', 'bundle_savings', "decimal(10,2) DEFAULT NULL");

    $conn->query("CREATE TABLE IF NOT EXISTS `orders` (
      `id` varchar(64) NOT NULL,
      `customer_name` varchar(255) NOT NULL,
      `phone` varchar(30) NOT NULL,
      `address` text NOT NULL,
      `items_json` longtext NOT NULL,
      `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `discount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `advance_paid` decimal(10,2) NOT NULL DEFAULT 0.00,
      `due_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `payment_method` varchar(100) DEFAULT NULL,
      `advance_payment_method` varchar(50) DEFAULT 'bKash',
      `transaction_id` varchar(100) DEFAULT NULL,
      `payment_status` varchar(100) DEFAULT NULL,
      `status` varchar(50) NOT NULL DEFAULT 'Placed',
      `order_date` varchar(30) NOT NULL,
      `created_at_str` varchar(50) DEFAULT NULL,
      `loyalty_points_earned` int(11) DEFAULT 0,
      `delivery_distance_km` decimal(6,2) DEFAULT NULL,
      `is_free_delivery` tinyint(1) DEFAULT 0,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    @$conn->query("ALTER TABLE `orders` MODIFY `items_json` LONGTEXT NOT NULL;");
    @$conn->query("ALTER TABLE `orders` MODIFY `status` varchar(50) NOT NULL DEFAULT 'Placed';");
    @$conn->query("ALTER TABLE `orders` MODIFY `order_date` varchar(30) NOT NULL;");
    @$conn->query("ALTER TABLE `orders` MODIFY `payment_method` varchar(100) DEFAULT NULL;");
    @$conn->query("ALTER TABLE `orders` MODIFY `advance_payment_method` varchar(50) DEFAULT 'bKash';");
    @$conn->query("ALTER TABLE `orders` MODIFY `payment_status` varchar(100) DEFAULT NULL;");
    ensureColumn($conn, 'orders', 'advance_payment_method', "varchar(50) DEFAULT 'bKash'");
    ensureColumn($conn, 'orders', 'transaction_id', "varchar(100) DEFAULT NULL");
    ensureColumn($conn, 'orders', 'payment_status', "varchar(100) DEFAULT NULL");
    ensureColumn($conn, 'orders', 'created_at_str', "varchar(50) DEFAULT NULL");
    ensureColumn($conn, 'orders', 'loyalty_points_earned', "int(11) DEFAULT 0");
    ensureColumn($conn, 'orders', 'delivery_distance_km', "decimal(6,2) DEFAULT NULL");
    ensureColumn($conn, 'orders', 'is_free_delivery', "tinyint(1) DEFAULT 0");

    $conn->query("CREATE TABLE IF NOT EXISTS `ledger_entries` (
      `id` varchar(64) NOT NULL,
      `voucher_no` varchar(64) NOT NULL,
      `type` enum('income','expense') NOT NULL,
      `category` varchar(255) NOT NULL,
      `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `entry_date` varchar(30) NOT NULL,
      `payment_method` varchar(100) NOT NULL DEFAULT 'Cash',
      `note` text,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    @$conn->query("ALTER TABLE `ledger_entries` MODIFY `entry_date` varchar(30) NOT NULL;");
    @$conn->query("ALTER TABLE `ledger_entries` MODIFY `payment_method` varchar(100) NOT NULL DEFAULT 'Cash';");

    $conn->query("CREATE TABLE IF NOT EXISTS `due_entries` (
      `id` varchar(64) NOT NULL,
      `voucher_no` varchar(64) NOT NULL,
      `customer_name` varchar(255) NOT NULL,
      `customer_phone` varchar(30) NOT NULL,
      `order_id` varchar(64) DEFAULT NULL,
      `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `due_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `entry_date` varchar(20) NOT NULL,
      `due_date` varchar(20) DEFAULT NULL,
      `items_description` text,
      `status` varchar(30) NOT NULL DEFAULT 'unpaid',
      `payments_json` longtext,
      `note` text,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    @$conn->query("ALTER TABLE `due_entries` MODIFY `payments_json` LONGTEXT;");
    @$conn->query("ALTER TABLE `due_entries` MODIFY `entry_date` varchar(30) NOT NULL;");
    @$conn->query("ALTER TABLE `due_entries` MODIFY `due_date` varchar(30) DEFAULT NULL;");
    @$conn->query("ALTER TABLE `due_entries` MODIFY `status` varchar(30) NOT NULL DEFAULT 'unpaid';");
    ensureColumn($conn, 'due_entries', 'order_id', "varchar(64) DEFAULT NULL");
    ensureColumn($conn, 'due_entries', 'due_date', "varchar(20) DEFAULT NULL");
    ensureColumn($conn, 'due_entries', 'payments_json', "longtext");
    ensureColumn($conn, 'due_entries', 'note', "text");

    $conn->query("CREATE TABLE IF NOT EXISTS `customers` (
      `phone` varchar(30) NOT NULL,
      `name` varchar(255) NOT NULL,
      `address` text,
      `loyalty_points` int(11) NOT NULL DEFAULT 0,
      `registered_at` varchar(50) DEFAULT NULL,
      `total_orders` int(11) NOT NULL DEFAULT 0,
      `total_spent` decimal(10,2) NOT NULL DEFAULT 0.00,
      `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (`phone`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `bazarpay_transactions` (
      `trx_id` varchar(100) NOT NULL,
      `amount_bdt` decimal(10,2) NOT NULL DEFAULT 0.00,
      `gateway` varchar(50) NOT NULL DEFAULT 'bKash',
      `sender_wallet` varchar(64) DEFAULT NULL,
      `claimed` tinyint(1) NOT NULL DEFAULT 0,
      `claimed_order_id` varchar(64) DEFAULT NULL,
      `raw_payload` longtext,
      `received_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      `claimed_at` timestamp NULL DEFAULT NULL,
      PRIMARY KEY (`trx_id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `bazarpay_sessions` (
      `payment_id` varchar(100) NOT NULL,
      `order_id` varchar(64) NOT NULL,
      `amount_bdt` decimal(10,2) NOT NULL DEFAULT 0.00,
      `customer_name` varchar(255) DEFAULT 'Customer',
      `gateway` varchar(50) NOT NULL DEFAULT 'BKASH',
      `status` varchar(30) NOT NULL DEFAULT 'PENDING',
      `trx_id` varchar(100) DEFAULT NULL,
      `receiver_numbers_json` text,
      `created_at_ms` bigint(20) NOT NULL DEFAULT 0,
      `paid_at_ms` bigint(20) DEFAULT NULL,
      PRIMARY KEY (`payment_id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `personal_sources` (
      `id` varchar(64) NOT NULL,
      `name` varchar(255) NOT NULL,
      `kind` varchar(32) NOT NULL DEFAULT 'business',
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `personal_ledger` (
      `id` varchar(64) NOT NULL,
      `type` varchar(32) NOT NULL,
      `source_id` varchar(64) NOT NULL,
      `person` varchar(64) NOT NULL,
      `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `category` varchar(255) DEFAULT NULL,
      `entry_date` varchar(32) NOT NULL,
      `note` text,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_inventory` (
      `id` varchar(64) NOT NULL,
      `name` varchar(255) NOT NULL,
      `category` varchar(100) NOT NULL,
      `purchase_price` decimal(10,2) NOT NULL DEFAULT 0.00,
      `selling_price` decimal(10,2) NOT NULL DEFAULT 0.00,
      `stock` int(11) NOT NULL DEFAULT 0,
      `low_stock_alert` int(11) NOT NULL DEFAULT 5,
      `updated_at_ms` bigint(20) DEFAULT NULL,
      `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_transactions` (
      `id` varchar(64) NOT NULL,
      `kind` varchar(32) NOT NULL,
      `title` varchar(255) NOT NULL,
      `category` varchar(100) DEFAULT NULL,
      `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `quantity` int(11) DEFAULT NULL,
      `unit_cost` decimal(10,2) DEFAULT NULL,
      `inventory_id` varchar(64) DEFAULT NULL,
      `tool_name` varchar(128) DEFAULT NULL,
      `commission_type` varchar(128) DEFAULT NULL,
      `operator_name` varchar(64) DEFAULT NULL,
      `service_type` varchar(128) DEFAULT NULL,
      `entry_date` varchar(32) NOT NULL,
      `note` text,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    ensureColumn($conn, 'telecom_transactions', 'commission_type', "varchar(128) DEFAULT NULL");
    ensureColumn($conn, 'telecom_transactions', 'operator_name', "varchar(64) DEFAULT NULL");
    ensureColumn($conn, 'telecom_transactions', 'service_type', "varchar(128) DEFAULT NULL");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_baki` (
      `id` varchar(64) NOT NULL,
      `customer_name` varchar(255) NOT NULL,
      `phone` varchar(32) DEFAULT NULL,
      `address` varchar(255) DEFAULT NULL,
      `description` text,
      `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `due_date` varchar(32) DEFAULT NULL,
      `entry_date` varchar(32) NOT NULL,
      `payments_json` longtext,
      `entries_json` longtext,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    ensureColumn($conn, 'telecom_baki', 'address', "varchar(255) DEFAULT NULL");
    ensureColumn($conn, 'telecom_baki', 'entries_json', "longtext");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_loans` (
      `id` varchar(64) NOT NULL,
      `lender_name` varchar(255) NOT NULL,
      `lender_type` varchar(64) NOT NULL,
      `principal_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `total_payable` decimal(10,2) NOT NULL DEFAULT 0.00,
      `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `installment_type` varchar(64) NOT NULL,
      `start_date` varchar(32) NOT NULL,
      `note` text,
      `repayments_json` longtext,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_savings_funds` (
      `id` varchar(64) NOT NULL,
      `name` varchar(255) NOT NULL,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_savings` (
      `id` varchar(64) NOT NULL,
      `fund_id` varchar(64) DEFAULT NULL,
      `fund_name` varchar(255) NOT NULL,
      `action` enum('deposit','withdraw') NOT NULL DEFAULT 'deposit',
      `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `entry_date` varchar(32) NOT NULL,
      `note` text,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

    ensureColumn($conn, 'telecom_savings', 'fund_id', "varchar(64) DEFAULT NULL");

    $conn->query("CREATE TABLE IF NOT EXISTS `telecom_losses` (
      `id` varchar(64) NOT NULL,
      `what_lost` varchar(255) NOT NULL,
      `reason` text,
      `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
      `entry_date` varchar(32) NOT NULL,
      `created_at_ms` bigint(20) DEFAULT NULL,
      `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (`id`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
}

function syncKeyToRelationalTables($conn, $rawKey, $valJson) {
    if (!$conn) return null;
    $errors = [];

    $execSql = function($sql) use ($conn, &$errors) {
        if (!$conn->query($sql) && $conn->error) {
            $errors[] = $conn->error;
        }
    };

    $key = $conn->real_escape_string($rawKey);
    $valEscaped = $conn->real_escape_string($valJson);

    $execSql("INSERT INTO `salma_app_store` (`store_key`, `store_value`)
              VALUES ('$key', '$valEscaped')
              ON DUPLICATE KEY UPDATE `store_value` = '$valEscaped'");

    $parsed = json_decode($valJson, true);
    if (is_string($parsed)) {
        $parsed = json_decode($parsed, true);
    }
    if (!is_array($parsed)) return !empty($errors) ? implode(' | ', $errors) : null;

    if ($rawKey === 'salma_menu_items') {
        $execSql("DELETE FROM `menu_items`");
        foreach ($parsed as $item) {
            if (!is_array($item)) continue;
            $id = $conn->real_escape_string((string)($item['id'] ?? ('food-' . uniqid())));
            $nameBn = $conn->real_escape_string((string)($item['nameBn'] ?? ''));
            $nameEn = $conn->real_escape_string((string)($item['nameEn'] ?? ''));
            $cat = $conn->real_escape_string(safeSubstr((string)($item['category'] ?? 'popular'), 95));
            $price = floatval($item['price'] ?? 0);
            $origPrice = isset($item['originalPrice']) && $item['originalPrice'] !== '' ? floatval($item['originalPrice']) : 'NULL';
            $image = $conn->real_escape_string((string)($item['image'] ?? ''));
            $rating = floatval($item['rating'] ?? 5.0);
            $reviews = intval($item['reviewsCount'] ?? 1);
            $descBn = $conn->real_escape_string((string)($item['descriptionBn'] ?? ''));
            $descEn = $conn->real_escape_string((string)($item['descriptionEn'] ?? ''));
            $spicy = intval($item['spicyLevel'] ?? 1);
            $isVeg = !empty($item['isVeg']) ? 1 : 0;
            $isBundle = !empty($item['isBundle']) ? 1 : 0;
            $bundleItems = isset($item['bundleItems']) ? "'" . $conn->real_escape_string(json_encode($item['bundleItems'], JSON_UNESCAPED_UNICODE)) . "'" : 'NULL';
            $bundleSavings = isset($item['bundleSavings']) && $item['bundleSavings'] !== '' ? floatval($item['bundleSavings']) : 'NULL';

            $execSql("REPLACE INTO `menu_items` (`id`,`name_bn`,`name_en`,`category`,`price`,`original_price`,`image`,`rating`,`reviews_count`,`description_bn`,`description_en`,`spicy_level`,`is_veg`,`is_bundle`,`bundle_items`,`bundle_savings`)
                VALUES ('$id','$nameBn','$nameEn','$cat',$price,$origPrice,'$image',$rating,$reviews,'$descBn','$descEn',$spicy,$isVeg,$isBundle,$bundleItems,$bundleSavings)");
        }
    } elseif ($rawKey === 'salma_orders') {
        $execSql("DELETE FROM `orders`");
        foreach ($parsed as $ord) {
            if (!is_array($ord)) continue;
            $id = $conn->real_escape_string((string)($ord['id'] ?? ('ORD-' . uniqid())));
            $cName = $conn->real_escape_string((string)($ord['customerName'] ?? ''));
            $phone = $conn->real_escape_string((string)($ord['phone'] ?? ''));
            $addr = $conn->real_escape_string((string)($ord['address'] ?? ''));
            $itemsJson = $conn->real_escape_string(json_encode($ord['items'] ?? [], JSON_UNESCAPED_UNICODE));
            $total = floatval($ord['totalAmount'] ?? 0);
            $disc = floatval($ord['discount'] ?? 0);
            $adv = floatval($ord['advancePaid'] ?? 0);
            $due = floatval($ord['dueAmount'] ?? 0);
            $pm = $conn->real_escape_string(safeSubstr((string)($ord['paymentMethod'] ?? ''), 95));
            $apm = $conn->real_escape_string(safeSubstr((string)($ord['advancePaymentMethod'] ?? 'bKash'), 45));
            $trx = $conn->real_escape_string((string)($ord['transactionId'] ?? ''));
            $pStat = $conn->real_escape_string((string)($ord['paymentStatus'] ?? ''));
            $stat = $conn->real_escape_string((string)($ord['status'] ?? 'Placed'));
            $oDate = $conn->real_escape_string((string)($ord['date'] ?? date('Y-m-d')));
            $cAt = $conn->real_escape_string((string)($ord['createdAt'] ?? ''));
            $pts = intval($ord['loyaltyPointsEarned'] ?? 0);
            $dist = isset($ord['deliveryDistanceKm']) && $ord['deliveryDistanceKm'] !== '' ? floatval($ord['deliveryDistanceKm']) : 'NULL';
            $free = !empty($ord['isFreeDeliveryWithin1km']) ? 1 : 0;

            $execSql("REPLACE INTO `orders` (`id`,`customer_name`,`phone`,`address`,`items_json`,`total_amount`,`discount`,`advance_paid`,`due_amount`,`payment_method`,`advance_payment_method`,`transaction_id`,`payment_status`,`status`,`order_date`,`created_at_str`,`loyalty_points_earned`,`delivery_distance_km`,`is_free_delivery`)
                VALUES ('$id','$cName','$phone','$addr','$itemsJson',$total,$disc,$adv,$due,'$pm','$apm','$trx','$pStat','$stat','$oDate','$cAt',$pts,$dist,$free)");

            if ($phone !== '' || $cName !== '') {
                $custKey = $phone !== '' ? $phone : ('ord-' . $id);
                $execSql("INSERT INTO `customers` (`phone`,`name`,`address`,`loyalty_points`,`registered_at`,`total_orders`,`total_spent`)
                    VALUES ('$custKey','$cName','$addr',$pts,'$oDate',1,$total)
                    ON DUPLICATE KEY UPDATE
                    `name` = IF(`name` = '', VALUES(`name`), `name`),
                    `address` = IF(`address` = '', VALUES(`address`), `address`)");
            }
        }
    } elseif ($rawKey === 'salma_ledger') {
        $execSql("DELETE FROM `ledger_entries`");
        foreach ($parsed as $le) {
            if (!is_array($le)) continue;
            $id = $conn->real_escape_string((string)($le['id'] ?? ('led-' . uniqid())));
            $vNo = $conn->real_escape_string((string)($le['voucherNo'] ?? ''));
            $type = ($le['type'] ?? 'income') === 'expense' ? 'expense' : 'income';
            $cat = $conn->real_escape_string((string)($le['category'] ?? ''));
            $amt = floatval($le['amount'] ?? 0);
            $eDate = $conn->real_escape_string((string)($le['date'] ?? date('Y-m-d')));
            $pm = $conn->real_escape_string(safeSubstr((string)($le['paymentMethod'] ?? 'Cash'), 95));
            $note = $conn->real_escape_string((string)($le['note'] ?? ''));

            $execSql("REPLACE INTO `ledger_entries` (`id`,`voucher_no`,`type`,`category`,`amount`,`entry_date`,`payment_method`,`note`)
                VALUES ('$id','$vNo','$type','$cat',$amt,'$eDate','$pm','$note')");
        }
    } elseif ($rawKey === 'salma_due_ledger') {
        $execSql("DELETE FROM `due_entries`");
        foreach ($parsed as $de) {
            if (!is_array($de)) continue;
            $id = $conn->real_escape_string((string)($de['id'] ?? ('due-' . uniqid())));
            $vNo = $conn->real_escape_string((string)($de['voucherNo'] ?? ''));
            $cName = $conn->real_escape_string((string)($de['customerName'] ?? ''));
            $cPhone = $conn->real_escape_string((string)($de['customerPhone'] ?? ''));
            $ordId = $conn->real_escape_string((string)($de['orderId'] ?? ''));
            $tot = floatval($de['totalAmount'] ?? 0);
            $paid = floatval($de['paidAmount'] ?? 0);
            $due = floatval($de['dueAmount'] ?? 0);
            $eDate = $conn->real_escape_string((string)($de['date'] ?? date('Y-m-d')));
            $dDate = $conn->real_escape_string((string)($de['dueDate'] ?? ''));
            $desc = $conn->real_escape_string((string)($de['itemsDescription'] ?? ''));
            $stat = in_array($de['status'] ?? '', ['unpaid','partial','paid']) ? $de['status'] : 'unpaid';
            $pJson = $conn->real_escape_string(json_encode($de['payments'] ?? [], JSON_UNESCAPED_UNICODE));
            $note = $conn->real_escape_string((string)($de['note'] ?? ''));

            $execSql("REPLACE INTO `due_entries` (`id`,`voucher_no`,`customer_name`,`customer_phone`,`order_id`,`total_amount`,`paid_amount`,`due_amount`,`entry_date`,`due_date`,`items_description`,`status`,`payments_json`,`note`)
                VALUES ('$id','$vNo','$cName','$cPhone','$ordId',$tot,$paid,$due,'$eDate','$dDate','$desc','$stat','$pJson','$note')");

            if ($cPhone !== '' || $cName !== '') {
                $custKey = $cPhone !== '' ? $cPhone : ('due-' . $id);
                $execSql("INSERT INTO `customers` (`phone`,`name`,`address`,`loyalty_points`,`registered_at`,`total_orders`,`total_spent`)
                    VALUES ('$custKey','$cName','',0,'$eDate',1,$tot)
                    ON DUPLICATE KEY UPDATE
                    `name` = IF(`name` = '', VALUES(`name`), `name`)");
            }
        }
    } elseif ($rawKey === 'salma_customers') {
        foreach ($parsed as $phoneKey => $cust) {
            if (!is_array($cust)) continue;
            $phone = $conn->real_escape_string((string)($cust['phone'] ?? $phoneKey));
            if ($phone === '') continue;
            $name = $conn->real_escape_string((string)($cust['name'] ?? ''));
            $addr = $conn->real_escape_string((string)($cust['address'] ?? ''));
            $pts = intval($cust['loyaltyPoints'] ?? 0);
            $reg = $conn->real_escape_string((string)($cust['registeredAt'] ?? ''));
            $tOrd = intval($cust['totalOrders'] ?? 0);
            $tSpent = floatval($cust['totalSpent'] ?? 0);

            $execSql("REPLACE INTO `customers` (`phone`,`name`,`address`,`loyalty_points`,`registered_at`,`total_orders`,`total_spent`)
                VALUES ('$phone','$name','$addr',$pts,'$reg',$tOrd,$tSpent)");
        }
    } elseif ($rawKey === 'salma_personal_sources') {
        $execSql("DELETE FROM `personal_sources`");
        foreach ($parsed as $src) {
            if (!is_array($src)) continue;
            $id = $conn->real_escape_string((string)($src['id'] ?? ('src-' . uniqid())));
            $name = $conn->real_escape_string((string)($src['name'] ?? ''));
            $kind = $conn->real_escape_string((string)($src['kind'] ?? 'business'));
            $execSql("REPLACE INTO `personal_sources` (`id`,`name`,`kind`) VALUES ('$id','$name','$kind')");
        }
    } elseif ($rawKey === 'salma_personal_ledger') {
        $execSql("DELETE FROM `personal_ledger`");
        foreach ($parsed as $pe) {
            if (!is_array($pe)) continue;
            $id = $conn->real_escape_string((string)($pe['id'] ?? ('p-' . uniqid())));
            $type = $conn->real_escape_string((string)($pe['type'] ?? 'income'));
            $srcId = $conn->real_escape_string((string)($pe['source'] ?? 'business_1'));
            $person = $conn->real_escape_string((string)($pe['person'] ?? 'Salma'));
            $amt = floatval($pe['amount'] ?? 0);
            $cat = $conn->real_escape_string((string)($pe['category'] ?? ''));
            $eDate = $conn->real_escape_string((string)($pe['date'] ?? date('Y-m-d')));
            $note = $conn->real_escape_string((string)($pe['note'] ?? ''));
            $cMs = isset($pe['createdAt']) ? intval($pe['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `personal_ledger` (`id`,`type`,`source_id`,`person`,`amount`,`category`,`entry_date`,`note`,`created_at_ms`)
                VALUES ('$id','$type','$srcId','$person',$amt,'$cat','$eDate','$note',$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_inventory') {
        $execSql("DELETE FROM `telecom_inventory`");
        foreach ($parsed as $item) {
            if (!is_array($item)) continue;
            $id = $conn->real_escape_string((string)($item['id'] ?? ('inv-' . uniqid())));
            $name = $conn->real_escape_string((string)($item['name'] ?? ''));
            $cat = $conn->real_escape_string((string)($item['category'] ?? 'অন্যান্য'));
            $buy = floatval($item['purchasePrice'] ?? 0);
            $sell = floatval($item['sellingPrice'] ?? 0);
            $stock = intval($item['stock'] ?? 0);
            $alert = intval($item['lowStockAlert'] ?? 5);
            $uMs = isset($item['updatedAt']) ? intval($item['updatedAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_inventory` (`id`,`name`,`category`,`purchase_price`,`selling_price`,`stock`,`low_stock_alert`,`updated_at_ms`)
                VALUES ('$id','$name','$cat',$buy,$sell,$stock,$alert,$uMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_transactions') {
        $execSql("DELETE FROM `telecom_transactions`");
        foreach ($parsed as $tx) {
            if (!is_array($tx)) continue;
            $id = $conn->real_escape_string((string)($tx['id'] ?? ('tx-' . uniqid())));
            $kind = $conn->real_escape_string((string)($tx['kind'] ?? 'income'));
            $title = $conn->real_escape_string((string)($tx['title'] ?? ''));
            $cat = $conn->real_escape_string((string)($tx['category'] ?? ''));
            $amt = floatval($tx['amount'] ?? 0);
            $qty = isset($tx['quantity']) && $tx['quantity'] !== '' ? intval($tx['quantity']) : 'NULL';
            $uCost = isset($tx['unitCost']) && $tx['unitCost'] !== '' ? floatval($tx['unitCost']) : 'NULL';
            $invId = isset($tx['inventoryId']) ? "'" . $conn->real_escape_string((string)$tx['inventoryId']) . "'" : 'NULL';
            $tool = isset($tx['toolName']) ? "'" . $conn->real_escape_string((string)$tx['toolName']) . "'" : 'NULL';
            $commType = isset($tx['commissionType']) && $tx['commissionType'] !== '' ? "'" . $conn->real_escape_string((string)$tx['commissionType']) . "'" : 'NULL';
            $opName = isset($tx['operatorName']) && $tx['operatorName'] !== '' ? "'" . $conn->real_escape_string((string)$tx['operatorName']) . "'" : 'NULL';
            $svcType = isset($tx['serviceType']) && $tx['serviceType'] !== '' ? "'" . $conn->real_escape_string((string)$tx['serviceType']) . "'" : 'NULL';
            $eDate = $conn->real_escape_string((string)($tx['date'] ?? date('Y-m-d')));
            $note = $conn->real_escape_string((string)($tx['note'] ?? ''));
            $cMs = isset($tx['createdAt']) ? intval($tx['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_transactions` (`id`,`kind`,`title`,`category`,`amount`,`quantity`,`unit_cost`,`inventory_id`,`tool_name`,`commission_type`,`operator_name`,`service_type`,`entry_date`,`note`,`created_at_ms`)
                VALUES ('$id','$kind','$title','$cat',$amt,$qty,$uCost,$invId,$tool,$commType,$opName,$svcType,'$eDate','$note',$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_baki') {
        $execSql("DELETE FROM `telecom_baki`");
        foreach ($parsed as $b) {
            if (!is_array($b)) continue;
            $id = $conn->real_escape_string((string)($b['id'] ?? ('baki-' . uniqid())));
            $cName = $conn->real_escape_string((string)($b['customerName'] ?? ''));
            $phone = $conn->real_escape_string((string)($b['phone'] ?? ''));
            $addr = $conn->real_escape_string((string)($b['address'] ?? ''));
            $desc = $conn->real_escape_string((string)($b['description'] ?? ''));
            $tot = floatval($b['totalAmount'] ?? 0);
            $paid = floatval($b['paidAmount'] ?? 0);
            $dDate = $conn->real_escape_string((string)($b['dueDate'] ?? ''));
            $eDate = $conn->real_escape_string((string)($b['date'] ?? date('Y-m-d')));
            $pJson = $conn->real_escape_string(json_encode($b['payments'] ?? [], JSON_UNESCAPED_UNICODE));
            $eJson = isset($b['entries']) ? "'" . $conn->real_escape_string(json_encode($b['entries'], JSON_UNESCAPED_UNICODE)) . "'" : 'NULL';
            $cMs = isset($b['createdAt']) ? intval($b['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_baki` (`id`,`customer_name`,`phone`,`address`,`description`,`total_amount`,`paid_amount`,`due_date`,`entry_date`,`payments_json`,`entries_json`,`created_at_ms`)
                VALUES ('$id','$cName','$phone','$addr','$desc',$tot,$paid,'$dDate','$eDate','$pJson',$eJson,$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_loans') {
        $execSql("DELETE FROM `telecom_loans`");
        foreach ($parsed as $l) {
            if (!is_array($l)) continue;
            $id = $conn->real_escape_string((string)($l['id'] ?? ('loan-' . uniqid())));
            $lName = $conn->real_escape_string((string)($l['lenderName'] ?? ''));
            $lType = $conn->real_escape_string((string)($l['lenderType'] ?? 'অন্যান্য'));
            $prin = floatval($l['principalAmount'] ?? 0);
            $pay = floatval($l['totalPayable'] ?? 0);
            $paid = floatval($l['paidAmount'] ?? 0);
            $inst = $conn->real_escape_string((string)($l['installmentType'] ?? 'মাসিক'));
            $sDate = $conn->real_escape_string((string)($l['startDate'] ?? date('Y-m-d')));
            $note = $conn->real_escape_string((string)($l['note'] ?? ''));
            $rJson = $conn->real_escape_string(json_encode($l['repayments'] ?? [], JSON_UNESCAPED_UNICODE));
            $cMs = isset($l['createdAt']) ? intval($l['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_loans` (`id`,`lender_name`,`lender_type`,`principal_amount`,`total_payable`,`paid_amount`,`installment_type`,`start_date`,`note`,`repayments_json`,`created_at_ms`)
                VALUES ('$id','$lName','$lType',$prin,$pay,$paid,'$inst','$sDate','$note','$rJson',$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_savings_funds') {
        $execSql("DELETE FROM `telecom_savings_funds`");
        foreach ($parsed as $sf) {
            if (!is_array($sf)) continue;
            $id = $conn->real_escape_string((string)($sf['id'] ?? ('sf-' . uniqid())));
            $name = $conn->real_escape_string((string)($sf['name'] ?? ''));
            $cMs = isset($sf['createdAt']) ? intval($sf['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_savings_funds` (`id`,`name`,`created_at_ms`)
                VALUES ('$id','$name',$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_savings') {
        $execSql("DELETE FROM `telecom_savings`");
        foreach ($parsed as $s) {
            if (!is_array($s)) continue;
            $id = $conn->real_escape_string((string)($s['id'] ?? ('sav-' . uniqid())));
            $fId = isset($s['fundId']) && $s['fundId'] !== '' ? "'" . $conn->real_escape_string((string)$s['fundId']) . "'" : 'NULL';
            $fName = $conn->real_escape_string((string)($s['fundName'] ?? ''));
            $act = ($s['action'] ?? 'deposit') === 'withdraw' ? 'withdraw' : 'deposit';
            $amt = floatval($s['amount'] ?? 0);
            $eDate = $conn->real_escape_string((string)($s['date'] ?? date('Y-m-d')));
            $note = $conn->real_escape_string((string)($s['note'] ?? ''));
            $cMs = isset($s['createdAt']) ? intval($s['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_savings` (`id`,`fund_id`,`fund_name`,`action`,`amount`,`entry_date`,`note`,`created_at_ms`)
                VALUES ('$id',$fId,'$fName','$act',$amt,'$eDate','$note',$cMs)");
        }
    } elseif ($rawKey === 'tanvir_telecom_losses') {
        $execSql("DELETE FROM `telecom_losses`");
        foreach ($parsed as $loss) {
            if (!is_array($loss)) continue;
            $id = $conn->real_escape_string((string)($loss['id'] ?? ('loss-' . uniqid())));
            $what = $conn->real_escape_string((string)($loss['whatLost'] ?? ''));
            $reason = $conn->real_escape_string((string)($loss['reason'] ?? ''));
            $amt = floatval($loss['amount'] ?? 0);
            $eDate = $conn->real_escape_string((string)($loss['date'] ?? date('Y-m-d')));
            $cMs = isset($loss['createdAt']) ? intval($loss['createdAt']) : 'NULL';
            $execSql("REPLACE INTO `telecom_losses` (`id`,`what_lost`,`reason`,`amount`,`entry_date`,`created_at_ms`)
                VALUES ('$id','$what','$reason',$amt,'$eDate',$cMs)");
        }
    }

    return !empty($errors) ? implode(' | ', array_unique($errors)) : null;
}

if ($mysqlConnected) {
    initMysqlTables($conn);
}

$rawInput = file_get_contents('php://input');
$jsonPayload = $rawInput ? json_decode($rawInput, true) : null;

$action = isset($_GET['action']) ? $_GET['action'] : (is_array($jsonPayload) && isset($jsonPayload['action']) ? $jsonPayload['action'] : 'load');

// ============================================================================
// ০.ক এডমিন প্যানেল থেকে খাবারের ছবি সরাসরি cPanel সার্ভারে আপলোড ও সেভ করা (action=upload_image)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'upload_image') {
    $binaryData = null;
    $ext = 'jpg';

    // ১) যদি multipart/form-data ($_FILES['image']) হিসেবে আসে
    if (isset($_FILES['image']) && $_FILES['image']['error'] === UPLOAD_ERR_OK) {
        $tmpName = $_FILES['image']['tmp_name'];
        $origName = $_FILES['image']['name'] ?? 'food.jpg';
        $detectedExt = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (in_array($detectedExt, ['jpg', 'jpeg', 'png', 'webp', 'gif'])) {
            $ext = $detectedExt === 'jpeg' ? 'jpg' : $detectedExt;
        }
        $binaryData = @file_get_contents($tmpName);
    } else {
        // ২) যদি JSON Base64 (imageBase64) হিসেবে আসে
        $payload = is_array($jsonPayload) ? $jsonPayload : [];
        if (!empty($payload['imageBase64'])) {
            $b64 = $payload['imageBase64'];
            if (preg_match('/^data:image\/(\w+);base64,/', $b64, $matches)) {
                $detectedExt = strtolower($matches[1]);
                if (in_array($detectedExt, ['jpg', 'jpeg', 'png', 'webp', 'gif'])) {
                    $ext = $detectedExt === 'jpeg' ? 'jpg' : $detectedExt;
                }
                $b64 = substr($b64, strpos($b64, ',') + 1);
            }
            $binaryData = base64_decode($b64);
        }
    }

    if (!$binaryData) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'ছবির ডাটা পাওয়া যায়নি।']);
        if ($conn) $conn->close();
        exit;
    }

    $fileName = 'food_' . time() . '_' . mt_rand(1000, 9999) . '.' . $ext;
    $localFilePath = $uploadsDirLocal . '/' . $fileName;
    $backupFilePath = $uploadsDirBackup . '/' . $fileName;

    $savedLocal = @file_put_contents($localFilePath, $binaryData, LOCK_EX);
    @file_put_contents($backupFilePath, $binaryData, LOCK_EX);

    if ($savedLocal !== false && file_exists($localFilePath)) {
        @chmod($localFilePath, 0644);
        $relativeUrl = 'uploads/' . $fileName;
        echo json_encode([
            'status' => 'ok',
            'savedOnDisk' => true,
            'imageUrl' => $relativeUrl,
            'message' => 'ছবিটি সফলভাবে cPanel সার্ভারের uploads/ ফোল্ডারে সেভ হয়েছে!'
        ], JSON_UNESCAPED_UNICODE);
    } else {
        $mime = $ext === 'png' ? 'image/png' : ($ext === 'webp' ? 'image/webp' : 'image/jpeg');
        $dataUri = 'data:' . $mime . ';base64,' . base64_encode($binaryData);
        echo json_encode([
            'status' => 'ok',
            'savedOnDisk' => false,
            'imageUrl' => $dataUri,
            'message' => 'ছবিটি সফলভাবে ডাটাবেসে সংরক্ষিত হয়েছে!'
        ], JSON_UNESCAPED_UNICODE);
    }
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ০.খ এডমিন প্যানেল থেকে সরাসরি MySQL Database কনফিগার করা (action=setup_db)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'setup_db') {
    $payload = is_array($jsonPayload) ? $jsonPayload : [];

    $host = trim($payload['dbHost'] ?? 'localhost') ?: 'localhost';
    $name = trim($payload['dbName'] ?? '');
    $user = trim($payload['dbUser'] ?? '');
    $pass = $payload['dbPass'] ?? '';

    if (empty($name) || empty($user)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Database Name এবং Username অবশ্যই দিতে হবে।']);
        exit;
    }

    $testConn = @new mysqli($host, $user, $pass, $name);
    if ($testConn->connect_error) {
        http_response_code(400);
        echo json_encode([
            'status' => 'error',
            'message' => 'MySQL কানেকশন ব্যর্থ হয়েছে: ' . $testConn->connect_error
        ]);
        exit;
    }

    $testConn->set_charset('utf8mb4');
    $testConn->query("SET SESSION sql_mode = ''");
    initMysqlTables($testConn);

    // Save db_config.php in both public_html and parent directory so Git deploy never erases it
    $phpConfig = "<?php\n"
        . "\$DB_HOST = " . var_export($host, true) . ";\n"
        . "\$DB_NAME = " . var_export($name, true) . ";\n"
        . "\$DB_USER = " . var_export($user, true) . ";\n"
        . "\$DB_PASS = " . var_export($pass, true) . ";\n";
    @file_put_contents($configFileLocal, $phpConfig, LOCK_EX);
    @chmod($configFileLocal, 0600);
    @file_put_contents($configFileParent, $phpConfig, LOCK_EX);
    @chmod($configFileParent, 0600);

    // Sync any existing data from payload or server file into MySQL tables immediately
    $existingData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    if (isset($payload['currentData']) && is_array($payload['currentData'])) {
        foreach ($payload['currentData'] as $k => $v) {
            if (isNonEmptyVal($v) || !isset($existingData[$k])) {
                $existingData[$k] = $v;
            }
        }
        writeServerDbFile($serverDbFile, $existingData, $serverDbFileBackup);
    }

    foreach ($existingData as $k => $v) {
        $vJson = is_string($v) ? $v : json_encode($v, JSON_UNESCAPED_UNICODE);
        syncKeyToRelationalTables($testConn, $k, $vJson);
    }

    $testConn->close();
    echo json_encode([
        'status' => 'ok',
        'mysqlConnected' => true,
        'dbName' => $name,
        'message' => 'আলহামদুলিল্লাহ! cPanel MySQL (phpMyAdmin) ডাটাবেস সফলভাবে কানেক্ট হয়েছে এবং সকল ডাটা টেবিলে সেভ হয়েছে!'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// ============================================================================
// ১. সার্ভার ও MySQL থেকে সকল ডাটা লোড করা (GET /api.php?action=load)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($action === 'load' || $action === 'status')) {
    $fileData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    $data = $fileData;

    if ($mysqlConnected && $conn) {
        $result = @$conn->query("SELECT `store_key`, `store_value` FROM `salma_app_store`");
        $mysqlData = [];
        if ($result && $result->num_rows > 0) {
            while ($row = $result->fetch_assoc()) {
                $k = $row['store_key'];
                $decoded = json_decode($row['store_value'], true);
                $mysqlData[$k] = ($decoded !== null) ? $decoded : $row['store_value'];
            }
        }

        $fileMeta = (isset($fileData['_salma_meta']) && is_array($fileData['_salma_meta'])) ? $fileData['_salma_meta'] : [];
        $mysqlMeta = (isset($mysqlData['_salma_meta']) && is_array($mysqlData['_salma_meta'])) ? $mysqlData['_salma_meta'] : [];
        $mergedMeta = $mysqlMeta;

        // ১) যেসব কী MySQL-এ আছে সেগুলো লোড করা
        foreach ($mysqlData as $k => $mVal) {
            if ($k === '_salma_meta' || $k === '_bazarpay_pool' || $k === '_bazarpay_sessions') continue;
            $data[$k] = $mVal;
        }

        // ২) যেসব কী ফাইলে (salma_server_db.json) আছে কিন্তু MySQL-এ নেই অথবা ফাইলে নতুন টাইমস্ট্যাম্প আছে সেগুলো MySQL টেবিলে সিঙ্ক করা
        foreach ($fileData as $k => $fVal) {
            if ($k === '_salma_meta' || $k === '_bazarpay_pool' || $k === '_bazarpay_sessions') continue;
            $fTs = isset($fileMeta[$k]) ? floatval($fileMeta[$k]) : 0;
            $mTs = isset($mysqlMeta[$k]) ? floatval($mysqlMeta[$k]) : 0;
            $missingInMysql = !array_key_exists($k, $mysqlData);
            $fileIsNewer = ($fTs > $mTs) || ($missingInMysql && isNonEmptyVal($fVal)) || (!isNonEmptyVal($mysqlData[$k] ?? null) && isNonEmptyVal($fVal) && $mTs <= 0);

            if ($fileIsNewer) {
                $data[$k] = $fVal;
                if ($fTs > 0) {
                    $mergedMeta[$k] = $fTs;
                }
                $vJson = is_string($fVal) ? $fVal : json_encode($fVal, JSON_UNESCAPED_UNICODE);
                syncKeyToRelationalTables($conn, $k, $vJson);
            }
        }

        // ৩) যদি কোনো রিলেশনাল টেবিলে (menu_items, orders, ledger_entries, due_entries, customers) ডাটার তুলনায় রো কম থাকে বা action=status কল করা হয়, তবে স্বয়ংক্রিয়ভাবে পপুলেট করা
        $relationalMap = [
            'salma_menu_items'            => 'menu_items',
            'salma_orders'                => 'orders',
            'salma_ledger'                => 'ledger_entries',
            'salma_due_ledger'            => 'due_entries',
            'salma_customers'             => 'customers',
            'salma_personal_sources'      => 'personal_sources',
            'salma_personal_ledger'       => 'personal_ledger',
            'tanvir_telecom_inventory'    => 'telecom_inventory',
            'tanvir_telecom_transactions' => 'telecom_transactions',
            'tanvir_telecom_baki'          => 'telecom_baki',
            'tanvir_telecom_loans'         => 'telecom_loans',
            'tanvir_telecom_savings_funds' => 'telecom_savings_funds',
            'tanvir_telecom_savings'       => 'telecom_savings',
            'tanvir_telecom_losses'        => 'telecom_losses',
        ];
        $tableCounts = [];
        $syncErrors = [];
        foreach ($relationalMap as $storeKey => $tableName) {
            $cntRes = @$conn->query("SELECT COUNT(*) AS cnt FROM `$tableName`");
            $cntRow = $cntRes ? $cntRes->fetch_assoc() : null;
            $cnt = $cntRow ? intval($cntRow['cnt']) : 0;
            $expectedCnt = (isset($data[$storeKey]) && is_array($data[$storeKey])) ? count($data[$storeKey]) : 0;
            if (($action === 'status' || $cnt < $expectedCnt) && isset($data[$storeKey]) && isNonEmptyVal($data[$storeKey])) {
                $vJson = is_string($data[$storeKey]) ? $data[$storeKey] : json_encode($data[$storeKey], JSON_UNESCAPED_UNICODE);
                $err = syncKeyToRelationalTables($conn, $storeKey, $vJson);
                if ($err) $syncErrors[$storeKey] = $err;
                $cntRes2 = @$conn->query("SELECT COUNT(*) AS cnt FROM `$tableName`");
                $cntRow2 = $cntRes2 ? $cntRes2->fetch_assoc() : null;
                $cnt = $cntRow2 ? intval($cntRow2['cnt']) : 0;
            }
            $tableCounts[$storeKey] = $cnt;
        }
        // orders ও due_ledger সিঙ্ক হওয়ার পর customers টেবিলের সর্বশেষ সংখ্যা আপডেট করা
        $custCntRes = @$conn->query("SELECT COUNT(*) AS cnt FROM `customers`");
        $custCntRow = $custCntRes ? $custCntRes->fetch_assoc() : null;
        if ($custCntRow) {
            $tableCounts['salma_customers'] = intval($custCntRow['cnt']);
        }

        if (!empty($mergedMeta)) {
            $data['_salma_meta'] = $mergedMeta;
        }
    }

    $meta = [];
    if (isset($data['_salma_meta']) && is_array($data['_salma_meta'])) {
        $meta = $data['_salma_meta'];
        unset($data['_salma_meta']);
    }
    if (isset($data['_bazarpay_pool'])) {
        unset($data['_bazarpay_pool']);
    }
    if (isset($data['_bazarpay_sessions'])) {
        unset($data['_bazarpay_sessions']);
    }

    echo json_encode([
        'status' => 'ok',
        'connected' => true,
        'mysqlConnected' => $mysqlConnected,
        'configSource' => $configSource,
        'dbName' => $mysqlConnected ? $DB_NAME : null,
        'mysqlError' => $mysqlError ?: (!empty($syncErrors) ? implode(' | ', $syncErrors) : null),
        'tableCounts' => isset($tableCounts) ? (object)$tableCounts : (object)[],
        'meta' => (object)$meta,
        'data' => (object)$data
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.ক BazarPay লাইভ পেমেন্ট ওয়েবহুক (POST /api/bazarpay/webhook বা /api.php?action=bazarpay_webhook)
// ============================================================================
$getHeaderCaseInsensitive = function($headerName) {
    $norm = strtoupper(str_replace('-', '_', $headerName));
    $serverKey = 'HTTP_' . $norm;
    if (isset($_SERVER[$serverKey]) && $_SERVER[$serverKey] !== '') return $_SERVER[$serverKey];
    $redirectKey = 'REDIRECT_HTTP_' . $norm;
    if (isset($_SERVER[$redirectKey]) && $_SERVER[$redirectKey] !== '') return $_SERVER[$redirectKey];
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp($k, $headerName) === 0) return $v;
        }
    }
    if (function_exists('apache_request_headers')) {
        foreach (apache_request_headers() as $k => $v) {
            if (strcasecmp($k, $headerName) === 0) return $v;
        }
    }
    return '';
};

if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'bazarpay_webhook') {
    echo json_encode([
        'ok' => true,
        'endpoint' => '/api/bazarpay/webhook',
        'method' => 'POST',
        'signature' => 'HMAC-SHA256',
        'status' => 'ready'
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

$hasBazarPaySig = $getHeaderCaseInsensitive('X-BazarPay-Signature') !== '' || $getHeaderCaseInsensitive('X-BazarPay-Api-Key') !== '';
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($action === 'bazarpay_webhook' || ($action === 'webhook' && $hasBazarPaySig))) {
    $ts = trim((string)$getHeaderCaseInsensitive('X-BazarPay-Timestamp'));
    $sigRaw = strtolower(trim((string)$getHeaderCaseInsensitive('X-BazarPay-Signature')));
    $sig = preg_replace('/^sha256=/i', '', $sigRaw);
    $apiKeyHeader = trim((string)$getHeaderCaseInsensitive('X-BazarPay-Api-Key'));
    $rawBody = (string)$rawInput;
    $candidateSecrets = array_values(array_unique(array_filter([
        trim((string)$BAZARPAY_SECRET),
        'bp_test_e4f767322bc64af2'
    ])));
    $authValid = false;
    foreach ($candidateSecrets as $sec) {
        $expectedExact = strtolower(hash_hmac('sha256', $ts . '.' . $rawBody, $sec));
        $expectedTrimmed = strtolower(hash_hmac('sha256', $ts . '.' . trim($rawBody), $sec));
        if (
            ($sig !== '' && (hash_equals($expectedExact, $sig) || hash_equals($expectedTrimmed, $sig))) ||
            ($apiKeyHeader !== '' && hash_equals($sec, $apiKeyHeader))
        ) {
            $authValid = true;
            break;
        }
    }

    if (!$authValid) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Invalid API key or HMAC signature'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $data = json_decode($rawBody, true);
    $rawTrx = is_array($data) ? ($data['trx_id'] ?? ($data['trxId'] ?? ($data['transaction_id'] ?? ''))) : '';
    $trxId = strtoupper(trim((string)$rawTrx));
    if (!is_array($data) || $trxId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Missing trx_id in payload'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $amountBdt = floatval($data['amount_bdt'] ?? ($data['amount'] ?? 0));
    $gateway = strtoupper(trim((string)($data['gateway'] ?? ($data['method'] ?? ''))));
    if ($gateway === '') $gateway = 'BKASH';
    $senderWallet = isset($data['sender_wallet']) ? trim((string)$data['sender_wallet']) : '';
    $accountMode = isset($data['account_mode']) ? trim((string)$data['account_mode']) : '';
    $externalOrderId = trim((string)($data['external_order_id'] ?? ($data['orderId'] ?? '')));
    $eventName = isset($data['event']) ? trim((string)$data['event']) : 'bazarpay.mfs.payment_received';
    $nowMs = round(microtime(true) * 1000);
    $timestampMs = isset($data['timestamp_ms']) ? floatval($data['timestamp_ms']) : $nowMs;

    // ১) সার্ভার JSON ফাইলে সংরক্ষণ (ইতিমধ্যে claimed হয়ে থাকলে claimed অক্ষত থাকবে)
    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    if (!isset($serverData['_bazarpay_pool']) || !is_array($serverData['_bazarpay_pool'])) {
        $serverData['_bazarpay_pool'] = [];
    }
    if (empty($serverData['_bazarpay_pool'][$trxId]['claimed'])) {
        $serverData['_bazarpay_pool'][$trxId] = [
            'event' => $eventName,
            'trx_id' => $trxId,
            'amount_bdt' => $amountBdt,
            'gateway' => $gateway,
            'account_mode' => $accountMode,
            'sender_wallet' => $senderWallet,
            'external_order_id' => $externalOrderId,
            'timestamp_ms' => $timestampMs,
            'claimed' => false,
            'claimed_order_id' => null,
            'received_at' => $nowMs
        ];
        writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);
    }

    // ২) MySQL কানেক্টেড থাকলে bazarpay_transactions টেবিলে সেভ (prepared statement)
    if ($mysqlConnected && $conn) {
        $stmt = @$conn->prepare("INSERT INTO `bazarpay_transactions` (`trx_id`, `amount_bdt`, `gateway`, `sender_wallet`, `claimed`, `raw_payload`)
            VALUES (?, ?, ?, ?, 0, ?)
            ON DUPLICATE KEY UPDATE
              `amount_bdt` = IF(`claimed` = 0, VALUES(`amount_bdt`), `amount_bdt`),
              `gateway` = IF(`claimed` = 0, VALUES(`gateway`), `gateway`),
              `sender_wallet` = IF(`claimed` = 0, VALUES(`sender_wallet`), `sender_wallet`),
              `raw_payload` = IF(`claimed` = 0, VALUES(`raw_payload`), `raw_payload`)");
        if ($stmt) {
            $gwCut = safeSubstr($gateway, 45);
            $swCut = safeSubstr($senderWallet, 60);
            $stmt->bind_param('sdsss', $trxId, $amountBdt, $gwCut, $swCut, $rawBody);
            @$stmt->execute();
            $stmt->close();
        }
    }

    // ৩) Solution 2: PENDING অর্ডারের সাথে অটো-ম্যাচ (Order ID অথবা ১৫ মিনিটের মধ্যে Exact Amount + Gateway Priority / Bangla QR)
    $autoMatchedOrderId = null;
    $windowMs = 15 * 60 * 1000;
    $matchedSession = null;
    $matchMode = 'AMOUNT_TIME_WINDOW';

    if ($amountBdt > 0 && empty($serverData['_bazarpay_pool'][$trxId]['claimed'])) {
        $pendingSessions = [];
        if ($mysqlConnected && $conn) {
            $pRes = @$conn->query("SELECT `payment_id`, `order_id`, `amount_bdt`, `customer_name`, `gateway`, `status`, `created_at_ms` FROM `bazarpay_sessions` WHERE `status` = 'PENDING' ORDER BY `created_at_ms` DESC LIMIT 50");
            if ($pRes) {
                while ($pRow = $pRes->fetch_assoc()) {
                    $pendingSessions[$pRow['payment_id']] = [
                        'paymentId' => $pRow['payment_id'],
                        'orderId' => $pRow['order_id'],
                        'amountBdt' => floatval($pRow['amount_bdt']),
                        'gateway' => strtoupper(trim((string)($pRow['gateway'] ?? ''))),
                        'createdAt' => floatval($pRow['created_at_ms'])
                    ];
                }
            }
        }
        if (isset($serverData['_bazarpay_sessions']) && is_array($serverData['_bazarpay_sessions'])) {
            foreach ($serverData['_bazarpay_sessions'] as $pid => $s) {
                if (!is_array($s) || ($s['status'] ?? '') !== 'PENDING') continue;
                if (!isset($pendingSessions[$pid])) {
                    $pendingSessions[$pid] = [
                        'paymentId' => (string)($s['paymentId'] ?? $pid),
                        'orderId' => (string)($s['orderId'] ?? ''),
                        'amountBdt' => floatval($s['amountBdt'] ?? 0),
                        'gateway' => strtoupper(trim((string)($s['gateway'] ?? ''))),
                        'createdAt' => floatval($s['createdAt'] ?? 0)
                    ];
                }
            }
        }

        // Filter to 15-minute window and sort newest first
        $activePending = [];
        foreach ($pendingSessions as $ps) {
            $ageMs = $nowMs - floatval($ps['createdAt'] ?? $nowMs);
            if ($ageMs >= -60000 && $ageMs <= $windowMs && $ps['amountBdt'] > 0) {
                $activePending[] = $ps;
            }
        }
        usort($activePending, function($a, $b) {
            return ($b['createdAt'] ?? 0) <=> ($a['createdAt'] ?? 0);
        });

        $extLower = strtolower($externalOrderId);
        if ($extLower !== '') {
            foreach ($activePending as $ps) {
                if ((strtolower($ps['orderId']) === $extLower || strtolower($ps['paymentId']) === $extLower) && $amountBdt >= $ps['amountBdt']) {
                    $matchedSession = $ps;
                    $matchMode = 'ORDER_ID';
                    break;
                }
            }
        }
        if (!$matchedSession) {
            // 1) Exact gateway + exact amount
            foreach ($activePending as $ps) {
                if (abs($ps['amountBdt'] - $amountBdt) < 0.01 && $ps['gateway'] !== '' && $ps['gateway'] === $gateway) {
                    $matchedSession = $ps;
                    break;
                }
            }
        }
        if (!$matchedSession) {
            // 2) Bangla QR or unselected gateway + exact amount
            foreach ($activePending as $ps) {
                if (abs($ps['amountBdt'] - $amountBdt) < 0.01 && ($ps['gateway'] === '' || $ps['gateway'] === 'BANGLA_QR' || $gateway === 'BANGLA_QR')) {
                    $matchedSession = $ps;
                    break;
                }
            }
        }
        if (!$matchedSession) {
            // 3) Fallback: exact amount within 15-min window
            foreach ($activePending as $ps) {
                if (abs($ps['amountBdt'] - $amountBdt) < 0.01) {
                    $matchedSession = $ps;
                    break;
                }
            }
        }

        if ($matchedSession) {
            $autoMatchedOrderId = $matchedSession['orderId'];
            $mPid = $matchedSession['paymentId'];
            $finalGw = $gateway ?: ($matchedSession['gateway'] ?: 'BANGLA_QR');
            $serverData['_bazarpay_pool'][$trxId]['claimed'] = true;
            $serverData['_bazarpay_pool'][$trxId]['claimed_order_id'] = $autoMatchedOrderId;
            $serverData['_bazarpay_pool'][$trxId]['claimed_at'] = $nowMs;
            if (isset($serverData['_bazarpay_sessions'][$mPid]) && is_array($serverData['_bazarpay_sessions'][$mPid])) {
                $serverData['_bazarpay_sessions'][$mPid]['status'] = 'PAID';
                $serverData['_bazarpay_sessions'][$mPid]['trxId'] = $trxId;
                $serverData['_bazarpay_sessions'][$mPid]['gateway'] = $finalGw;
                $serverData['_bazarpay_sessions'][$mPid]['matchMode'] = $matchMode;
                $serverData['_bazarpay_sessions'][$mPid]['paidAt'] = $nowMs;
            }
            writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);

            if ($mysqlConnected && $conn) {
                $ordCut = safeSubstr($autoMatchedOrderId, 60);
                $gwCut = safeSubstr($finalGw, 45);
                $uTx = @$conn->prepare("UPDATE `bazarpay_transactions` SET `claimed` = 1, `claimed_order_id` = ?, `claimed_at` = CURRENT_TIMESTAMP WHERE `trx_id` = ?");
                if ($uTx) {
                    $uTx->bind_param('ss', $ordCut, $trxId);
                    @$uTx->execute();
                    $uTx->close();
                }
                $uSess = @$conn->prepare("UPDATE `bazarpay_sessions` SET `status` = 'PAID', `trx_id` = ?, `gateway` = ?, `paid_at_ms` = ? WHERE `payment_id` = ?");
                if ($uSess) {
                    $uSess->bind_param('ssds', $trxId, $gwCut, $nowMs, $mPid);
                    @$uSess->execute();
                    $uSess->close();
                }
            }

            echo json_encode([
                'ok' => true,
                'autoVerified' => true,
                'paid' => true,
                'status' => 'PAID',
                'matchMode' => $matchMode,
                'orderId' => $autoMatchedOrderId,
                'trx_id' => $trxId,
                'amount_bdt' => $amountBdt,
                'stored' => $trxId,
                'autoMatchedOrderId' => $autoMatchedOrderId
            ], JSON_UNESCAPED_UNICODE);
            if ($conn) $conn->close();
            exit;
        }
    }

    echo json_encode([
        'ok' => true,
        'autoVerified' => false,
        'stored' => $trxId,
        'trx_id' => $trxId,
        'amount_bdt' => $amountBdt,
        'autoMatchedOrderId' => null
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.ক.১ BazarPay ওয়ালেট সামারি API (GET /api/bazarpay/wallet/summary বা /api.php?action=bazarpay_wallet_summary)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'bazarpay_wallet_summary') {
    $mergedPool = [];
    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    if (isset($serverData['_bazarpay_pool']) && is_array($serverData['_bazarpay_pool'])) {
        foreach ($serverData['_bazarpay_pool'] as $k => $tx) {
            if (!is_array($tx)) continue;
            $key = strtoupper(trim((string)($tx['trx_id'] ?? $k)));
            if ($key === '') continue;
            $mergedPool[$key] = [
                'amount_bdt' => floatval($tx['amount_bdt'] ?? 0),
                'claimed' => !empty($tx['claimed'])
            ];
        }
    }

    if ($mysqlConnected && $conn) {
        $res = @$conn->query("SELECT `trx_id`, `amount_bdt`, `claimed` FROM `bazarpay_transactions`");
        if ($res) {
            while ($row = $res->fetch_assoc()) {
                $key = strtoupper(trim((string)($row['trx_id'] ?? '')));
                if ($key === '') continue;
                $mergedPool[$key] = [
                    'amount_bdt' => floatval($row['amount_bdt'] ?? 0),
                    'claimed' => intval($row['claimed'] ?? 0) === 1
                ];
            }
        }
    }

    $totalSettledBdt = 0;
    $verifiedCount = 0;
    $unclaimedCount = 0;
    foreach ($mergedPool as $tx) {
        if (!empty($tx['claimed'])) {
            $verifiedCount++;
            $totalSettledBdt += floatval($tx['amount_bdt'] ?? 0);
        } else {
            $unclaimedCount++;
        }
    }

    echo json_encode([
        'ok' => true,
        'currency' => 'BDT',
        'totalSettledBdt' => $totalSettledBdt,
        'verifiedCount' => $verifiedCount,
        'unclaimedCount' => $unclaimedCount
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.ক.০ BazarPay সেল্ফ-হোস্টেড পেমেন্ট সেশন তৈরি ও লোড করা
// POST /api/bazarpay/create-payment  |  GET /api/bazarpay/payment/:paymentId
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'bazarpay_create') {
    $payload = is_array($jsonPayload) ? $jsonPayload : (!empty($_POST) ? $_POST : []);
    $nowMs = round(microtime(true) * 1000);
    $paymentId = 'bp_pay_' . (string)$nowMs;
    $orderId = trim((string)($payload['orderId'] ?? ($payload['order_id'] ?? ('ORD-' . $nowMs))));
    $amountBdt = floatval($payload['amountBdt'] ?? ($payload['amount_bdt'] ?? 0));
    $customerName = trim((string)($payload['customerName'] ?? ($payload['customer_name'] ?? 'Customer'))) ?: 'Customer';
    $rawGw = isset($payload['gateway']) ? strtoupper(trim((string)$payload['gateway'])) : '';
    $allowedGws = ['BKASH', 'NAGAD', 'ROCKET', 'BANGLA_QR'];
    $gateway = in_array($rawGw, $allowedGws, true) ? $rawGw : null;

    $session = [
        'paymentId' => $paymentId,
        'orderId' => $orderId,
        'amountBdt' => $amountBdt,
        'customerName' => $customerName,
        'gateway' => $gateway,
        'status' => 'PENDING',
        'trxId' => null,
        'customerTrxId' => null,
        'matchMode' => null,
        'receiverNumbers' => $BAZARPAY_RECEIVER_NUMBERS,
        'createdAt' => $nowMs,
        'paidAt' => null
    ];

    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    if (!isset($serverData['_bazarpay_sessions']) || !is_array($serverData['_bazarpay_sessions'])) {
        $serverData['_bazarpay_sessions'] = [];
    }
    $serverData['_bazarpay_sessions'][$paymentId] = $session;
    writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);

    if ($mysqlConnected && $conn) {
        $stmt = @$conn->prepare("REPLACE INTO `bazarpay_sessions` (`payment_id`, `order_id`, `amount_bdt`, `customer_name`, `gateway`, `status`, `receiver_numbers_json`, `created_at_ms`)
            VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?)");
        if ($stmt) {
            $ordCut = safeSubstr($orderId, 60);
            $nameCut = safeSubstr($customerName, 250);
            $gwDb = $gateway ? safeSubstr($gateway, 45) : '';
            $rnJson = json_encode($BAZARPAY_RECEIVER_NUMBERS, JSON_UNESCAPED_UNICODE);
            $stmt->bind_param('ssdsssd', $paymentId, $ordCut, $amountBdt, $nameCut, $gwDb, $rnJson, $nowMs);
            @$stmt->execute();
            $stmt->close();
        }
    }

    echo json_encode([
        'ok' => true,
        'paymentId' => $paymentId,
        'checkoutUrl' => '/bazarpay/checkout/' . $paymentId,
        'receiverNumbers' => $BAZARPAY_RECEIVER_NUMBERS,
        'session' => $session
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.ক.০.১ কাস্টমারের নির্বাচিত গেটওয়ে সেভ (POST /api/bazarpay/payment/:paymentId/gateway)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'bazarpay_gateway') {
    $payload = is_array($jsonPayload) ? $jsonPayload : (!empty($_POST) ? $_POST : []);
    $paymentId = trim((string)($_GET['paymentId'] ?? ($payload['paymentId'] ?? '')));
    if ($paymentId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Missing paymentId'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $rawGw = strtoupper(trim((string)($payload['gateway'] ?? '')));
    $allowedGws = ['BKASH', 'NAGAD', 'ROCKET', 'BANGLA_QR'];
    if ($rawGw !== '' && !in_array($rawGw, $allowedGws, true)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid gateway'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }
    $gateway = $rawGw !== '' ? $rawGw : null;
    $found = false;

    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    if (isset($serverData['_bazarpay_sessions'][$paymentId]) && is_array($serverData['_bazarpay_sessions'][$paymentId])) {
        $serverData['_bazarpay_sessions'][$paymentId]['gateway'] = $gateway;
        writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);
        $found = true;
    }

    if ($mysqlConnected && $conn) {
        $chk = @$conn->prepare("SELECT `payment_id` FROM `bazarpay_sessions` WHERE `payment_id` = ? LIMIT 1");
        if ($chk) {
            $chk->bind_param('s', $paymentId);
            @$chk->execute();
            $res = $chk->get_result();
            if ($res && $res->num_rows > 0) {
                $found = true;
            }
            $chk->close();
        }
        if ($found) {
            $upd = @$conn->prepare("UPDATE `bazarpay_sessions` SET `gateway` = ? WHERE `payment_id` = ?");
            if ($upd) {
                $gwDb = $gateway ? safeSubstr($gateway, 45) : '';
                $upd->bind_param('ss', $gwDb, $paymentId);
                @$upd->execute();
                $upd->close();
            }
        }
    }

    if (!$found) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Session not found'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    echo json_encode(['ok' => true, 'gateway' => $gateway], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'bazarpay_payment') {
    $paymentId = trim((string)($_GET['paymentId'] ?? ''));
    if ($paymentId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'paid' => false, 'error' => 'Missing paymentId'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $session = null;
    if ($mysqlConnected && $conn) {
        $stmt = @$conn->prepare("SELECT * FROM `bazarpay_sessions` WHERE `payment_id` = ? LIMIT 1");
        if ($stmt) {
            $stmt->bind_param('s', $paymentId);
            @$stmt->execute();
            $res = $stmt->get_result();
            if ($res && $res->num_rows > 0) {
                $row = $res->fetch_assoc();
                $rn = json_decode((string)($row['receiver_numbers_json'] ?? ''), true);
                $gwRow = strtoupper(trim((string)($row['gateway'] ?? '')));
                $session = [
                    'paymentId' => $row['payment_id'],
                    'orderId' => $row['order_id'],
                    'amountBdt' => floatval($row['amount_bdt']),
                    'customerName' => $row['customer_name'],
                    'gateway' => $gwRow !== '' ? $gwRow : null,
                    'status' => $row['status'],
                    'trxId' => $row['trx_id'],
                    'receiverNumbers' => is_array($rn) ? $rn : $BAZARPAY_RECEIVER_NUMBERS,
                    'createdAt' => floatval($row['created_at_ms']),
                    'paidAt' => $row['paid_at_ms'] ? floatval($row['paid_at_ms']) : null
                ];
            }
            $stmt->close();
        }
    }

    if (!$session) {
        $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
        if (isset($serverData['_bazarpay_sessions'][$paymentId]) && is_array($serverData['_bazarpay_sessions'][$paymentId])) {
            $session = $serverData['_bazarpay_sessions'][$paymentId];
        }
    }

    if (!$session) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'paid' => false, 'error' => 'Session not found'], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    // সেশন এখনো PENDING থাকলে ১৫ মিনিটের মধ্যে আসা আনক্লেইমড ওয়েবহুক পেমেন্টের সাথে অটো-ম্যাচ চেক (Solution 2)
    if (($session['status'] ?? '') === 'PENDING' && floatval($session['amountBdt'] ?? 0) > 0) {
        $nowMs = round(microtime(true) * 1000);
        $windowMs = 15 * 60 * 1000;
        $expectedAmt = floatval($session['amountBdt']);
        $sessionGw = strtoupper(trim((string)($session['gateway'] ?? '')));
        $candidates = [];

        if ($mysqlConnected && $conn) {
            $uRes = @$conn->query("SELECT `trx_id`, `amount_bdt`, `gateway`, UNIX_TIMESTAMP(`created_at`) * 1000 AS ts_ms FROM `bazarpay_transactions` WHERE `claimed` = 0 ORDER BY `created_at` DESC LIMIT 50");
            if ($uRes) {
                while ($uRow = $uRes->fetch_assoc()) {
                    $uAmt = floatval($uRow['amount_bdt']);
                    $uTs = floatval($uRow['ts_ms']);
                    if ($uTs > 0 && ($nowMs - $uTs) <= $windowMs && abs($uAmt - $expectedAmt) < 0.01) {
                        $tKey = strtoupper(trim((string)$uRow['trx_id']));
                        $candidates[$tKey] = [
                            'trx_id' => $tKey,
                            'gateway' => strtoupper(trim((string)$uRow['gateway'])) ?: 'BANGLA_QR',
                            'amount_bdt' => $uAmt,
                            'ts' => $uTs
                        ];
                    }
                }
            }
        }

        $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
        if (isset($serverData['_bazarpay_pool']) && is_array($serverData['_bazarpay_pool'])) {
            foreach ($serverData['_bazarpay_pool'] as $k => $txItem) {
                if (!is_array($txItem) || !empty($txItem['claimed'])) continue;
                $tAmt = floatval($txItem['amount_bdt'] ?? 0);
                $tTs = floatval($txItem['received_at'] ?? ($txItem['timestamp_ms'] ?? 0));
                if ($tTs > 0 && ($nowMs - $tTs) <= $windowMs && abs($tAmt - $expectedAmt) < 0.01) {
                    $tKey = strtoupper(trim((string)($txItem['trx_id'] ?? $k)));
                    if (!isset($candidates[$tKey])) {
                        $candidates[$tKey] = [
                            'trx_id' => $tKey,
                            'gateway' => strtoupper(trim((string)($txItem['gateway'] ?? ''))) ?: 'BANGLA_QR',
                            'amount_bdt' => $tAmt,
                            'ts' => $tTs
                        ];
                    }
                }
            }
        }

        $matchedTx = null;
        if (!empty($candidates)) {
            $candList = array_values($candidates);
            usort($candList, function($a, $b) use ($sessionGw) {
                $aExact = ($sessionGw !== '' && $a['gateway'] === $sessionGw) ? 0 : (($a['gateway'] === 'BANGLA_QR') ? 1 : 2);
                $bExact = ($sessionGw !== '' && $b['gateway'] === $sessionGw) ? 0 : (($b['gateway'] === 'BANGLA_QR') ? 1 : 2);
                if ($aExact !== $bExact) return $aExact - $bExact;
                return ($b['ts'] ?? 0) <=> ($a['ts'] ?? 0);
            });
            $matchedTx = $candList[0];
        }

        if ($matchedTx) {
            $mTrx = $matchedTx['trx_id'];
            $mGw = $matchedTx['gateway'];
            $session['status'] = 'PAID';
            $session['trxId'] = $mTrx;
            $session['gateway'] = $mGw;
            $session['matchMode'] = 'AMOUNT_TIME_WINDOW';
            $session['paidAt'] = $nowMs;

            if ($mysqlConnected && $conn) {
                $ordCut = safeSubstr((string)$session['orderId'], 60);
                $gwCut = safeSubstr($mGw, 45);
                $uTx = @$conn->prepare("UPDATE `bazarpay_transactions` SET `claimed` = 1, `claimed_order_id` = ?, `claimed_at` = CURRENT_TIMESTAMP WHERE `trx_id` = ?");
                if ($uTx) {
                    $uTx->bind_param('ss', $ordCut, $mTrx);
                    @$uTx->execute();
                    $uTx->close();
                }
                $uSess = @$conn->prepare("UPDATE `bazarpay_sessions` SET `status` = 'PAID', `trx_id` = ?, `gateway` = ?, `paid_at_ms` = ? WHERE `payment_id` = ?");
                if ($uSess) {
                    $uSess->bind_param('ssds', $mTrx, $gwCut, $nowMs, $paymentId);
                    @$uSess->execute();
                    $uSess->close();
                }
            }
            if (isset($serverData['_bazarpay_pool'][$mTrx]) && is_array($serverData['_bazarpay_pool'][$mTrx])) {
                $serverData['_bazarpay_pool'][$mTrx]['claimed'] = true;
                $serverData['_bazarpay_pool'][$mTrx]['claimed_order_id'] = $session['orderId'];
                $serverData['_bazarpay_pool'][$mTrx]['claimed_at'] = $nowMs;
            }
            if (!isset($serverData['_bazarpay_sessions']) || !is_array($serverData['_bazarpay_sessions'])) {
                $serverData['_bazarpay_sessions'] = [];
            }
            $serverData['_bazarpay_sessions'][$paymentId] = $session;
            writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);
        }
    }

    echo json_encode([
        'ok' => true,
        'paid' => (($session['status'] ?? '') === 'PAID'),
        'session' => $session
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.ক.২ BazarPay ভেরিফিকেশন (POST /api/bazarpay/verify বা /api/bazarpay/verify-order)
// Step A: Direct TrxID Match | Step B (Solution 2): Bangla QR Exact Amount + 15-min Time Window
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'bazarpay_verify') {
    $payload = is_array($jsonPayload) ? $jsonPayload : (!empty($_POST) ? $_POST : []);
    $orderId = trim((string)($payload['orderId'] ?? ($payload['order_id'] ?? '')));
    $paymentId = trim((string)($payload['paymentId'] ?? ($payload['payment_id'] ?? '')));
    $cleanTrx = strtoupper(trim((string)($payload['trxId'] ?? ($payload['trx_id'] ?? ''))));
    $amountBdt = floatval($payload['amountBdt'] ?? ($payload['amount_bdt'] ?? 0));
    $gw = strtoupper(trim((string)($payload['gateway'] ?? '')));
    $nowMs = round(microtime(true) * 1000);
    $windowMs = 15 * 60 * 1000;

    if ($cleanTrx === '' && $amountBdt <= 0) {
        http_response_code(400);
        $msg = 'TrxID প্রদান করুন।';
        echo json_encode(['ok' => false, 'paid' => false, 'error' => $msg, 'message' => $msg], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    $tx = null;
    $matchMode = 'TRX_ID';

    // Step A: Direct TrxID lookup
    if ($cleanTrx !== '') {
        if ($mysqlConnected && $conn) {
            $stmt = @$conn->prepare("SELECT `trx_id`, `amount_bdt`, `gateway`, `sender_wallet`, `claimed`, `claimed_order_id` FROM `bazarpay_transactions` WHERE `trx_id` = ? LIMIT 1");
            if ($stmt) {
                $stmt->bind_param('s', $cleanTrx);
                @$stmt->execute();
                $res = $stmt->get_result();
                if ($res && $res->num_rows > 0) {
                    $row = $res->fetch_assoc();
                    $tx = [
                        'trx_id' => strtoupper(trim((string)$row['trx_id'])),
                        'amount_bdt' => floatval($row['amount_bdt']),
                        'gateway' => strtoupper(trim((string)$row['gateway'])) ?: 'BKASH',
                        'sender_wallet' => $row['sender_wallet'],
                        'claimed' => intval($row['claimed']) === 1,
                        'claimed_order_id' => $row['claimed_order_id']
                    ];
                }
                $stmt->close();
            }
        }
        if (!$tx && isset($serverData['_bazarpay_pool'][$cleanTrx]) && is_array($serverData['_bazarpay_pool'][$cleanTrx])) {
            $tx = $serverData['_bazarpay_pool'][$cleanTrx];
        }
    }

    // Step B (Solution 2): Bangla QR Exact Amount + 15-min Window (handles customer bKash/Nagad TrxID != Bank QR Ref)
    if (!$tx && $amountBdt > 0 && ($gw === 'BANGLA_QR' || $cleanTrx === '')) {
        $candidates = [];
        if ($mysqlConnected && $conn) {
            $uRes = @$conn->query("SELECT `trx_id`, `amount_bdt`, `gateway`, `sender_wallet`, `claimed`, `claimed_order_id`, UNIX_TIMESTAMP(`created_at`) * 1000 AS ts_ms FROM `bazarpay_transactions` WHERE `claimed` = 0 ORDER BY `created_at` DESC LIMIT 50");
            if ($uRes) {
                while ($row = $uRes->fetch_assoc()) {
                    $uAmt = floatval($row['amount_bdt']);
                    $uTs = floatval($row['ts_ms']);
                    if ($uTs > 0 && ($nowMs - $uTs) <= $windowMs && abs($uAmt - $amountBdt) < 0.01) {
                        $tKey = strtoupper(trim((string)$row['trx_id']));
                        $candidates[$tKey] = [
                            'trx_id' => $tKey,
                            'amount_bdt' => $uAmt,
                            'gateway' => strtoupper(trim((string)$row['gateway'])) ?: 'BANGLA_QR',
                            'sender_wallet' => $row['sender_wallet'],
                            'claimed' => false,
                            'claimed_order_id' => null,
                            'ts' => $uTs
                        ];
                    }
                }
            }
        }
        if (isset($serverData['_bazarpay_pool']) && is_array($serverData['_bazarpay_pool'])) {
            foreach ($serverData['_bazarpay_pool'] as $k => $item) {
                if (!is_array($item) || !empty($item['claimed'])) continue;
                $tAmt = floatval($item['amount_bdt'] ?? 0);
                $tTs = floatval($item['received_at'] ?? ($item['timestamp_ms'] ?? 0));
                if ($tTs > 0 && ($nowMs - $tTs) <= $windowMs && abs($tAmt - $amountBdt) < 0.01) {
                    $tKey = strtoupper(trim((string)($item['trx_id'] ?? $k)));
                    if (!isset($candidates[$tKey])) {
                        $candidates[$tKey] = [
                            'trx_id' => $tKey,
                            'amount_bdt' => $tAmt,
                            'gateway' => strtoupper(trim((string)($item['gateway'] ?? ''))) ?: 'BANGLA_QR',
                            'sender_wallet' => $item['sender_wallet'] ?? '',
                            'claimed' => false,
                            'claimed_order_id' => null,
                            'ts' => $tTs
                        ];
                    }
                }
            }
        }
        if (!empty($candidates)) {
            $candList = array_values($candidates);
            usort($candList, function($a, $b) {
                $aQr = ($a['gateway'] === 'BANGLA_QR') ? 0 : 1;
                $bQr = ($b['gateway'] === 'BANGLA_QR') ? 0 : 1;
                if ($aQr !== $bQr) return $aQr - $bQr;
                return ($b['ts'] ?? 0) <=> ($a['ts'] ?? 0);
            });
            $tx = $candList[0];
            $matchMode = 'AMOUNT_TIME_WINDOW';
        }
    }

    if (!$tx) {
        http_response_code(404);
        $msg = 'পেমেন্ট এখনো পাওয়া যায়নি। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।';
        echo json_encode(['ok' => false, 'paid' => false, 'error' => $msg, 'message' => $msg], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $matchedTrxKey = strtoupper(trim((string)$tx['trx_id']));
    $customerTrxId = $cleanTrx !== '' ? $cleanTrx : $matchedTrxKey;

    if (!empty($tx['claimed'])) {
        if ($orderId !== '' && isset($tx['claimed_order_id']) && (string)$tx['claimed_order_id'] === $orderId) {
            $amtVal = floatval($tx['amount_bdt'] ?? 0);
            echo json_encode([
                'ok' => true,
                'paid' => true,
                'autoVerified' => true,
                'matchMode' => $matchMode,
                'orderId' => $orderId,
                'paymentId' => $paymentId ?: null,
                'trxId' => $matchedTrxKey,
                'trx_id' => $matchedTrxKey,
                'customerTrxId' => $tx['customerTrxId'] ?? $customerTrxId,
                'gateway' => $tx['gateway'] ?? 'BKASH',
                'amountBdt' => $amtVal,
                'amount_bdt' => $amtVal,
                'senderWallet' => $tx['sender_wallet'] ?? ''
            ], JSON_UNESCAPED_UNICODE);
            if ($conn) $conn->close();
            exit;
        }
        http_response_code(409);
        $msg = 'এই পেমেন্টটি ইতিমধ্যে অন্য অর্ডারে ব্যবহৃত হয়েছে।';
        echo json_encode(['ok' => false, 'paid' => false, 'error' => $msg, 'message' => $msg], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $receivedAmt = floatval($tx['amount_bdt'] ?? 0);
    if ($amountBdt > 0 && $receivedAmt < $amountBdt) {
        http_response_code(400);
        $msg = "পেমেন্টের পরিমাণ কম (প্রাপ্ত ৳{$receivedAmt}, প্রয়োজন ৳{$amountBdt})।";
        echo json_encode(['ok' => false, 'paid' => false, 'error' => $msg, 'message' => $msg], JSON_UNESCAPED_UNICODE);
        if ($conn) $conn->close();
        exit;
    }

    $finalOrderId = $orderId !== '' ? $orderId : ($paymentId !== '' ? $paymentId : ('ORD-' . (string)$nowMs));

    // Claim the transaction & mark payment session PAID in both MySQL (prepared statements) and JSON backup
    if ($mysqlConnected && $conn) {
        $ordCut = safeSubstr($finalOrderId, 60);
        $uTx = @$conn->prepare("UPDATE `bazarpay_transactions` SET `claimed` = 1, `claimed_order_id` = ?, `claimed_at` = CURRENT_TIMESTAMP WHERE `trx_id` = ?");
        if ($uTx) {
            $uTx->bind_param('ss', $ordCut, $matchedTrxKey);
            @$uTx->execute();
            $uTx->close();
        }
        if ($paymentId !== '') {
            $uSess = @$conn->prepare("UPDATE `bazarpay_sessions` SET `status` = 'PAID', `trx_id` = ?, `paid_at_ms` = ? WHERE `payment_id` = ?");
            if ($uSess) {
                $uSess->bind_param('sds', $matchedTrxKey, $nowMs, $paymentId);
                @$uSess->execute();
                $uSess->close();
            }
        } elseif ($finalOrderId !== '') {
            $uSess = @$conn->prepare("UPDATE `bazarpay_sessions` SET `status` = 'PAID', `trx_id` = ?, `paid_at_ms` = ? WHERE `order_id` = ?");
            if ($uSess) {
                $uSess->bind_param('sds', $matchedTrxKey, $nowMs, $ordCut);
                @$uSess->execute();
                $uSess->close();
            }
        }
    }

    if (!isset($serverData['_bazarpay_pool']) || !is_array($serverData['_bazarpay_pool'])) {
        $serverData['_bazarpay_pool'] = [];
    }
    $serverData['_bazarpay_pool'][$matchedTrxKey] = array_merge($tx, [
        'claimed' => true,
        'claimed_order_id' => $finalOrderId,
        'customerTrxId' => $customerTrxId,
        'claimed_at' => $nowMs
    ]);
    if (isset($serverData['_bazarpay_sessions']) && is_array($serverData['_bazarpay_sessions'])) {
        if ($paymentId !== '' && isset($serverData['_bazarpay_sessions'][$paymentId])) {
            $serverData['_bazarpay_sessions'][$paymentId]['status'] = 'PAID';
            $serverData['_bazarpay_sessions'][$paymentId]['trxId'] = $matchedTrxKey;
            $serverData['_bazarpay_sessions'][$paymentId]['customerTrxId'] = $customerTrxId;
            $serverData['_bazarpay_sessions'][$paymentId]['matchMode'] = $matchMode;
            $serverData['_bazarpay_sessions'][$paymentId]['paidAt'] = $nowMs;
        }
    }
    writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);

    echo json_encode([
        'ok' => true,
        'paid' => true,
        'autoVerified' => true,
        'matchMode' => $matchMode,
        'orderId' => $finalOrderId,
        'paymentId' => $paymentId ?: null,
        'trxId' => $matchedTrxKey,
        'trx_id' => $matchedTrxKey,
        'customerTrxId' => $customerTrxId,
        'gateway' => $tx['gateway'] ?? 'BKASH',
        'amountBdt' => $receivedAmt,
        'amount_bdt' => $receivedAmt,
        'senderWallet' => $tx['sender_wallet'] ?? ''
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ১.খ সাইটের ওয়েবহুক এন্ডপয়েন্ট (GET/POST /api.php?action=webhook অথবা /api.php?action=deploy)
// ============================================================================
if ($action === 'webhook' || $action === 'deploy') {
    $payload = is_array($jsonPayload) ? $jsonPayload : (!empty($_POST) ? $_POST : $_GET);

    // যদি GitHub Webhook থেকে Push ইভেন্ট আসে বা action=deploy কল করা হয়
    $isGithubPush = ($action === 'deploy') || isset($_SERVER['HTTP_X_GITHUB_EVENT']) || (isset($payload['ref']) && isset($payload['repository']));
    $deployOutput = null;

    if ($isGithubPush && function_exists('exec')) {
        // ডাটা ও কনফিগ নিরাপদ ব্যাকআপে রাখা
        if (file_exists($serverDbFile)) @copy($serverDbFile, $serverDbFileBackup);
        if (file_exists($configFileLocal)) @copy($configFileLocal, $configFileParent);

        $repoDir = __DIR__;
        if (!is_dir($repoDir . '/.git') && is_dir(dirname(__DIR__) . '/.git')) {
            $repoDir = dirname(__DIR__);
        }
        $out = [];
        @exec("cd " . escapeshellarg($repoDir) . " && git pull origin main 2>&1 || git pull origin master 2>&1", $out);
        if (is_dir($repoDir . '/dist')) {
            @exec("cp -rf " . escapeshellarg($repoDir . '/dist/.') . " " . escapeshellarg(__DIR__ . '/') . " 2>&1", $out);
        }
        // ব্যাকআপ থেকে কনফিগ ও ডাটাবেস ফাইল পুনরায় নিশ্চিত করা
        if (!file_exists($configFileLocal) && file_exists($configFileParent)) {
            @copy($configFileParent, $configFileLocal);
        }
        if (!file_exists($serverDbFile) && file_exists($serverDbFileBackup)) {
            @copy($serverDbFileBackup, $serverDbFile);
        }
        $deployOutput = implode("\n", $out);
    }

    // যদি পেমেন্ট গেটওয়ে বা অর্ডার স্ট্যাটাস ওয়েবহুক আসে (orderId ও status/paymentStatus থাকলে অর্ডার আপডেট করবে)
    $orderUpdated = false;
    $targetOrderId = $payload['orderId'] ?? ($payload['order_id'] ?? ($payload['invoice_id'] ?? null));
    if ($targetOrderId) {
        $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
        if (isset($serverData['salma_orders']) && is_array($serverData['salma_orders'])) {
            foreach ($serverData['salma_orders'] as &$ord) {
                if (is_array($ord) && isset($ord['id']) && (string)$ord['id'] === (string)$targetOrderId) {
                    if (!empty($payload['status'])) $ord['status'] = (string)$payload['status'];
                    if (!empty($payload['paymentStatus'])) $ord['paymentStatus'] = (string)$payload['paymentStatus'];
                    if (!empty($payload['transactionId']) || !empty($payload['trxID'])) {
                        $ord['transactionId'] = (string)($payload['transactionId'] ?? $payload['trxID']);
                    }
                    $orderUpdated = true;
                }
            }
            unset($ord);
            if ($orderUpdated) {
                $serverData['_salma_meta']['salma_orders'] = round(microtime(true) * 1000);
                writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);
                if ($mysqlConnected && $conn) {
                    syncKeyToRelationalTables($conn, 'salma_orders', json_encode($serverData['salma_orders'], JSON_UNESCAPED_UNICODE));
                }
            }
        }
    }

    echo json_encode([
        'status' => 'ok',
        'webhook' => 'active',
        'action' => $action,
        'mysqlConnected' => $mysqlConnected,
        'orderUpdated' => $orderUpdated,
        'deployOutput' => $deployOutput,
        'timestamp' => round(microtime(true) * 1000)
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

// ============================================================================
// ২. সার্ভারে ও phpMyAdmin টেবিলে ডাটা সেভ করা (POST /api.php?action=save)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $payload = is_array($jsonPayload) ? $jsonPayload : [];

    if (!$payload || !isset($payload['key'])) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'Invalid payload']);
        if ($conn) $conn->close();
        exit;
    }

    $rawKey = $payload['key'];
    $valJson = is_string($payload['value']) ? $payload['value'] : json_encode($payload['value'], JSON_UNESCAPED_UNICODE);
    $parsed = json_decode($valJson, true);

    // ১) সার্ভার ফাইলে সেভ (public_html এবং parent ফোল্ডারে ব্যাকআপ)
    $serverData = readServerDbFile($serverDbFile, $serverDbFileBackup);
    $serverData[$rawKey] = ($parsed !== null) ? $parsed : $valJson;
    if (!isset($serverData['_salma_meta']) || !is_array($serverData['_salma_meta'])) {
        $serverData['_salma_meta'] = [];
    }
    $updatedAt = round(microtime(true) * 1000);
    $serverData['_salma_meta'][$rawKey] = $updatedAt;
    writeServerDbFile($serverDbFile, $serverData, $serverDbFileBackup);

    // ২) MySQL কানেক্টেড থাকলে phpMyAdmin এর সকল টেবিলে রিয়েল-টাইম সেভ
    $sqlErr = null;
    if ($mysqlConnected && $conn) {
        $sqlErr = syncKeyToRelationalTables($conn, $rawKey, $valJson);
        $metaJson = $conn->real_escape_string(json_encode($serverData['_salma_meta'], JSON_UNESCAPED_UNICODE));
        $conn->query("INSERT INTO `salma_app_store` (`store_key`, `store_value`) VALUES ('_salma_meta', '$metaJson') ON DUPLICATE KEY UPDATE `store_value` = '$metaJson'");
    }

    echo json_encode([
        'status' => 'ok',
        'connected' => true,
        'mysqlConnected' => $mysqlConnected,
        'sqlError' => $sqlErr,
        'key' => $rawKey,
        'updatedAt' => $updatedAt
    ], JSON_UNESCAPED_UNICODE);
    if ($conn) $conn->close();
    exit;
}

echo json_encode(['status' => 'ok', 'connected' => true, 'mysqlConnected' => $mysqlConnected]);
if ($conn) $conn->close();
