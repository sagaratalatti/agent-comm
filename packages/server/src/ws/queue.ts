import { Redis } from 'ioredis';
import { env } from '../config/env.js';

const redis = new Redis(env.redisUrl);

const MAX_QUEUE_DEPTH = 1000;
const QUEUE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export async function enqueue(fingerprint: string, message: string): Promise<void> {
  const key = `msgq:${fingerprint}`;
  const score = Date.now();

  await redis.zadd(key, score, message);
  await redis.expire(key, QUEUE_TTL_SECONDS);

  // Trim to max depth
  const count = await redis.zcard(key);
  if (count > MAX_QUEUE_DEPTH) {
    await redis.zremrangebyrank(key, 0, count - MAX_QUEUE_DEPTH - 1);
  }
}

export async function drain(fingerprint: string): Promise<string[]> {
  const key = `msgq:${fingerprint}`;
  const messages = await redis.zrangebyscore(key, '-inf', '+inf');
  if (messages.length > 0) {
    await redis.del(key);
  }
  return messages;
}

export async function removeMessage(fingerprint: string, message: string): Promise<void> {
  await redis.zrem(`msgq:${fingerprint}`, message);
}

export async function getQueueDepth(fingerprint: string): Promise<number> {
  return redis.zcard(`msgq:${fingerprint}`);
}

export async function pruneExpired(): Promise<number> {
  // Redis handles TTL via expire, but we also clean items older than 7 days
  const cutoff = Date.now() - QUEUE_TTL_SECONDS * 1000;
  let pruned = 0;

  // Use SCAN instead of KEYS to avoid blocking Redis
  const stream = redis.scanStream({ match: 'msgq:*', count: 100 });

  for await (const keys of stream) {
    for (const key of keys as string[]) {
      const removed = await redis.zremrangebyscore(key, '-inf', cutoff);
      pruned += removed;
    }
  }

  return pruned;
}

export { redis };
