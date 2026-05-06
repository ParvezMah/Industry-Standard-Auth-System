import mongoose, { Schema, Model, Document } from 'mongoose';
import { IAuditLog, AuditAction } from '../types';

export interface AuditLogDocument extends Omit<IAuditLog, '_id'>, Document {}

const AuditLogSchema = new Schema<AuditLogDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    action: { type: String, enum: Object.values(AuditAction), required: true },
    ip: { type: String },
    userAgent: { type: String },
    metadata: { type: Schema.Types.Mixed },
    success: { type: Boolean, required: true },
  },
  {
    timestamps: true,
    capped: { size: 100 * 1024 * 1024, max: 1_000_000 }, // 100MB capped collection
  },
);

AuditLogSchema.index({ userId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ ip: 1 });

export const AuditLog: Model<AuditLogDocument> = mongoose.model<AuditLogDocument>(
  'AuditLog',
  AuditLogSchema,
);
