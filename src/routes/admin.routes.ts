import { FastifyInstance } from 'fastify';
import {
  listUsers,
  getUserById,
  updateUserRole,
  forceLogoutUser,
  getAllAuditLogs,
} from '../controllers/admin.controller';
import { authenticate, requireAdmin } from '../middlewares/authenticate';

export async function adminRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', authenticate);
  fastify.addHook('preHandler', requireAdmin);

  fastify.get('/users', listUsers);
  fastify.get('/users/:id', getUserById);
  fastify.patch('/users/:id/role', updateUserRole);
  fastify.post('/users/:id/force-logout', forceLogoutUser);
  fastify.get('/audit-logs', getAllAuditLogs);
}
