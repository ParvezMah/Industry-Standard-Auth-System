import mongoose, { Schema, Model, Document } from 'mongoose';
import { IAuthToken, TokenType } from '../types';

export interface AuthTokenDocument extends Omit<IAuthToken, '_id'>, Document {}

const AuthTokenSchema = new Schema<AuthTokenDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, index: true },
    type: { type: String, enum: Object.values(TokenType), required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true },
);

// Auto-delete after expiry
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthToken: Model<AuthTokenDocument> = mongoose.model<AuthTokenDocument>(
  'AuthToken',
  AuthTokenSchema,
);
