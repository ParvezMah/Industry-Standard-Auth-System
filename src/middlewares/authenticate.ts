import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken } from '../utils/jwt';
import { redis } from '../config/redis';
import { sendUnauthorized } from '../utils/response';
import { UserRole } from '../types';

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      userId: string;
      email: string;
      role: UserRole;
      sessionId: string;
      jti: string;
    };
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  try {
    const authHeader = request.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : (request.cookies?.accessToken ?? null);

    if (!token) {
      return sendUnauthorized(reply, 'No access token provided');
    }

    const payload = verifyAccessToken(token);

    // Check blacklist
    const isBlacklisted = await redis.isTokenBlacklisted(payload.jti);
    if (isBlacklisted) {
      return sendUnauthorized(reply, 'Token has been revoked');
    }

    request.user = payload;
  } catch (err) {
    return sendUnauthorized(reply, 'Invalid or expired access token');
  }
}

// ─── Role guard factory ───────────────────────────────────
export function requireRole(...roles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return sendUnauthorized(reply, 'Not authenticated');
    }
    if (!roles.includes(request.user.role)) {
      return reply.code(403).send({
        success: false,
        message: `Access denied. Required role: ${roles.join(' or ')}`,
      });
    }
  };
}

export const requireAdmin = requireRole(UserRole.ADMIN);
export const requireModerator = requireRole(UserRole.ADMIN, UserRole.MODERATOR);
