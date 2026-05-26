import express from 'express';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { registerSchema, loginSchema, refreshSchema, logoutSchema } from '../schemas/auth.schema.js';

export const makeAuthRouter = ({ authController }) => {
  const router = express.Router();

  router.post('/register', validate(registerSchema), authController.register);
  router.post('/login',    validate(loginSchema),    authController.login);
  router.post('/refresh',  validate(refreshSchema),  authController.refresh);
  router.post('/logout',   authenticate, validate(logoutSchema), authController.logout);

  return router;
};
