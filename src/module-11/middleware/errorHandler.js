import { AppError } from '../errors/AppError.js';
import { logger } from '../logger/index.js';

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Use req.log (child with requestId) if available, else root logger
  const log = req.log ?? logger;

  if (err.message?.startsWith('CORS:')) {
    log.warn({ err: err.message }, 'CORS rejection');
    return res.status(403).json({
      error: { type: 'ForbiddenError', message: err.message, status: 403 },
    });
  }

  if (err instanceof AppError || err.isAppError) {
    // 4xx — operational errors: log as warn (expected, client mistake)
    // 5xx — programming errors: log as error (unexpected, needs investigation)
    if (err.statusCode >= 500) {
      log.error({ err }, 'application error');
    } else {
      log.warn({ type: err.name, status: err.statusCode }, err.message);
    }
    return res.status(err.statusCode).json({
      error: { type: err.name, message: err.message, status: err.statusCode },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    log.warn({ err: err.message }, 'malformed JSON body');
    return res.status(400).json({
      error: { type: 'BadRequestError', message: 'Invalid JSON in request body', status: 400 },
    });
  }

  // Truly unexpected error — log full stack at error level
  log.error({ err }, 'unhandled error');
  res.status(500).json({
    error: {
      type: 'InternalServerError',
      message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
      status: 500,
    },
  });
};

export default errorHandler;
