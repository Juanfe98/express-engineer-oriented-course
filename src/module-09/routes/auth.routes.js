import express from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { loginSchema, registerSchema, refreshSchema } from '../schemas/auth.schema.js';

export const makeAuthRouter = ({ authController }) => {
  const router = express.Router();

  router.post('/register', authLimiter, validate(registerSchema), authController.register);
  router.post('/login',    authLimiter, validate(loginSchema),    authController.login);
  router.post('/refresh',  authLimiter, validate(refreshSchema),  authController.refresh);
  router.post('/logout',   authenticate, authController.logout);

  return router;
};
