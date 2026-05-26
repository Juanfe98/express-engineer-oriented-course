// Custom error hierarchy for the application.
//
// Why: raw Error objects don't carry HTTP status codes. Attaching status
// via Object.assign(new Error(), { status: 404 }) works but loses type info —
// you can't do `instanceof NotFoundError` in tests or the error handler.
//
// Pattern: one base class (AppError) + specific subclasses for each error type.
// Services THROW these. The error handler CATCHES them and formats the response.

export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = this.constructor.name;
    this.isAppError = true; // discriminant flag — reliable even across module re-imports
    Error.captureStackTrace(this, this.constructor);
  }
}

// 404 — a resource was looked up and didn't exist
export class NotFoundError extends AppError {
  constructor(resource, id) {
    super(`${resource} with id '${id}' not found`);
    this.statusCode = 404;
  }
}

// 400 — client sent semantically invalid data (after format is valid)
export class ValidationError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

// 409 — operation conflicts with current state (duplicate email, etc.)
export class ConflictError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 409;
  }
}

// 403 — authenticated but not authorized for this action
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message);
    this.statusCode = 403;
  }
}

// 401 — not authenticated
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message);
    this.statusCode = 401;
  }
}
