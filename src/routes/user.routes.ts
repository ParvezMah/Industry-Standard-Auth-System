import { FastifyInstance } from 'fastify';
import {
  getProfile,
  updateProfile,
  getSessions,
  revokeSessionById,
  getAuditLogs,
  setup2FA,
  verify2FA,
  disable2FA,
} from '../controllers/user.controller';
import { authenticate } from '../middlewares/authenticate';
import { validate } from '../middlewares/validate';
import { updateProfileSchema, totpVerifySchema, UpdateProfileInput } from '../validators/auth.validators';

export async function userRoutes(fastify: FastifyInstance) {
  // All user routes require authentication
  fastify.addHook('preHandler', authenticate);

  fastify.get('/profile', getProfile);
  fastify.patch<{ Body: UpdateProfileInput }>('/profile', { preHandler: [validate(updateProfileSchema)] }, updateProfile);

  fastify.get('/sessions', getSessions);
  fastify.delete('/sessions/:sessionId', revokeSessionById);

  fastify.get('/audit-logs', getAuditLogs);

  fastify.post('/2fa/setup', setup2FA);
  fastify.post<{ Body: { code: string } }>('/2fa/verify', { preHandler: [validate(totpVerifySchema)] }, verify2FA);
  fastify.post('/2fa/disable', disable2FA);
}
