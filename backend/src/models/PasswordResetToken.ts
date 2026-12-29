import crypto from 'crypto';
import { getDB } from '../config/db';

export interface PasswordResetTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

interface PasswordResetRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used: number;
  created_at: string;
}

function mapRow(row: PasswordResetRow): PasswordResetTokenRecord {
  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    used: row.used === 1,
    createdAt: row.created_at,
  };
}

export const PasswordResetTokenModel = {
  create(data: { userId: string; tokenHash: string; expiresAt: Date }): PasswordResetTokenRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    getDB()
      .prepare(
        `INSERT INTO PasswordResetTokens (id, user_id, token_hash, expires_at, used, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`
      )
      .run(id, data.userId, data.tokenHash, data.expiresAt.toISOString(), now);

    const row = getDB()
      .prepare('SELECT * FROM PasswordResetTokens WHERE id = ?')
      .get(id) as PasswordResetRow;
    return mapRow(row);
  },

  findValidByTokenHash(tokenHash: string): PasswordResetTokenRecord | null {
    const now = new Date().toISOString();
    const row = getDB()
      .prepare(
        `SELECT * FROM PasswordResetTokens
         WHERE token_hash = ? AND used = 0 AND expires_at > ?
         LIMIT 1`
      )
      .get(tokenHash, now) as PasswordResetRow | undefined;
    return row ? mapRow(row) : null;
  },

  markUsed(id: string): void {
    getDB().prepare('UPDATE PasswordResetTokens SET used = 1 WHERE id = ?').run(id);
  },
};
