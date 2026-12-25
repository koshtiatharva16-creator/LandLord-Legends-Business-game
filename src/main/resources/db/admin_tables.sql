-- Run once in MySQL to add admin support and management audit tables.
-- JPA ddl-auto=update also creates app_users.role automatically.

USE business_game;

ALTER TABLE app_users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'PLAYER';

CREATE TABLE IF NOT EXISTS admin_users (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    app_user_id BIGINT NOT NULL,
    permissions VARCHAR(255) NOT NULL DEFAULT 'DASHBOARD,USERS,REPORTS',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_admin_app_user
        FOREIGN KEY (app_user_id) REFERENCES app_users(id)
        ON DELETE CASCADE,
    CONSTRAINT uq_admin_app_user UNIQUE (app_user_id)
);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    admin_username VARCHAR(40) NOT NULL,
    action VARCHAR(100) NOT NULL,
    target_username VARCHAR(40),
    details VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_admin_activity_created (created_at),
    INDEX idx_admin_activity_admin (admin_username)
);

CREATE TABLE IF NOT EXISTS admin_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value VARCHAR(500) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO admin_settings (setting_key, setting_value)
VALUES ('maintenance_mode', 'false'), ('allow_registration', 'true');

CREATE TABLE IF NOT EXISTS user_reports (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(40) NOT NULL,
    category VARCHAR(30) NOT NULL,
    subject VARCHAR(150) NOT NULL,
    description VARCHAR(2000) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_reports_status (status),
    INDEX idx_reports_created (created_at)
);

CREATE TABLE IF NOT EXISTS user_feedback (
    id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(40) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_feedback_rating (rating),
    INDEX idx_feedback_created (created_at)
);

-- Optional: insert a MySQL admin record after registering/updating the app user.
-- UPDATE app_users SET role = 'ADMIN' WHERE username = 'admin';
