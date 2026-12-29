export interface User {
  _id: string;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
  storageQuota: number;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultFile {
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

export interface FileShareItem {
  _id: string;
  shareKind?: 'user';
  file: VaultFile;
  owner: { _id: string; fullName: string; email: string } | string;
  recipient: { _id: string; fullName: string; email: string };
  permission: 'viewer' | 'editor';
  expiresAt: string | null;
  isRevoked: boolean;
  status?: 'active' | 'expired' | 'revoked';
  createdAt: string;
}

export interface ShareLinkItem {
  _id: string;
  shareKind?: 'link';
  file: VaultFile;
  accessType: 'anyone' | 'specific_emails';
  allowedEmails: string[];
  hasPassword: boolean;
  permission: 'viewer' | 'editor';
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  isRevoked: boolean;
  status?: 'active' | 'expired' | 'revoked' | 'limit_reached';
  lastAccessedAt: string | null;
  createdAt: string;
}

export interface DashboardStats {
  totalFiles: number;
  totalStorageUsed: number;
  storageQuota: number;
  filesShared: number;
  filesReceived: number;
  starredCount: number;
  trashCount: number;
}

export interface ActivityLogItem {
  _id: string;
  user: string | null;
  action: string;
  resourceType: 'auth' | 'file' | 'share' | 'link';
  resourceId: string | null;
  resourceName: string;
  status: 'success' | 'failure';
  ipAddress: string;
  userAgent: string;
  details: string;
  createdAt: string;
}

export interface SecurityOverview {
  encryption: {
    algorithm: string;
    keyWrapping: string;
    integrityHash: string;
    totalFiles: number;
    encryptedFiles: number;
    coveragePercent: number;
  };
  links: {
    active: number;
    expired: number;
    revoked: number;
  };
  threats: {
    failedLogins: number;
    unauthorizedAccessAttempts: number;
    integrityFailures: number;
  };
  recentLogins: ActivityLogItem[];
  recentDownloads: ActivityLogItem[];
}

export interface PublicShareInfo {
  fileName: string;
  extension: string;
  mimeType: string;
  size: number;
  sharedBy: string;
  requiresPassword: boolean;
  requiresEmail: boolean;
  permission: 'viewer' | 'editor';
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  remainingDownloads: number | null;
}
