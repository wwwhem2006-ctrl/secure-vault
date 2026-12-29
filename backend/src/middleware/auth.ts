import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { UserModel, UserRecord } from '../models/User';

export interface AuthRequest extends Request {
  user?: UserRecord;
}

interface JwtPayload {
  userId: string;
  email: string;
}

function extractToken(req: Request): string | null {
  if (req.cookies && typeof req.cookies.sv_token === 'string' && req.cookies.sv_token) {
    return req.cookies.sv_token;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = jwt.verify(token, getEnv().JWT_SECRET) as JwtPayload;
    const user = UserModel.findById(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export async function optionalAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = jwt.verify(token, getEnv().JWT_SECRET) as JwtPayload;
      const user = UserModel.findById(decoded.userId);
      if (user) req.user = user;
    }
  } catch {
    // Ignore invalid optional auth
  }
  next();
}
