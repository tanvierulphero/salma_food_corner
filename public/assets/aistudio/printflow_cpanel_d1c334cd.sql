CREATE TABLE IF NOT EXISTS pf_shops (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(150) NOT NULL,
 slug VARCHAR(100) NOT NULL UNIQUE,
 phone VARCHAR(30) NULL,
 address TEXT NULL,
 status ENUM('active','suspended','closed') NOT NULL DEFAULT 'active',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_customers (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 name VARCHAR(120) NOT NULL,
 phone VARCHAR(30) NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_pf_customer_phone (shop_id,phone),
 CONSTRAINT fk_pf_customer_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_documents (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 customer_id BIGINT UNSIGNED NULL,
 original_name VARCHAR(255) NOT NULL,
 stored_name VARCHAR(255) NOT NULL,
 storage_path VARCHAR(500) NOT NULL,
 mime_type VARCHAR(120) NOT NULL,
 extension VARCHAR(12) NOT NULL,
 file_size BIGINT UNSIGNED NOT NULL,
 sha256 CHAR(64) NOT NULL,
 page_count INT UNSIGNED NULL,
 conversion_status ENUM('pending','processing','ready','failed','not_required') NOT NULL DEFAULT 'pending',
 status ENUM('active','expired','deleted','quarantined') NOT NULL DEFAULT 'active',
 expires_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY idx_pf_doc_expiry (status,expires_at),
 CONSTRAINT fk_pf_doc_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id),
 CONSTRAINT fk_pf_doc_customer FOREIGN KEY (customer_id) REFERENCES pf_customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_orders (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 customer_id BIGINT UNSIGNED NULL,
 order_number VARCHAR(40) NOT NULL,
 customer_name VARCHAR(150) NULL,
 customer_phone VARCHAR(30) NULL,
 subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
 discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
 payment_status ENUM('unpaid','pending','partial','paid','refunded','failed') NOT NULL DEFAULT 'unpaid',
 order_status ENUM('draft','pending_payment','confirmed','queued','printing','completed','failed','cancelled') NOT NULL DEFAULT 'draft',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_pf_order_number (shop_id,order_number),
 KEY idx_pf_order_status (shop_id,order_status,created_at),
 CONSTRAINT fk_pf_order_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id),
 CONSTRAINT fk_pf_order_customer FOREIGN KEY (customer_id) REFERENCES pf_customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_order_items (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 order_id BIGINT UNSIGNED NOT NULL,
 document_id BIGINT UNSIGNED NOT NULL,
 copies SMALLINT UNSIGNED NOT NULL DEFAULT 1,
 paper_size ENUM('A4','A3','LEGAL','LETTER','OTHER') NOT NULL DEFAULT 'A4',
 color_mode ENUM('bw','color') NOT NULL DEFAULT 'bw',
 sides ENUM('single','duplex') NOT NULL DEFAULT 'single',
 orientation ENUM('portrait','landscape','auto') NOT NULL DEFAULT 'auto',
 selected_pages VARCHAR(500) NULL,
 page_count INT UNSIGNED NULL,
 price_per_side DECIMAL(10,2) NULL,
 line_total DECIMAL(12,2) NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_pf_item_order FOREIGN KEY (order_id) REFERENCES pf_orders(id),
 CONSTRAINT fk_pf_item_document FOREIGN KEY (document_id) REFERENCES pf_documents(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_payments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 order_id BIGINT UNSIGNED NOT NULL,
 method ENUM('cash','bkash','nagad','sslcommerz','other') NOT NULL,
 provider_reference VARCHAR(190) NULL,
 amount DECIMAL(12,2) NOT NULL,
 status ENUM('initiated','pending','verified','failed','refunded') NOT NULL DEFAULT 'initiated',
 verified_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_pf_payment_ref (method,provider_reference),
 CONSTRAINT fk_pf_payment_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id),
 CONSTRAINT fk_pf_payment_order FOREIGN KEY (order_id) REFERENCES pf_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_printer_agents (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 agent_name VARCHAR(120) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE,
 computer_name VARCHAR(150) NULL,
 last_seen_at DATETIME NULL,
 status ENUM('active','revoked') NOT NULL DEFAULT 'active',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_pf_agent_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_printers (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 agent_id BIGINT UNSIGNED NULL,
 printer_name VARCHAR(190) NOT NULL,
 connection_type ENUM('usb','network','other') NOT NULL DEFAULT 'usb',
 is_color TINYINT(1) NOT NULL DEFAULT 0,
 supports_duplex TINYINT(1) NOT NULL DEFAULT 0,
 status ENUM('active','disabled','offline') NOT NULL DEFAULT 'active',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_pf_printer_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id),
 CONSTRAINT fk_pf_printer_agent FOREIGN KEY (agent_id) REFERENCES pf_printer_agents(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pf_print_queue (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 shop_id BIGINT UNSIGNED NOT NULL,
 order_item_id BIGINT UNSIGNED NOT NULL,
 printer_id BIGINT UNSIGNED NULL,
 priority SMALLINT NOT NULL DEFAULT 100,
 status ENUM('waiting','claimed','processing','completed','failed','cancelled') NOT NULL DEFAULT 'waiting',
 claimed_at DATETIME NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY idx_pf_queue (shop_id,status,priority,created_at),
 CONSTRAINT fk_pf_queue_shop FOREIGN KEY (shop_id) REFERENCES pf_shops(id),
 CONSTRAINT fk_pf_queue_item FOREIGN KEY (order_item_id) REFERENCES pf_order_items(id),
 CONSTRAINT fk_pf_queue_printer FOREIGN KEY (printer_id) REFERENCES pf_printers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO pf_shops (name,slug,phone,address)
SELECT 'My Print Shop','my-print-shop',NULL,'Gazipur, Bangladesh'
WHERE NOT EXISTS (SELECT 1 FROM pf_shops WHERE slug='my-print-shop');
