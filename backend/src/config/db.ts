import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { getEnv } from './env';

let dbInstance: Database.Database | null = null;

function initializeSchema(db: Database.Database): void {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS Users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      storage_quota INTEGER NOT NULL DEFAULT 5368709120,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON Users(email);

    CREATE TABLE IF NOT EXISTS Files (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      file_extension TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      encryption_algorithm TEXT NOT NULL DEFAULT 'aes-256-gcm',
      encrypted_dek TEXT NOT NULL,
      iv TEXT NOT NULL,
      auth_tag TEXT NOT NULL,
      dek_iv TEXT NOT NULL,
      dek_auth_tag TEXT NOT NULL,
      sha256_hash TEXT NOT NULL,
      is_starred INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      last_accessed_at TEXT,
      encrypted_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_files_owner_deleted_created
      ON Files(owner_id, is_deleted, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_files_owner_starred
      ON Files(owner_id, is_starred);
    CREATE INDEX IF NOT EXISTS idx_files_original_name
      ON Files(original_name);

    CREATE TABLE IF NOT EXISTS FileShares (
      id TEXT PRIMARY KEY,
      file_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      permission TEXT NOT NULL DEFAULT 'viewer' CHECK (permission IN ('viewer', 'editor')),
      created_at TEXT NOT NULL,
      expires_at TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
      revoked_at TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (file_id) REFERENCES Files(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES Users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_file_shares_file_recipient
      ON FileShares(file_id, recipient_id);
    CREATE INDEX IF NOT EXISTS idx_file_shares_sender
      ON FileShares(sender_id, status);
    CREATE INDEX IF NOT EXISTS idx_file_shares_recipient
      ON FileShares(recipient_id, status);

    CREATE TABLE IF NOT EXISTS ShareLinks (
      id TEXT PRIMARY KEY,
      file_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      access_type TEXT NOT NULL DEFAULT 'anyone' CHECK (access_type IN ('anyone', 'specific_emails')),
      allowed_emails TEXT NOT NULL DEFAULT '[]',
      password_hash TEXT,
      has_password INTEGER NOT NULL DEFAULT 0,
      permission TEXT NOT NULL DEFAULT 'viewer' CHECK (permission IN ('viewer', 'editor')),
      expires_at TEXT,
      max_downloads INTEGER,
      download_count INTEGER NOT NULL DEFAULT 0,
      is_revoked INTEGER NOT NULL DEFAULT 0,
      revoked_at TEXT,
      last_accessed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (file_id) REFERENCES Files(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_share_links_token_hash ON ShareLinks(token_hash);
    CREATE INDEX IF NOT EXISTS idx_share_links_file ON ShareLinks(file_id);
    CREATE INDEX IF NOT EXISTS idx_share_links_owner ON ShareLinks(owner_id, is_revoked);

    CREATE TABLE IF NOT EXISTS ActivityLogs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      file_id TEXT,
      resource_type TEXT NOT NULL DEFAULT 'auth',
      resource_id TEXT,
      resource_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failure')),
      details TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT 'unknown',
      user_agent TEXT NOT NULL DEFAULT 'unknown',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE SET NULL,
      FOREIGN KEY (file_id) REFERENCES Files(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created
      ON ActivityLogs(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_action
      ON ActivityLogs(action);

    CREATE TABLE IF NOT EXISTS PasswordResetTokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_password_reset_token_hash
      ON PasswordResetTokens(token_hash);
    CREATE INDEX IF NOT EXISTS idx_password_reset_user
      ON PasswordResetTokens(user_id);
  `);
}

export function initDB(customDbPath?: string): Database.Database {
  const dbPath = customDbPath || getEnv().DB_PATH;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  initializeSchema(db);

  dbInstance = db;
  return db;
}

export function getDB(): Database.Database {
  if (!dbInstance) {
    return initDB();
  }
  return dbInstance;
}

export function checkDBHealth(): boolean {
  try {
    const db = getDB();
    const row = db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    return row?.ok === 1;
  } catch {
    return false;
  }
}

export function closeDB(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
