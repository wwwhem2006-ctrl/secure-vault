import crypto from 'crypto';
import { getDB } from '../config/db';

export interface UserRecord {
  id: string;
  _id: string;
  fullName: string;
  email: string;
  passwordHash?: string;
  role: 'user' | 'admin';
  storageQuota: number;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
  storage_quota: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapUserRow(row: UserRow, includePassword = false): UserRecord {
  const user: UserRecord = {
    id: row.id,
    _id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    storageQuota: row.storage_quota,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includePassword) {
    user.passwordHash = row.password_hash;
  }
  return user;
}

export function sanitizeUser(user: UserRecord): Omit<UserRecord, 'passwordHash'> {
  const { passwordHash: _omit, ...safe } = user;
  return safe;
}

export const UserModel = {
  findById(id: string, includePassword = false): UserRecord | null {
    const row = getDB().prepare('SELECT * FROM Users WHERE id = ?').get(id) as UserRow | undefined;
    return row ? mapUserRow(row, includePassword) : null;
  },

  findByEmail(email: string, includePassword = false): UserRecord | null {
    const normalized = email.trim().toLowerCase();
    const row = getDB()
      .prepare('SELECT * FROM Users WHERE email = ?')
      .get(normalized) as UserRow | undefined;
    return row ? mapUserRow(row, includePassword) : null;
  },

  create(data: {
    fullName: string;
    email: string;
    passwordHash: string;
    role?: 'user' | 'admin';
    storageQuota?: number;
    lastLoginAt?: Date | null;
  }): UserRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const normalizedEmail = data.email.trim().toLowerCase();
    const role = data.role || 'user';
    const quota = data.storageQuota ?? 5 * 1024 * 1024 * 1024;
    const lastLogin = data.lastLoginAt ? data.lastLoginAt.toISOString() : null;

    getDB()
      .prepare(
        `INSERT INTO Users (id, full_name, email, password_hash, role, storage_quota, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, data.fullName.trim(), normalizedEmail, data.passwordHash, role, quota, lastLogin, now, now);

    return this.findById(id)!;
  },

  updateLastLogin(id: string): void {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Users SET last_login_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, id);
  },

  updateProfile(id: string, updates: { fullName?: string; passwordHash?: string }): UserRecord | null {
    const existing = this.findById(id, true);
    if (!existing) return null;

    const now = new Date().toISOString();
    const fullName = updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;
    const passwordHash =
      updates.passwordHash !== undefined ? updates.passwordHash : existing.passwordHash!;

    getDB()
      .prepare('UPDATE Users SET full_name = ?, password_hash = ?, updated_at = ? WHERE id = ?')
      .run(fullName, passwordHash, now, id);

    return this.findById(id);
  },

  searchByEmail(query: string, excludeUserId: string, limit = 10): Array<{ _id: string; fullName: string; email: string }> {
    const pattern = `%${query.trim().toLowerCase()}%`;
    const rows = getDB()
      .prepare(
        `SELECT id, full_name, email FROM Users
         WHERE id != ? AND LOWER(email) LIKE ?
         ORDER BY email ASC
         LIMIT ?`
      )
      .all(excludeUserId, pattern, limit) as Array<{ id: string; full_name: string; email: string }>;

    return rows.map((r) => ({
      _id: r.id,
      fullName: r.full_name,
      email: r.email,
    }));
  },
};
