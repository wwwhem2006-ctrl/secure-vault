import crypto from 'crypto';
import { getDB } from '../config/db';

export type ActivityAction =
  | 'REGISTER'
  | 'LOGIN'
  | 'LOGOUT'
  | 'PASSWORD_RESET_REQUEST'
  | 'PASSWORD_RESET'
  | 'PROFILE_UPDATE'
  | 'FILE_UPLOAD'
  | 'FILE_DOWNLOAD'
  | 'FILE_PREVIEW'
  | 'FILE_RENAME'
  | 'FILE_DELETE'
  | 'FILE_RESTORE'
  | 'FILE_PERMANENT_DELETE'
  | 'FILE_STAR'
  | 'SHARE_USER_CREATE'
  | 'SHARE_LINK_CREATE'
  | 'SHARE_PERMISSION_UPDATE'
  | 'SHARE_REVOKE'
  | 'PUBLIC_SHARE_ACCESS'
  | 'PUBLIC_SHARE_DOWNLOAD'
  | 'FAILED_LOGIN'
  | 'FAILED_ACCESS'
  | 'INTEGRITY_FAILURE';

export interface ActivityLogRecord {
  id: string;
  _id: string;
  user: string | null;
  action: ActivityAction;
  fileId: string | null;
  resourceType: 'auth' | 'file' | 'share' | 'link';
  resourceId: string | null;
  resourceName: string;
  status: 'success' | 'failure';
  ipAddress: string;
  userAgent: string;
  details: string;
  createdAt: string;
}

interface ActivityLogRow {
  id: string;
  user_id: string | null;
  action: ActivityAction;
  file_id: string | null;
  resource_type: 'auth' | 'file' | 'share' | 'link';
  resource_id: string | null;
  resource_name: string;
  status: 'success' | 'failure';
  details: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

function mapRow(row: ActivityLogRow): ActivityLogRecord {
  return {
    id: row.id,
    _id: row.id,
    user: row.user_id,
    action: row.action,
    fileId: row.file_id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    resourceName: row.resource_name,
    status: row.status,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    details: row.details,
    createdAt: row.created_at,
  };
}

export const ActivityLogModel = {
  create(data: {
    userId: string | null;
    action: ActivityAction;
    fileId?: string | null;
    resourceType: 'auth' | 'file' | 'share' | 'link';
    resourceId: string | null;
    resourceName: string;
    status: 'success' | 'failure';
    ipAddress: string;
    userAgent: string;
    details: string;
  }): ActivityLogRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const fileId =
      data.fileId !== undefined
        ? data.fileId
        : data.resourceType === 'file'
          ? data.resourceId
          : null;

    getDB()
      .prepare(
        `INSERT INTO ActivityLogs (
          id, user_id, action, file_id, resource_type, resource_id,
          resource_name, status, details, ip_address, user_agent, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        data.userId,
        data.action,
        fileId,
        data.resourceType,
        data.resourceId,
        data.resourceName,
        data.status,
        data.details,
        data.ipAddress,
        data.userAgent,
        now
      );

    const row = getDB()
      .prepare('SELECT * FROM ActivityLogs WHERE id = ?')
      .get(id) as ActivityLogRow;
    return mapRow(row);
  },

  findRecentByUser(userId: string, limit = 10): ActivityLogRecord[] {
    const rows = getDB()
      .prepare('SELECT * FROM ActivityLogs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(userId, limit) as ActivityLogRow[];
    return rows.map(mapRow);
  },

  findRecentByUserAndActions(
    userId: string,
    actions: string[],
    status?: 'success' | 'failure',
    limit = 5
  ): ActivityLogRecord[] {
    const placeholders = actions.map(() => '?').join(', ');
    const params: unknown[] = [userId, ...actions];
    let statusClause = '';
    if (status) {
      statusClause = 'AND status = ?';
      params.push(status);
    }
    params.push(limit);

    const rows = getDB()
      .prepare(
        `SELECT * FROM ActivityLogs
         WHERE user_id = ? AND action IN (${placeholders}) ${statusClause}
         ORDER BY created_at DESC LIMIT ?`
      )
      .all(...params) as ActivityLogRow[];
    return rows.map(mapRow);
  },

  countByUserAndAction(userId: string, action: string): number {
    const row = getDB()
      .prepare('SELECT COUNT(*) AS count FROM ActivityLogs WHERE user_id = ? AND action = ?')
      .get(userId, action) as { count: number };
    return row.count || 0;
  },

  list(params: {
    userId: string;
    page: number;
    limit: number;
    action?: string;
    status?: string;
  }): { logs: ActivityLogRecord[]; total: number } {
    const clauses = ['user_id = ?'];
    const values: unknown[] = [params.userId];

    if (params.action && params.action !== 'all') {
      clauses.push('action = ?');
      values.push(params.action);
    }
    if (params.status && params.status !== 'all') {
      clauses.push('status = ?');
      values.push(params.status);
    }

    const whereSql = clauses.join(' AND ');
    const countRow = getDB()
      .prepare(`SELECT COUNT(*) AS total FROM ActivityLogs WHERE ${whereSql}`)
      .get(...values) as { total: number };

    const offset = (params.page - 1) * params.limit;
    const rows = getDB()
      .prepare(
        `SELECT * FROM ActivityLogs WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...values, params.limit, offset) as ActivityLogRow[];

    return {
      logs: rows.map(mapRow),
      total: countRow.total || 0,
    };
  },
};
