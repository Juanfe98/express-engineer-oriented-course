// =============================================================================
// MODULE 16: Generic typed validate middleware
// =============================================================================
// SYSTEM DESIGN NOTE — boundary validation:
// All untrusted data (req.body / req.params / req.query) crosses ONE
// gate: this middleware. Past it, every downstream type is "post-Zod" —
// services, controllers, and repositories can trust the shape. This is
// the "Parse, don't validate" principle: turn unknown input into a typed
// value *once* at the boundary, then everyone downstream gets compiler
// support for free.
//
// SOLID NOTE — Single Responsibility & Open/Closed:
//   • SRP: this middleware does ONE thing — parse, respond 422 on failure,
//     hand off on success. It does not log, mutate session, or branch on
//     route. One reason to change.
//   • OCP: extending validation means writing a new Zod schema. The
//     middleware is not edited; the schema collection grows.
// =============================================================================

import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { ZodSchema } from 'zod';

export function validate<T>(schema: ZodSchema<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      res.status(422).json({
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
      return;
    }

    req.validated = result.data;
    next();
  };
}
