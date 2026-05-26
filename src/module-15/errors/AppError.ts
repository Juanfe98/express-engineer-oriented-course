// =============================================================================
// MODULE 15: Typed AppError Hierarchy
// =============================================================================
// TS PATTERN: Class hierarchy with typed constructors.
//
// TypeScript adds two things over the JS version:
//   1. `statusCode` is typed as `number` — no accidental string assignment
//   2. `instanceof` narrowing works in catch blocks and error handlers:
//        if (err instanceof AppError) { err.statusCode; }  // ✓ typed
//        if (err instanceof NotFoundError) { ... }         // ✓ narrowed further
//
// WHY NOT a discriminated union?
//   Discriminated unions (type AppError = NotFoundError | ValidationError | ...)
//   require exhaustive switch statements and don't extend naturally. Class
//   hierarchy fits better here: `instanceof` is the natural narrowing tool,
//   and subclasses don't need the switch.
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

// 401 — not authenticated (no token / bad token / expired)
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

// 403 — authenticated but not permitted for this action
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests — slow down') {
    super(message, 429);
  }
}
