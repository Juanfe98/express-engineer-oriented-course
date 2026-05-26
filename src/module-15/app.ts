// =============================================================================
// MODULE 15: createApp() — Typed App Factory
// =============================================================================
// TS PATTERN: Optional typed deps with defaults (same pattern as module 10,
// now fully typed).
//
// The deps object uses Partial<> — every field is optional. Production code
// calls createApp() with no args (gets defaults). Tests inject fakes.
// TypeScript ensures the injected repos satisfy their interfaces.
// =============================================================================

import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { requestId }  from './middleware/requestId.js';
import { validate }   from './middleware/validate.js';
import errorHandler   from './middleware/errorHandler.js';

import { makeInMemoryTasksRepository } from './repositories/tasks.repository.js';
import { makeInMemoryUsersRepository } from './repositories/users.repository.js';
import { makeInMemoryTokensRepository } from './repositories/tokens.repository.js';
import type { TasksRepository, UsersRepository, TokensRepository } from './repositories/types.js';

import { createTasksService }  from './services/tasks.service.js';
import { createAuthService }   from './services/auth.service.js';
import { createTasksController } from './controllers/tasks.controller.js';
import { createAuthController }  from './controllers/auth.controller.js';
import { makeTasksRouter } from './routes/v1/tasks.routes.js';
import { makeAuthRouter }  from './routes/auth.routes.js';

// TS PATTERN: Typed options interface for the factory.
// Each repo is optional — defaults kick in when not provided.
interface AppDeps {
  tasksRepo?:  TasksRepository;
  usersRepo?:  UsersRepository;
  tokensRepo?: TokensRepository;
}

export function createApp(deps: AppDeps = {}): Express {
  const tasksRepo  = deps.tasksRepo  ?? makeInMemoryTasksRepository();
  const usersRepo  = deps.usersRepo  ?? makeInMemoryUsersRepository();
  const tokensRepo = deps.tokensRepo ?? makeInMemoryTokensRepository();

  // ─── Services ─────────────────────────────────────────────────────────────
  const tasksService = createTasksService({ tasksRepo, usersRepo });
  const authService  = createAuthService({ usersRepo, tokensRepo });

  // ─── Controllers ──────────────────────────────────────────────────────────
  const tasksController = createTasksController({ tasksService });
  const authController  = createAuthController({ authService });

  // ─── Routers ──────────────────────────────────────────────────────────────
  const tasksRouter = makeTasksRouter({ tasksController });
  const authRouter  = makeAuthRouter({ authController });

  // ─── App ──────────────────────────────────────────────────────────────────
  const app: Express = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(requestId);

  app.use('/auth',        authRouter);
  app.use('/api/v1/tasks', tasksRouter);

  app.use(errorHandler);

  return app;
}
