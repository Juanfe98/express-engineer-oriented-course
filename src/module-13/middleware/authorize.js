// RBAC authorization middleware factory.
// Must run AFTER authenticate (depends on req.user being set).
//
// Returns a middleware that allows only the specified roles through.
// All other roles receive 403 Forbidden.
//
// Usage:
//   router.delete('/:id', authenticate, authorize('admin'), ctrl.remove)
//   router.patch('/:id',  authenticate, authorize('admin', 'manager'), ctrl.update)

import { ForbiddenError } from '../errors/AppError.js';

export const authorize = (...allowedRoles) =>
  (req, res, next) => {
    // req.user is guaranteed by authenticate — but guard anyway for safety
    if (!req.user) {
      throw new ForbiddenError('Authentication required before authorization');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ForbiddenError(
        `Role '${req.user.role}' is not permitted. Required: ${allowedRoles.join(' or ')}`
      );
    }

    next();
  };
