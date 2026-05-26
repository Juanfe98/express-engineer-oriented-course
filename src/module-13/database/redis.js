// =============================================================================
// REDIS CONNECTION — ioredis
// =============================================================================
// ioredis is the standard production Redis client for Node.js.
// It supports: Cluster, Sentinel, Pub/Sub, pipelining, Lua scripts.
//
// WHY ioredis OVER THE OFFICIAL 'redis' PACKAGE?
//   Both are solid. ioredis has better cluster/sentinel support and
//   a slightly more familiar API. The official 'redis' v4 is also production-ready.
//   This course uses ioredis as it's more commonly seen in existing codebases.
//
// START REDIS LOCALLY:
//   docker run -d -p 6379:6379 --name redis redis:7-alpine
//   # or: brew install redis && brew services start redis
//
// REDIS_URL format:
//   redis://[:password@]host[:port][/db-number]
//   redis://localhost:6379          ← default, no auth
//   redis://:mysecret@redis:6379    ← with password
//   redis://redis.internal:6379/1  ← database 1
//
// KEY NAMESPACING CONVENTION (used in this module):
//   refresh:{jti}           → refresh token store (TTL = token expiry)
//   tasks:list:{filterHash} → cached task lists (TTL = 60s)
//   tasks:list:keys         → SET tracking active list cache keys
//   tasks:one:{id}          → cached single task (TTL = 60s)
// =============================================================================

import Redis from 'ioredis';
import { logger } from '../logger/index.js';
import { env } from '../config/env.js';

// =============================================================================
// AVAILABILITY CHECK
// =============================================================================
// checkRedisAvailability() is called at startup before creating the main client.
// Creates a one-shot connection (no retries), resolves true/false.
// The main `redis` client is then only created if Redis is reachable.
//
// WHY NOT lazyConnect on the main client?
//   lazyConnect + explicit .connect() sounds clean, but ioredis retryStrategy
//   makes the connect() promise hard to reason about — it may reject before all
//   retries are done, or after, depending on version. A separate probe client
//   with retryStrategy: () => null gives a clear one-shot result.
// =============================================================================

export const checkRedisAvailability = () =>
  new Promise((resolve) => {
    const probe = new Redis(env.redisUrl, {
      lazyConnect:          true,
      maxRetriesPerRequest: 1,
      enableReadyCheck:     true,
      retryStrategy:        () => null, // never retry — one shot
      connectTimeout:       2000,
    });

    probe.once('ready', () => { probe.disconnect(); resolve(true); });
    probe.once('error', () => { probe.disconnect(); resolve(false); });

    probe.connect().catch(() => {}); // start connection, result via events
  });

// Main Redis client — created by index.js only when checkRedisAvailability() returns true.
// Exported as a factory so we don't create a client on module import (which would
// attempt to connect immediately in environments where Redis isn't available).
export const createRedisClient = () => {
  const client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck:     true,
    retryStrategy: (times) => {
      // In production: keep retrying (external Redis may have a blip).
      // Exponential backoff, max 10s between attempts.
      return Math.min(times * 500, 10_000);
    },
  });

  client.on('connect',      ()    => logger.debug('Redis TCP connection established'));
  client.on('ready',        ()    => logger.info('Redis ready'));
  client.on('error',        (err) => logger.warn({ err: err.message }, 'Redis error'));
  client.on('reconnecting', (ms)  => logger.debug({ ms }, 'Redis reconnecting'));
  client.on('close',        ()    => logger.debug('Redis connection closed'));

  return client;
};

// =============================================================================
// HEALTH CHECK — used in readiness probe
// =============================================================================
export const makeRedisHealthCheck = (client) => async () => {
  const pong = await client.ping();
  if (pong !== 'PONG') throw new Error(`Redis PING returned unexpected: ${pong}`);
};

// =============================================================================
// GRACEFUL SHUTDOWN
// =============================================================================
export const makeCloseRedis = (client) => async () => {
  if (client.status === 'ready' || client.status === 'connect') {
    await client.quit();
    logger.info('Redis connection closed');
  }
};
