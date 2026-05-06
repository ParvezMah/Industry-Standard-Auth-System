import Redis from 'ioredis';
import { env } from './env';

class RedisClient {
  private client: Redis;
  private static instance: RedisClient;

  private constructor() {
    this.client = new Redis(
      `redis://${env.REDIS_HOST}:${env.REDIS_PORT}`,
      {
        password: env.REDIS_PASSWORD,
        username: env.REDIS_USERNAME,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
      }
    );

    this.client.on('connect', () => console.log('✅  Redis connected'));
    this.client.on('error', (err) => console.error('❌  Redis error:', err));
  }

  static getInstance(): RedisClient {
    if (!RedisClient.instance) {
      RedisClient.instance = new RedisClient();
    }
    return RedisClient.instance;
  }

  getClient(): Redis {
    return this.client;
  }

  async connect(): Promise<void> {
    await this.client.connect();
  }

  // ─── Token Blacklist ──────────────────────────────────
  async blacklistToken(jti: string, ttlSeconds: number): Promise<void> {
    await this.client.setex(`blacklist:${jti}`, ttlSeconds, '1');
  }

  async isTokenBlacklisted(jti: string): Promise<boolean> {
    const result = await this.client.get(`blacklist:${jti}`);
    return result === '1';
  }

  // ─── Rate Limiting helpers ────────────────────────────
  async incrementLoginAttempts(key: string, ttlSeconds: number): Promise<number> {
    const attempts = await this.client.incr(key);
    if (attempts === 1) await this.client.expire(key, ttlSeconds);
    return attempts;
  }

  async getLoginAttempts(key: string): Promise<number> {
    const val = await this.client.get(key);
    return val ? parseInt(val) : 0;
  }

  async clearLoginAttempts(key: string): Promise<void> {
    await this.client.del(key);
  }

  // ─── Generic cache ────────────────────────────────────
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.setex(key, ttlSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  async delPattern(pattern: string): Promise<void> {
    const keys = await this.client.keys(pattern);
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }
}

export const redis = RedisClient.getInstance();
export const redisClient = redis.getClient();
