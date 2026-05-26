export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = this.constructor.name;
    this.isAppError = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource, id) {
    super(`${resource} with id '${id}' not found`);
    this.statusCode = 404;
  }
}

export class ValidationError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

export class ConflictError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 409;
  }
}

// 401 — not authenticated (no token / bad token / expired token)
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message);
    this.statusCode = 401;
  }
}

// 403 — authenticated but not permitted for this action
export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message);
    this.statusCode = 403;
  }
}

// 429 — too many requests
export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests — slow down') {
    super(message);
    this.statusCode = 429;
  }
}
