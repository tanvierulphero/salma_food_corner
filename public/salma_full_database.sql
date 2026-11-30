-- ========================================================
-- Salma Food Corner & Personal Panel - Complete MySQL Database Schema
-- Compatible with cPanel phpMyAdmin (MySQL / MariaDB)
-- ========================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+06:00";

-- 1. Menu Items Table (রেস্টুরেন্ট মেনু আইটেম)
CREATE TABLE IF NOT EXISTS `salma_menu_items` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category` varchar(128) NOT NULL,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `image` text DEFAULT NULL,
  `description` text DEFAULT NULL,
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Orders Table (গ্রাহক অর্ডার তালিকা)
CREATE TABLE IF NOT EXISTS `salma_orders` (
  `id` varchar(64) NOT NULL,
  `customer_name` varchar(255) NOT NULL,
  `customer_phone` varchar(64) NOT NULL,
  `address` text NOT NULL,
  `items` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `total_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `advance_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `due_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `payment_method` varchar(64) DEFAULT 'CASH',
  `payment_status` varchar(64) DEFAULT 'PENDING',
  `order_status` varchar(64) DEFAULT 'PENDING',
  `bazarpay_session_id` varchar(128) DEFAULT NULL,
  `bazarpay_trx_id` varchar(128) DEFAULT NULL,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Business Ledger Table (দোকান আয়-ব্যয় হিসাব)
CREATE TABLE IF NOT EXISTS `salma_ledger` (
  `id` varchar(64) NOT NULL,
  `type` varchar(32) NOT NULL,
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `category` varchar(128) NOT NULL,
  `date` varchar(32) NOT NULL,
  `note` text DEFAULT NULL,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Due Ledger Table (বাকি ও দেনা-পাওনা খাতা)
CREATE TABLE IF NOT EXISTS `salma_due_ledger` (
  `id` varchar(64) NOT NULL,
  `customer_name` varchar(255) NOT NULL,
  `customer_phone` varchar(64) NOT NULL,
  `total_due` decimal(10,2) NOT NULL DEFAULT 0.00,
  `paid_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `status` varchar(32) DEFAULT 'DUE',
  `notes` text DEFAULT NULL,
  `date` varchar(32) NOT NULL,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Customers Table (গ্রাহক ডাটাবেস ও লয়্যালটি পয়েন্ট)
CREATE TABLE IF NOT EXISTS `salma_customers` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL,
  `phone` varchar(64) NOT NULL,
  `loyalty_points` int(11) DEFAULT 0,
  `total_orders` int(11) DEFAULT 0,
  `total_spent` decimal(10,2) DEFAULT 0.00,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Personal Panel Ledger Table (সালমা ও তানভীরের পার্সোনাল হিসাব)
CREATE TABLE IF NOT EXISTS `salma_personal_ledger` (
  `id` varchar(64) NOT NULL,
  `type` varchar(32) NOT NULL,
  `source` varchar(64) NOT NULL,
  `person` varchar(64) NOT NULL,
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `category` varchar(128) NOT NULL,
  `date` varchar(32) NOT NULL,
  `note` text DEFAULT NULL,
  `created_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. BazarPay Transactions Pool (অটো-ভেরিফিকেশন ট্রানজেকশন পুল)
CREATE TABLE IF NOT EXISTS `bazarpay_transactions` (
  `trx_id` varchar(128) NOT NULL,
  `amount_bdt` decimal(10,2) NOT NULL DEFAULT 0.00,
  `gateway` varchar(64) NOT NULL,
  `sender_wallet` varchar(64) DEFAULT NULL,
  `claimed` tinyint(1) NOT NULL DEFAULT 0,
  `order_id` varchar(128) DEFAULT NULL,
  `received_at` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`trx_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

COMMIT;
