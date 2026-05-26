// Auth Controller — factory function receiving the service via DI.

export const createAuthController = ({ authService }) => ({
  register: async (req, res) => {
    const result = await authService.register(req.validated.body);
    res.status(201).json(result);
  },
  login: async (req, res) => {
    const result = await authService.login(req.validated.body);
    res.json(result);
  },
  refresh: (req, res) => {
    res.json(authService.refresh(req.validated.body.refreshToken));
  },
  logout: (req, res) => {
    authService.logout(req.validated.body.refreshToken);
    res.status(204).end();
  },
});
