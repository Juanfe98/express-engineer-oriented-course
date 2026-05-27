// =============================================================================
// MODULE 16: createApp() — uses the DI container as the composition root
// =============================================================================
// Compare with module-15's app.ts:
//
//   module-15:                        module-16:
//   ─────────────────────────────     ─────────────────────────────────────────
//   const tasksRepo = make...()       const c = buildContainer()
//   const usersRepo = make...()       const tasksRouter = makeTasksRouter(c)
//   const tasksService = create...    const authRouter  = makeAuthRouter(c)
//   const tasksController = ...
//   const tasksRouter = make...
//   …repeat for auth…
//
// The DI version is shorter and — more importantly — adding a new
// repository / service / controller doesn't grow this file. The container
// handles transitive wiring. Composition Root, intact.
// =============================================================================

import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { requestId } from './middleware/requestId.js';
import errorHandler from './middleware/errorHandler.js';
import { makeAuthRouter } from './routes/auth.routes.js';
import { makeTasksRouter } from './routes/tasks.routes.js';
import { buildContainer, type ContainerOverrides } from './di/container.js';

export function createApp(overrides: ContainerOverrides = {}): Express {
  const container = buildContainer(overrides);
  const app: Express = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(requestId);

  app.use('/auth',         makeAuthRouter(container));
  app.use('/api/v1/tasks', makeTasksRouter(container));

  app.use(errorHandler);
  return app;
}
