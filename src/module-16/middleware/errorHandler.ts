// =============================================================================
// MODULE 16: Error handler (terminal middleware)
// =============================================================================
// SYSTEM DESIGN NOTE — failure shape contract:
// One process-wide error shape: `{ error: { type, message, status } }`.
// Clients can rely on it, our API gateway can rate-limit on it, alerts
// can pattern-match on it. Random error JSON across services is the
// single biggest cause of brittle client code in microservice estates.
//
// SOLID NOTE — Open/Closed via class hierarchy:
// Adding a new error category (say, `RateLimitError`) means: create a
// subclass of AppError, throw it from your service, done. This handler
// is not edited because `err instanceof AppError` already covers any
// subclass — that's Liskov substitution doing real work.
// =============================================================================

import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Error && err.message?.startsWith('CORS:')) {
    res.status(403).json({ error: { type: 'ForbiddenError', message: err.message, status: 403 } });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { type: err.name, message: err.message, status: err.statusCode },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
    res.status(400).json({
      error: { type: 'BadRequestError', message: 'Invalid JSON in request body', status: 400 },
    });
    return;
  }

  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : String(err);

  res.status(500).json({ error: { type: 'InternalServerError', message, status: 500 } });
};

export default errorHandler;
