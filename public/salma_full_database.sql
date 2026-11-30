-- ============================================================================
-- Salma Food Corner, Personal Panel & Tanvir Telecom
-- Complete MySQL / MariaDB Database Schema (phpMyAdmin Import Ready)
-- ============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- 1. Unified App Sync Store (সকল প্যানেলের রিয়েল-টাইম ডাটা সিঙ্ক টেবিল)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `salma_app_store` (
  `store_key` varchar(100) NOT NULL,
  `store_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`store_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Salma Food Corner - Menu Items (রেস্টুরেন্ট মেনু ও কম্বো বান্ডেল)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `menu_items` (
  `id` varchar(64) NOT NULL,
  `name_bn` varchar(255) NOT NULL,
  `name_en` varchar(255) DEFAULT NULL,
  `category` varchar(100) NOT NULL DEFAULT 'popular',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Salma Food Corner - Customer Orders (গ্রাহক অর্ডার তালিকা)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `orders` (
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
  PRIMARY KEY (`id`),
  KEY `idx_orders_phone` (`phone`),
  KEY `idx_orders_date` (`order_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Salma Food Corner - POS Income & Expense Ledger (আয়-ব্যয় হিসাব)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `ledger_entries` (
  `id` varchar(64) NOT NULL,
  `voucher_no` varchar(64) NOT NULL,
  `type` enum('income','expense') NOT NULL,
  `category` varchar(255) NOT NULL,
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `entry_date` varchar(30) NOT NULL,
  `payment_method` varchar(100) NOT NULL DEFAULT 'Cash',
  `note` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ledger_date` (`entry_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Salma Food Corner - Due Ledger (বাকি খাতা)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `due_entries` (
  `id` varchar(64) NOT NULL,
  `voucher_no` varchar(64) NOT NULL,
  `customer_name` varchar(255) NOT NULL,
  `customer_phone` varchar(30) NOT NULL,
  `order_id` varchar(64) DEFAULT NULL,
  `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `due_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `entry_date` varchar(30) NOT NULL,
  `due_date` varchar(30) DEFAULT NULL,
  `items_description` text,
  `status` varchar(30) NOT NULL DEFAULT 'unpaid',
  `payments_json` longtext,
  `note` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_due_phone` (`customer_phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Salma Food Corner - Customers & Loyalty (গ্রাহক ডাটাবেস)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customers` (
  `phone` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `address` text,
  `loyalty_points` int(11) NOT NULL DEFAULT 0,
  `registered_at` varchar(50) DEFAULT NULL,
  `total_orders` int(11) NOT NULL DEFAULT 0,
  `total_spent` decimal(10,2) NOT NULL DEFAULT 0.00,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. BazarPay Transactions & Payment Sessions (পেমেন্ট ভেরিফিকেশন)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bazarpay_transactions` (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `bazarpay_sessions` (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Personal Panel - Sources & Entries (/personal - সালমা ও তানভীর হিসাব)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `personal_sources` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL,
  `kind` varchar(32) NOT NULL DEFAULT 'business',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `personal_ledger` (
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
  PRIMARY KEY (`id`),
  KEY `idx_personal_date` (`entry_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Tanvir Telecom (/telecom - ইনভেন্টরি, আয়-খরচ, টুলস, বাকি, লোন ও সঞ্চয়)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecom_inventory` (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `telecom_transactions` (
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
  PRIMARY KEY (`id`),
  KEY `idx_telecom_tx_date` (`entry_date`),
  KEY `idx_telecom_tx_kind` (`kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `telecom_baki` (
  `id` varchar(64) NOT NULL,
  `customer_name` varchar(255) NOT NULL,
  `phone` varchar(32) DEFAULT NULL,
  `description` text,
  `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `due_date` varchar(32) DEFAULT NULL,
  `entry_date` varchar(32) NOT NULL,
  `payments_json` longtext,
  `created_at_ms` bigint(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_telecom_baki_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `telecom_loans` (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `telecom_savings_funds` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL,
  `created_at_ms` bigint(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `telecom_savings` (
  `id` varchar(64) NOT NULL,
  `fund_id` varchar(64) DEFAULT NULL,
  `fund_name` varchar(255) NOT NULL,
  `action` enum('deposit','withdraw') NOT NULL DEFAULT 'deposit',
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `entry_date` varchar(32) NOT NULL,
  `note` text,
  `created_at_ms` bigint(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_telecom_sav_date` (`entry_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Safe Column Upgrades (পূর্বের টেবিল থাকলে ডাটা অক্ষুণ্ণ রেখে কলাম আপডেট)
-- ----------------------------------------------------------------------------
ALTER TABLE `salma_app_store` MODIFY `store_value` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL;
ALTER TABLE `menu_items` MODIFY `category` varchar(100) NOT NULL DEFAULT 'popular';
ALTER TABLE `menu_items` MODIFY `image` longtext;
ALTER TABLE `orders` MODIFY `items_json` longtext NOT NULL;
ALTER TABLE `orders` MODIFY `payment_method` varchar(100) DEFAULT NULL;
ALTER TABLE `orders` MODIFY `advance_payment_method` varchar(50) DEFAULT 'bKash';
ALTER TABLE `orders` MODIFY `payment_status` varchar(100) DEFAULT NULL;
ALTER TABLE `orders` MODIFY `status` varchar(50) NOT NULL DEFAULT 'Placed';
ALTER TABLE `orders` MODIFY `order_date` varchar(30) NOT NULL;
ALTER TABLE `ledger_entries` MODIFY `entry_date` varchar(30) NOT NULL;
ALTER TABLE `ledger_entries` MODIFY `payment_method` varchar(100) NOT NULL DEFAULT 'Cash';
ALTER TABLE `due_entries` MODIFY `entry_date` varchar(30) NOT NULL;
ALTER TABLE `due_entries` MODIFY `due_date` varchar(30) DEFAULT NULL;
ALTER TABLE `due_entries` MODIFY `status` varchar(30) NOT NULL DEFAULT 'unpaid';
ALTER TABLE `due_entries` MODIFY `payments_json` longtext;
