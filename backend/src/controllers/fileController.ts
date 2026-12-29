import crypto from 'crypto';
import { Response } from 'express';
import path from 'path';
import { AuthRequest } from '../middleware/auth';
import { FileModel, FileRecord, toPublicFileJson } from '../models/File';
import { FileShareModel } from '../models/FileShare';
import { logActivity } from '../services/auditService';
import { getStorageService } from '../services/storageService';
import {
  decryptBufferWithEnvelope,
  encryptBufferWithEnvelope,
  IntegrityError,
} from '../utils/crypto';
import { sanitizeFilename, validateFileContent } from '../utils/fileValidator';

export async function authorizeFileAccess(
  fileId: string,
  userId: string,
  requiredLevel: 'viewer' | 'editor' | 'owner'
): Promise<{
  authorized: boolean;
  file: FileRecord | null;
  permission: 'owner' | 'editor' | 'viewer' | null;
}> {
  if (!fileId || typeof fileId !== 'string') {
    return { authorized: false, file: null, permission: null };
  }

  const file = FileModel.findById(fileId);
  if (!file) {
    return { authorized: false, file: null, permission: null };
  }

  if (file.ownerId === userId) {
    return { authorized: true, file, permission: 'owner' };
  }

  if (requiredLevel === 'owner' || file.isDeleted) {
    return { authorized: false, file, permission: null };
  }

  const share = FileShareModel.findActiveForFileAndRecipient(file.id, userId);
  if (!share) {
    return { authorized: false, file, permission: null };
  }

  if (requiredLevel === 'editor' && share.permission !== 'editor') {
    return { authorized: false, file, permission: share.permission };
  }

  return { authorized: true, file, permission: share.permission };
}

export async function uploadFiles(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);
  if (files.length === 0) {
    res.status(400).json({ error: 'No files provided' });
    return;
  }

  let currentUsed = FileModel.getStorageStats(req.user.id).totalSize;
  const storage = getStorageService();
  const uploaded: unknown[] = [];
  const rejected: { filename: string; reason: string }[] = [];

  for (const file of files) {
    const validation = validateFileContent(file.buffer, file.originalname, file.mimetype);
    if (!validation.valid) {
      rejected.push({
        filename: file.originalname,
        reason: validation.error || 'Invalid file',
      });
      continue;
    }

    if (currentUsed + file.size > req.user.storageQuota) {
      rejected.push({
        filename: file.originalname,
        reason: 'Storage quota exceeded',
      });
      continue;
    }

    const storedName = `${crypto.randomUUID()}.enc`;
    const { ciphertext, encryption, sha256Hash } = encryptBufferWithEnvelope(file.buffer);

    await storage.save(storedName, ciphertext);

    const fileRecord = FileModel.create({
      ownerId: req.user.id,
      originalName: validation.sanitizedName,
      storedName,
      extension: validation.extension,
      mimeType: validation.detectedMime,
      size: file.size,
      storagePath: path.join('storage', storedName),
      encryption,
      sha256Hash,
    });

    currentUsed += file.size;
    uploaded.push(toPublicFileJson(fileRecord));

    await logActivity({
      userId: req.user.id,
      action: 'FILE_UPLOAD',
      fileId: fileRecord.id,
      resourceType: 'file',
      resourceId: fileRecord.id,
      resourceName: fileRecord.originalName,
      req,
      details: `Encrypted with AES-256-GCM (${fileRecord.size} bytes)`,
    });
  }

  if (uploaded.length === 0 && rejected.length > 0) {
    res.status(400).json({
      error: rejected[0].reason,
      uploaded: [],
      rejected,
    });
    return;
  }

  res.status(201).json({
    message: `${uploaded.length} file(s) encrypted and uploaded successfully`,
    files: uploaded,
    rejected,
  });
}

const TYPE_EXTENSION_MAP: Record<string, string[]> = {
  pdf: ['pdf'],
  image: ['jpg', 'jpeg', 'png', 'gif'],
  document: ['doc', 'docx', 'txt'],
  spreadsheet: ['xls', 'xlsx', 'csv'],
  presentation: ['ppt', 'pptx'],
  archive: ['zip'],
};

export async function listFiles(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const search = String(req.query.search || '').trim();
  const type = String(req.query.type || 'all').toLowerCase();
  const sortBy = String(req.query.sortBy || 'date');
  const sortOrder = String(req.query.sortOrder || 'desc') === 'asc' ? 'asc' : 'desc';
  const starred = req.query.starred === 'true';
  const trash = req.query.trash === 'true';
  const recent = req.query.recent === 'true';

  const extensions = type !== 'all' ? TYPE_EXTENSION_MAP[type] : undefined;

  const { files, total } = FileModel.list({
    ownerId: req.user.id,
    page,
    limit,
    search: search || undefined,
    extensions,
    sortBy,
    sortOrder,
    starred,
    trash,
    recent,
  });

  res.json({
    files: files.map(toPublicFileJson),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
}

export async function getFileById(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'viewer');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    await logActivity({
      userId: req.user.id,
      action: 'FAILED_ACCESS',
      fileId: auth.file.id,
      resourceType: 'file',
      resourceId: auth.file.id,
      resourceName: auth.file.originalName,
      status: 'failure',
      req,
      details: 'Unauthorized file metadata access attempt',
    });
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  res.json({
    file: toPublicFileJson(auth.file),
    permission: auth.permission,
  });
}

export async function downloadFile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'viewer');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    await logActivity({
      userId: req.user.id,
      action: 'FAILED_ACCESS',
      fileId: auth.file.id,
      resourceType: 'file',
      resourceId: auth.file.id,
      resourceName: auth.file.originalName,
      status: 'failure',
      req,
      details: 'Unauthorized file download attempt',
    });
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  if (auth.file.isDeleted) {
    res.status(400).json({ error: 'Cannot download a file in trash. Restore it first.' });
    return;
  }

  try {
    const storage = getStorageService();
    const ciphertext = await storage.read(auth.file.storedName);
    const plaintext = decryptBufferWithEnvelope(
      ciphertext,
      auth.file.encryption,
      auth.file.sha256Hash
    );

    FileModel.updateLastAccessed(auth.file.id);

    const isPreview = req.query.preview === 'true' || req.query.preview === '1';

    await logActivity({
      userId: req.user.id,
      action: isPreview ? 'FILE_PREVIEW' : 'FILE_DOWNLOAD',
      fileId: auth.file.id,
      resourceType: 'file',
      resourceId: auth.file.id,
      resourceName: auth.file.originalName,
      req,
      details: isPreview ? 'File decrypted for preview' : 'File decrypted and downloaded',
    });

    const disposition = isPreview ? 'inline' : 'attachment';
    res.setHeader('Content-Type', auth.file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(auth.file.originalName)}"`
    );
    res.setHeader('Content-Length', plaintext.length.toString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(plaintext);
  } catch (err) {
    if (err instanceof IntegrityError) {
      await logActivity({
        userId: req.user.id,
        action: 'INTEGRITY_FAILURE',
        fileId: auth.file.id,
        resourceType: 'file',
        resourceId: auth.file.id,
        resourceName: auth.file.originalName,
        status: 'failure',
        req,
        details: err.message,
      });
      res.status(500).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to decrypt and retrieve file' });
  }
}

export async function renameFile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'editor');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    await logActivity({
      userId: req.user.id,
      action: 'FAILED_ACCESS',
      fileId: auth.file.id,
      resourceType: 'file',
      resourceId: auth.file.id,
      resourceName: auth.file.originalName,
      status: 'failure',
      req,
      details: 'Unauthorized file rename attempt',
    });
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const oldName = auth.file.originalName;
  let newName = sanitizeFilename(req.body.name);
  if (!path.extname(newName) && auth.file.extension) {
    newName = `${newName}.${auth.file.extension}`;
  }

  const updated = FileModel.rename(auth.file.id, newName)!;

  await logActivity({
    userId: req.user.id,
    action: 'FILE_RENAME',
    fileId: auth.file.id,
    resourceType: 'file',
    resourceId: auth.file.id,
    resourceName: newName,
    req,
    details: `Renamed from "${oldName}" to "${newName}"`,
  });

  res.json({
    message: 'File renamed successfully',
    file: toPublicFileJson(updated),
  });
}

export async function toggleStar(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'owner');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const nextStarred = !auth.file.isStarred;
  const updated = FileModel.toggleStar(auth.file.id, nextStarred)!;

  await logActivity({
    userId: req.user.id,
    action: 'FILE_STAR',
    fileId: auth.file.id,
    resourceType: 'file',
    resourceId: auth.file.id,
    resourceName: auth.file.originalName,
    req,
    details: nextStarred ? 'Added to starred' : 'Removed from starred',
  });

  res.json({
    message: nextStarred ? 'File starred' : 'File unstarred',
    file: toPublicFileJson(updated),
  });
}

export async function softDeleteFile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'owner');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    await logActivity({
      userId: req.user.id,
      action: 'FAILED_ACCESS',
      fileId: auth.file.id,
      resourceType: 'file',
      resourceId: auth.file.id,
      resourceName: auth.file.originalName,
      status: 'failure',
      req,
      details: 'Unauthorized file delete attempt',
    });
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const updated = FileModel.softDelete(auth.file.id)!;

  await logActivity({
    userId: req.user.id,
    action: 'FILE_DELETE',
    fileId: auth.file.id,
    resourceType: 'file',
    resourceId: auth.file.id,
    resourceName: auth.file.originalName,
    req,
    details: 'Moved to trash',
  });

  res.json({
    message: 'File moved to trash',
    file: toPublicFileJson(updated),
  });
}

export async function restoreFile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'owner');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const updated = FileModel.restore(auth.file.id)!;

  await logActivity({
    userId: req.user.id,
    action: 'FILE_RESTORE',
    fileId: auth.file.id,
    resourceType: 'file',
    resourceId: auth.file.id,
    resourceName: auth.file.originalName,
    req,
    details: 'Restored from trash',
  });

  res.json({
    message: 'File restored successfully',
    file: toPublicFileJson(updated),
  });
}

export async function permanentDeleteFile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const auth = await authorizeFileAccess(String(req.params.id), req.user.id, 'owner');
  if (!auth.file) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  if (!auth.authorized) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const storage = getStorageService();
  await storage.delete(auth.file.storedName);

  // Foreign keys with ON DELETE CASCADE clean up FileShares and ShareLinks automatically;
  // ActivityLogs keeps the audit record with file_id SET NULL.
  FileModel.deleteById(auth.file.id);

  await logActivity({
    userId: req.user.id,
    action: 'FILE_PERMANENT_DELETE',
    fileId: null,
    resourceType: 'file',
    resourceId: auth.file.id,
    resourceName: auth.file.originalName,
    req,
    details: 'Permanently deleted encrypted file and associated shares',
  });

  res.json({ message: 'File permanently deleted' });
}
