// Centralized error handler.
// MUST have exactly 4 params — Express identifies error middleware by fn.length.
// Registered LAST after all routes and the notFound handler.

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Log the full error server-side (in production, send to a logging service)
  console.error(`[ERROR] ${err.message}`);
  if (err.stack) {
    console.error(err.stack);
  }

  // err.status or err.statusCode are conventions for attaching HTTP status to errors
  const status = err.status ?? err.statusCode ?? 500;
  const message = err.message ?? "Internal Server Error";

  res.status(status).json({
    error: {
      message,
      status,
      // Only expose stack trace in development — never in production
      ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
    },
  });
};

export default errorHandler;
