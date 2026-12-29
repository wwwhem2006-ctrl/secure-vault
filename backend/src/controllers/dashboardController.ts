import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { ActivityLogModel } from '../models/ActivityLog';
import { FileModel, toPublicFileJson } from '../models/File';
import { FileShareModel } from '../models/FileShare';
import { ShareLinkModel } from '../models/ShareLink';

export async function getDashboardStats(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const userId = req.user.id;
  const storageStats = FileModel.getStorageStats(userId);
  const starredCount = FileModel.countByOwner(userId, { isDeleted: false, isStarred: true });
  const trashCount = FileModel.countByOwner(userId, { isDeleted: true });
  const activeUserShares = FileShareModel.countActiveBySender(userId);
  const linkCounts = ShareLinkModel.countByOwner(userId);
  const filesReceived = FileShareModel.countActiveByRecipient(userId);

  res.json({
    totalFiles: storageStats.count,
    totalStorageUsed: storageStats.totalSize,
    storageQuota: req.user.storageQuota,
    filesShared: activeUserShares + linkCounts.active,
    filesReceived,
    starredCount,
    trashCount,
  });
}

export async function getRecentDashboard(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const userId = req.user.id;

  const recentFiles = FileModel.findRecent(userId, 6);
  const recentlySharedUsers = FileShareModel.findSentPopulated(userId, true, 5);
  const recentlySharedLinks = ShareLinkModel.findByOwnerPopulated(userId, true, 5);
  const recentActivity = ActivityLogModel.findRecentByUser(userId, 10);

  res.json({
    recentFiles: recentFiles.map(toPublicFileJson),
    recentlyShared: [
      ...recentlySharedUsers.map((s) => ({ ...s, shareKind: 'user' })),
      ...recentlySharedLinks.map((l) => ({ ...l, shareKind: 'link' })),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6),
    recentActivity,
  });
}
