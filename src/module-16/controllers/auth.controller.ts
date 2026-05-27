// =============================================================================
// MODULE 16: Auth Controller — @Service class
// =============================================================================

import type { RequestHandler } from 'express';
import { Inject, Service } from 'typedi';
import { AuthService } from '../services/auth.service.js';
import type { LoginInput, RefreshInput, RegisterInput } from '../schemas/auth.schema.js';

@Service()
export class AuthController {
  // Forward-ref @Inject form — see TasksController for the reasoning.
  constructor(
    @Inject(() => AuthService) private readonly authService: AuthService,
  ) {}

  register: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: RegisterInput };
    res.status(201).json(await this.authService.register(body));
  };

  login: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: LoginInput };
    res.json(await this.authService.login(body));
  };

  refresh: RequestHandler = async (req, res) => {
    const { body } = req.validated as { body: RefreshInput };
    res.json(await this.authService.refresh(body.refreshToken));
  };

  logout: RequestHandler = (req, res) => {
    const { body } = req.validated as { body: RefreshInput };
    this.authService.logout(body.refreshToken);
    res.status(204).send();
  };
}
