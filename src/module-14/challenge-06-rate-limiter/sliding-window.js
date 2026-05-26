// Challenge 6: Sliding Window Rate Limiter
// Docs: docs/module-14-interview-challenges.md#challenge-6-sliding-window-rate-limiter
//
// Requires: ioredis running on localhost:6379
// Run tests: npx vitest run src/module-14/challenge-06-rate-limiter/sliding-window.test.js

import { randomUUID } from 'node:crypto';

/**
 * @typedef {object} RateLimitResult
 * @property {boolean} allowed
 * @property {number}  remaining
 * @property {number}  resetAfter  - ms until oldest request exits window (0 when allowed with slots)
 * @property {number}  limit
 */

export class SlidingWindowRateLimiter {
  #redis;
  #windowMs;
  #maxRequests;

  /**
   * @param {object} options
   * @param {import('ioredis').Redis} options.redis
   * @param {number} options.windowMs
   * @param {number} options.maxRequests
   */
  constructor({ redis, windowMs, maxRequests }) {
    // TODO: store config
    throw new Error('Not implemented');
  }

  /**
   * @param {string} key  - e.g. IP address or user ID
   * @returns {Promise<RateLimitResult>}
   */
  async isAllowed(key) {
    // TODO: implement using a Lua script for atomicity
    // Redis key: `ratelimit:${key}`
    // Algorithm:
    //   1. ZREMRANGEBYSCORE — remove entries older than (now - windowMs)
    //   2. ZCARD — count remaining entries
    //   3. If count < maxRequests: ZADD now + uuid, EXPIRE, return allowed
    //   4. Else: ZRANGE 0 0 WITHSCORES to get oldest entry, compute resetAfter
    throw new Error('Not implemented');
  }
}

// Lua script skeleton — fill in the logic
export const LUA_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max = tonumber(ARGV[3])
local uid = ARGV[4]

-- TODO: implement atomic sliding window logic
-- Return: { allowed(0/1), remaining, resetAfter }
return {0, 0, 0}
`;
