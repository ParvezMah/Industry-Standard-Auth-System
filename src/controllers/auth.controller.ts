import { FastifyRequest, FastifyReply } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { User } from '../models/User.model';
import { AuthToken } from '../models/AuthToken.model';
import { generateTokenPair, verifyRefreshToken, getTokenTTL } from '../utils/jwt';
import { generateSecureToken, hashToken } from '../utils/crypto';
import { redis } from '../config/redis';
import { emailService } from '../services/email.service';
import { createAuditLog } from '../services/audit.service';
import {
  createSession,
  rotateSession,
  revokeSession,
  revokeAllUserSessions,
  findValidSession,
  validateRefreshTokenHash,
} from '../services/session.service';
import {
  sendSuccess,
  sendCreated,
  sendError,
  sendUnauthorized,
  sendTooManyRequests,
} from '../utils/response';
import {
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  ChangePasswordInput,
} from '../validators/auth.validators';
import { AuditAction, TokenType } from '../types';
import { env } from '../config/env';
import speakeasy from 'speakeasy';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
};

const REFRESH_MAX_AGE = 7 * 24 * 60 * 60; // 7 days seconds

// ─── REGISTER ─────────────────────────────────────────────
export async function register(
  request: FastifyRequest<{ Body: RegisterInput }>,
  reply: FastifyReply,
) {
  const { email, password, firstName, lastName } = request.body;
  const ip = request.ip;

  // Rate-limit by IP
  const attempts = await redis.incrementLoginAttempts(`register:${ip}`, 3600);
  if (attempts > 10) {
    await createAuditLog({ action: AuditAction.REGISTER, ip, success: false });
    return sendTooManyRequests(reply, 'Too many registrations from this IP');
  }

  const existing = await User.findOne({ email });
  if (existing) {
    return sendError(reply, 'Email already registered', 409);
  }

  const user = await User.create({ email, password, firstName, lastName });

  // Email verification token
  const rawToken = generateSecureToken();
  await AuthToken.create({
    userId: user._id,
    token: hashToken(rawToken),
    type: TokenType.EMAIL_VERIFICATION,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await emailService.sendEmailVerification(email, firstName, rawToken);
  await createAuditLog({ userId: user._id.toString(), action: AuditAction.REGISTER, ip, success: true });

  return sendCreated(reply, { id: user._id, email: user.email }, 'Registration successful. Check your email.');
}

// ─── LOGIN ────────────────────────────────────────────────
export async function login(
  request: FastifyRequest<{ Body: LoginInput }>,
  reply: FastifyReply,
) {
  const { email, password, totpCode } = request.body;
  const ip = request.ip;
  const userAgent = request.headers['user-agent'];

  // IP-level rate limit
  const ipKey = `login_ip:${ip}`;
  const ipAttempts = await redis.incrementLoginAttempts(ipKey, 900);
  if (ipAttempts > 30) {
    return sendTooManyRequests(reply, 'Too many login attempts from this IP');
  }

  const user = await User.findOne({ email }).select('+password +twoFactorSecret');
  if (!user || !user.password) {
    await createAuditLog({ action: AuditAction.LOGIN, ip, success: false, metadata: { email } });
    return sendUnauthorized(reply, 'Invalid credentials');
  }

  // Account lock check
  if (user.isLocked()) {
    return sendError(reply, `Account locked. Try again after ${user.lockUntil?.toISOString()}`, 423);
  }

  const isValid = await user.comparePassword(password);
  if (!isValid) {
    await user.incrementLoginAttempts();
    if (user.loginAttempts + 1 >= env.MAX_LOGIN_ATTEMPTS) {
      await createAuditLog({ userId: user._id.toString(), action: AuditAction.ACCOUNT_LOCKED, ip, success: true });
    }
    await createAuditLog({ userId: user._id.toString(), action: AuditAction.LOGIN, ip, success: false });
    return sendUnauthorized(reply, 'Invalid credentials');
  }

  // 2FA check
  if (user.isTwoFactorEnabled) {
    if (!totpCode) {
      return sendError(reply, '2FA code required', 202, { requires2FA: true });
    }
    const valid = speakeasy.totp.verify({
      secret: user.twoFactorSecret!,
      encoding: 'base32',
      token: totpCode,
      window: 1,
    });
    if (!valid) {
      await createAuditLog({ userId: user._id.toString(), action: AuditAction.TWO_FACTOR_LOGIN, ip, success: false });
      return sendUnauthorized(reply, 'Invalid 2FA code');
    }
    await createAuditLog({ userId: user._id.toString(), action: AuditAction.TWO_FACTOR_LOGIN, ip, success: true });
  }

  // Reset login attempts
  await user.resetLoginAttempts();
  await redis.clearLoginAttempts(ipKey);

  // Create session + tokens
  const tempSessionId = uuidv4();
  const tempFamily = uuidv4();
  const { accessToken, refreshToken } = generateTokenPair(
    user._id.toString(),
    user.email,
    user.role,
    tempSessionId,
    tempFamily,
  );

  const { sessionId, tokenFamily } = await createSession({
    userId: user._id.toString(),
    refreshToken,
    userAgent,
    ip,
  });

  // Re-generate with actual sessionId
  const final = generateTokenPair(user._id.toString(), user.email, user.role, sessionId, tokenFamily);

  // Update user login metadata
  user.lastLogin = new Date();
  user.lastLoginIp = ip;
  await user.save();

  // Set HTTP-only cookie
  reply.setCookie('refreshToken', final.refreshToken, {
    ...COOKIE_OPTIONS,
    maxAge: REFRESH_MAX_AGE,
  });

  await createAuditLog({ userId: user._id.toString(), action: AuditAction.LOGIN, ip, userAgent, success: true });

  // Fire-and-forget login alert
  emailService.sendLoginAlert(
    user.email,
    user.firstName,
    ip,
    userAgent || 'Unknown',
    new Date(),
  ).catch(console.error);

  return sendSuccess(reply, {
    accessToken: final.accessToken,
    user: {
      id: user._id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      isTwoFactorEnabled: user.isTwoFactorEnabled,
    },
  }, 'Login successful');
}

// ─── REFRESH TOKEN ────────────────────────────────────────
export async function refreshToken(request: FastifyRequest, reply: FastifyReply) {
  const token = request.cookies?.refreshToken;
  if (!token) return sendUnauthorized(reply, 'No refresh token');

  let payload: ReturnType<typeof verifyRefreshToken>;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    return sendUnauthorized(reply, 'Invalid refresh token');
  }

  const session = await findValidSession(payload.sessionId, payload.tokenFamily);
  if (!session) {
    // Token reuse detected — revoke entire family
    await revokeAllUserSessions(payload.userId);
    return sendUnauthorized(reply, 'Token reuse detected. All sessions revoked.');
  }

  const isHashValid = await validateRefreshTokenHash(session, token);
  if (!isHashValid) {
    await revokeAllUserSessions(payload.userId);
    return sendUnauthorized(reply, 'Token mismatch. All sessions revoked.');
  }

  const user = await User.findById(payload.userId);
  if (!user) return sendUnauthorized(reply, 'User not found');

  // Issue new token pair (rotation)
  const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(
    user._id.toString(),
    user.email,
    user.role,
    payload.sessionId,
    payload.tokenFamily,
  );

  await rotateSession({
    sessionId: payload.sessionId,
    tokenFamily: payload.tokenFamily,
    newRefreshToken,
  });

  reply.setCookie('refreshToken', newRefreshToken, {
    ...COOKIE_OPTIONS,
    maxAge: REFRESH_MAX_AGE,
  });

  await createAuditLog({ userId: user._id.toString(), action: AuditAction.TOKEN_REFRESH, ip: request.ip, success: true });

  return sendSuccess(reply, { accessToken }, 'Token refreshed');
}

// ─── LOGOUT ───────────────────────────────────────────────
export async function logout(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.userId;
  const sessionId = request.user!.sessionId;

  await revokeSession(sessionId);

  // Blacklist current access token
  const token = request.headers.authorization?.slice(7);
  if (token) {
    const jti = request.user!.jti;
    const ttl = getTokenTTL(token, env.ACCESS_TOKEN_SECRET);
    if (ttl > 0) await redis.blacklistToken(jti, ttl);
  }

  reply.clearCookie('refreshToken', { path: '/' });
  await createAuditLog({ userId, action: AuditAction.LOGOUT, ip: request.ip, success: true });

  return sendSuccess(reply, null, 'Logged out successfully');
}

// ─── LOGOUT ALL DEVICES ───────────────────────────────────
export async function logoutAll(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user!.userId;
  await revokeAllUserSessions(userId);

  reply.clearCookie('refreshToken', { path: '/' });
  await createAuditLog({ userId, action: AuditAction.LOGOUT_ALL, ip: request.ip, success: true });

  return sendSuccess(reply, null, 'Logged out from all devices');
}

// ─── VERIFY EMAIL ─────────────────────────────────────────
export async function verifyEmail(
  request: FastifyRequest<{ Body: { token: string } }>,
  reply: FastifyReply,
) {
  const { token } = request.body;
  const hashed = hashToken(token);

  const authToken = await AuthToken.findOne({
    token: hashed,
    type: TokenType.EMAIL_VERIFICATION,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!authToken) return sendError(reply, 'Invalid or expired verification token', 400);

  await User.findByIdAndUpdate(authToken.userId, { isEmailVerified: true });
  authToken.usedAt = new Date();
  await authToken.save();

  await createAuditLog({ userId: authToken.userId.toString(), action: AuditAction.EMAIL_VERIFICATION, success: true });

  return sendSuccess(reply, null, 'Email verified successfully');
}

// ─── RESEND VERIFICATION ──────────────────────────────────
export async function resendVerification(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const userId = request.user!.userId;
  const user = await User.findById(userId);
  if (!user) return sendUnauthorized(reply, 'User not found');
  if (user.isEmailVerified) return sendError(reply, 'Email already verified', 400);

  // Invalidate existing tokens
  await AuthToken.deleteMany({ userId, type: TokenType.EMAIL_VERIFICATION });

  const rawToken = generateSecureToken();
  await AuthToken.create({
    userId,
    token: hashToken(rawToken),
    type: TokenType.EMAIL_VERIFICATION,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await emailService.sendEmailVerification(user.email, user.firstName, rawToken);
  return sendSuccess(reply, null, 'Verification email sent');
}

// ─── FORGOT PASSWORD ──────────────────────────────────────
export async function forgotPassword(
  request: FastifyRequest<{ Body: ForgotPasswordInput }>,
  reply: FastifyReply,
) {
  const { email } = request.body;
  const ip = request.ip;

  // Rate limit per IP
  const attempts = await redis.incrementLoginAttempts(`pwd_reset:${ip}`, 3600);
  if (attempts > 5) return sendTooManyRequests(reply, 'Too many reset requests');

  const user = await User.findOne({ email });
  // Always return success to prevent user enumeration
  if (!user) {
    return sendSuccess(reply, null, 'If that email exists, a reset link has been sent.');
  }

  await AuthToken.deleteMany({ userId: user._id, type: TokenType.PASSWORD_RESET });

  const rawToken = generateSecureToken();
  await AuthToken.create({
    userId: user._id,
    token: hashToken(rawToken),
    type: TokenType.PASSWORD_RESET,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
  });

  await emailService.sendPasswordReset(user.email, user.firstName, rawToken);
  await createAuditLog({ userId: user._id.toString(), action: AuditAction.PASSWORD_RESET_REQUEST, ip, success: true });

  return sendSuccess(reply, null, 'If that email exists, a reset link has been sent.');
}

// ─── RESET PASSWORD ───────────────────────────────────────
export async function resetPassword(
  request: FastifyRequest<{ Body: ResetPasswordInput }>,
  reply: FastifyReply,
) {
  const { token, password } = request.body;
  const hashed = hashToken(token);

  const authToken = await AuthToken.findOne({
    token: hashed,
    type: TokenType.PASSWORD_RESET,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!authToken) return sendError(reply, 'Invalid or expired reset token', 400);

  const user = await User.findById(authToken.userId).select('+password');
  if (!user) return sendError(reply, 'User not found', 404);

  user.password = password;
  await user.save(); // pre-save hook re-hashes

  authToken.usedAt = new Date();
  await authToken.save();

  // Revoke all sessions for security
  await revokeAllUserSessions(user._id.toString());

  await emailService.sendPasswordChangedAlert(user.email, user.firstName);
  await createAuditLog({ userId: user._id.toString(), action: AuditAction.PASSWORD_RESET, success: true });

  return sendSuccess(reply, null, 'Password reset successful. Please log in.');
}

// ─── CHANGE PASSWORD ──────────────────────────────────────
export async function changePassword(
  request: FastifyRequest<{ Body: ChangePasswordInput }>,
  reply: FastifyReply,
) {
  const { currentPassword, newPassword } = request.body;
  const userId = request.user!.userId;

  const user = await User.findById(userId).select('+password');
  if (!user) return sendUnauthorized(reply, 'User not found');

  const isValid = await user.comparePassword(currentPassword);
  if (!isValid) return sendUnauthorized(reply, 'Current password is incorrect');

  user.password = newPassword;
  await user.save();

  // Revoke all other sessions
  await revokeAllUserSessions(userId);

  await emailService.sendPasswordChangedAlert(user.email, user.firstName);
  await createAuditLog({ userId, action: AuditAction.PASSWORD_CHANGE, ip: request.ip, success: true });

  return sendSuccess(reply, null, 'Password changed. Please log in again.');
}
