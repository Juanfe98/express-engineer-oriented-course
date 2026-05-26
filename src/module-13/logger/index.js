// =============================================================================
// PINO LOGGER — Structured Logging
// =============================================================================
// WHY PINO OVER console.log?
//
//   console.log("user logged in", userId)
//   → "user logged in 42"   ← unstructured string, unsearchable
//
//   logger.info({ userId }, 'user logged in')
//   → {"level":30,"time":1716652800000,"userId":42,"msg":"user logged in"}
//   ← structured JSON — every field is queryable in Datadog, CloudWatch, Grafana
//
// WHY PINO OVER WINSTON?
//   Pino is ~5x faster than Winston. It does async I/O and delegates formatting
//   to a worker thread (transport). Winston formats synchronously in the hot path.
//   At high request volume, Winston becomes a bottleneck. Pino doesn't.
//
// LOG LEVELS (numeric — lower = more verbose):
//   trace  10  fine-grained debugging (loop iterations, DB query params)
//   debug  20  coarse debugging (function entry/exit, branch taken)
//   info   30  normal operations (request received, user logged in)
//   warn   40  unexpected but recoverable (deprecated API used, retry attempted)
//   error  50  operation failed, needs attention (DB error, external API down)
//   fatal  60  system cannot continue — crash imminent
//
// RULE: Only info and above reach production logs.
//       debug/trace are too noisy and expose internals.
// =============================================================================

import pino from 'pino';

const isDev = process.env.NODE_ENV !== 'production';

export const logger = pino({
  // Minimum level to log. In production: 'info'. In dev: 'debug' to see more.
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),

  // pino-pretty transport for dev — pretty-prints JSON to human-readable format.
  // NEVER use pino-pretty in production:
  //   1. It's slow — formatting is synchronous
  //   2. Log aggregators (Datadog, CloudWatch) expect raw JSON, not colored text
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'HH:MM:ss',
          ignore: 'pid,hostname',  // hide noise in dev
        },
      }
    : undefined, // production: raw JSON to stdout → log aggregator

  // Redact sensitive fields — pino replaces them with '[Redacted]' before serializing.
  // This is the safest approach: you never have to trust every callsite to omit them.
  // Add any field that could appear in req/res objects.
  redact: {
    paths: [
      'req.headers.authorization',  // Bearer token
      'body.password',              // login/register body
      'body.currentPassword',
      'body.newPassword',
      '*.password',                 // any nested password field
      '*.token',                    // any nested token field
      '*.refreshToken',
      '*.accessToken',
    ],
    censor: '[Redacted]',
  },

  // Base fields added to every log line automatically
  base: {
    env: process.env.NODE_ENV ?? 'development',
    // pid and hostname are added by pino by default — useful in production
    // to know which instance logged the error
  },
});
