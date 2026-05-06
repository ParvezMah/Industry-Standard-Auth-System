import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env';
import { AccessTokenPayload, RefreshTokenPayload, UserRole } from '../types';

const ACCESS_TOKEN_EXPIRES = env.ACCESS_TOKEN_EXPIRES_IN;
const REFRESH_TOKEN_EXPIRES = env.REFRESH_TOKEN_EXPIRES_IN;

// ─── Access Token ─────────────────────────────────────────
export function generateAccessToken(
  payload: Omit<AccessTokenPayload, 'jti'>,
): string {
  return jwt.sign(
    { ...payload, jti: uuidv4(), type: 'access' },
    env.ACCESS_TOKEN_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES } as jwt.SignOptions,
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload & { jti: string } {
  const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET) as AccessTokenPayload & {
    jti: string;
    type: string;
  };
  if (decoded.type !== 'access') throw new Error('Invalid token type');
  return decoded;
}

// ─── Refresh Token ────────────────────────────────────────
export function generateRefreshToken(
  payload: Omit<RefreshTokenPayload, 'jti'>,
): string {
  return jwt.sign(
    { ...payload, jti: uuidv4(), type: 'refresh' },
    env.REFRESH_TOKEN_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRES } as jwt.SignOptions,
  );
}

export function verifyRefreshToken(token: string): RefreshTokenPayload & { jti: string } {
  const decoded = jwt.verify(token, env.REFRESH_TOKEN_SECRET) as RefreshTokenPayload & {
    jti: string;
    type: string;
  };
  if (decoded.type !== 'refresh') throw new Error('Invalid token type');
  return decoded;
}

// ─── Token TTL for blacklisting ───────────────────────────
export function getTokenTTL(token: string, secret: string): number {
  const decoded = jwt.decode(token) as { exp?: number } | null;
  if (!decoded?.exp) return 0;
  return Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
}

// ─── Parse expiry string → seconds ───────────────────────
export function parseExpiryToSeconds(expiry: string): number {
  const map: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
  };
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) return 0;
  return parseInt(match[1]) * (map[match[2]] || 0);
}

export function generateTokenPair(
  userId: string,
  email: string,
  role: UserRole,
  sessionId: string,
  tokenFamily: string,
): { accessToken: string; refreshToken: string } {
  const accessToken = generateAccessToken({ userId, email, role, sessionId });
  const refreshToken = generateRefreshToken({ userId, sessionId, tokenFamily });
  return { accessToken, refreshToken };
}
