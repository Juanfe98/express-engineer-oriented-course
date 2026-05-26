// =============================================================================
// MODULE 11: Production Readiness — App Factory
// =============================================================================
// What's new vs Module 10:
//   1. compression middleware — gzip/brotli for JSON responses
//   2. /health/live + /health/ready — liveness and readiness probes
//   3. Graceful shutdown — registerShutdownHandlers() wired from index.js
//   4. Production-hardened startup sequence
// =============================================================================

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { corsOptions } from './config/cors.config.js';
import { helmetOptions } from './middleware/helmetConfig.js';
import { globalLimiter, writeLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { compressionMiddleware } from './middleware/compression.js';
import { makeLivenessHandler, makeReadinessHandler } from './middleware/healthCheck.js';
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

export function createApp({ tasksRepo, usersRepo, tokensRepo, readinessChecks = [] } = {}) {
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

  // ─── Security ───────────────────────────────────────────────────────────────
  app.use(helmet(helmetOptions));
  app.use(cors(corsOptions));

  // ─── Compression — before routes so all responses are compressed ───────────
  // Must come BEFORE express.json() and routes — compression wraps the response stream
  app.use(compressionMiddleware);

  // ─── Observability ──────────────────────────────────────────────────────────
  app.use(requestLogger);

  // ─── Parsing ────────────────────────────────────────────────────────────────
  app.use(express.json());

  // ─── Rate limiting ──────────────────────────────────────────────────────────
  app.use(globalLimiter);

  // ─── Health checks — BEFORE auth/rate-limiting ────────────────────────────
  // Health probes must ALWAYS respond, even when app is under load or shutting down.
  // Never protect health endpoints with auth or rate limiters.
  app.get('/health/live',  makeLivenessHandler());
  app.get('/health/ready', makeReadinessHandler({ checks: readinessChecks }));

  // Legacy /health alias for backward compatibility
  app.get('/health', (req, res) => res.redirect('/health/live'));

  // ─── Routes ─────────────────────────────────────────────────────────────────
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
