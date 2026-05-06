import { AuditLog } from '../models/AuditLog.model';
import { AuditAction } from '../types';
import { Types } from 'mongoose';

interface LogOptions {
  userId?: string | Types.ObjectId;
  action: AuditAction;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  success: boolean;
}

export async function createAuditLog(opts: LogOptions): Promise<void> {
  try {
    await AuditLog.create({
      userId: opts.userId ? new Types.ObjectId(opts.userId.toString()) : undefined,
      action: opts.action,
      ip: opts.ip,
      userAgent: opts.userAgent,
      metadata: opts.metadata,
      success: opts.success,
    });
  } catch (error) {
    // Never crash the main flow for audit logging
    console.error('Audit log error:', error);
  }
}
