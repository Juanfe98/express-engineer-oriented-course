// =============================================================================
// TOKENS REPOSITORY — Redis implementation
// =============================================================================
// WHY REDIS INSTEAD OF IN-MEMORY MAP?
//
//   In-memory Set (previous modules):
//     ✗ Lost on process restart — every restart logs everyone out
//     ✗ Not shared across cluster workers — token on Worker 1 invisible to Worker 2
//     ✗ No TTL — tokens accumulate forever (memory leak)
//
//   Redis:
//     ✓ Persists across restarts (if persistence enabled)
//     ✓ Shared across all cluster workers — single source of truth
//     ✓ Native TTL via SETEX — tokens expire automatically, no cron job needed
//     ✓ O(1) GET/SET/DEL — same performance at any scale
//
// KEY DESIGN:
//   refresh:{jti}        → userId string, expires at token expiry time
//   user:{userId}:jtis   → SET of active jtis for this user (enables revokeAll)
//
// INTERFACE (same shape as in-memory implementation — services don't change):
//   save(token)          → store refresh token with TTL
//   exists(token)        → check if token is still valid
//   revoke(token)        → invalidate one token (logout)
//   revokeAll(userId)    → invalidate all tokens for a user (logout all / reuse attack)
// =============================================================================

import jwt from 'jsonwebtoken';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Extract fields from a JWT without verifying the signature.
// The repository doesn't own JWT verification — that's authenticate.js.
// It only needs the unique identifier to use as a Redis key.
const decodeToken = (token) => jwt.decode(token) ?? {};

export const makeRedisTokensRepository = (redis) => {
  const tokenKey   = (jti)    => `refresh:${jti}`;
  const userJtiKey = (userId) => `user:${userId}:jtis`;

  return {
    // Store the refresh token with its remaining TTL.
    // Also track the jti in a per-user SET (needed for revokeAll).
    save: async (token) => {
      const { jti, userId, exp } = decodeToken(token);
      if (!jti) return;

      const ttl = exp
        ? Math.max(1, exp - Math.floor(Date.now() / 1000))
        : REFRESH_TTL_SECONDS;

      await redis.setex(tokenKey(jti), ttl, userId ?? 'unknown');

      if (userId) {
        await redis.sadd(userJtiKey(userId), jti);
        await redis.expire(userJtiKey(userId), REFRESH_TTL_SECONDS);
      }
    },

    // Check if the token still exists in Redis (not revoked, not expired).
    exists: async (token) => {
      const { jti } = decodeToken(token);
      if (!jti) return false;
      return (await redis.exists(tokenKey(jti))) === 1;
    },

    // Revoke a single token (logout current session).
    revoke: async (token) => {
      const { jti, userId } = decodeToken(token);
      if (!jti) return;

      await redis.del(tokenKey(jti));
      if (userId) await redis.srem(userJtiKey(userId), jti);
    },

    // Revoke ALL refresh tokens for a user.
    // Called on: reuse attack detection, admin force-logout, password change.
    // Accepts userId directly — the caller knows which user to target.
    revokeAll: async (userId) => {
      if (!userId) return;
      const jtis = await redis.smembers(userJtiKey(userId));

      if (jtis.length > 0) {
        // Batch delete in a single pipeline — avoids N round-trips to Redis
        const pipeline = redis.pipeline();
        jtis.forEach((jti) => pipeline.del(tokenKey(jti)));
        pipeline.del(userJtiKey(userId));
        await pipeline.exec();
      }
    },
  };
};

// =============================================================================
// IN-MEMORY FALLBACK (for local dev without Redis)
// =============================================================================
export const makeInMemoryTokensRepository = () => {
  const tokens = new Set();

  return {
    save:      async (token) => tokens.add(token),
    exists:    async (token) => tokens.has(token),
    revoke:    async (token) => tokens.delete(token),
    revokeAll: async ()      => tokens.clear(),
  };
};
