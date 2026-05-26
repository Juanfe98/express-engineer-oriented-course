// =============================================================================
// RATE LIMITING — Redis-backed store (Module 13)
// =============================================================================
// WHY REDIS STORE?
//   In-memory store (previous modules) tracks counts per-process.
//   With N cluster workers: each worker has its own counter.
//   A client can make 100 × N requests before any single worker fires.
//
//   Redis store: all workers share a single counter per IP.
//   The limit fires correctly regardless of which worker handles the request.
//
// WHY A FACTORY FUNCTION (not module-level limiters)?
//   rate-limit-redis calls store.init() when rateLimit() is constructed.
//   init() calls sendCommand() which triggers an ioredis connection attempt.
//   If we create limiters at module-eval time (before redis.connect()), ioredis
//   starts connecting immediately, and our explicit redis.connect() call fails
//   with "already connecting/connected".
//
//   Solution: createRateLimiters(redis) is called AFTER we know Redis status.
//   Passing redis=null creates in-memory limiters (for test/no-Redis scenarios).
//
// ATOMIC INCR — why it matters in cluster mode:
//   Two workers handling requests for the same IP both call INCR.
//   Redis executes INCR atomically — always count+2, never count+1 twice.
//   In-memory: two workers read count=99, both see 99 < 100, both allow → actual = 101.
// =============================================================================

import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';

const isTest = process.env.NODE_ENV === 'test';

export const createRateLimiters = (redis = null) => {
  // Only create Redis store when Redis is available AND not in test
  const makeStore = () =>
    redis && !isTest
      ? new RedisStore({ sendCommand: (...args) => redis.call(...args) })
      : undefined; // undefined → express-rate-limit uses in-memory store

  const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: makeStore(),
    skip: (req) => req.path.startsWith('/health') || isTest,
    message: {
      error: { type: 'TooManyRequestsError', message: 'Too many requests — try again in a minute', status: 429 },
    },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: makeStore(),
    skip: () => isTest,
    message: {
      error: { type: 'TooManyRequestsError', message: 'Too many login attempts — try again in 15 minutes', status: 429 },
    },
  });

  const writeLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: makeStore(),
    skip: () => isTest,
    message: {
      error: { type: 'TooManyRequestsError', message: 'Too many write requests — slow down', status: 429 },
    },
  });

  return { globalLimiter, authLimiter, writeLimiter };
};
