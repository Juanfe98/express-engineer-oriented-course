// Centralized error handler.
// Handles AppError subclasses (domain errors) and unknown errors (bugs).
//
// Note: Zod ValidationErrors never reach here — they're handled inside
// the validate middleware (safeParse returns early with 422).
// This handler deals with AppError hierarchy thrown by the service layer.

import { AppError } from '../errors/AppError.js';

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError || err.isAppError) {
    return res.status(err.statusCode).json({
      error: {
        type: err.name,
        message: err.message,
        status: err.statusCode,
      },
    });
  }

  // express.json() throws SyntaxError for malformed JSON bodies → return 400
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        type: 'BadRequestError',
        message: 'Invalid JSON in request body',
        status: 400,
      },
    });
  }

  // Unknown error — bug or library error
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
