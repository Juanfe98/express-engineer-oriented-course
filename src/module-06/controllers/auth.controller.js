// Auth Controller — thin HTTP adapter for the auth service.

import * as authService from '../services/auth.service.js';

export const register = async (req, res) => {
  const { body } = req.validated;
  const result = await authService.register(body);
  res.status(201).json(result);
};

export const login = async (req, res) => {
  const { body } = req.validated;
  const result = await authService.login(body);
  res.json(result);
};

export const refresh = (req, res) => {
  const { refreshToken } = req.validated.body;
  const tokens = authService.refresh(refreshToken);
  res.json(tokens);
};

export const logout = (req, res) => {
  const { refreshToken } = req.validated.body;
  authService.logout(refreshToken);
  // 204 — success, no body
  res.status(204).end();
};
