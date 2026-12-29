import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10, 'Reset token is required'),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  currentPassword: z.string().optional(),
  newPassword: passwordSchema.optional(),
});

export const renameFileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Filename is required')
    .max(255)
    .refine((n) => !n.includes('/') && !n.includes('\\') && !n.includes('..'), {
      message: 'Invalid characters in filename',
    }),
});

export const shareWithUserSchema = z.object({
  fileId: z.string().min(1, 'File ID is required'),
  recipientEmail: z.string().trim().email('Valid recipient email is required').toLowerCase(),
  permission: z.enum(['viewer', 'editor']).default('viewer'),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const createShareLinkSchema = z.object({
  fileId: z.string().min(1, 'File ID is required'),
  accessType: z.enum(['anyone', 'specific_emails']).default('anyone'),
  allowedEmails: z.array(z.string().trim().email().toLowerCase()).optional().default([]),
  password: z.string().min(4).max(128).nullable().optional(),
  permission: z.enum(['viewer', 'editor']).default('viewer'),
  expiresAt: z.string().datetime().nullable().optional(),
  maxDownloads: z.coerce.number().int().positive().max(10000).nullable().optional(),
});

export const updateSharePermissionsSchema = z.object({
  permission: z.enum(['viewer', 'editor']).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxDownloads: z.coerce.number().int().positive().max(10000).nullable().optional(),
});

export const verifyShareLinkSchema = z.object({
  password: z.string().optional(),
  email: z.string().trim().email().toLowerCase().optional(),
});
