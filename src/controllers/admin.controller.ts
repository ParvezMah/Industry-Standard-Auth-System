import { FastifyRequest, FastifyReply } from 'fastify';
import { User } from '../models/User.model';
import { AuditLog } from '../models/AuditLog.model';
import { revokeAllUserSessions } from '../services/session.service';
import { sendSuccess, sendNotFound, sendError } from '../utils/response';
import { UserRole } from '../types';

// ─── LIST USERS ───────────────────────────────────────────
export async function listUsers(
  request: FastifyRequest<{
    Querystring: { page?: string; limit?: string; role?: UserRole; search?: string };
  }>,
  reply: FastifyReply,
) {
  const page = parseInt(request.query.page || '1');
  const limit = Math.min(parseInt(request.query.limit || '20'), 100);
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (request.query.role) filter.role = request.query.role;
  if (request.query.search) {
    const re = new RegExp(request.query.search, 'i');
    filter.$or = [{ email: re }, { firstName: re }, { lastName: re }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return reply.code(200).send({
    success: true,
    message: 'Users fetched',
    data: { users },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}

// ─── GET USER BY ID ───────────────────────────────────────
export async function getUserById(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const user = await User.findById(request.params.id);
  if (!user) return sendNotFound(reply, 'User not found');
  return sendSuccess(reply, { user });
}

// ─── UPDATE USER ROLE ─────────────────────────────────────
export async function updateUserRole(
  request: FastifyRequest<{ Params: { id: string }; Body: { role: UserRole } }>,
  reply: FastifyReply,
) {
  const { role } = request.body;
  if (!Object.values(UserRole).includes(role)) {
    return sendError(reply, 'Invalid role', 400);
  }

  const user = await User.findByIdAndUpdate(
    request.params.id,
    { role },
    { new: true },
  );
  if (!user) return sendNotFound(reply, 'User not found');
  return sendSuccess(reply, { user }, 'Role updated');
}

// ─── FORCE LOGOUT USER ────────────────────────────────────
export async function forceLogoutUser(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
) {
  const user = await User.findById(request.params.id);
  if (!user) return sendNotFound(reply, 'User not found');
  await revokeAllUserSessions(request.params.id);
  return sendSuccess(reply, null, 'User sessions revoked');
}

// ─── GLOBAL AUDIT LOGS ────────────────────────────────────
export async function getAllAuditLogs(
  request: FastifyRequest<{
    Querystring: { page?: string; limit?: string; userId?: string; action?: string };
  }>,
  reply: FastifyReply,
) {
  const page = parseInt(request.query.page || '1');
  const limit = Math.min(parseInt(request.query.limit || '50'), 200);
  const skip = (page - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (request.query.userId) filter.userId = request.query.userId;
  if (request.query.action) filter.action = request.query.action;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).populate('userId', 'email firstName lastName').sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return reply.code(200).send({
    success: true,
    message: 'Audit logs fetched',
    data: { logs },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}
