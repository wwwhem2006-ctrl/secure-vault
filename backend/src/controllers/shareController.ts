import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { AuthRequest } from '../middleware/auth';
import { FileModel, FileRecord } from '../models/File';
import { FileShareModel } from '../models/FileShare';
import { ShareLinkModel, ShareLinkRecord, toPublicShareLinkJson } from '../models/ShareLink';
import { UserModel } from '../models/User';
import { logActivity } from '../services/auditService';
import { getStorageService } from '../services/storageService';
import {
  decryptBufferWithEnvelope,
  generateRandomToken,
  hashToken,
  IntegrityError,
} from '../utils/crypto';

function computeLinkStatus(
  link: ShareLinkRecord
): 'active' | 'expired' | 'revoked' | 'limit_reached' {
  if (link.isRevoked) return 'revoked';
  if (link.expiresAt && new Date(link.expiresAt) <= new Date()) return 'expired';
  if (link.maxDownloads !== null && link.downloadCount >= link.maxDownloads) return 'limit_reached';
  return 'active';
}

export async function shareWithUser(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const { fileId, recipientEmail, permission, expiresAt } = req.body;
  const file = FileModel.findById(fileId);
  if (!file || file.isDeleted) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  if (file.ownerId !== req.user.id) {
    res.status(403).json({ error: 'Only the file owner can share this file' });
    return;
  }

  const recipient = UserModel.findByEmail(recipientEmail);
  if (!recipient) {
    res.status(404).json({ error: 'No registered user found with that email' });
    return;
  }

  if (recipient.id === req.user.id) {
    res.status(400).json({ error: 'You cannot share a file with yourself' });
    return;
  }

  const existing = FileShareModel.findNonRevokedForFileAndRecipient(file.id, recipient.id);
  const parsedExpires = expiresAt ? new Date(expiresAt) : null;

  const share = existing
    ? FileShareModel.updatePermission(existing.id, { permission, expiresAt: parsedExpires })!
    : FileShareModel.create({
        fileId: file.id,
        senderId: req.user.id,
        recipientId: recipient.id,
        permission,
        expiresAt: parsedExpires,
      });

  await logActivity({
    userId: req.user.id,
    action: 'SHARE_USER_CREATE',
    fileId: file.id,
    resourceType: 'share',
    resourceId: share.id,
    resourceName: file.originalName,
    req,
    details: `Shared with ${recipient.email} (${permission})`,
  });

  res.status(201).json({
    message: `File shared with ${recipient.email}`,
    share: {
      ...share,
      owner: req.user.id,
      recipient: {
        _id: recipient.id,
        fullName: recipient.fullName,
        email: recipient.email,
      },
      file: {
        _id: file.id,
        originalName: file.originalName,
        extension: file.extension,
        mimeType: file.mimeType,
        size: file.size,
      },
    },
  });
}

export async function createShareLink(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const { fileId, accessType, allowedEmails, password, permission, expiresAt, maxDownloads } =
    req.body;

  const file = FileModel.findById(fileId);
  if (!file || file.isDeleted) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  if (file.ownerId !== req.user.id) {
    res.status(403).json({ error: 'Only the file owner can create sharing links' });
    return;
  }

  if (accessType === 'specific_emails' && (!allowedEmails || allowedEmails.length === 0)) {
    res
      .status(400)
      .json({ error: 'At least one allowed email is required for email-restricted links' });
    return;
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;

  const shareLink = ShareLinkModel.create({
    fileId: file.id,
    ownerId: req.user.id,
    tokenHash,
    accessType,
    allowedEmails: accessType === 'specific_emails' ? allowedEmails : [],
    passwordHash,
    hasPassword: Boolean(password),
    permission,
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    maxDownloads: maxDownloads ?? null,
  });

  await logActivity({
    userId: req.user.id,
    action: 'SHARE_LINK_CREATE',
    fileId: file.id,
    resourceType: 'link',
    resourceId: shareLink.id,
    resourceName: file.originalName,
    req,
    details: `Created ${accessType} share link${password ? ' (password protected)' : ''}`,
  });

  const shareUrl = `${getEnv().FRONTEND_URL}/share/${rawToken}`;

  res.status(201).json({
    message: 'Secure share link created',
    shareLink: toPublicShareLinkJson(shareLink),
    token: rawToken,
    shareUrl,
  });
}

export async function getSentShares(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const userShares = FileShareModel.findSentPopulated(req.user.id);
  const shareLinks = ShareLinkModel.findByOwnerPopulated(req.user.id);

  const formattedUserShares = userShares.map((s) => ({
    ...s,
    shareKind: 'user',
    status: s.isRevoked
      ? 'revoked'
      : s.expiresAt && new Date(s.expiresAt) <= new Date()
        ? 'expired'
        : 'active',
  }));

  const formattedLinks = shareLinks.map((l) => {
    const full = ShareLinkModel.findById(l.id)!;
    return {
      ...l,
      shareKind: 'link',
      status: computeLinkStatus(full),
    };
  });

  res.json({
    userShares: formattedUserShares,
    shareLinks: formattedLinks,
  });
}

export async function getReceivedShares(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const shares = FileShareModel.findReceivedPopulated(req.user.id);
  res.json({ shares });
}

export async function getShareById(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const id = String(req.params.id);
  const userShare = FileShareModel.findById(id);

  if (userShare) {
    const isOwner = userShare.senderId === req.user.id;
    const isRecipient = userShare.recipientId === req.user.id;
    if (!isOwner && !isRecipient) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const file = FileModel.findById(userShare.fileId);
    const owner = UserModel.findById(userShare.senderId);
    const recipient = UserModel.findById(userShare.recipientId);

    res.json({
      shareKind: 'user',
      share: {
        ...userShare,
        file: file
          ? {
              _id: file.id,
              originalName: file.originalName,
              extension: file.extension,
              mimeType: file.mimeType,
              size: file.size,
            }
          : null,
        owner: owner ? { _id: owner.id, fullName: owner.fullName, email: owner.email } : null,
        recipient: recipient
          ? { _id: recipient.id, fullName: recipient.fullName, email: recipient.email }
          : null,
      },
    });
    return;
  }

  const link = ShareLinkModel.findById(id);
  if (link) {
    if (link.ownerId !== req.user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const file = FileModel.findById(link.fileId);
    res.json({
      shareKind: 'link',
      share: {
        ...toPublicShareLinkJson(link),
        file: file
          ? {
              _id: file.id,
              originalName: file.originalName,
              extension: file.extension,
              mimeType: file.mimeType,
              size: file.size,
            }
          : null,
        status: computeLinkStatus(link),
      },
    });
    return;
  }

  res.status(404).json({ error: 'Share not found' });
}

export async function updateSharePermissions(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const id = String(req.params.id);
  const { permission, expiresAt, maxDownloads } = req.body;

  const userShare = FileShareModel.findById(id);
  if (userShare) {
    if (userShare.senderId !== req.user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const updated = FileShareModel.updatePermission(id, {
      permission,
      expiresAt: expiresAt !== undefined ? (expiresAt ? new Date(expiresAt) : null) : undefined,
    })!;
    const file = FileModel.findById(userShare.fileId);

    await logActivity({
      userId: req.user.id,
      action: 'SHARE_PERMISSION_UPDATE',
      fileId: userShare.fileId,
      resourceType: 'share',
      resourceId: userShare.id,
      resourceName: file?.originalName || '',
      req,
      details: `Updated user share permission to ${updated.permission}`,
    });

    res.json({ message: 'Share updated', share: updated });
    return;
  }

  const link = ShareLinkModel.findById(id);
  if (link) {
    if (link.ownerId !== req.user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const updated = ShareLinkModel.updateSettings(id, {
      permission,
      expiresAt: expiresAt !== undefined ? (expiresAt ? new Date(expiresAt) : null) : undefined,
      maxDownloads,
    })!;
    const file = FileModel.findById(link.fileId);

    await logActivity({
      userId: req.user.id,
      action: 'SHARE_PERMISSION_UPDATE',
      fileId: link.fileId,
      resourceType: 'link',
      resourceId: link.id,
      resourceName: file?.originalName || '',
      req,
      details: 'Updated share link settings',
    });

    res.json({
      message: 'Share link updated',
      share: { ...toPublicShareLinkJson(updated), status: computeLinkStatus(updated) },
    });
    return;
  }

  res.status(404).json({ error: 'Share not found' });
}

export async function revokeShare(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const id = String(req.params.id);
  const userShare = FileShareModel.findById(id);
  if (userShare) {
    const isOwner = userShare.senderId === req.user.id;
    const isRecipient = userShare.recipientId === req.user.id;
    if (!isOwner && !isRecipient) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    FileShareModel.revoke(id);
    const file = FileModel.findById(userShare.fileId);

    await logActivity({
      userId: req.user.id,
      action: 'SHARE_REVOKE',
      fileId: userShare.fileId,
      resourceType: 'share',
      resourceId: userShare.id,
      resourceName: file?.originalName || '',
      req,
      details: isOwner ? 'Owner revoked user share' : 'Recipient removed shared file',
    });

    res.json({ message: 'Share access revoked' });
    return;
  }

  const link = ShareLinkModel.findById(id);
  if (link) {
    if (link.ownerId !== req.user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    ShareLinkModel.revoke(id);
    const file = FileModel.findById(link.fileId);

    await logActivity({
      userId: req.user.id,
      action: 'SHARE_REVOKE',
      fileId: link.fileId,
      resourceType: 'link',
      resourceId: link.id,
      resourceName: file?.originalName || '',
      req,
      details: 'Owner revoked public share link',
    });

    res.json({ message: 'Share link revoked immediately' });
    return;
  }

  res.status(404).json({ error: 'Share not found' });
}

// --- PUBLIC SHARE ENDPOINTS ---

function resolveValidPublicLink(token: string): {
  error: string | null;
  status: number;
  link: ShareLinkRecord | null;
  file: FileRecord | null;
  ownerName: string;
} {
  const tokenHash = hashToken(token);
  const link = ShareLinkModel.findByTokenHash(tokenHash);
  if (!link) {
    return { error: 'Share link not found or invalid', status: 404, link: null, file: null, ownerName: '' };
  }

  const file = FileModel.findById(link.fileId);
  if (!file || file.isDeleted) {
    return {
      error: 'The shared file is no longer available',
      status: 404,
      link,
      file: null,
      ownerName: '',
    };
  }

  if (link.isRevoked) {
    return {
      error: 'This share link has been revoked by the owner',
      status: 410,
      link,
      file,
      ownerName: '',
    };
  }

  if (link.expiresAt && new Date(link.expiresAt) <= new Date()) {
    return { error: 'This share link has expired', status: 410, link, file, ownerName: '' };
  }

  if (link.maxDownloads !== null && link.downloadCount >= link.maxDownloads) {
    return {
      error: 'Maximum download limit reached for this link',
      status: 410,
      link,
      file,
      ownerName: '',
    };
  }

  const owner = UserModel.findById(link.ownerId);
  return {
    error: null,
    status: 200,
    link,
    file,
    ownerName: owner?.fullName || 'SecureVault User',
  };
}

export async function getPublicShareInfo(req: Request, res: Response): Promise<void> {
  const token = String(req.params.token);
  const resolved = resolveValidPublicLink(token);

  if (resolved.error || !resolved.link || !resolved.file) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }

  const { link, file, ownerName } = resolved;

  await logActivity({
    userId: null,
    action: 'PUBLIC_SHARE_ACCESS',
    fileId: file.id,
    resourceType: 'link',
    resourceId: link.id,
    resourceName: file.originalName,
    req,
    details: 'Public share metadata viewed',
  });

  res.json({
    fileName: file.originalName,
    extension: file.extension,
    mimeType: file.mimeType,
    size: file.size,
    sharedBy: ownerName,
    requiresPassword: link.hasPassword,
    requiresEmail: link.accessType === 'specific_emails',
    permission: link.permission,
    expiresAt: link.expiresAt,
    maxDownloads: link.maxDownloads,
    downloadCount: link.downloadCount,
    remainingDownloads:
      link.maxDownloads !== null ? Math.max(0, link.maxDownloads - link.downloadCount) : null,
  });
}

export async function verifyPublicShare(req: Request, res: Response): Promise<void> {
  const token = String(req.params.token);
  const { password, email } = req.body;

  const resolved = resolveValidPublicLink(token);
  if (resolved.error || !resolved.link || !resolved.file) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }

  const { link, file } = resolved;

  if (link.accessType === 'specific_emails') {
    if (!email || !link.allowedEmails.includes(email.toLowerCase())) {
      await logActivity({
        action: 'FAILED_ACCESS',
        fileId: file.id,
        resourceType: 'link',
        resourceId: link.id,
        resourceName: file.originalName,
        status: 'failure',
        req,
        details: 'Unauthorized email attempted to access restricted share link',
      });
      res.status(403).json({ error: 'Your email is not authorized to access this link' });
      return;
    }
  }

  if (link.hasPassword) {
    if (!password || !link.passwordHash) {
      res.status(401).json({ error: 'Password is required' });
      return;
    }
    const validPassword = await bcrypt.compare(password, link.passwordHash);
    if (!validPassword) {
      await logActivity({
        action: 'FAILED_ACCESS',
        fileId: file.id,
        resourceType: 'link',
        resourceId: link.id,
        resourceName: file.originalName,
        status: 'failure',
        req,
        details: 'Incorrect password for protected share link',
      });
      res.status(401).json({ error: 'Incorrect share password' });
      return;
    }
  }

  const grantToken = jwt.sign(
    { linkId: link.id, tokenHash: link.tokenHash },
    getEnv().JWT_SECRET,
    { expiresIn: '10m' }
  );

  res.json({
    verified: true,
    grantToken,
  });
}

export async function downloadPublicShare(req: Request, res: Response): Promise<void> {
  const token = String(req.params.token);
  const resolved = resolveValidPublicLink(token);

  if (resolved.error || !resolved.link || !resolved.file) {
    res.status(resolved.status).json({ error: resolved.error });
    return;
  }

  const { link, file } = resolved;

  if (link.hasPassword || link.accessType === 'specific_emails') {
    const grant =
      (req.headers['x-share-grant'] as string) ||
      (req.query.grant as string) ||
      '';

    if (!grant) {
      res.status(401).json({ error: 'Verification required before downloading' });
      return;
    }

    try {
      const decoded = jwt.verify(grant, getEnv().JWT_SECRET) as {
        linkId: string;
        tokenHash: string;
      };
      if (decoded.linkId !== link.id || decoded.tokenHash !== link.tokenHash) {
        res.status(403).json({ error: 'Invalid verification grant' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Verification expired, please verify again' });
      return;
    }
  }

  const updated = ShareLinkModel.incrementDownloadIfAllowed(link.id);
  if (!updated) {
    res.status(410).json({ error: 'Download limit reached or link revoked' });
    return;
  }

  try {
    const storage = getStorageService();
    const ciphertext = await storage.read(file.storedName);
    const plaintext = decryptBufferWithEnvelope(ciphertext, file.encryption, file.sha256Hash);

    await logActivity({
      userId: null,
      action: 'PUBLIC_SHARE_DOWNLOAD',
      fileId: file.id,
      resourceType: 'link',
      resourceId: link.id,
      resourceName: file.originalName,
      req,
      details: `Public link download #${updated.downloadCount}`,
    });

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(file.originalName)}"`
    );
    res.setHeader('Content-Length', plaintext.length.toString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(plaintext);
  } catch (err) {
    if (err instanceof IntegrityError) {
      await logActivity({
        action: 'INTEGRITY_FAILURE',
        fileId: file.id,
        resourceType: 'file',
        resourceId: file.id,
        resourceName: file.originalName,
        status: 'failure',
        req,
        details: err.message,
      });
      res.status(500).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to decrypt shared file' });
  }
}
