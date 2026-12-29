import crypto from 'crypto';
import { getDB } from '../config/db';

export interface ShareLinkRecord {
  id: string;
  _id: string;
  fileId: string;
  ownerId: string;
  tokenHash: string;
  accessType: 'anyone' | 'specific_emails';
  allowedEmails: string[];
  passwordHash: string | null;
  hasPassword: boolean;
  permission: 'viewer' | 'editor';
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  isRevoked: boolean;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ShareLinkRow {
  id: string;
  file_id: string;
  owner_id: string;
  token_hash: string;
  access_type: 'anyone' | 'specific_emails';
  allowed_emails: string;
  password_hash: string | null;
  has_password: number;
  permission: 'viewer' | 'editor';
  expires_at: string | null;
  max_downloads: number | null;
  download_count: number;
  is_revoked: number;
  revoked_at: string | null;
  last_accessed_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: ShareLinkRow): ShareLinkRecord {
  let allowedEmails: string[] = [];
  try {
    allowedEmails = JSON.parse(row.allowed_emails || '[]');
  } catch {
    allowedEmails = [];
  }

  return {
    id: row.id,
    _id: row.id,
    fileId: row.file_id,
    ownerId: row.owner_id,
    tokenHash: row.token_hash,
    accessType: row.access_type,
    allowedEmails,
    passwordHash: row.password_hash,
    hasPassword: row.has_password === 1,
    permission: row.permission,
    expiresAt: row.expires_at,
    maxDownloads: row.max_downloads,
    downloadCount: row.download_count,
    isRevoked: row.is_revoked === 1,
    revokedAt: row.revoked_at,
    lastAccessedAt: row.last_accessed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPublicShareLinkJson(link: ShareLinkRecord) {
  const { tokenHash: _t, passwordHash: _p, ...safe } = link;
  return safe;
}

export const ShareLinkModel = {
  findById(id: string): ShareLinkRecord | null {
    const row = getDB()
      .prepare('SELECT * FROM ShareLinks WHERE id = ?')
      .get(id) as ShareLinkRow | undefined;
    return row ? mapRow(row) : null;
  },

  findByTokenHash(tokenHash: string): ShareLinkRecord | null {
    const row = getDB()
      .prepare('SELECT * FROM ShareLinks WHERE token_hash = ?')
      .get(tokenHash) as ShareLinkRow | undefined;
    return row ? mapRow(row) : null;
  },

  create(data: {
    fileId: string;
    ownerId: string;
    tokenHash: string;
    accessType: 'anyone' | 'specific_emails';
    allowedEmails: string[];
    passwordHash: string | null;
    hasPassword: boolean;
    permission: 'viewer' | 'editor';
    expiresAt: Date | null;
    maxDownloads: number | null;
  }): ShareLinkRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    getDB()
      .prepare(
        `INSERT INTO ShareLinks (
          id, file_id, owner_id, token_hash, access_type, allowed_emails,
          password_hash, has_password, permission, expires_at, max_downloads,
          download_count, is_revoked, revoked_at, last_accessed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, NULL, ?, ?)`
      )
      .run(
        id,
        data.fileId,
        data.ownerId,
        data.tokenHash,
        data.accessType,
        JSON.stringify(data.allowedEmails),
        data.passwordHash,
        data.hasPassword ? 1 : 0,
        data.permission,
        data.expiresAt ? data.expiresAt.toISOString() : null,
        data.maxDownloads,
        now,
        now
      );
    return this.findById(id)!;
  },

  updateSettings(
    id: string,
    updates: { permission?: 'viewer' | 'editor'; expiresAt?: Date | null; maxDownloads?: number | null }
  ): ShareLinkRecord | null {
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
    const maxDownloads =
      updates.maxDownloads !== undefined ? updates.maxDownloads : existing.maxDownloads;

    getDB()
      .prepare(
        'UPDATE ShareLinks SET permission = ?, expires_at = ?, max_downloads = ?, updated_at = ? WHERE id = ?'
      )
      .run(permission, expiresAt, maxDownloads, now, id);
    return this.findById(id);
  },

  revoke(id: string): void {
    const now = new Date().toISOString();
    getDB()
      .prepare(
        'UPDATE ShareLinks SET is_revoked = 1, revoked_at = ?, updated_at = ? WHERE id = ?'
      )
      .run(now, now, id);
  },

  incrementDownloadIfAllowed(id: string): ShareLinkRecord | null {
    const now = new Date().toISOString();
    const result = getDB()
      .prepare(
        `UPDATE ShareLinks
         SET download_count = download_count + 1, last_accessed_at = ?, updated_at = ?
         WHERE id = ? AND is_revoked = 0 AND (max_downloads IS NULL OR download_count < max_downloads)`
      )
      .run(now, now, id);

    if (result.changes === 0) return null;
    return this.findById(id);
  },

  countByOwner(ownerId: string): { active: number; expired: number; revoked: number } {
    const now = new Date().toISOString();
    const active = (
      getDB()
        .prepare(
          `SELECT COUNT(*) AS count FROM ShareLinks
           WHERE owner_id = ? AND is_revoked = 0 AND (expires_at IS NULL OR expires_at > ?)`
        )
        .get(ownerId, now) as { count: number }
    ).count;

    const expired = (
      getDB()
        .prepare(
          `SELECT COUNT(*) AS count FROM ShareLinks
           WHERE owner_id = ? AND is_revoked = 0 AND expires_at IS NOT NULL AND expires_at <= ?`
        )
        .get(ownerId, now) as { count: number }
    ).count;

    const revoked = (
      getDB()
        .prepare('SELECT COUNT(*) AS count FROM ShareLinks WHERE owner_id = ? AND is_revoked = 1')
        .get(ownerId) as { count: number }
    ).count;

    return { active, expired, revoked };
  },

  findByOwnerPopulated(ownerId: string, onlyActive = false, limit?: number) {
    const activeClause = onlyActive ? 'AND sl.is_revoked = 0' : '';
    const limitClause = limit ? `LIMIT ${Number(limit)}` : '';
    const rows = getDB()
      .prepare(
        `SELECT
           sl.*,
           f.original_name AS f_original_name,
           f.file_extension AS f_extension,
           f.mime_type AS f_mime_type,
           f.file_size AS f_size,
           f.is_deleted AS f_is_deleted
         FROM ShareLinks sl
         INNER JOIN Files f ON f.id = sl.file_id
         WHERE sl.owner_id = ? ${activeClause}
         ORDER BY sl.created_at DESC
         ${limitClause}`
      )
      .all(ownerId) as Array<
      ShareLinkRow & {
        f_original_name: string;
        f_extension: string;
        f_mime_type: string;
        f_size: number;
        f_is_deleted: number;
      }
    >;

    return rows.map((r) => {
      const mapped = mapRow(r);
      const { tokenHash: _t, passwordHash: _p, ...safe } = mapped;
      return {
        ...safe,
        file: {
          _id: r.file_id,
          originalName: r.f_original_name,
          extension: r.f_extension,
          mimeType: r.f_mime_type,
          size: r.f_size,
          isDeleted: r.f_is_deleted === 1,
        },
      };
    });
  },
};
