import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/securevault_test_placeholder',
      JWT_SECRET: 'test_jwt_secret_that_is_at_least_32_characters_long',
      ENCRYPTION_MASTER_KEY:
        '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      FRONTEND_URL: 'http://localhost:5173',
      MAX_FILE_SIZE: '52428800',
    },
  },
});
