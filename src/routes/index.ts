import { FastifyInstance } from 'fastify';
import { authRoutes } from './auth.routes';
import { userRoutes } from './user.routes';
import { adminRoutes } from './admin.routes';

export async function registerRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/', async (_request, reply) => {
    return reply.type('text/plain').send(
      'Welcome to a Industry Standard Auth System\n' +
      '\n' +
      'Health   : http://localhost:5000/health\n' +
      'Register : http://localhost:5000/api/v1/auth/register\n' +
      'Login    : http://localhost:5000/api/v1/auth/login',
    );
  });

  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  }));

  await fastify.register(authRoutes, { prefix: '/api/v1/auth' });
  await fastify.register(userRoutes, { prefix: '/api/v1/user' });
  await fastify.register(adminRoutes, { prefix: '/api/v1/admin' });
}
