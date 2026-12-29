import { Request } from 'express';
import { ActivityAction, ActivityLogModel } from '../models/ActivityLog';

interface LogParams {
  userId?: string | null;
  action: ActivityAction;
  fileId?: string | null;
  resourceType: 'auth' | 'file' | 'share' | 'link';
  resourceId?: string | null;
  resourceName?: string;
  status?: 'success' | 'failure';
  req?: Request;
  details?: string;
}

export async function logActivity(params: LogParams): Promise<void> {
  try {
    const ipAddress =
      (params.req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      params.req?.ip ||
      'unknown';
    const userAgent = params.req?.headers['user-agent'] || 'unknown';

    ActivityLogModel.create({
      userId: params.userId || null,
      action: params.action,
      fileId: params.fileId,
      resourceType: params.resourceType,
      resourceId: params.resourceId || null,
      resourceName: params.resourceName || '',
      status: params.status || 'success',
      ipAddress,
      userAgent,
      details: params.details || '',
    });
  } catch {
    // Audit logging must not crash the primary request flow
  }
}
