import Fastify, { FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import { redisClient } from './config/redis';
import { registerRoutes } from './routes';
import { env } from './config/env';

export async function buildApp(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: env.NODE_ENV === 'development'
      ? { level: 'info', transport: { target: 'pino-pretty' } }
      : { level: 'warn' },
    trustProxy: true, // for correct IP behind proxies / Railway
  });

  // ─── Security headers ─────────────────────────────────
  await fastify.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  // ─── CORS ─────────────────────────────────────────────
  await fastify.register(fastifyCors, {
    origin: [env.FRONTEND_URL],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // ─── Cookies ─────────────────────────────────────────
  await fastify.register(fastifyCookie, {
    secret: env.ACCESS_TOKEN_SECRET, // cookie signing secret
    hook: 'onRequest',
    parseOptions: {},
  });

  // ─── Rate Limiting (global) ───────────────────────────
  await fastify.register(fastifyRateLimit, {
    global: true,
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW_MS,
    redis: redisClient,
    keyGenerator: (request) => request.ip,
    errorResponseBuilder: (_request, context) => ({
      success: false,
      message: `Rate limit exceeded. Try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
      statusCode: 429,
    }),
  });

  // ─── Routes ───────────────────────────────────────────
  await registerRoutes(fastify);

  // ─── Global error handler ─────────────────────────────
  fastify.setErrorHandler((error, _request, reply) => {
    fastify.log.error(error);
    const statusCode = error.statusCode || 500;
    reply.code(statusCode).send({
      success: false,
      message: env.NODE_ENV === 'production' && statusCode === 500
        ? 'Internal server error'
        : error.message,
    });
  });

  // ─── 404 handler ─────────────────────────────────────
  fastify.setNotFoundHandler((_request, reply) => {
    reply.code(404).send({ success: false, message: 'Route not found' });
  });

  return fastify;
}
