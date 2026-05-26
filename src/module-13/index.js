// =============================================================================
// MODULE 13: Redis Caching — Entry Point / Composition Root
// =============================================================================
// Run: npm run m13
//
// Prerequisites:
//   docker run -d -p 6379:6379 --name redis redis:7-alpine
//   # or: brew install redis && brew services start redis
//
// What this adds vs Module 11:
//   1. checkRedisAvailability()             — probe Redis before committing to it
//   2. makeRedisCachedTasksRepository()     — cache-aside wrapping in-memory repo
//   3. makeRedisTokensRepository(redis)     — token store in Redis (TTL, cluster-safe)
//   4. redisHealthCheck in readinessChecks  — /health/ready checks Redis
//   5. closeRedis() in shutdown cleanup     — graceful Redis disconnect
// =============================================================================

import { validateEnv, env } from './config/env.js';
import { logger } from './logger/index.js';
import { checkRedisAvailability, createRedisClient, makeRedisHealthCheck, makeCloseRedis } from './database/redis.js';
import { createApp } from './app.js';
import { registerShutdownHandlers } from './shutdown/graceful.js';

import { makeInMemoryTasksRepository, makeRedisCachedTasksRepository } from './repositories/tasks.repository.js';
import { makeRedisTokensRepository } from './repositories/tokens.repository.js';

validateEnv();

// ─── Probe Redis availability (one-shot, 2s timeout) ─────────────────────────
const redisAvailable = await checkRedisAvailability();

let redis       = null;
let tasksRepo   = makeInMemoryTasksRepository();
let tokensRepo  = null; // null → createApp() uses makeInMemoryTokensRepository()
let readinessChecks = [];
let shutdownFns = [];

if (redisAvailable) {
  redis = createRedisClient(); // auto-connects immediately
  tasksRepo   = makeRedisCachedTasksRepository(makeInMemoryTasksRepository(), redis);
  tokensRepo  = makeRedisTokensRepository(redis);
  readinessChecks = [{ name: 'redis', fn: makeRedisHealthCheck(redis) }];
  shutdownFns     = [makeCloseRedis(redis)];
  logger.info('Redis available — caching and Redis token store enabled');
} else {
  logger.warn('Redis unavailable — running with in-memory store (no caching)');
}

const app = createApp({ tasksRepo, tokensRepo, readinessChecks, redis });

const server = app.listen(env.port, () => {
  logger.info(
    { port: env.port, env: env.nodeEnv, pid: process.pid, redis: redisAvailable },
    'Module 13 — Redis Caching started'
  );
  logger.info('Health:  http://localhost:' + env.port + '/health/live');
  logger.info('Health:  http://localhost:' + env.port + '/health/ready');
  logger.info('Tasks:   http://localhost:' + env.port + '/api/v1/tasks');
  logger.info('Seeded:  alice@example.com/admin1234 (admin), bob@example.com/member1234 (member)');
  if (redisAvailable) {
    logger.info('Cache:   GET /api/v1/tasks → Redis after first request (TTL 30s)');
    logger.info('Tokens:  refresh tokens stored in Redis with 7d TTL');
  }

  if (process.send) process.send('ready');
});

registerShutdownHandlers(server, shutdownFns);
