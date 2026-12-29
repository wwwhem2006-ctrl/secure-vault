import crypto from 'crypto';
import { getDB } from '../config/db';

export interface IEncryptionMetadata {
  algorithm: 'aes-256-gcm';
  iv: string;
  authTag: string;
  encryptedDek: string;
  dekIv: string;
  dekAuthTag: string;
  encryptedAt: Date;
}

export interface FileRecord {
  id: string;
  _id: string;
  ownerId: string;
  originalName: string;
  storedName: string;
  extension: string;
  mimeType: string;
  size: number;
  storagePath: string;
  encryption: IEncryptionMetadata;
  sha256Hash: string;
  isStarred: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicFileJson {
  _id: string;
  owner: string;
  originalName: string;
  extension: string;
  mimeType: string;
  size: number;
  sha256Hash: string;
  encryptionStatus: 'encrypted' | 'unencrypted';
  encryptionAlgorithm: string;
  encryptedAt: string;
  isStarred: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lastAccessedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FileRow {
  id: string;
  owner_id: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  file_extension: string;
  file_size: number;
  storage_path: string;
  encryption_algorithm: string;
  encrypted_dek: string;
  iv: string;
  auth_tag: string;
  dek_iv: string;
  dek_auth_tag: string;
  sha256_hash: string;
  is_starred: number;
  is_deleted: number;
  deleted_at: string | null;
  last_accessed_at: string | null;
  encrypted_at: string;
  created_at: string;
  updated_at: string;
}

function mapFileRow(row: FileRow): FileRecord {
  return {
    id: row.id,
    _id: row.id,
    ownerId: row.owner_id,
    originalName: row.original_name,
    storedName: row.stored_name,
    extension: row.file_extension,
    mimeType: row.mime_type,
    size: row.file_size,
    storagePath: row.storage_path,
    encryption: {
      algorithm: (row.encryption_algorithm as 'aes-256-gcm') || 'aes-256-gcm',
      iv: row.iv,
      authTag: row.auth_tag,
      encryptedDek: row.encrypted_dek,
      dekIv: row.dek_iv,
      dekAuthTag: row.dek_auth_tag,
      encryptedAt: new Date(row.encrypted_at),
    },
    sha256Hash: row.sha256_hash,
    isStarred: row.is_starred === 1,
    isDeleted: row.is_deleted === 1,
    deletedAt: row.deleted_at,
    lastAccessedAt: row.last_accessed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPublicFileJson(file: FileRecord): PublicFileJson {
  return {
    _id: file.id,
    owner: file.ownerId,
    originalName: file.originalName,
    extension: file.extension,
    mimeType: file.mimeType,
    size: file.size,
    sha256Hash: file.sha256Hash,
    encryptionStatus: file.encryption ? 'encrypted' : 'unencrypted',
    encryptionAlgorithm: file.encryption?.algorithm || 'aes-256-gcm',
    encryptedAt: file.encryption?.encryptedAt?.toISOString() || file.createdAt,
    isStarred: file.isStarred,
    isDeleted: file.isDeleted,
    deletedAt: file.deletedAt,
    lastAccessedAt: file.lastAccessedAt,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
  };
}

export const FileModel = {
  findById(id: string): FileRecord | null {
    const row = getDB().prepare('SELECT * FROM Files WHERE id = ?').get(id) as FileRow | undefined;
    return row ? mapFileRow(row) : null;
  },

  create(data: {
    ownerId: string;
    originalName: string;
    storedName: string;
    extension: string;
    mimeType: string;
    size: number;
    storagePath: string;
    encryption: IEncryptionMetadata;
    sha256Hash: string;
  }): FileRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const encryptedAt = data.encryption.encryptedAt.toISOString();

    getDB()
      .prepare(
        `INSERT INTO Files (
          id, owner_id, original_name, stored_name, mime_type, file_extension,
          file_size, storage_path, encryption_algorithm, encrypted_dek, iv, auth_tag,
          dek_iv, dek_auth_tag, sha256_hash, is_starred, is_deleted,
          deleted_at, last_accessed_at, encrypted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, NULL, ?, ?, ?)`
      )
      .run(
        id,
        data.ownerId,
        data.originalName,
        data.storedName,
        data.mimeType,
        data.extension.toLowerCase(),
        data.size,
        data.storagePath,
        data.encryption.algorithm,
        data.encryption.encryptedDek,
        data.encryption.iv,
        data.encryption.authTag,
        data.encryption.dekIv,
        data.encryption.dekAuthTag,
        data.sha256Hash,
        encryptedAt,
        now,
        now
      );

    return this.findById(id)!;
  },

  getStorageStats(ownerId: string): { totalSize: number; count: number } {
    const row = getDB()
      .prepare(
        `SELECT COALESCE(SUM(file_size), 0) AS totalSize, COUNT(*) AS count
         FROM Files WHERE owner_id = ? AND is_deleted = 0`
      )
      .get(ownerId) as { totalSize: number; count: number };
    return { totalSize: row.totalSize || 0, count: row.count || 0 };
  },

  countByOwner(ownerId: string, opts: { isDeleted?: boolean; isStarred?: boolean; encrypted?: boolean } = {}): number {
    const clauses = ['owner_id = ?'];
    const params: unknown[] = [ownerId];

    if (opts.isDeleted !== undefined) {
      clauses.push('is_deleted = ?');
      params.push(opts.isDeleted ? 1 : 0);
    }
    if (opts.isStarred !== undefined) {
      clauses.push('is_starred = ?');
      params.push(opts.isStarred ? 1 : 0);
    }
    if (opts.encrypted) {
      clauses.push("encryption_algorithm = 'aes-256-gcm'");
    }

    const row = getDB()
      .prepare(`SELECT COUNT(*) AS count FROM Files WHERE ${clauses.join(' AND ')}`)
      .get(...params) as { count: number };
    return row.count || 0;
  },

  list(params: {
    ownerId: string;
    page: number;
    limit: number;
    search?: string;
    extensions?: string[];
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    starred?: boolean;
    trash?: boolean;
    recent?: boolean;
  }): { files: FileRecord[]; total: number } {
    const clauses = ['owner_id = ?'];
    const values: unknown[] = [params.ownerId];

    if (params.starred) {
      clauses.push('is_starred = 1');
      clauses.push('is_deleted = 0');
    } else {
      clauses.push('is_deleted = ?');
      values.push(params.trash ? 1 : 0);
    }

    if (params.search) {
      clauses.push('LOWER(original_name) LIKE ?');
      values.push(`%${params.search.toLowerCase()}%`);
    }

    if (params.extensions && params.extensions.length > 0) {
      const placeholders = params.extensions.map(() => '?').join(', ');
      clauses.push(`file_extension IN (${placeholders})`);
      values.push(...params.extensions);
    }

    const sortColumnMap: Record<string, string> = {
      name: 'original_name',
      size: 'file_size',
      date: params.recent ? 'updated_at' : 'created_at',
    };
    const sortCol = sortColumnMap[params.sortBy || 'date'] || 'created_at';
    const order = params.sortOrder === 'asc' ? 'ASC' : 'DESC';
    const whereSql = clauses.join(' AND ');

    const countRow = getDB()
      .prepare(`SELECT COUNT(*) AS total FROM Files WHERE ${whereSql}`)
      .get(...values) as { total: number };

    const offset = (params.page - 1) * params.limit;
    const rows = getDB()
      .prepare(
        `SELECT * FROM Files WHERE ${whereSql} ORDER BY ${sortCol} ${order} LIMIT ? OFFSET ?`
      )
      .all(...values, params.limit, offset) as FileRow[];

    return {
      files: rows.map(mapFileRow),
      total: countRow.total || 0,
    };
  },

  findRecent(ownerId: string, limit = 6): FileRecord[] {
    const rows = getDB()
      .prepare(
        'SELECT * FROM Files WHERE owner_id = ? AND is_deleted = 0 ORDER BY updated_at DESC LIMIT ?'
      )
      .all(ownerId, limit) as FileRow[];
    return rows.map(mapFileRow);
  },

  updateLastAccessed(id: string): void {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Files SET last_accessed_at = ? WHERE id = ?')
      .run(now, id);
  },

  rename(id: string, newName: string): FileRecord | null {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Files SET original_name = ?, updated_at = ? WHERE id = ?')
      .run(newName, now, id);
    return this.findById(id);
  },

  toggleStar(id: string, isStarred: boolean): FileRecord | null {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Files SET is_starred = ?, updated_at = ? WHERE id = ?')
      .run(isStarred ? 1 : 0, now, id);
    return this.findById(id);
  },

  softDelete(id: string): FileRecord | null {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Files SET is_deleted = 1, deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, id);
    return this.findById(id);
  },

  restore(id: string): FileRecord | null {
    const now = new Date().toISOString();
    getDB()
      .prepare('UPDATE Files SET is_deleted = 0, deleted_at = NULL, updated_at = ? WHERE id = ?')
      .run(now, id);
    return this.findById(id);
  },

  deleteById(id: string): void {
    getDB().prepare('DELETE FROM Files WHERE id = ?').run(id);
  },
};
