// Authentication middleware.
// Verifies the JWT access token in the Authorization header.
// On success: attaches req.user = { userId, role } and calls next().
// On failure: throws UnauthorizedError (Express 5 auto-forwards to error handler).
//
// jwt.verify() does three things at once:
//   1. Validates the HMAC signature (not tampered)
//   2. Checks the exp claim (not expired)
//   3. Returns the decoded payload
//
// Usage:
//   router.use(authenticate)             — protect entire router
//   router.get('/me', authenticate, fn)  — protect single route

import jwt from 'jsonwebtoken';
import { authConfig } from '../config/auth.config.js';
import { UnauthorizedError } from '../errors/AppError.js';

export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError(
      'Missing or malformed Authorization header — expected: Bearer <token>'
    );
  }

  const token = authHeader.slice(7); // strip 'Bearer '

  try {
    const payload = jwt.verify(token, authConfig.accessSecret, {
      algorithms: ['HS256'], // prevent algorithm confusion (e.g. alg:none attack)
    });

    // Attach minimal user context to req — available to all downstream handlers
    req.user = {
      userId: payload.userId,
      role: payload.role,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Access token has expired — use POST /auth/refresh');
    }
    throw new UnauthorizedError('Invalid access token');
  }
};
