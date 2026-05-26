// Challenge 7: Cache-Aside with Stampede Protection
// Docs: docs/module-14-interview-challenges.md#challenge-7-cache-aside-with-stampede-protection
//
// Requires: ioredis running on localhost:6379

export class CacheAside {
  #redis;
  #ttlMs;
  #inFlight; // Map<string, Promise<any>> — stampede protection

  /**
   * @param {object} options
   * @param {import('ioredis').Redis} options.redis
   * @param {number} options.ttlMs
   */
  constructor({ redis, ttlMs = 60_000 }) {
    // TODO
    throw new Error('Not implemented');
  }

  /**
   * Cache-aside: check cache → miss → call fetchFn → cache → return.
   * Concurrent misses for the same key call fetchFn only once.
   *
   * @template T
   * @param {string} key
   * @param {() => Promise<T>} fetchFn
   * @returns {Promise<T>}
   */
  async get(key, fetchFn) {
    // TODO
    // 1. GET from Redis → hit: JSON.parse and return
    // 2. Check #inFlight Map → hit: return existing Promise (don't call fetchFn again)
    // 3. Miss both:
    //    a. Create promise: fetchFn() → SET in Redis (PX ttlMs) → return value
    //    b. On error: propagate, do NOT cache
    //    c. Always: delete from #inFlight in finally block
    //    d. Store promise in #inFlight
    //    e. Return promise
    throw new Error('Not implemented');
  }

  async invalidate(key) {
    // TODO
    throw new Error('Not implemented');
  }

  async invalidatePattern(pattern) {
    // TODO: use redis.keys(pattern) then del each
    // Note: redis.keys() is O(N) and blocks — acceptable for low-traffic admin use only
    throw new Error('Not implemented');
  }
}
