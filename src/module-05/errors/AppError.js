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

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message);
    this.statusCode = 403;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message);
    this.statusCode = 401;
  }
}
