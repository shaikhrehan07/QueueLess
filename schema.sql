-- =====================================================
-- Project: QueueLess
-- Description: Virtual Queue Management System
-- Database: MySQL 8.0+
-- Author: Shaikh Rehan
-- =====================================================

-- Select an empty database before executing this file.
-- This file contains database structure only.
-- No user records or sensitive credentials are included.


-- =====================================================
-- 1. Businesses Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `businesses` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `type` VARCHAR(200) DEFAULT NULL,
    `address` VARCHAR(266) DEFAULT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (`id`)
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- 2. User Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `user` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `password` VARCHAR(100) NOT NULL,
    `role` ENUM('user', 'admin') DEFAULT 'user',
    `create_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (`id`),
    UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- 3. Services Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `services` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `business_id` INT NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `avg_time` INT DEFAULT 5,

    PRIMARY KEY (`id`),

    KEY `business_id` (`business_id`),

    CONSTRAINT `services_ibfk_1`
        FOREIGN KEY (`business_id`)
        REFERENCES `businesses` (`id`)
        ON DELETE CASCADE
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- 4. Queue Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `queue` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `service_id` INT NOT NULL,
    `current_token` INT DEFAULT 0,
    `last_token` INT DEFAULT 0,

    PRIMARY KEY (`id`),

    UNIQUE KEY `unique_service_queue` (`service_id`),

    CONSTRAINT `queue_ibfk_1`
        FOREIGN KEY (`service_id`)
        REFERENCES `services` (`id`)
        ON DELETE CASCADE
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- 5. Tokens Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `tokens` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `queue_id` INT NOT NULL,
    `user_id` INT DEFAULT NULL,
    `token_number` INT NOT NULL,

    `status` ENUM(
        'waiting',
        'servicing',
        'completed',
        'skipped',
        'cancelled'
    ) DEFAULT 'waiting',

    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    `active_user_id` INT GENERATED ALWAYS AS (
        CASE
            WHEN `status` IN ('waiting', 'servicing')
            THEN `user_id`
            ELSE NULL
        END
    ) VIRTUAL,

    PRIMARY KEY (`id`),

    UNIQUE KEY `unique_active_token` (
        `queue_id`,
        `active_user_id`
    ),

    UNIQUE KEY `unique_queue_token` (
    `queue_id`,
    `token_number`
),

KEY `user_id` (`user_id`),

    CONSTRAINT `tokens_ibfk_1`
        FOREIGN KEY (`queue_id`)
        REFERENCES `queue` (`id`)
        ON DELETE CASCADE,

    CONSTRAINT `tokens_ibfk_2`
        FOREIGN KEY (`user_id`)
        REFERENCES `user` (`id`)
        ON DELETE SET NULL
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- 6. Sessions Table
-- =====================================================

CREATE TABLE IF NOT EXISTS `sessions` (
    `session_id` VARCHAR(128)
        CHARACTER SET utf8mb4
        COLLATE utf8mb4_bin NOT NULL,

    `expires` INT UNSIGNED NOT NULL,

    `data` MEDIUMTEXT
        CHARACTER SET utf8mb4
        COLLATE utf8mb4_bin,

    PRIMARY KEY (`session_id`)
) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- =====================================================
-- End of QueueLess Database Schema
-- =====================================================