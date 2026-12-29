import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { ActivityLogModel } from '../models/ActivityLog';
import { FileModel } from '../models/File';
import { ShareLinkModel } from '../models/ShareLink';

export async function getSecurityOverview(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const userId = req.user.id;

  const totalFiles = FileModel.countByOwner(userId, { isDeleted: false });
  const encryptedFiles = FileModel.countByOwner(userId, { isDeleted: false, encrypted: true });
  const linkCounts = ShareLinkModel.countByOwner(userId);
  const recentLogins = ActivityLogModel.findRecentByUserAndActions(
    userId,
    ['LOGIN'],
    'success',
    5
  );
  const recentDownloads = ActivityLogModel.findRecentByUserAndActions(
    userId,
    ['FILE_DOWNLOAD', 'PUBLIC_SHARE_DOWNLOAD'],
    undefined,
    5
  );
  const failedAuthAttempts = ActivityLogModel.countByUserAndAction(userId, 'FAILED_LOGIN');
  const failedAccessAttempts = ActivityLogModel.countByUserAndAction(userId, 'FAILED_ACCESS');
  const integrityFailures = ActivityLogModel.countByUserAndAction(userId, 'INTEGRITY_FAILURE');

  res.json({
    encryption: {
      algorithm: 'AES-256-GCM',
      keyWrapping: 'Envelope Encryption (Per-file DEK + Master KEK)',
      integrityHash: 'SHA-256',
      totalFiles,
      encryptedFiles,
      coveragePercent: totalFiles === 0 ? 100 : Math.round((encryptedFiles / totalFiles) * 100),
    },
    links: {
      active: linkCounts.active,
      expired: linkCounts.expired,
      revoked: linkCounts.revoked,
    },
    threats: {
      failedLogins: failedAuthAttempts,
      unauthorizedAccessAttempts: failedAccessAttempts,
      integrityFailures,
    },
    recentLogins,
    recentDownloads,
  });
}

export async function getSecurityActivity(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const action = String(req.query.action || '').trim();
  const status = String(req.query.status || '').trim();

  const { logs, total } = ActivityLogModel.list({
    userId: req.user.id,
    page,
    limit,
    action,
    status,
  });

  res.json({
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
}
