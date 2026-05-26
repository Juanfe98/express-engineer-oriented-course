// =============================================================================
// MODULE 15: Authorization Middleware (RBAC)
// =============================================================================
// TS PATTERN: Rest parameters with a union literal type.
//
// `...roles: UserRole[]` ensures only valid role strings are passed.
// TypeScript will error at the call site if you typo a role:
//   authorize('adminn')  // ✗ Argument of type '"adminn"' is not assignable to 'UserRole'
//   authorize('admin')   // ✓
// =============================================================================

import type { RequestHandler } from 'express';
import type { UserRole } from '../repositories/types.js';
import { UnauthorizedError, ForbiddenError } from '../errors/AppError.js';

export function authorize(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError(`Requires role: ${roles.join(' or ')}`);
    }
    next();
  };
}
