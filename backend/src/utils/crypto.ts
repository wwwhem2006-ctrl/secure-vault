import crypto from 'crypto';
import { getMasterKeyBuffer } from '../config/env';
import { IEncryptionMetadata } from '../models/File';

export class IntegrityError extends Error {
  constructor(message = 'File integrity or authentication verification failed') {
    super(message);
    this.name = 'IntegrityError';
  }
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function encryptBufferWithEnvelope(plaintext: Buffer): {
  ciphertext: Buffer;
  encryption: IEncryptionMetadata;
  sha256Hash: string;
} {
  const sha256Hash = computeSha256(plaintext);
  const dek = crypto.randomBytes(32); // Unique 256-bit Data Encryption Key
  const iv = crypto.randomBytes(12); // 96-bit IV for AES-256-GCM

  try {
    // Encrypt file content with DEK
    const cipher = crypto.createCipheriv('aes-256-gcm', dek, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Encrypt DEK with KEK (Master Key)
    const kek = getMasterKeyBuffer();
    const dekIv = crypto.randomBytes(12);
    const dekCipher = crypto.createCipheriv('aes-256-gcm', kek, dekIv);
    const encryptedDek = Buffer.concat([dekCipher.update(dek), dekCipher.final()]);
    const dekAuthTag = dekCipher.getAuthTag();

    return {
      ciphertext,
      sha256Hash,
      encryption: {
        algorithm: 'aes-256-gcm',
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        encryptedDek: encryptedDek.toString('base64'),
        dekIv: dekIv.toString('base64'),
        dekAuthTag: dekAuthTag.toString('base64'),
        encryptedAt: new Date(),
      },
    };
  } finally {
    dek.fill(0);
  }
}

export function decryptBufferWithEnvelope(
  ciphertext: Buffer,
  encryption: IEncryptionMetadata,
  expectedSha256: string
): Buffer {
  const kek = getMasterKeyBuffer();
  let dek: Buffer | null = null;

  try {
    // Unwrap DEK using KEK
    const dekDecipher = crypto.createDecipheriv(
      'aes-256-gcm',
      kek,
      Buffer.from(encryption.dekIv, 'base64')
    );
    dekDecipher.setAuthTag(Buffer.from(encryption.dekAuthTag, 'base64'));
    dek = Buffer.concat([
      dekDecipher.update(Buffer.from(encryption.encryptedDek, 'base64')),
      dekDecipher.final(),
    ]);

    // Decrypt file content using DEK
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      dek,
      Buffer.from(encryption.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(encryption.authTag, 'base64'));
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    // Verify SHA-256 integrity
    const actualSha256 = computeSha256(plaintext);
    if (actualSha256 !== expectedSha256) {
      throw new IntegrityError('SHA-256 integrity check failed: file may be corrupted or tampered');
    }

    return plaintext;
  } catch (err) {
    if (err instanceof IntegrityError) throw err;
    throw new IntegrityError('Decryption authentication failed: file or metadata may be tampered');
  } finally {
    if (dek) dek.fill(0);
  }
}
