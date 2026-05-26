// Auth Controller — passes req.log (child logger) to service calls.
//
// The controller is the bridge between HTTP and the service layer.
// It owns req/res, so it's the right place to extract req.log and pass it down.
// The service never imports the logger directly — it receives it as a parameter.
// This keeps the service testable: in tests, pass noopLog or a spy.

export const createAuthController = ({ authService }) => ({
  register: async (req, res) => {
    const result = await authService.register(req.validated.body, req.log);
    res.status(201).json(result);
  },
  login: async (req, res) => {
    const result = await authService.login(req.validated.body, req.log);
    res.json(result);
  },
  refresh: (req, res) => {
    res.json(authService.refresh(req.validated.body.refreshToken, req.log));
  },
  logout: (req, res) => {
    authService.logout(req.validated.body?.refreshToken, req.log);
    res.status(204).end();
  },
});
