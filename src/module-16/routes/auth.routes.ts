// =============================================================================
// MODULE 16: Auth Router
// =============================================================================
// SYSTEM DESIGN NOTE — public vs. authenticated mount points:
// /auth is mounted with NO `authenticate` middleware (you can't have a
// token before you log in). /api/v1/* IS guarded by `authenticate`.
// Putting the auth boundary at the router level — not on individual
// handlers — means it's impossible to forget on a future route.
// =============================================================================

import { Router } from 'express';
import type { ContainerInstance } from 'typedi';
import { AuthController } from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.js';
import {
  loginSchema,
  refreshSchema,
  registerSchema,
} from '../schemas/auth.schema.js';

export function makeAuthRouter(container: ContainerInstance): Router {
  const c = container.get(AuthController);
  const router = Router();

  router.post('/register', validate(registerSchema), c.register);
  router.post('/login',    validate(loginSchema),    c.login);
  router.post('/refresh',  validate(refreshSchema),  c.refresh);
  router.post('/logout',   validate(refreshSchema),  c.logout);

  return router;
}
