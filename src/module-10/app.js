// =============================================================================
// createApp() — The Testable App Factory
// =============================================================================
// THE KEY PATTERN FOR TESTING:
//
//   BEFORE (untestable):
//     const app = express();
//     app.listen(3010);  // ← binds to a port at module load time
//     export default app; // ← importing this starts a server
//
//   AFTER (testable):
//     export function createApp(deps = {}) { ... return app; }
//     // index.js calls createApp().listen(3010)
//     // tests call createApp() — no port, no server, supertest wraps it directly
//
// WHY THIS MATTERS:
//   supertest(app) opens an ephemeral connection — no port binding needed.
//   Each test file can call createApp() and get a completely isolated instance
//   with fresh in-memory repositories. Tests never share state.
//
// OPTIONAL DEPENDENCY INJECTION:
//   createApp() accepts optional repos so tests can inject controlled data.
//   Default: fresh seeded in-memory repos (same as production dev setup).
// =============================================================================

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { corsOptions } from './config/cors.config.js';
import { helmetOptions } from './middleware/helmetConfig.js';
import { globalLimiter, writeLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { AppError } from './errors/AppError.js';
import errorHandler from './middleware/errorHandler.js';

import { makeInMemoryTasksRepository } from './repositories/tasks.repository.js';
import { makeInMemoryUsersRepository } from './repositories/users.repository.js';
import { makeTokensRepository } from './repositories/tokens.repository.js';

import { createTasksService } from './services/tasks.service.js';
import { createAuthService } from './services/auth.service.js';
import { createTasksController } from './controllers/tasks.controller.js';
import { createAuthController } from './controllers/auth.controller.js';
import { makeTasksRouter } from './routes/v1/tasks.routes.js';
import { makeAuthRouter } from './routes/auth.routes.js';

export function createApp({ tasksRepo, usersRepo, tokensRepo } = {}) {
  // Use injected repos or create fresh seeded in-memory repos
  const resolvedTasksRepo  = tasksRepo  ?? makeInMemoryTasksRepository();
  const resolvedUsersRepo  = usersRepo  ?? makeInMemoryUsersRepository();
  const resolvedTokensRepo = tokensRepo ?? makeTokensRepository();

  const tasksService = createTasksService({ tasksRepo: resolvedTasksRepo, usersRepo: resolvedUsersRepo });
  const authService  = createAuthService({ usersRepo: resolvedUsersRepo, tokensRepo: resolvedTokensRepo });

  const tasksController = createTasksController({ tasksService });
  const authController  = createAuthController({ authService });

  const tasksRouter = makeTasksRouter({ tasksController });
  const authRouter  = makeAuthRouter({ authController });

  const app = express();

  app.use(helmet(helmetOptions));
  app.use(cors(corsOptions));
  app.use(requestLogger);
  app.use(express.json());
  app.use(globalLimiter);

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', module: '10 - Testing' });
  });

  app.use('/auth', authRouter);

  app.use('/api/v1/tasks', (req, res, next) => {
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
      return writeLimiter(req, res, next);
    }
    next();
  });
  app.use('/api/v1/tasks', tasksRouter);

  app.use((req, res, next) => {
    next(new AppError(`No route: ${req.method} ${req.path}`, 404));
  });

  app.use(errorHandler);

  return app;
}
