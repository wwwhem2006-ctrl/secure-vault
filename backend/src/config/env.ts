import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const ENV_FILE_PATH = path.join(BACKEND_ROOT, '.env');

const PLACEHOLDER_JWT = 'replace_with_a_cryptographically_random_64_char_secret_string';
const PLACEHOLDER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

export function ensureLocalEnv(): void {
  if (process.env.NODE_ENV === 'test') return;

  if (!fs.existsSync(ENV_FILE_PATH)) {
    const generatedJwt = crypto.randomBytes(48).toString('hex');
    const generatedKey = crypto.randomBytes(32).toString('hex');
    const defaultEnv = [
      'PORT=5000',
      'NODE_ENV=development',
      'DB_PATH=./database/securevault.db',
      `JWT_SECRET=${generatedJwt}`,
      'JWT_EXPIRES_IN=7d',
      `ENCRYPTION_MASTER_KEY=${generatedKey}`,
      'FRONTEND_URL=http://localhost:5173',
      'STORAGE_PATH=./storage',
      'MAX_FILE_SIZE=52428800',
      'COOKIE_SECURE=false',
      '',
    ].join('\n');
    fs.writeFileSync(ENV_FILE_PATH, defaultEnv, { encoding: 'utf-8', mode: 0o600 });
    dotenv.config({ path: ENV_FILE_PATH });
    return;
  }

  dotenv.config({ path: ENV_FILE_PATH });

  let content = fs.readFileSync(ENV_FILE_PATH, 'utf-8');
  let modified = false;

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === PLACEHOLDER_JWT) {
    const newJwt = crypto.randomBytes(48).toString('hex');
    if (/^JWT_SECRET=.*$/m.test(content)) {
      content = content.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${newJwt}`);
    } else {
      content += `\nJWT_SECRET=${newJwt}\n`;
    }
    process.env.JWT_SECRET = newJwt;
    modified = true;
  }

  if (
    !process.env.ENCRYPTION_MASTER_KEY ||
    process.env.ENCRYPTION_MASTER_KEY === PLACEHOLDER_KEY
  ) {
    const newKey = crypto.randomBytes(32).toString('hex');
    if (/^ENCRYPTION_MASTER_KEY=.*$/m.test(content)) {
      content = content.replace(
        /^ENCRYPTION_MASTER_KEY=.*$/m,
        `ENCRYPTION_MASTER_KEY=${newKey}`
      );
    } else {
      content += `\nENCRYPTION_MASTER_KEY=${newKey}\n`;
    }
    process.env.ENCRYPTION_MASTER_KEY = newKey;
    modified = true;
  }

  if (modified) {
    fs.writeFileSync(ENV_FILE_PATH, content, { encoding: 'utf-8', mode: 0o600 });
  }
}

ensureLocalEnv();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DB_PATH: z.string().default(path.resolve(BACKEND_ROOT, 'database/securevault.db')),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ENCRYPTION_MASTER_KEY: z.string().refine(
    (val) => {
      if (/^[0-9a-fA-F]{64}$/.test(val)) return true;
      try {
        return Buffer.from(val, 'base64').length === 32;
      } catch {
        return false;
      }
    },
    { message: 'ENCRYPTION_MASTER_KEY must be a 32-byte key (64 hex chars or 32-byte base64)' }
  ),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  STORAGE_PATH: z.string().default(path.resolve(BACKEND_ROOT, 'storage')),
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(52428800), // 50MB
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

export type EnvConfig = z.infer<typeof envSchema>;

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv && process.env.NODE_ENV !== 'test') return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  data.DB_PATH = path.isAbsolute(data.DB_PATH)
    ? data.DB_PATH
    : path.resolve(BACKEND_ROOT, data.DB_PATH);
  data.STORAGE_PATH = path.isAbsolute(data.STORAGE_PATH)
    ? data.STORAGE_PATH
    : path.resolve(BACKEND_ROOT, data.STORAGE_PATH);

  cachedEnv = data;
  return cachedEnv;
}

export function getMasterKeyBuffer(): Buffer {
  const key = getEnv().ENCRYPTION_MASTER_KEY;
  if (/^[0-9a-fA-F]{64}$/.test(key)) {
    return Buffer.from(key, 'hex');
  }
  return Buffer.from(key, 'base64');
}
