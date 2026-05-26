export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({ body: req.body, params: req.params, query: req.query });

  if (!result.success) {
    return res.status(422).json({
      error: {
        type: 'ValidationError',
        message: 'Validation failed',
        status: 422,
        details: result.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
          code: i.code,
        })),
      },
    });
  }

  req.validated = result.data;
  next();
};
