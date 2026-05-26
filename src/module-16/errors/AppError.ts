// =============================================================================
// MODULE 16: Typed AppError hierarchy
// =============================================================================
// SYSTEM DESIGN NOTE — separate "expected" errors from "unexpected" ones:
// Operational errors (a missing user, a duplicated email) are part of the
// domain — they have status codes and meaningful messages. Programmer
// errors (bug, exhausted memory, third-party crash) are not. By making
// `AppError` a distinct base class, the error handler can give one
// response shape to operational errors and a sanitised generic response
// (no stack traces leaked) to everything else.
//
// SOLID NOTE — Liskov + Open/Closed:
//   • LSP: every subclass IS-A AppError; the handler can treat all
//     subclasses uniformly via `instanceof AppError`.
//   • OCP: new error categories are added by subclassing — never by
//     editing the base class or the handler's `if-else` ladder.
//
// Domain errors live OUTSIDE the DI graph: they are plain classes thrown
// by services and caught by middleware. There is no benefit to making
// errors injectable.
// =============================================================================

export class AppError extends Error {
  readonly statusCode: number;
  readonly isAppError = true as const;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} with id '${id}' not found`, 404);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403);
  }
}
