import { v4 as uuidv4 } from 'uuid';
import { Session } from '../models/Session.model';
import { parseDeviceInfo } from '../utils/device';
import { parseExpiryToSeconds } from '../utils/jwt';
import { env } from '../config/env';
import { hashToken } from '../utils/crypto';

export async function createSession(opts: {
  userId: string;
  refreshToken: string;
  userAgent?: string;
  ip?: string;
}): Promise<{ sessionId: string; tokenFamily: string }> {
  const sessionId = uuidv4();
  const tokenFamily = uuidv4();
  const deviceInfo = parseDeviceInfo(opts.userAgent);
  const ttlSeconds = parseExpiryToSeconds(env.REFRESH_TOKEN_EXPIRES_IN);

  await Session.create({
    userId: opts.userId,
    sessionId,
    tokenFamily,
    refreshToken: hashToken(opts.refreshToken),
    userAgent: opts.userAgent,
    ip: opts.ip,
    device: deviceInfo.device,
    browser: deviceInfo.browser,
    os: deviceInfo.os,
    isRevoked: false,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    lastUsedAt: new Date(),
  });

  return { sessionId, tokenFamily };
}

export async function rotateSession(opts: {
  sessionId: string;
  tokenFamily: string;
  newRefreshToken: string;
}): Promise<void> {
  const ttlSeconds = parseExpiryToSeconds(env.REFRESH_TOKEN_EXPIRES_IN);
  await Session.findOneAndUpdate(
    { sessionId: opts.sessionId, tokenFamily: opts.tokenFamily, isRevoked: false },
    {
      refreshToken: hashToken(opts.newRefreshToken),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      lastUsedAt: new Date(),
    },
  );
}

export async function revokeSession(sessionId: string): Promise<void> {
  await Session.findOneAndUpdate({ sessionId }, { isRevoked: true });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await Session.updateMany({ userId, isRevoked: false }, { isRevoked: true });
}

export async function getUserSessions(userId: string) {
  return Session.find(
    { userId, isRevoked: false, expiresAt: { $gt: new Date() } },
    { refreshToken: 0 },
  ).sort({ lastUsedAt: -1 });
}

export async function findValidSession(sessionId: string, tokenFamily: string) {
  return Session.findOne({
    sessionId,
    tokenFamily,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  }).select('+refreshToken');
}

export async function validateRefreshTokenHash(
  session: { refreshToken: string },
  incomingToken: string,
): Promise<boolean> {
  return session.refreshToken === hashToken(incomingToken);
}
