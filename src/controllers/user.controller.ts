import { FastifyRequest, FastifyReply } from 'fastify';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import { User } from '../models/User.model';
import { AuditLog } from '../models/AuditLog.model';
import { getUserSessions, revokeSession } from '../services/session.service';
import { createAuditLog } from '../services/audit.service';
import { AuditAction } from '../types';
import { sendSuccess, sendError, sendUnauthorized, sendNotFound } from '../utils/response';
import { UpdateProfileInput } from '../validators/auth.validators';
import { env } from '../config/env';

// ─── GET PROFILE ──────────────────────────────────────────
export async function getProfile(request: FastifyRequest, reply: FastifyReply) {
  const user = await User.findById(request.user!.userId);
  if (!user) return sendNotFound(reply, 'User not found');
  return sendSuccess(reply, { user });
}

// ─── UPDATE PROFILE ───────────────────────────────────────
export async function updateProfile(
  request: FastifyRequest<{ Body: UpdateProfileInput }>,
  reply: FastifyReply,
) {
  const userId = request.user!.userId;
  const { firstName, lastName, avatar } = request.body;

  const user = await User.findByIdAndUpdate(
    userId,
    { ...(firstName && { firstName }), ...(lastName && { lastName }), ...(avatar && { avatar }) },
    { new: true, runValidators: true },
  );

  if (!user) return sendNotFound(reply, 'User not found');

  await createAuditLog({ userId, action: AuditAction.PROFILE_UPDATE, ip: request.ip, success: true });
  return sendSuccess(reply, { user }, 'Profile updated');
}

// ─── GET SESSIONS ─────────────────────────────────────────
export async function getSessions(request: FastifyRequest, reply: FastifyReply) {
  const sessions = await getUserSessions(request.user!.userId);
  return sendSuccess(reply, { sessions, currentSessionId: request.user!.sessionId });
}

// ─── REVOKE SESSION ───────────────────────────────────────
export async function revokeSessionById(
  request: FastifyRequest<{ Params: { sessionId: string } }>,
  reply: FastifyReply,
) {
  const { sessionId } = request.params;
  const userId = request.user!.userId;

  // Check ownership (prevent revoking other users' sessions)
  const sessions = await getUserSessions(userId);
  const owned = sessions.find((s) => s.sessionId === sessionId);
  if (!owned) return sendNotFound(reply, 'Session not found');

  await revokeSession(sessionId);
  await createAuditLog({ userId, action: AuditAction.SESSION_REVOKE, ip: request.ip, success: true });
  return sendSuccess(reply, null, 'Session revoked');
}

// ─── GET AUDIT LOGS ───────────────────────────────────────
export async function getAuditLogs(
  request: FastifyRequest<{ Querystring: { page?: string; limit?: string } }>,
  reply: FastifyReply,
) {
  const page = parseInt(request.query.page || '1');
  const limit = Math.min(parseInt(request.query.limit || '20'), 100);
  const skip = (page - 1) * limit;
  const userId = request.user!.userId;

  const [logs, total] = await Promise.all([
    AuditLog.find({ userId }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments({ userId }),
  ]);

  return reply.code(200).send({
    success: true,
    message: 'Audit logs fetched',
    data: { logs },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}

// ─── SETUP 2FA ────────────────────────────────────────────
export async function setup2FA(request: FastifyRequest, reply: FastifyReply) {
  const user = await User.findById(request.user!.userId);
  if (!user) return sendUnauthorized(reply, 'User not found');
  if (user.isTwoFactorEnabled) return sendError(reply, '2FA is already enabled', 400);

  const secret = speakeasy.generateSecret({
    name: `${env.TOTP_APP_NAME} (${user.email})`,
    length: 20,
  });

  // Store temporarily - user must verify before enabling
  await User.findByIdAndUpdate(user._id, { twoFactorSecret: secret.base32 });

  const otpauthUrl = secret.otpauth_url!;
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

  return sendSuccess(reply, {
    secret: secret.base32,
    qrCode: qrCodeDataUrl,
    manualEntry: secret.base32,
  }, '2FA setup initiated. Verify with a code to enable.');
}

// ─── VERIFY & ENABLE 2FA ─────────────────────────────────
export async function verify2FA(
  request: FastifyRequest<{ Body: { code: string } }>,
  reply: FastifyReply,
) {
  const user = await User.findById(request.user!.userId).select('+twoFactorSecret');
  if (!user || !user.twoFactorSecret) return sendError(reply, '2FA setup not initiated', 400);

  const valid = speakeasy.totp.verify({
    secret: user.twoFactorSecret,
    encoding: 'base32',
    token: request.body.code,
    window: 1,
  });

  if (!valid) return sendError(reply, 'Invalid 2FA code', 400);

  await User.findByIdAndUpdate(user._id, { isTwoFactorEnabled: true });
  await createAuditLog({ userId: user._id.toString(), action: AuditAction.TWO_FACTOR_ENABLE, ip: request.ip, success: true });

  return sendSuccess(reply, null, '2FA enabled successfully');
}

// ─── DISABLE 2FA ─────────────────────────────────────────
export async function disable2FA(
  request: FastifyRequest<{ Body: { code: string; password: string } }>,
  reply: FastifyReply,
) {
  const user = await User.findById(request.user!.userId).select('+password +twoFactorSecret');
  if (!user) return sendUnauthorized(reply, 'User not found');
  if (!user.isTwoFactorEnabled) return sendError(reply, '2FA is not enabled', 400);

  // Require password + current 2FA code
  const passwordValid = await user.comparePassword(request.body.password);
  if (!passwordValid) return sendUnauthorized(reply, 'Invalid password');

  const codeValid = speakeasy.totp.verify({
    secret: user.twoFactorSecret!,
    encoding: 'base32',
    token: request.body.code,
    window: 1,
  });
  if (!codeValid) return sendError(reply, 'Invalid 2FA code', 400);

  await User.findByIdAndUpdate(user._id, {
    isTwoFactorEnabled: false,
    twoFactorSecret: undefined,
  });
  await createAuditLog({ userId: user._id.toString(), action: AuditAction.TWO_FACTOR_DISABLE, ip: request.ip, success: true });

  return sendSuccess(reply, null, '2FA disabled');
}
