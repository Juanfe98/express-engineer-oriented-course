// =============================================================================
// MODULE 15: Request ID Middleware
// =============================================================================
// TS PATTERN: `RequestHandler` type — the correct type for Express middleware.
//
// `RequestHandler` = (req: Request, res: Response, next: NextFunction) => void
// Saves you from writing the full signature every time.
// `ErrorRequestHandler` is the typed version for 4-param error middleware.
// =============================================================================

import type { RequestHandler } from 'express';

export const requestId: RequestHandler = (req, _res, next) => {
  req.id = req.headers['x-request-id'] as string ?? crypto.randomUUID();
  next();
};
