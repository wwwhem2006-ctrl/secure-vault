import crypto from 'crypto';
import { getDB } from '../config/db';

export type SharePermission = 'viewer' | 'editor';

export interface FileShareRecord {
  id: string;
  _id: string;
  fileId: string;
  senderId: string;
  recipientId: string;
  permission: SharePermission;
  expiresAt: string | null;
  status: 'active' | 'revoked';
  isRevoked: boolean;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FileShareRow {
  id: string;
  file_id: string;
  sender_id: string;
  recipient_id: string;
  permission: SharePermission;
  created_at: string;
  expires_at: string | null;
  status: 'active' | 'revoked';
  revoked_at: string | null;
  updated_at: string;
}

function mapRow(row: FileShareRow): FileShareRecord {
  return {
    id: row.id,
    _id: row.id,
    fileId: row.file_id,
    senderId: row.sender_id,
    recipientId: row.recipient_id,
    permission: row.permission,
    expiresAt: row.expires_at,
    status: row.status,
    isRevoked: row.status === 'revoked',
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const FileShareModel = {
  findById(id: string): FileShareRecord | null {
    const row = getDB()
      .prepare('SELECT * FROM FileShares WHERE id = ?')
      .get(id) as FileShareRow | undefined;
    return row ? mapRow(row) : null;
  },

  findActiveForFileAndRecipient(fileId: string, recipientId: string): FileShareRecord | null {
    const now = new Date().toISOString();
    const row = getDB()
      .prepare(
        `SELECT * FROM FileShares
         WHERE file_id = ? AND recipient_id = ? AND status = 'active'
           AND (expires_at IS NULL OR expires_at > ?)
         LIMIT 1`
      )
      .get(fileId, recipientId, now) as FileShareRow | undefined;
    return row ? mapRow(row) : null;
  },

  findNonRevokedForFileAndRecipient(fileId: string, recipientId: string): FileShareRecord | null {
    const row = getDB()
      .prepare(
        `SELECT * FROM FileShares
         WHERE file_id = ? AND recipient_id = ? AND status = 'active'
         LIMIT 1`
      )
      .get(fileId, recipientId) as FileShareRow | undefined;
    return row ? mapRow(row) : null;
  },

  create(data: {
    fileId: string;
    senderId: string;
    recipientId: string;
    permission: SharePermission;
    expiresAt: Date | null;
  }): FileShareRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    getDB()
      .prepare(
        `INSERT INTO FileShares (
          id, file_id, sender_id, recipient_id, permission, created_at, expires_at, status, revoked_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NULL, ?)`
      )
      .run(
        id,
        data.fileId,
        data.senderId,
        data.recipientId,
        data.permission,
        now,
        data.expiresAt ? data.expiresAt.toISOString() : null,
        now
      );
    return this.findById(id)!;
  },

  updatePermission(
    id: string,
    updates: { permission?: SharePermission; expiresAt?: Date | null }
  ): FileShareRecord | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const permission = updates.permission ?? existing.permission;
    const expiresAt =
      updates.expiresAt !== undefined
        ? updates.expiresAt
          ? updates.expiresAt.toISOString()
          : null
        : existing.expiresAt;

    getDB()
      .prepare('UPDATE FileShares SET permission = ?, expires_at = ?, updated_at = ? WHERE id = ?')
      .run(permission, expiresAt, now, id);
    return this.findById(id);
  },

  revoke(id: string): void {
    const now = new Date().toISOString();
    getDB()
      .prepare(
        `UPDATE FileShares SET status = 'revoked', revoked_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(now, now, id);
  },

  countActiveBySender(senderId: string): number {
    const now = new Date().toISOString();
    const row = getDB()
      .prepare(
        `SELECT COUNT(*) AS count FROM FileShares
         WHERE sender_id = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > ?)`
      )
      .get(senderId, now) as { count: number };
    return row.count || 0;
  },

  countActiveByRecipient(recipientId: string): number {
    const now = new Date().toISOString();
    const row = getDB()
      .prepare(
        `SELECT COUNT(*) AS count FROM FileShares
         WHERE recipient_id = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > ?)`
      )
      .get(recipientId, now) as { count: number };
    return row.count || 0;
  },

  findSentPopulated(senderId: string, onlyActive = false, limit?: number) {
    const statusClause = onlyActive ? "AND fs.status = 'active'" : '';
    const limitClause = limit ? `LIMIT ${Number(limit)}` : '';
    const rows = getDB()
      .prepare(
        `SELECT
           fs.*,
           f.original_name AS f_original_name,
           f.file_extension AS f_extension,
           f.mime_type AS f_mime_type,
           f.file_size AS f_size,
           f.is_deleted AS f_is_deleted,
           u.full_name AS r_full_name,
           u.email AS r_email
         FROM FileShares fs
         INNER JOIN Files f ON f.id = fs.file_id
         INNER JOIN Users u ON u.id = fs.recipient_id
         WHERE fs.sender_id = ? ${statusClause}
         ORDER BY fs.created_at DESC
         ${limitClause}`
      )
      .all(senderId) as Array<
      FileShareRow & {
        f_original_name: string;
        f_extension: string;
        f_mime_type: string;
        f_size: number;
        f_is_deleted: number;
        r_full_name: string;
        r_email: string;
      }
    >;

    return rows.map((r) => ({
      _id: r.id,
      id: r.id,
      file: {
        _id: r.file_id,
        originalName: r.f_original_name,
        extension: r.f_extension,
        mimeType: r.f_mime_type,
        size: r.f_size,
        isDeleted: r.f_is_deleted === 1,
      },
      owner: r.sender_id,
      recipient: {
        _id: r.recipient_id,
        fullName: r.r_full_name,
        email: r.r_email,
      },
      permission: r.permission,
      expiresAt: r.expires_at,
      isRevoked: r.status === 'revoked',
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },

  findReceivedPopulated(recipientId: string) {
    const rows = getDB()
      .prepare(
        `SELECT
           fs.*,
           f.original_name AS f_original_name,
           f.file_extension AS f_extension,
           f.mime_type AS f_mime_type,
           f.file_size AS f_size,
           f.sha256_hash AS f_sha256_hash,
           f.is_deleted AS f_is_deleted,
           f.created_at AS f_created_at,
           f.updated_at AS f_updated_at,
           u.full_name AS o_full_name,
           u.email AS o_email
         FROM FileShares fs
         INNER JOIN Files f ON f.id = fs.file_id
         INNER JOIN Users u ON u.id = fs.sender_id
         WHERE fs.recipient_id = ? AND fs.status = 'active' AND f.is_deleted = 0
         ORDER BY fs.created_at DESC`
      )
      .all(recipientId) as Array<
      FileShareRow & {
        f_original_name: string;
        f_extension: string;
        f_mime_type: string;
        f_size: number;
        f_sha256_hash: string;
        f_is_deleted: number;
        f_created_at: string;
        f_updated_at: string;
        o_full_name: string;
        o_email: string;
      }
    >;

    return rows.map((r) => ({
      _id: r.id,
      id: r.id,
      file: {
        _id: r.file_id,
        originalName: r.f_original_name,
        extension: r.f_extension,
        mimeType: r.f_mime_type,
        size: r.f_size,
        sha256Hash: r.f_sha256_hash,
        isDeleted: r.f_is_deleted === 1,
        createdAt: r.f_created_at,
        updatedAt: r.f_updated_at,
      },
      owner: {
        _id: r.sender_id,
        fullName: r.o_full_name,
        email: r.o_email,
      },
      recipient: r.recipient_id,
      permission: r.permission,
      expiresAt: r.expires_at,
      isRevoked: false,
      status: r.expires_at && new Date(r.expires_at) <= new Date() ? 'expired' : 'active',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  },
};
