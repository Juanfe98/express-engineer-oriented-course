// Centralized error handler — aware of AppError hierarchy.
//
// Flow: service throws NotFoundError → Express 5 catches it → this handler runs
//
// By checking instanceof AppError, we separate:
//   - Known domain errors (NotFoundError, ValidationError) → format cleanly
//   - Unknown errors (bugs, library errors) → log + return 500

import { AppError } from '../errors/AppError.js';

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Known domain error — use its status and message
  // Check both instanceof (most cases) and isAppError flag (guards against
  // module graph edge cases where instanceof can fail across import boundaries)
  if (err instanceof AppError || err.isAppError) {
    return res.status(err.statusCode).json({
      error: {
        type: err.name,        // 'NotFoundError', 'ValidationError', etc.
        message: err.message,
        status: err.statusCode,
      },
    });
  }

  // Unknown error — likely a bug. Log the full stack, return generic 500.
  // Don't expose internal error details to the client in production.
  console.error('[UNHANDLED ERROR]', err);

  res.status(500).json({
    error: {
      type: 'InternalServerError',
      message: process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
      status: 500,
    },
  });
};

export default errorHandler;
