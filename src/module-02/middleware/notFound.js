// 404 Not Found handler.
// Registered AFTER all routes — only runs if no route matched.
// Creates a 404 error and forwards to the error handler.

const notFound = (req, res, next) => {
  const err = new Error(`Not Found: ${req.method} ${req.path}`);
  err.status = 404;
  next(err); // forwards to errorHandler (4-param middleware)
};

export default notFound;
