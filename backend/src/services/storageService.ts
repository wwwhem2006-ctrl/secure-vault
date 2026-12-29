import fs from 'fs/promises';
import path from 'path';
import { getEnv } from '../config/env';

export interface IStorageService {
  save(storageKey: string, data: Buffer): Promise<void>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
}

export class LocalStorageService implements IStorageService {
  private basePath: string;

  constructor(basePath?: string) {
    this.basePath = path.resolve(basePath || getEnv().STORAGE_PATH);
  }

  private resolveSafePath(storageKey: string): string {
    // Prevent path traversal: storageKey must be a flat safe filename
    if (!/^[a-zA-Z0-9_-]+\.enc$/.test(storageKey)) {
      throw new Error('Invalid storage key format');
    }
    const resolved = path.resolve(this.basePath, storageKey);
    if (!resolved.startsWith(this.basePath + path.sep)) {
      throw new Error('Path traversal attempt blocked');
    }
    return resolved;
  }

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.basePath, { recursive: true });
  }

  async save(storageKey: string, data: Buffer): Promise<void> {
    await this.ensureDir();
    const targetPath = this.resolveSafePath(storageKey);
    await fs.writeFile(targetPath, data);
  }

  async read(storageKey: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storageKey);
    return fs.readFile(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
    } catch (err: unknown) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }
}

let storageInstance: IStorageService | null = null;

export function getStorageService(): IStorageService {
  if (!storageInstance) {
    storageInstance = new LocalStorageService();
  }
  return storageInstance;
}

export function setStorageService(service: IStorageService): void {
  storageInstance = service;
}
