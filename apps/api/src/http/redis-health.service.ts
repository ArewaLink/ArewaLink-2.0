import Redis from 'ioredis';

export type RedisHealth = { status: 'connected' | 'disconnected'; error?: string };

export class RedisHealthService {
  private readonly client: Redis;

  constructor() {
    this.client = new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
      username: process.env.REDIS_USERNAME || undefined,
      password: process.env.REDIS_PASSWORD || undefined,
      db: Number(process.env.REDIS_DB || 0),
      tls: process.env.REDIS_TLS === 'true' ? {} : undefined,
      lazyConnect: true,
      connectTimeout: 1000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
  }

  async check(): Promise<RedisHealth> {
    try {
      if (this.client.status === 'wait') await this.client.connect();
      const response = await this.client.ping();
      if (response !== 'PONG') return { status: 'disconnected', error: `Unexpected Redis response: ${response}` };
      return { status: 'connected' };
    } catch (error) {
      return { status: 'disconnected', error: error instanceof Error ? error.message : String(error) };
    }
  }

  async close(): Promise<void> {
    if (this.client.status !== 'end') await this.client.quit().catch(() => this.client.disconnect());
  }
}
