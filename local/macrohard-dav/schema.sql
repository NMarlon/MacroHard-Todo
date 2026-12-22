-- MacroHard Todo WebDAV metadata schema (MySQL / MariaDB, InnoDB, utf8mb4).
-- Applied by install.php; the mht_ prefix keeps it isolated from other apps.

CREATE TABLE IF NOT EXISTS mht_users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL,
  updated_at    DATETIME NOT NULL,
  UNIQUE KEY uq_mht_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mht_files (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  rel_path     VARCHAR(1024) NOT NULL,
  is_dir       TINYINT(1) NOT NULL DEFAULT 0,
  size_bytes   BIGINT UNSIGNED NOT NULL DEFAULT 0,
  etag         CHAR(64) NOT NULL DEFAULT '',
  content_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  updated_at   DATETIME NOT NULL,
  UNIQUE KEY uq_mht_files_user_path (user_id, rel_path(512)),
  KEY idx_mht_files_parent (user_id, rel_path(255)),
  CONSTRAINT fk_mht_files_user FOREIGN KEY (user_id) REFERENCES mht_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mht_state (
  k          VARCHAR(64) NOT NULL PRIMARY KEY,
  v          TEXT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
