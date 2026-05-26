// =============================================================================
// MODULE 15: Authentication Middleware
// =============================================================================
// TS PATTERN: Using the augmented Request type.
//
// `req.user` is declared as optional in our express.d.ts augmentation.
// After this middleware runs successfully, req.user is definitely set.
// Downstream handlers that require auth can assert non-null:
//   const user = req.user!;   // safe after authenticate middleware
//
// BETTER PATTERN for controllers: a typed helper that narrows:
//   function requireUser(req: Request): NonNullable<Request['user']> {
//     if (!req.user) throw new UnauthorizedError();
//     return req.user;
//   }
// This avoids non-null assertions (!) and makes the auth requirement explicit.
// =============================================================================

import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { authConfig } from '../config/auth.config.js';
import { UnauthorizedError } from '../errors/AppError.js';

// TS PATTERN: Type the JWT payload to avoid `any`.
interface JwtPayload {
  userId: string;
  role:   'admin' | 'member';
  iat?:   number;
  exp?:   number;
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError(
      'Missing or malformed Authorization header — expected: Bearer <token>'
    );
  }

  const token = authHeader.slice(7);

  try {
    // Cast the return type — jwt.verify returns `string | JwtPayload` by default
    const payload = jwt.verify(token, authConfig.accessSecret, {
      algorithms: ['HS256'],
    }) as JwtPayload;

    req.user = { userId: payload.userId, role: payload.role };
    next();
  } catch (err) {
    // TS PATTERN: narrow `unknown` error before accessing .name
    if (err instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Access token has expired — use POST /auth/refresh');
    }
    throw new UnauthorizedError('Invalid access token');
  }
};

// Helper used in controllers that require auth.
// Throws rather than returning undefined, so callers get a non-nullable type.
export function requireUser(req: import('express').Request): NonNullable<typeof req.user> {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
