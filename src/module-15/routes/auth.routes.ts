// =============================================================================
// MODULE 15: Auth Router — Typed Factory
// =============================================================================

import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { registerSchema, loginSchema, refreshSchema } from '../schemas/auth.schema.js';
import type { createAuthController } from '../controllers/auth.controller.js';

interface AuthRouterDeps {
  authController: ReturnType<typeof createAuthController>;
}

export function makeAuthRouter({ authController }: AuthRouterDeps): Router {
  const router = Router();

  router.post('/register', validate(registerSchema), authController.register);
  router.post('/login',    validate(loginSchema),    authController.login);
  router.post('/refresh',  validate(refreshSchema),  authController.refresh);
  router.post('/logout',   validate(refreshSchema),  authController.logout);

  return router;
}
