// =============================================================================
// MODULE 15: Error Handler Middleware
// =============================================================================
// TS PATTERN: `unknown` in catch blocks — the most important TypeScript change
// from JavaScript.
//
// In JavaScript: catch (err) — err is `any`, you can access .message freely.
// In TypeScript with strict: catch (err) — err is `unknown`, you MUST narrow
// before accessing any property.
//
// `unknown` is correct: anything can be thrown (strings, numbers, objects, errors).
// Accessing err.message without narrowing would be a runtime crash.
//
// Pattern used here:
//   if (err instanceof AppError) { ... }  // narrows to AppError — .statusCode is available
//   err instanceof Error ? err.message : String(err)  // handles non-Error throws
//
// WHY NOT `any`?
//   `any` opts out of type checking entirely. With `any` you could write
//   `err.fooBar` and TypeScript stays silent. A real application should never
//   use `any` in catch blocks.
//
// ErrorRequestHandler TYPE:
//   The 4-parameter signature is required for Express to recognize this as
//   an error handler. TypeScript enforces this via `ErrorRequestHandler`.
//   Writing it wrong (wrong param count or types) would cause a type error.
// =============================================================================

import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';

// TS PATTERN: `ErrorRequestHandler` = (err: unknown, req, res, next) => void
// Express 5 uses `unknown` for err. Express 4 @types used `any` — this is the correction.
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // CORS errors set a custom message prefix
  if (err instanceof Error && err.message?.startsWith('CORS:')) {
    res.status(403).json({ error: { type: 'ForbiddenError', message: err.message, status: 403 } });
    return;
  }

  // Operational errors — thrown intentionally by services/middleware
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: { type: err.name, message: err.message, status: err.statusCode },
    });
    return;
  }

  // Malformed JSON body — Express sets status 400 and body in SyntaxError
  if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
    res.status(400).json({
      error: { type: 'BadRequestError', message: 'Invalid JSON in request body', status: 400 },
    });
    return;
  }

  // Truly unexpected error — log details in dev, hide in production
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : String(err);     // handles non-Error throws: throw 'oops', throw 42

  res.status(500).json({ error: { type: 'InternalServerError', message, status: 500 } });
};

export default errorHandler;
