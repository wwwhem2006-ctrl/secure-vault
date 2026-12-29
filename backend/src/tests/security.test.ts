import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { closeDB, initDB } from '../config/db';
import { FileModel } from '../models/File';
import { ShareLinkModel } from '../models/ShareLink';
import { LocalStorageService, setStorageService } from '../services/storageService';
import { decryptBufferWithEnvelope, encryptBufferWithEnvelope, hashToken } from '../utils/crypto';

let tempDir: string;
let tempDbPath: string;
let tempStorageDir: string;
let app: ReturnType<typeof createApp>;

const userA = {
  fullName: 'Alice Security',
  email: 'alice@securevault.test',
  password: 'StrongPassword1!',
  confirmPassword: 'StrongPassword1!',
};

const userB = {
  fullName: 'Bob Intruder',
  email: 'bob@securevault.test',
  password: 'StrongPassword2!',
  confirmPassword: 'StrongPassword2!',
};

let cookieA: string[];
let cookieB: string[];
let uploadedFileId: string;

beforeAll(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sv-sqlite-test-'));
  tempDbPath = path.join(tempDir, 'test-securevault.db');
  tempStorageDir = path.join(tempDir, 'storage');

  process.env.NODE_ENV = 'test';
  process.env.DB_PATH = tempDbPath;
  process.env.JWT_SECRET = 'test_jwt_secret_that_is_at_least_32_characters_long';
  process.env.ENCRYPTION_MASTER_KEY =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.STORAGE_PATH = tempStorageDir;

  initDB(tempDbPath);
  setStorageService(new LocalStorageService(tempStorageDir));
  app = createApp();
});

afterAll(async () => {
  closeDB();
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe('SecureVault Health, Authentication & Authorization', () => {
  it('returns healthy status with SQLite connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(res.body.app).toBe('SecureVault');
  });

  it('registers User A and User B and sets HTTP-only cookie', async () => {
    const resA = await request(app).post('/api/auth/register').send(userA);
    expect(resA.status).toBe(201);
    expect(resA.body.user.email).toBe(userA.email);
    expect(resA.body.user.passwordHash).toBeUndefined();
    cookieA = resA.headers['set-cookie'] as unknown as string[];
    expect(cookieA).toBeDefined();

    const resB = await request(app).post('/api/auth/register').send(userB);
    expect(resB.status).toBe(201);
    cookieB = resB.headers['set-cookie'] as unknown as string[];
  });

  it('rejects duplicate registration', async () => {
    const res = await request(app).post('/api/auth/register').send(userA);
    expect(res.status).toBe(409);
  });

  it('rejects invalid login credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: userA.email, password: 'WrongPassword1!' });
    expect(res.status).toBe(401);
  });

  it('logs in User A with valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: userA.email, password: userA.password });
    expect(res.status).toBe(200);
    cookieA = res.headers['set-cookie'] as unknown as string[];
  });

  it('blocks unauthorized access to protected endpoints', async () => {
    const res = await request(app).get('/api/files');
    expect(res.status).toBe(401);
  });
});

describe('Encryption, File Validation, Management & Cross-User Isolation', () => {
  const sampleText = 'Confidential financial report Q4 2026 - Top Secret';

  it('validates AES-256-GCM envelope encryption and decryption correctness', () => {
    const plaintext = Buffer.from(sampleText, 'utf-8');
    const { ciphertext, encryption, sha256Hash } = encryptBufferWithEnvelope(plaintext);
    expect(ciphertext.equals(plaintext)).toBe(false);
    const decrypted = decryptBufferWithEnvelope(ciphertext, encryption, sha256Hash);
    expect(decrypted.toString('utf-8')).toBe(sampleText);
  });

  it('rejects executable MZ binary disguised with .pdf extension', async () => {
    const fakeExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    const res = await request(app)
      .post('/api/files/upload')
      .set('Cookie', cookieA)
      .attach('files', fakeExe, 'malware.pdf');
    expect(res.status).toBe(400);
  });

  it('uploads, encrypts on disk, and never exposes encryption keys in API responses', async () => {
    const res = await request(app)
      .post('/api/files/upload')
      .set('Cookie', cookieA)
      .attach('files', Buffer.from(sampleText, 'utf-8'), 'report.txt');

    expect(res.status).toBe(201);
    expect(res.body.files).toHaveLength(1);
    const fileJson = res.body.files[0];
    uploadedFileId = fileJson._id;

    expect(fileJson.encryptionStatus).toBe('encrypted');
    expect(fileJson.encryption).toBeUndefined();
    expect(fileJson.encryptedDek).toBeUndefined();
    expect(fileJson.storedName).toBeUndefined();

    const dbFile = FileModel.findById(uploadedFileId);
    expect(dbFile).not.toBeNull();
    const diskBytes = await fs.readFile(path.join(tempStorageDir, dbFile!.storedName));
    expect(diskBytes.toString('utf-8')).not.toContain('Confidential financial report');
  });

  it('downloads and decrypts authorized file for User A', async () => {
    const res = await request(app)
      .get(`/api/files/${uploadedFileId}/download`)
      .set('Cookie', cookieA);
    expect(res.status).toBe(200);
    expect(res.text).toBe(sampleText);
  });

  it('CRITICAL: User B cannot download or modify User A private files', async () => {
    const dlRes = await request(app)
      .get(`/api/files/${uploadedFileId}/download`)
      .set('Cookie', cookieB);
    expect(dlRes.status).toBe(403);

    const renameRes = await request(app)
      .patch(`/api/files/${uploadedFileId}/rename`)
      .set('Cookie', cookieB)
      .send({ name: 'hacked.txt' });
    expect(renameRes.status).toBe(403);

    const delRes = await request(app)
      .delete(`/api/files/${uploadedFileId}`)
      .set('Cookie', cookieB);
    expect(delRes.status).toBe(403);
  });

  it('shares with User B, verifies access, revokes, and rejects unauthorized access', async () => {
    const shareRes = await request(app)
      .post('/api/shares/user')
      .set('Cookie', cookieA)
      .send({
        fileId: uploadedFileId,
        recipientEmail: userB.email,
        permission: 'viewer',
      });
    expect(shareRes.status).toBe(201);
    const shareId = shareRes.body.share._id;

    // User B can now download
    const dlAllowed = await request(app)
      .get(`/api/files/${uploadedFileId}/download`)
      .set('Cookie', cookieB);
    expect(dlAllowed.status).toBe(200);
    expect(dlAllowed.text).toBe(sampleText);

    // User B cannot rename with viewer permission
    const renameDenied = await request(app)
      .patch(`/api/files/${uploadedFileId}/rename`)
      .set('Cookie', cookieB)
      .send({ name: 'denied.txt' });
    expect(renameDenied.status).toBe(403);

    // Owner revokes share
    const revokeRes = await request(app)
      .delete(`/api/shares/${shareId}/revoke`)
      .set('Cookie', cookieA);
    expect(revokeRes.status).toBe(200);

    // User B is blocked again
    const dlBlocked = await request(app)
      .get(`/api/files/${uploadedFileId}/download`)
      .set('Cookie', cookieB);
    expect(dlBlocked.status).toBe(403);
  });

  it('renames, soft-deletes, and restores User A file', async () => {
    const renameRes = await request(app)
      .patch(`/api/files/${uploadedFileId}/rename`)
      .set('Cookie', cookieA)
      .send({ name: 'q4-report.txt' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.file.originalName).toBe('q4-report.txt');

    const delRes = await request(app)
      .delete(`/api/files/${uploadedFileId}`)
      .set('Cookie', cookieA);
    expect(delRes.status).toBe(200);

    const restoreRes = await request(app)
      .post(`/api/files/${uploadedFileId}/restore`)
      .set('Cookie', cookieA);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.file.isDeleted).toBe(false);
  });
});

describe('Secure Sharing Links, Limits, Revocation & Tamper Detection', () => {
  it('enforces password protection and max download limit on public share links', async () => {
    const createRes = await request(app)
      .post('/api/shares/link')
      .set('Cookie', cookieA)
      .send({
        fileId: uploadedFileId,
        accessType: 'anyone',
        password: 'LinkSecret99',
        maxDownloads: 1,
      });

    expect(createRes.status).toBe(201);
    const token = createRes.body.token;
    expect(token).toBeDefined();

    const unverifiedDl = await request(app).get(`/api/public/share/${token}/download`);
    expect(unverifiedDl.status).toBe(401);

    const badVerify = await request(app)
      .post(`/api/public/share/${token}/verify`)
      .send({ password: 'WrongPassword' });
    expect(badVerify.status).toBe(401);

    const goodVerify = await request(app)
      .post(`/api/public/share/${token}/verify`)
      .send({ password: 'LinkSecret99' });
    expect(goodVerify.status).toBe(200);
    const { grantToken } = goodVerify.body;

    const dl1 = await request(app)
      .get(`/api/public/share/${token}/download`)
      .set('X-Share-Grant', grantToken);
    expect(dl1.status).toBe(200);

    const dl2 = await request(app)
      .get(`/api/public/share/${token}/download`)
      .set('X-Share-Grant', grantToken);
    expect(dl2.status).toBe(410);
  });

  it('CRITICAL: Expired links must not work', async () => {
    const createRes = await request(app)
      .post('/api/shares/link')
      .set('Cookie', cookieA)
      .send({
        fileId: uploadedFileId,
        accessType: 'anyone',
        expiresAt: new Date(Date.now() - 60000).toISOString(),
      });
    const token = createRes.body.token;
    const infoRes = await request(app).get(`/api/public/share/${token}`);
    expect(infoRes.status).toBe(410);
  });

  it('CRITICAL: Revoked links must immediately stop working', async () => {
    const createRes = await request(app)
      .post('/api/shares/link')
      .set('Cookie', cookieA)
      .send({
        fileId: uploadedFileId,
        accessType: 'anyone',
      });
    const token = createRes.body.token;
    const linkId = createRes.body.shareLink._id;

    const beforeRes = await request(app).get(`/api/public/share/${token}`);
    expect(beforeRes.status).toBe(200);

    const revokeRes = await request(app)
      .delete(`/api/shares/${linkId}/revoke`)
      .set('Cookie', cookieA);
    expect(revokeRes.status).toBe(200);

    const afterRes = await request(app).get(`/api/public/share/${token}`);
    expect(afterRes.status).toBe(410);

    const dbLink = ShareLinkModel.findById(linkId);
    expect(dbLink?.tokenHash).toBe(hashToken(token));
    expect(dbLink?.tokenHash).not.toBe(token);
  });

  it('rejects invalid sharing tokens', async () => {
    const res = await request(app).get('/api/public/share/invalid_nonexistent_token_123');
    expect(res.status).toBe(404);
  });

  it('CRITICAL: Tampered encrypted files fail integrity/authentication checks', async () => {
    const dbFile = FileModel.findById(uploadedFileId);
    const encPath = path.join(tempStorageDir, dbFile!.storedName);
    const originalCipher = await fs.readFile(encPath);

    const tampered = Buffer.from(originalCipher);
    tampered[0] = tampered[0] ^ 0xff;
    await fs.writeFile(encPath, tampered);

    const res = await request(app)
      .get(`/api/files/${uploadedFileId}/download`)
      .set('Cookie', cookieA);
    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/integrity|authentication/i);
  });
});
