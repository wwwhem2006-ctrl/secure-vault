import path from 'path';

export const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'jpg',
  'jpeg',
  'png',
  'gif',
  'zip',
]);

const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'dll',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'msi',
  'scr',
  'com',
  'vbs',
  'vbe',
  'js',
  'jse',
  'wsf',
  'wsh',
  'jar',
  'app',
  'deb',
  'rpm',
  'elf',
  'bin',
  'php',
  'py',
  'rb',
  'pl',
  'html',
  'htm',
  'svg',
]);

export interface FileValidationResult {
  valid: boolean;
  sanitizedName: string;
  extension: string;
  detectedMime: string;
  error?: string;
}

export function sanitizeFilename(filename: string): string {
  // Strip any directory components and null bytes
  const base = path.basename(filename.replace(/\0/g, ''));
  const cleaned = base.replace(/[<>:"/\\|?*]/g, '_').trim();
  return cleaned || 'unnamed_file';
}

function startsWithBytes(buf: Buffer, bytes: number[]): boolean {
  if (buf.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (buf[i] !== bytes[i]) return false;
  }
  return true;
}

function hasExecutableSignature(buf: Buffer): boolean {
  // Windows PE / MZ (EXE, DLL)
  if (startsWithBytes(buf, [0x4d, 0x5a])) return true;
  // Linux ELF
  if (startsWithBytes(buf, [0x7f, 0x45, 0x4c, 0x46])) return true;
  // Mach-O (32/64/fat)
  if (
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(buf, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(buf, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return true;
  }
  // Shebang script (#!)
  if (startsWithBytes(buf, [0x23, 0x21])) return true;
  return false;
}

function isLikelyPlainText(buf: Buffer): boolean {
  if (buf.length === 0) return true;
  const sample = buf.subarray(0, Math.min(buf.length, 8192));
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    // Reject null bytes and most control chars except tab (9), LF (10), CR (13)
    if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) {
      return false;
    }
  }
  return true;
}

const MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  zip: 'application/zip',
};

export function validateFileContent(
  buffer: Buffer,
  originalFilename: string,
  _claimedMime?: string
): FileValidationResult {
  const sanitizedName = sanitizeFilename(originalFilename);
  const ext = path.extname(sanitizedName).replace('.', '').toLowerCase();

  if (!ext || DANGEROUS_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      sanitizedName,
      extension: ext || 'unknown',
      detectedMime: 'application/octet-stream',
      error: `File type ".${ext || 'unknown'}" is not permitted`,
    };
  }

  if (buffer.length === 0) {
    return {
      valid: false,
      sanitizedName,
      extension: ext,
      detectedMime: 'application/octet-stream',
      error: 'Empty files are not allowed',
    };
  }

  if (hasExecutableSignature(buffer)) {
    return {
      valid: false,
      sanitizedName,
      extension: ext,
      detectedMime: 'application/x-executable',
      error: 'Executable or script binary content detected and rejected',
    };
  }

  // Verify magic bytes match the claimed extension category
  let contentValid = false;

  switch (ext) {
    case 'pdf':
      contentValid = startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
      break;
    case 'png':
      contentValid = startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case 'jpg':
    case 'jpeg':
      contentValid = startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
      break;
    case 'gif':
      contentValid =
        startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
        startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
      break;
    case 'zip':
    case 'docx':
    case 'xlsx':
    case 'pptx':
      contentValid =
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08]);
      break;
    case 'doc':
    case 'xls':
    case 'ppt':
      contentValid = startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      break;
    case 'txt':
    case 'csv':
      contentValid = isLikelyPlainText(buffer);
      break;
    default:
      contentValid = false;
  }

  if (!contentValid) {
    return {
      valid: false,
      sanitizedName,
      extension: ext,
      detectedMime: 'application/octet-stream',
      error: `File content signature does not match ".${ext}" format`,
    };
  }

  return {
    valid: true,
    sanitizedName,
    extension: ext,
    detectedMime: MIME_MAP[ext] || 'application/octet-stream',
  };
}
