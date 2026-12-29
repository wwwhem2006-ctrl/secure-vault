import { createApp } from './app';
import { initDB } from './config/db';
import { getEnv } from './config/env';
import { LocalStorageService } from './services/storageService';

async function startServer() {
  try {
    const env = getEnv();
    initDB(env.DB_PATH);
    console.log(`[SecureVault] SQLite database initialized at ${env.DB_PATH}`);

    const storage = new LocalStorageService(env.STORAGE_PATH);
    await storage.ensureDir();
    console.log(`[SecureVault] Encrypted local storage ready at ${env.STORAGE_PATH}`);

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[SecureVault] Backend server running on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('[SecureVault] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
