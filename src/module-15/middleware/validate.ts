// =============================================================================
// MODULE 15: Generic Typed Validate Middleware
// =============================================================================
// TS PATTERN: Generic middleware factory — one function, typed for any schema.
//
// `ZodSchema<T>` is the Zod base type. By making the function generic over T,
// TypeScript knows that if you pass a `createTaskSchema`, the validated output
// is shaped like `CreateTaskInput`. The generic is inferred — you don't
// need to write it explicitly at the call site.
//
// The middleware itself sets `req.validated = result.data` (typed `unknown`
// per our augmentation). The controller casts it:
//   const { body } = req.validated as z.infer<typeof createTaskSchema>;
//
// WHY `unknown` and not `T` on req.validated?
//   Because our module augmentation can't know T at declaration time.
//   `unknown` forces the controller to cast explicitly, which is the
//   correct level of ceremony: one controlled cast per controller, not buried.
// =============================================================================

import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { ZodSchema } from 'zod';

export function validate<T>(schema: ZodSchema<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body:   req.body,
      params: req.params,
      query:  req.query,
    });

    if (!result.success) {
      res.status(422).json({
        error: {
          type:    'ValidationError',
          message: 'Validation failed',
          status:  422,
          details: result.error.issues.map((i) => ({
            field:   i.path.join('.'),
            message: i.message,
            code:    i.code,
          })),
        },
      });
      return; // TS PATTERN: explicit return after res.send — avoids "next not called" lint warnings
    }

    req.validated = result.data;
    next();
  };
}
