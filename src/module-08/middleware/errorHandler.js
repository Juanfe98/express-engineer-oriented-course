import { AppError } from '../errors/AppError.js';

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // CORS errors from our corsOptions callback arrive as plain Errors
  if (err.message?.startsWith('CORS:')) {
    return res.status(403).json({
      error: { type: 'ForbiddenError', message: err.message, status: 403 },
    });
  }

  if (err instanceof AppError || err.isAppError) {
    return res.status(err.statusCode).json({
      error: { type: err.name, message: err.message, status: err.statusCode },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: { type: 'BadRequestError', message: 'Invalid JSON in request body', status: 400 },
    });
  }

  console.error('[UNHANDLED ERROR]', err);
  res.status(500).json({
    error: {
      type: 'InternalServerError',
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
      status: 500,
    },
  });
};

export default errorHandler;
