import { buildApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { redis } from './config/redis';
import { env } from './config/env';

async function start(): Promise<void> {
  const app = await buildApp();

  // Connect infrastructure
  await connectDatabase();
  await redis.connect();

  // Start server
const address = await app.listen({ port: env.PORT, host: '127.0.0.1' });
console.log(`🚀  Server running at ${address} [${env.NODE_ENV}]`);

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`\n🛑  Received ${signal}. Graceful shutdown...`);
    await app.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('❌  Failed to start server:', err);
  process.exit(1);
});
