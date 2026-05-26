// Auth Controller — passes req.log (child logger) to service calls.
//
// CHANGE FROM MODULE 11:
//   refresh() and logout() are now async — auth service methods await Redis operations.

export const createAuthController = ({ authService }) => ({
  register: async (req, res) => {
    const result = await authService.register(req.validated.body, req.log);
    res.status(201).json(result);
  },
  login: async (req, res) => {
    const result = await authService.login(req.validated.body, req.log);
    res.json(result);
  },
  refresh: async (req, res) => {
    const result = await authService.refresh(req.validated.body.refreshToken, req.log);
    res.json(result);
  },
  logout: async (req, res) => {
    await authService.logout(req.validated.body?.refreshToken, req.log);
    res.status(204).end();
  },
});
