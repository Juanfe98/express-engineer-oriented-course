// =============================================================================
// MODULE 16: Authentication middleware
// =============================================================================
// SYSTEM DESIGN NOTE — stateless auth via JWT:
// The server holds no session table for access tokens. A request carries
// a signed token; we verify the signature and trust the claims. This
// scales horizontally (any pod can verify any request) and survives
// process restarts. Trade-off: revocation is harder — handled by short
// expiries on access tokens and a server-stored allow-list for refresh
// tokens (see TokensRepository).
//
// SOLID NOTE: middleware is a *function*, not a class, so we don't
// @Service it. We pull AuthConfig from the container ON DEMAND with
// `Container.get(AUTH_CONFIG_TOKEN)`. That's still DIP — we depend on
// the abstraction (the token), not on the concrete config module — but
// without dragging classes into a purely functional handler. Use the
// right tool: classes for stateful collaborators, functions for pure
// transforms.
// =============================================================================

import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';
import { Container } from 'typedi';
import { AUTH_CONFIG_TOKEN } from '../di/tokens.js';
import { UnauthorizedError } from '../errors/AppError.js';

interface JwtPayload {
  userId: string;
  role: 'admin' | 'member';
  iat?: number;
  exp?: number;
}

export const authenticate: RequestHandler = (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError(
      'Missing or malformed Authorization header — expected: Bearer <token>',
    );
  }

  const token = authHeader.slice(7);
  const cfg = Container.get(AUTH_CONFIG_TOKEN);

  try {
    const payload = jwt.verify(token, cfg.accessSecret, {
      algorithms: ['HS256'],
    }) as JwtPayload;

    req.user = { userId: payload.userId, role: payload.role };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Access token has expired — use POST /auth/refresh');
    }
    throw new UnauthorizedError('Invalid access token');
  }
};

export function requireUser(req: import('express').Request): NonNullable<typeof req.user> {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
