import mongoose, { Schema, Model, Document } from 'mongoose';
import { ISession } from '../types';

export interface SessionDocument extends Omit<ISession, '_id'>, Document {}

const SessionSchema = new Schema<SessionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sessionId: { type: String, required: true, unique: true, index: true },
    tokenFamily: { type: String, required: true }, // for refresh token rotation
    refreshToken: { type: String, required: true, select: false },
    userAgent: { type: String },
    ip: { type: String },
    device: { type: String },
    browser: { type: String },
    os: { type: String },
    country: { type: String },
    isRevoked: { type: Boolean, default: false, index: true },
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

SessionSchema.index({ userId: 1, isRevoked: 1 });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // auto-delete expired

export const Session: Model<SessionDocument> = mongoose.model<SessionDocument>(
  'Session',
  SessionSchema,
);
