import { FastifyRequest } from 'fastify';
import { Types } from 'mongoose';

// ─── JWT Payloads ────────────────────────────────────────
export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  sessionId: string;
  jti: string;
}

export interface RefreshTokenPayload {
  userId: string;
  sessionId: string;
  tokenFamily: string;
}

// ─── Enums ───────────────────────────────────────────────
export enum UserRole {
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  USER = 'user',
}

export enum AuthProvider {
  LOCAL = 'local',
  GOOGLE = 'google',
  GITHUB = 'github',
}

export enum TokenType {
  EMAIL_VERIFICATION = 'email_verification',
  PASSWORD_RESET = 'password_reset',
}

// ─── User ────────────────────────────────────────────────
export interface IUser {
  _id: Types.ObjectId;
  email: string;
  password?: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  provider: AuthProvider;
  providerId?: string;
  isEmailVerified: boolean;
  isTwoFactorEnabled: boolean;
  twoFactorSecret?: string;
  avatar?: string;
  loginAttempts: number;
  lockUntil?: Date;
  lastLogin?: Date;
  lastLoginIp?: string;
  createdAt: Date;
  updatedAt: Date;
}

// ─── Session / Device ────────────────────────────────────
export interface ISession {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  sessionId: string;
  tokenFamily: string;
  refreshToken: string;
  userAgent?: string;
  ip?: string;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  isRevoked: boolean;
  expiresAt: Date;
  createdAt: Date;
  lastUsedAt: Date;
}

// ─── Auth Token (email verify / pwd reset) ───────────────
export interface IAuthToken {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  token: string;
  type: TokenType;
  expiresAt: Date;
  usedAt?: Date;
  createdAt: Date;
}

// ─── Audit Log ───────────────────────────────────────────
export interface IAuditLog {
  _id: Types.ObjectId;
  userId?: Types.ObjectId;
  action: AuditAction;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  success: boolean;
  createdAt: Date;
}

export enum AuditAction {
  REGISTER = 'REGISTER',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  LOGOUT_ALL = 'LOGOUT_ALL',
  TOKEN_REFRESH = 'TOKEN_REFRESH',
  PASSWORD_CHANGE = 'PASSWORD_CHANGE',
  PASSWORD_RESET_REQUEST = 'PASSWORD_RESET_REQUEST',
  PASSWORD_RESET = 'PASSWORD_RESET',
  EMAIL_VERIFICATION = 'EMAIL_VERIFICATION',
  TWO_FACTOR_ENABLE = 'TWO_FACTOR_ENABLE',
  TWO_FACTOR_DISABLE = 'TWO_FACTOR_DISABLE',
  TWO_FACTOR_LOGIN = 'TWO_FACTOR_LOGIN',
  SESSION_REVOKE = 'SESSION_REVOKE',
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  OAUTH_LOGIN = 'OAUTH_LOGIN',
  PROFILE_UPDATE = 'PROFILE_UPDATE',
}

// ─── Extended Request ────────────────────────────────────
export interface AuthenticatedRequest extends FastifyRequest {
  user: AccessTokenPayload;
}

// ─── API Responses ───────────────────────────────────────
export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: unknown;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}
