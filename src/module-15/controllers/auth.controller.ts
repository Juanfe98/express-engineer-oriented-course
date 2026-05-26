// =============================================================================
// MODULE 15: Auth Controller
// =============================================================================

import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.js';
import type { RegisterInput, LoginInput, RefreshInput } from '../schemas/auth.schema.js';

interface AuthControllerDeps {
  authService: AuthService;
}

export function createAuthController({ authService }: AuthControllerDeps) {
  const register: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: RegisterInput };
    const tokens = await authService.register(body);
    res.status(201).json(tokens);
  };

  const login: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: LoginInput };
    const tokens = await authService.login(body);
    res.json(tokens);
  };

  const refresh: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: RefreshInput };
    const tokens = await authService.refresh(body.refreshToken);
    res.json(tokens);
  };

  const logout: RequestHandler = (req, res) => {
    const { body } = req.validated as { body: RefreshInput };
    authService.logout(body.refreshToken);
    res.status(204).send();
  };

  return { register, login, refresh, logout };
}
