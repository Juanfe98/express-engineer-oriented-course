// Auth routes — public endpoints (no authenticate middleware).
// Mounted at: /auth (see routes/index.js)

import express from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import * as authController from '../controllers/auth.controller.js';
import { registerSchema, loginSchema, refreshSchema, logoutSchema } from '../schemas/auth.schema.js';

const router = express.Router();

// Public — no authentication required
router.post('/register', validate(registerSchema), authController.register);
router.post('/login',    validate(loginSchema),    authController.login);
router.post('/refresh',  validate(refreshSchema),  authController.refresh);

// Logout requires a valid access token — prevents anonymous flooding
// Also requires refreshToken in body to revoke it
router.post('/logout', authenticate, validate(logoutSchema), authController.logout);

export default router;
