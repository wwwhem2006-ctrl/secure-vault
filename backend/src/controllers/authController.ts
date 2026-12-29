import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { AuthRequest } from '../middleware/auth';
import { FileModel } from '../models/File';
import { PasswordResetTokenModel } from '../models/PasswordResetToken';
import { sanitizeUser, UserModel } from '../models/User';
import { logActivity } from '../services/auditService';
import { generateRandomToken, hashToken } from '../utils/crypto';

function signAuthToken(userId: string, email: string): string {
  const env = getEnv();
  return jwt.sign({ userId, email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function setAuthCookie(res: Response, token: string): void {
  const env = getEnv();
  res.cookie('sv_token', token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const { fullName, email, password } = req.body;

    const existing = UserModel.findByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = UserModel.create({
      fullName,
      email,
      passwordHash,
      lastLoginAt: new Date(),
    });

    const token = signAuthToken(user.id, user.email);
    setAuthCookie(res, token);

    await logActivity({
      userId: user.id,
      action: 'REGISTER',
      resourceType: 'auth',
      resourceId: user.id,
      resourceName: user.email,
      req,
      details: 'Account created',
    });

    res.status(201).json({
      message: 'Account created successfully',
      user: sanitizeUser(user),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body;

    const user = UserModel.findByEmail(email, true);
    if (!user || !user.passwordHash) {
      await logActivity({
        action: 'FAILED_LOGIN',
        resourceType: 'auth',
        resourceName: email,
        status: 'failure',
        req,
        details: 'Unknown email address',
      });
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      await logActivity({
        userId: user.id,
        action: 'FAILED_LOGIN',
        resourceType: 'auth',
        resourceId: user.id,
        resourceName: email,
        status: 'failure',
        req,
        details: 'Incorrect password',
      });
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    UserModel.updateLastLogin(user.id);
    const updatedUser = UserModel.findById(user.id)!;

    const token = signAuthToken(updatedUser.id, updatedUser.email);
    setAuthCookie(res, token);

    await logActivity({
      userId: updatedUser.id,
      action: 'LOGIN',
      resourceType: 'auth',
      resourceId: updatedUser.id,
      resourceName: updatedUser.email,
      req,
      details: 'Successful login',
    });

    res.json({
      message: 'Logged in successfully',
      user: sanitizeUser(updatedUser),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Login failed' });
  }
}

export async function logout(req: AuthRequest, res: Response): Promise<void> {
  if (req.user) {
    await logActivity({
      userId: req.user.id,
      action: 'LOGOUT',
      resourceType: 'auth',
      resourceId: req.user.id,
      resourceName: req.user.email,
      req,
      details: 'User logged out',
    });
  }

  res.clearCookie('sv_token', { path: '/' });
  res.json({ message: 'Logged out successfully' });
}

export async function me(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const stats = FileModel.getStorageStats(req.user.id);

  res.json({
    user: sanitizeUser(req.user),
    storageUsed: stats.totalSize,
    totalFiles: stats.count,
  });
}

export async function updateProfile(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const { fullName, currentPassword, newPassword } = req.body;
  const user = UserModel.findById(req.user.id, true);
  if (!user || !user.passwordHash) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  let nextPasswordHash: string | undefined;
  if (newPassword) {
    if (!currentPassword) {
      res.status(400).json({ error: 'Current password is required to set a new password' });
      return;
    }
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }
    nextPasswordHash = await bcrypt.hash(newPassword, 12);
  }

  const updated = UserModel.updateProfile(user.id, {
    fullName: fullName || undefined,
    passwordHash: nextPasswordHash,
  });

  await logActivity({
    userId: user.id,
    action: 'PROFILE_UPDATE',
    resourceType: 'auth',
    resourceId: user.id,
    resourceName: user.email,
    req,
    details: newPassword ? 'Profile and password updated' : 'Profile updated',
  });

  res.json({
    message: 'Profile updated successfully',
    user: sanitizeUser(updated!),
  });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const { email } = req.body;
  const user = UserModel.findByEmail(email);

  if (user) {
    const rawToken = generateRandomToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    PasswordResetTokenModel.create({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    await logActivity({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUEST',
      resourceType: 'auth',
      resourceId: user.id,
      resourceName: user.email,
      req,
      details: 'Password reset token generated',
    });

    const env = getEnv();
    res.json({
      message: 'If an account exists with that email, a password reset link has been generated.',
      ...(env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {}),
    });
    return;
  }

  res.json({
    message: 'If an account exists with that email, a password reset link has been generated.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const resetRecord = PasswordResetTokenModel.findValidByTokenHash(tokenHash);
  if (!resetRecord) {
    res.status(400).json({ error: 'Invalid or expired password reset token' });
    return;
  }

  const user = UserModel.findById(resetRecord.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  UserModel.updateProfile(user.id, { passwordHash });
  PasswordResetTokenModel.markUsed(resetRecord.id);

  await logActivity({
    userId: user.id,
    action: 'PASSWORD_RESET',
    resourceType: 'auth',
    resourceId: user.id,
    resourceName: user.email,
    req,
    details: 'Password reset completed',
  });

  res.json({ message: 'Password has been reset successfully. You can now sign in.' });
}

export async function searchUsers(req: AuthRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) {
    res.json({ users: [] });
    return;
  }

  const users = UserModel.searchByEmail(q, req.user.id, 10);
  res.json({ users });
}
