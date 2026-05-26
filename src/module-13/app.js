// =============================================================================
// MODULE 13: Redis Caching — App Factory
// =============================================================================
// What's new vs Module 11:
//   1. Redis-backed rate limiters — shared counters across cluster workers
//   2. Redis-backed token store — survives restarts, no per-worker drift
//   3. Cache-aside tasks repository — GET /tasks served from Redis, not DB
//   4. Redis in readiness probe — /health/ready checks Redis is responsive
// =============================================================================

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { corsOptions } from './config/cors.config.js';
import { helmetOptions } from './middleware/helmetConfig.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { compressionMiddleware } from './middleware/compression.js';
import { makeLivenessHandler, makeReadinessHandler } from './middleware/healthCheck.js';
import { AppError } from './errors/AppError.js';
import errorHandler from './middleware/errorHandler.js';

import { makeInMemoryTasksRepository } from './repositories/tasks.repository.js';
import { makeInMemoryUsersRepository } from './repositories/users.repository.js';
import { makeInMemoryTokensRepository } from './repositories/tokens.repository.js';

import { createTasksService } from './services/tasks.service.js';
import { createAuthService } from './services/auth.service.js';
import { createTasksController } from './controllers/tasks.controller.js';
import { createAuthController } from './controllers/auth.controller.js';
import { makeTasksRouter } from './routes/v1/tasks.routes.js';
import { makeAuthRouter } from './routes/auth.routes.js';

// redis: ioredis instance (already connected) or null (no Redis / test)
export function createApp({ tasksRepo, usersRepo, tokensRepo, readinessChecks = [], redis = null } = {}) {
  const resolvedTasksRepo  = tasksRepo  ?? makeInMemoryTasksRepository();
  const resolvedUsersRepo  = usersRepo  ?? makeInMemoryUsersRepository();
  const resolvedTokensRepo = tokensRepo ?? makeInMemoryTokensRepository();

  const tasksService = createTasksService({ tasksRepo: resolvedTasksRepo, usersRepo: resolvedUsersRepo });
  const authService  = createAuthService({ usersRepo: resolvedUsersRepo, tokensRepo: resolvedTokensRepo });

  const tasksController = createTasksController({ tasksService });
  const authController  = createAuthController({ authService });

  // Rate limiters created here — after redis status is known.
  // Passing redis=null → in-memory store; passing ioredis instance → Redis-backed store.
  const { globalLimiter, writeLimiter, authLimiter } = createRateLimiters(redis);

  const tasksRouter = makeTasksRouter({ tasksController });
  const authRouter  = makeAuthRouter({ authController, authLimiter });

  const app = express();

  app.use(helmet(helmetOptions));
  app.use(cors(corsOptions));
  app.use(compressionMiddleware);
  app.use(requestLogger);
  app.use(express.json());
  app.use(globalLimiter);

  // Health checks BEFORE auth/rate-limiting — infra probes must never get 429
  app.get('/health/live',  makeLivenessHandler());
  app.get('/health/ready', makeReadinessHandler({ checks: readinessChecks }));
  app.get('/health', (req, res) => res.redirect('/health/live'));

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
