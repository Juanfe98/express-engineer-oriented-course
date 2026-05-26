// Generic validation middleware factory.
//
// Usage: validate(schema) returns an Express middleware.
// The schema should be a z.object() with optional body/params/query keys.
//
// On success:  req.validated is set with parsed+transformed data, next() called.
// On failure:  422 response with all Zod issues — no next() call.
//
// Why safeParse and not parse?
//   parse() throws ZodError — we'd need try/catch.
//   safeParse() returns a discriminated union — cleaner, no exceptions.

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body: req.body,
    params: req.params,
    query: req.query,
  });

  if (!result.success) {
    // Zod collects ALL issues — client gets every error in one response
    return res.status(422).json({
      error: {
        type: 'ValidationError',
        message: 'Validation failed',
        status: 422,
        details: result.error.issues.map((issue) => ({
          // issue.path is an array: ['body', 'title'] → join to 'body.title'
          field: issue.path.join('.'),
          message: issue.message,
          // issue.code helps clients programmatically handle specific errors:
          // 'too_small', 'too_big', 'invalid_enum_value', 'invalid_string', etc.
          code: issue.code,
        })),
      },
    });
  }

  // Attach validated (parsed, transformed, defaulted) data to req.
  // Controllers read from req.validated.body — never raw req.body.
  // This makes it obvious the data has been validated.
  req.validated = result.data;
  next();
};
