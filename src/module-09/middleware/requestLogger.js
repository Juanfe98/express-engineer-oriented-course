// =============================================================================
// REQUEST LOGGER MIDDLEWARE
// =============================================================================
// Replaces morgan. Produces structured logs with:
//   - req.id (from Module 08's requestId middleware)
//   - method, url, statusCode, duration
//   - req.user.userId if authenticated
//
// WHY REPLACE MORGAN?
//   morgan.dev → "GET /api/v1/tasks 200 12ms"  ← string, unsearchable
//   This logger → {"requestId":"...","method":"GET","url":"/api/v1/tasks",
//                   "statusCode":200,"duration":12,"userId":1}
//   Every field is queryable. Filter all 500s in the last hour. Find slowest routes.
//
// CHILD LOGGER PATTERN:
//   logger.child({ requestId, userId }) creates a new logger instance
//   that automatically includes those fields on every log call within that scope.
//   req.log.info('task created') — the requestId appears automatically.
//   No need to pass requestId manually to every log call in every function.
// =============================================================================

import { logger } from '../logger/index.js';
import { randomUUID } from 'crypto';

export const requestLogger = (req, res, next) => {
  const requestId = req.headers['x-request-id'] ?? randomUUID();
  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startTime = Date.now();

  // Child logger: every req.log.* call automatically includes requestId + userId
  // This is the key pattern — bind context once, use everywhere downstream
  req.log = logger.child({
    requestId,
    userId: req.user?.userId, // undefined until authenticate() runs
  });

  req.log.debug({ method: req.method, url: req.url }, 'request received');

  // Log on response finish — res.on('finish') fires after headers are sent
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const level = res.statusCode >= 500 ? 'error'
                : res.statusCode >= 400 ? 'warn'
                : 'info';

    req.log[level]({
      method: req.method,
      url: req.url,
      statusCode: res.statusCode,
      duration,
    }, 'request completed');
  });

  next();
};
