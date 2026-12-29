# SecureVault – Encrypted File Sharing Platform

SecureVault is a production-quality, zero-leak encrypted file storage and sharing SaaS platform built with **React + TypeScript + Tailwind CSS** on the frontend and **Node.js + Express + TypeScript + MongoDB** on the backend.

## Key Security Features

- **AES-256-GCM Envelope Encryption**: Every uploaded file is encrypted in memory using a unique 256-bit Data Encryption Key (DEK) and 96-bit IV before touching disk. Each DEK is encrypted with the Master Key-Encryption Key (`ENCRYPTION_MASTER_KEY`). Plaintext files and plaintext keys are never stored on disk or in MongoDB.
- **SHA-256 Integrity Verification**: Every file's SHA-256 digest is computed prior to encryption and verified alongside the AES-GCM authentication tag upon every download or preview.
- **Cryptographically Secure Share Links**: Public share tokens are generated with 32 random bytes (`crypto.randomBytes`), stored only as SHA-256 hashes in MongoDB, and support optional passwords, email allowlists, expiration timestamps, download limits, and instant revocation.
- **Magic-Byte File Validation**: Uploaded files are validated by actual binary content signatures (not just filename extensions), blocking executables (`MZ`, `ELF`, Mach-O, shebang scripts) and preventing path traversal.
- **Authentication & Hardening**: bcrypt password hashing (12 rounds), JWT in HTTP-only cookies, Zod request validation, Helmet.js security headers, CORS protection, and rate limiting.
- **Security Center & Audit Logs**: Full audit trail for logins, failed auth attempts, uploads, downloads, renames, deletions, shares, revocations, and integrity failures.

## Project Structure

```text
securevault/
  backend/
    src/
      config/        # Environment validation (Zod) & MongoDB connection
      controllers/   # Auth, File, Share, Dashboard, Security controllers
      middleware/    # JWT auth, Zod validation, Multer & error handling
      models/        # Mongoose schemas (User, File, FileShare, ShareLink, ActivityLog, PasswordResetToken)
      routes/        # Express REST API routes
      services/      # Abstract storage service (LocalStorageService) & audit logging
      tests/         # Vitest + Supertest + mongodb-memory-server security tests
      utils/         # AES-256-GCM envelope crypto & magic-byte file validator
      validators/    # Zod input schemas
  frontend/
    src/
      components/    # Logo, FileIcon, UploadModal, ShareModal, FilePreviewModal, ConfirmModal
      context/       # AuthContext, ThemeContext, ToastContext
      layouts/       # DashboardLayout (Sidebar, global search, theme toggle)
      pages/         # All 15 pages (Landing, Auth, Dashboard, Files, Shares, Security, Settings, Profile, PublicShare)
      services/      # Axios API client with progress & abort support
      types/         # TypeScript interfaces
      utils/         # Formatting & error helpers
  storage/           # Encrypted file blobs (.enc) - gitignored
```

## Setup & Installation

### 1. Environment Configuration

Copy `.env.example` to `.env` in `backend/` (and optionally `frontend/`):

```bash
cp backend/.env.example backend/.env
```

Generate a 32-byte hex `ENCRYPTION_MASTER_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Backend Setup

```bash
cd backend
npm install
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

### 4. Running Automated Tests

```bash
# Backend security & integration tests
cd backend
npm test

# Frontend unit tests & production build
cd frontend
npm test
npm run build
```

## API Reference

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `GET /api/auth/users/search`
- **Files**: `POST /api/files/upload`, `GET /api/files`, `GET /api/files/:id`, `GET /api/files/:id/download`, `PATCH /api/files/:id/rename`, `PATCH /api/files/:id/star`, `DELETE /api/files/:id`, `POST /api/files/:id/restore`, `DELETE /api/files/:id/permanent`
- **Shares**: `POST /api/shares/user`, `POST /api/shares/link`, `GET /api/shares/sent`, `GET /api/shares/received`, `GET /api/shares/:id`, `PATCH /api/shares/:id/permissions`, `DELETE /api/shares/:id/revoke`
- **Public Shares**: `GET /api/public/share/:token`, `POST /api/public/share/:token/verify`, `GET /api/public/share/:token/download`
- **Dashboard & Security**: `GET /api/dashboard/stats`, `GET /api/dashboard/recent`, `GET /api/security/overview`, `GET /api/security/activity`
