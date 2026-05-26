// =============================================================================
// MODULE 09: Logging & Observability — COMPOSITION ROOT
// =============================================================================
// What's new vs Module 08:
//   1. Pino logger (logger/index.js)
//      - Structured JSON in production, pino-pretty in dev
//      - Log levels: trace → debug → info → warn → error → fatal
//      - Redacts authorization headers, passwords, tokens automatically
//   2. requestLogger middleware replaces morgan
//      - Child logger per request — binds requestId to every log call
//      - Log level based on status code: 5xx=error, 4xx=warn, 2xx=info
//   3. logger passed to services via controller
//      - Services log business events with requestId correlation
//      - Services remain testable: accept optional log parameter
//   4. Error handler uses pino (req.log or root logger)
//      - Operational errors (4xx) → warn
//      - Unexpected errors (5xx) → error with full stack
//
// Run: npm run m09
// LOG_LEVEL=debug npm run m09   — show debug logs
// NODE_ENV=production npm run m09 — raw JSON output
// =============================================================================

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { logger } from './logger/index.js';
import { validateEnv, env } from './config/env.js';
import { corsOptions } from './config/cors.config.js';
import { helmetOptions } from './middleware/helmetConfig.js';
import { globalLimiter, writeLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { AppError } from './errors/AppError.js';
import errorHandler from './middleware/errorHandler.js';

// Repositories
import { makeInMemoryTasksRepository } from './repositories/tasks.repository.js';
import { makeInMemoryUsersRepository } from './repositories/users.repository.js';
import { makeTokensRepository } from './repositories/tokens.repository.js';

// Services
import { createTasksService } from './services/tasks.service.js';
import { createAuthService } from './services/auth.service.js';

// Controllers
import { createTasksController } from './controllers/tasks.controller.js';
import { createAuthController } from './controllers/auth.controller.js';

// Routes
import { makeTasksRouter } from './routes/v1/tasks.routes.js';
import { makeAuthRouter } from './routes/auth.routes.js';

validateEnv();

// ─── WIRE DEPENDENCIES ────────────────────────────────────────────────────────
const tasksRepo    = makeInMemoryTasksRepository();
const usersRepo    = makeInMemoryUsersRepository();
const tokensRepo   = makeTokensRepository();
const tasksService = createTasksService({ tasksRepo, usersRepo });
const authService  = createAuthService({ usersRepo, tokensRepo });

const tasksController = createTasksController({ tasksService });
const authController  = createAuthController({ authService });

const tasksRouter = makeTasksRouter({ tasksController });
const authRouter  = makeAuthRouter({ authController });

// ─── BUILD APP ────────────────────────────────────────────────────────────────
const app = express();

app.use(helmet(helmetOptions));
app.use(cors(corsOptions));

// requestLogger BEFORE body parser — captures full request lifecycle including
// requests that fail body parsing (malformed JSON)
app.use(requestLogger);

app.use(express.json());
app.use(globalLimiter);

// ─── ROUTES ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  req.log.debug('health check');
  res.json({
    status: 'ok',
    module: '09 - Logging & Observability',
    environment: env.nodeEnv,
    requestId: req.id,
  });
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

// ─── START ────────────────────────────────────────────────────────────────────
app.listen(env.port, () => {
  // Use root logger for startup — no request context yet
  logger.info(
    { port: env.port, env: env.nodeEnv, logLevel: logger.level },
    'Module 09 — Logging & Observability started'
  );
  logger.info('Seeded users: alice@example.com/admin1234 (admin), bob@example.com/member1234 (member)');
  logger.debug('Debug logs active — set LOG_LEVEL=info to suppress');
});
