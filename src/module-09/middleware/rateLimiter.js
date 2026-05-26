// =============================================================================
// RATE LIMITING — express-rate-limit
// =============================================================================
// WHY:
//   - Prevents brute-force attacks (login endpoint)
//   - Prevents DoS from a single client hammering your API
//   - Reduces cost on expensive endpoints (AI calls, DB writes)
//   - Required for PCI-DSS, SOC2, and most compliance frameworks
//
// HOW IT WORKS:
//   - Tracks requests per IP (or per user — see "key generators" below)
//   - After windowMs expires, the counter resets
//   - On limit breach: returns 429 Too Many Requests
//
// IN PRODUCTION — use a store backed by Redis, not in-memory.
//   import RedisStore from 'rate-limit-redis';
//   store: new RedisStore({ sendCommand: (...args) => redisClient.sendCommand(args) })
//
//   Why Redis? In-memory store doesn't work across multiple server instances.
//   Pod 1 tracks 99 requests, Pod 2 gets hit 100 times — no limit ever fires.
// =============================================================================

import { rateLimit } from 'express-rate-limit';

// ─── Global limiter — applied to all routes ───────────────────────────────────
// 100 requests per minute per IP — generous but prevents runaway clients
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute window
  limit: 100,           // max 100 requests per window per IP
  standardHeaders: 'draft-7', // send RateLimit headers (RFC 6585 / draft-7)
  legacyHeaders: false,       // disable X-RateLimit-* headers (older format)

  // Custom message — matches our AppError shape so clients handle it consistently
  message: {
    error: {
      type: 'TooManyRequestsError',
      message: 'Too many requests — try again in a minute',
      status: 429,
    },
  },

  // Skip rate limiting for health checks — infra probes should never be blocked
  skip: (req) => req.path === '/health',
});

// ─── Auth limiter — strict, applied only to login/register ───────────────────
// 10 attempts per 15 minutes per IP — brute-force protection
// An attacker can only try 10 passwords per 15 minutes per IP.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minute window
  limit: 10,                   // max 10 attempts per window per IP
  standardHeaders: 'draft-7',
  legacyHeaders: false,

  message: {
    error: {
      type: 'TooManyRequestsError',
      message: 'Too many login attempts — try again in 15 minutes',
      status: 429,
    },
  },
});

// ─── Write limiter — moderate, applied to state-changing endpoints ────────────
// 30 writes per minute per IP — prevents bulk data poisoning
export const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,

  message: {
    error: {
      type: 'TooManyRequestsError',
      message: 'Too many write requests — slow down',
      status: 429,
    },
  },
});

// =============================================================================
// KEY GENERATORS — who counts as "one client"?
// =============================================================================
// Default: req.ip  (IPv4/IPv6 of the request)
//
// After auth, you can rate-limit per user instead of per IP:
//   keyGenerator: (req) => req.user?.userId ?? req.ip
//
// This prevents a single user from switching IPs to bypass limits.
// Example: apply a per-user limiter to expensive POST routes.
//
// export const perUserWriteLimiter = rateLimit({
//   windowMs: 60 * 1000,
//   limit: 20,
//   keyGenerator: (req) => req.user?.userId ?? req.ip,
//   ...
// });
// =============================================================================
