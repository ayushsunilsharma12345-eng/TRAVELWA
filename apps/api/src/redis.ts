import { EventEmitter } from 'node:events';
import Redis from 'ioredis';
import { config } from './config.ts';

class MemoryRedis {
  private kv = new Map<string, { value: string; expiresAt: number | null }>();
  private bus = new EventEmitter();

  async ping(): Promise<string> {
    return 'PONG';
  }

  async get(key: string): Promise<string | null> {
    const entry = this.kv.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
      this.kv.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, mode?: string, ttlSeconds?: number): Promise<'OK'> {
    const expiresAt = mode === 'EX' && ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.kv.set(key, { value, expiresAt });
    return 'OK';
  }

  async incr(key: string): Promise<number> {
    const cur = Number((await this.get(key)) ?? '0') + 1;
    await this.set(key, String(cur));
    return cur;
  }

  async decr(key: string): Promise<number> {
    const cur = Number((await this.get(key)) ?? '0') - 1;
    await this.set(key, String(cur));
    return cur;
  }

  async publish(channel: string, message: string): Promise<number> {
    queueMicrotask(() => this.bus.emit('message', channel, message));
    return 1;
  }

  subscribe(_channel: string): void {
    // all channels emitted on shared EventEmitter
  }

  on(event: 'message', listener: (channel: string, payload: string) => void): void {
    this.bus.on(event, listener);
  }

  keys(): string[] {
    const now = Date.now();
    const out: string[] = [];
    for (const [k, v] of this.kv.entries()) {
      if (v.expiresAt !== null && now > v.expiresAt) {
        this.kv.delete(k);
        continue;
      }
      out.push(k);
    }
    return out;
  }

  flushRoutes(): void {
    for (const k of this.kv.keys()) {
      if (k.startsWith('route:')) this.kv.delete(k);
    }
  }
}

const memRedis = new MemoryRedis();
const realRedis = config.redisUrl ? new Redis(config.redisUrl, { lazyConnect: true }) : null;

export const isDragonflyEnabled = () => Boolean(realRedis);

export const redis = {
  async ping() {
    if (realRedis) return realRedis.ping();
    return memRedis.ping();
  },
  async get(key: string) {
    if (realRedis) return realRedis.get(key);
    return memRedis.get(key);
  },
  async set(key: string, value: string, mode?: 'EX', ttlSeconds?: number) {
    if (realRedis) {
      return mode === 'EX' && ttlSeconds ? realRedis.set(key, value, 'EX', ttlSeconds) : realRedis.set(key, value);
    }
    return memRedis.set(key, value, mode, ttlSeconds);
  },
  async incr(key: string) {
    if (realRedis) return realRedis.incr(key);
    return memRedis.incr(key);
  },
  async decr(key: string) {
    if (realRedis) return realRedis.decr(key);
    return memRedis.decr(key);
  },
  async publish(channel: string, message: string) {
    if (realRedis) return realRedis.publish(channel, message);
    return memRedis.publish(channel, message);
  },
  listRouteKeys(): string[] {
    if (realRedis) return [];
    return memRedis.keys().filter((k) => k.startsWith('route:'));
  },
  async flushRoutes(): Promise<void> {
    if (realRedis) {
      const keys = await realRedis.keys('route:*');
      if (keys.length > 0) await realRedis.del(...keys);
      return;
    }
    memRedis.flushRoutes();
  },
};

export function newSubscriber() {
  if (realRedis) return new Redis(config.redisUrl);
  return memRedis;
}
