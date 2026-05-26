export class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
  }
}

export class NotFoundError   extends AppError { constructor(m) { super(m, 404); } }
export class ValidationError extends AppError { constructor(m) { super(m, 422); } }
export class ForbiddenError  extends AppError { constructor(m) { super(m, 403); } }
export class ConflictError   extends AppError { constructor(m) { super(m, 409); } }
