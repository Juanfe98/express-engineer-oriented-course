// Auth routes — rate limiter applied here (authLimiter on login/register).
// This is the correct place: the route layer knows HTTP concerns.
// The service layer must not know it's being rate-limited.

import express from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { loginSchema, registerSchema, refreshSchema } from '../schemas/auth.schema.js';

export const makeAuthRouter = ({ authController }) => {
  const router = express.Router();

  // authLimiter: 10 attempts per 15 minutes per IP
  // Applied only to state-changing auth endpoints — not to /me (read-only)
  router.post('/register', authLimiter, validate(registerSchema), authController.register);
  router.post('/login',    authLimiter, validate(loginSchema),    authController.login);
  router.post('/refresh',  authLimiter, validate(refreshSchema),  authController.refresh);
  router.post('/logout',   authenticate, authController.logout);

  return router;
};
