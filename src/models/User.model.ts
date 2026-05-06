import mongoose, { Schema, Model, Document } from 'mongoose';
import argon2 from 'argon2';
import { IUser, UserRole, AuthProvider } from '../types';
import { env } from '../config/env';

export interface UserDocument extends Omit<IUser, '_id'>, Document {
  comparePassword(candidate: string): Promise<boolean>;
  isLocked(): boolean;
  incrementLoginAttempts(): Promise<void>;
  resetLoginAttempts(): Promise<void>;
  fullName(): string;
}

const UserSchema = new Schema<UserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      select: false, // never returned by default
      minlength: 8,
    },
    firstName: { type: String, required: true, trim: true, maxlength: 50 },
    lastName: { type: String, required: true, trim: true, maxlength: 50 },
    role: {
      type: String,
      enum: Object.values(UserRole),
      default: UserRole.USER,
    },
    provider: {
      type: String,
      enum: Object.values(AuthProvider),
      default: AuthProvider.LOCAL,
    },
    providerId: { type: String, sparse: true },
    isEmailVerified: { type: Boolean, default: false },
    isTwoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },
    avatar: { type: String },
    loginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
    lastLogin: { type: Date },
    lastLoginIp: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.twoFactorSecret;
        delete (ret as any).__v;
        return ret;
      },
    },
  },
);

// ─── Indexes ─────────────────────────────────────────────
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ provider: 1, providerId: 1 }, { sparse: true });

// ─── Pre-save: hash password ──────────────────────────────
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password') || !this.password) return next();
  this.password = await argon2.hash(this.password, {
    type: argon2.argon2id,
    memoryCost: 2 ** 16,
    timeCost: 3,
    parallelism: 1,
  });
  next();
});

// ─── Methods ──────────────────────────────────────────────
UserSchema.methods.comparePassword = async function (
  candidate: string,
): Promise<boolean> {
  if (!this.password) return false;
  return argon2.verify(this.password, candidate);
};

UserSchema.methods.isLocked = function (): boolean {
  return !!(this.lockUntil && this.lockUntil > new Date());
};

UserSchema.methods.incrementLoginAttempts = async function (): Promise<void> {
  this.loginAttempts += 1;
  if (
    this.loginAttempts >= env.MAX_LOGIN_ATTEMPTS &&
    !this.isLocked()
  ) {
    this.lockUntil = new Date(
      Date.now() + env.ACCOUNT_LOCK_DURATION_MINUTES * 60 * 1000,
    );
  }
  await this.save();
};

UserSchema.methods.resetLoginAttempts = async function (): Promise<void> {
  this.loginAttempts = 0;
  this.lockUntil = undefined;
  await this.save();
};

UserSchema.methods.fullName = function (): string {
  return `${this.firstName} ${this.lastName}`;
};

export const User: Model<UserDocument> = mongoose.model<UserDocument>('User', UserSchema);
