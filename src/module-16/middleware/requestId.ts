// =============================================================================
// MODULE 16: Request ID middleware (stateless — no DI needed)
// =============================================================================
// SYSTEM DESIGN NOTE — distributed-systems observability:
// Every inbound request gets a UUID (or honours an incoming x-request-id).
// Downstream services include it in their logs, so a single failed call
// can be traced across N microservices by grepping for one id. Pair with
// structured logging (pino) and you have the cheapest distributed
// tracer you'll ever write.
//
// SOLID NOTE: There is *nothing* to inject here. The middleware is pure:
// (req, res, next) → mutate req. Single Responsibility means we don't
// pretend this needs DI. Use the container where collaboration exists;
// not where it doesn't. (Adding DI for its own sake is anti-pattern.)
// =============================================================================

import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const requestId: RequestHandler = (req, _res, next) => {
  req.id = (req.headers['x-request-id'] as string) ?? randomUUID();
  next();
};
