<?php
declare(strict_types=1);

/*
 * এই ফাইল config.php নামে কপি করুন।
 * credentials কখনো public repository বা কারও সাথে শেয়ার করবেন না।
 */
return [
    'db' => [
        'host' => 'localhost',
        'name' => 'CPANEL_DB_NAME',
        'user' => 'CPANEL_DB_USER',
        'pass' => 'CHANGE_TO_STRONG_PASSWORD',
        'charset' => 'utf8mb4',
    ],
    'app' => [
        'base_url' => 'https://localmarket247.top/print',
        'timezone' => 'Asia/Dhaka',
        'max_upload_bytes' => 20 * 1024 * 1024,
        // public_html-এর বাইরে পূর্ণ path দিন; trailing slash প্রয়োজন নেই।
        'storage_path' => '/home/CPANELUSER/printflow_storage',
        'shop_id' => 1,
    ],
];
