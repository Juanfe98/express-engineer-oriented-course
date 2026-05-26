// =============================================================================
// MODULE 08: Security — COMPOSITION ROOT
// =============================================================================
// What's new vs Module 07:
//   1. validateEnv()       — crash fast on missing secrets in production
//   2. helmet(helmetOptions) — 15 security headers, each explained in helmetConfig.js
//   3. cors(corsOptions)   — origin allowlist instead of cors() (allow all)
//   4. globalLimiter       — 100 req/min/IP on all routes
//   5. writeLimiter        — 30 writes/min/IP on mutation routes
//   6. authLimiter         — 10 attempts/15min/IP on login/register (in auth.routes.js)
//   7. requestId           — X-Request-Id header on every response (logging foundation)
//
// Run: npm run m08
// With env vars: node --env-file=.env src/module-08/index.js
// =============================================================================

import express from 'express';
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors';

import { validateEnv, env } from './config/env.js';
import { corsOptions } from './config/cors.config.js';
import { helmetOptions } from './middleware/helmetConfig.js';
import { globalLimiter, writeLimiter } from './middleware/rateLimiter.js';
import { requestId } from './middleware/sanitize.js';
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

// ─── 1. VALIDATE ENVIRONMENT ───────────────────────────────────────────────────
// Crashes immediately in production if secrets are missing.
// In development: proceeds with fallback dev secrets (authConfig.js).
validateEnv();

// ─── 2. WIRE DEPENDENCIES ─────────────────────────────────────────────────────
const tasksRepo    = makeInMemoryTasksRepository();
const usersRepo    = makeInMemoryUsersRepository();
const tokensRepo   = makeTokensRepository();
const tasksService = createTasksService({ tasksRepo, usersRepo });
const authService  = createAuthService({ usersRepo, tokensRepo });

const tasksController = createTasksController({ tasksService });
const authController  = createAuthController({ authService });

const tasksRouter = makeTasksRouter({ tasksController });
const authRouter  = makeAuthRouter({ authController });

// ─── 3. BUILD APP ─────────────────────────────────────────────────────────────
const app = express();

// Security headers — must come before routes
app.use(helmet(helmetOptions));

// CORS — before routes, after helmet
// Must come before globalLimiter so preflight OPTIONS requests aren't rate-limited
app.use(cors(corsOptions));

// Request ID — before logger so morgan can include it
app.use(requestId);

// Logger — after requestId so we can include req.id if needed
app.use(morgan('dev'));

// Body parser
app.use(express.json());

// Global rate limiter — after body parser, before routes
// Skips /health automatically (see rateLimiter.js)
app.use(globalLimiter);

// ─── 4. ROUTES ────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    module: '08 - Security',
    environment: env.nodeEnv,
    requestId: req.id,
  });
});

app.use('/auth', authRouter);

// writeLimiter on task mutation routes — tighter limit on POST/PATCH/DELETE
// GET /api/v1/tasks still covered by globalLimiter only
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

// ─── 5. START ─────────────────────────────────────────────────────────────────
app.listen(env.port, () => {
  console.log(`\nModule 08 — Security → http://localhost:${env.port}`);
  console.log(`Environment: ${env.nodeEnv}`);
  console.log('\nSecurity layers active:');
  console.log('  helmet()       → 15 security response headers');
  console.log('  cors()         → origin allowlist (localhost:5173, localhost:3000)');
  console.log('  globalLimiter  → 100 req/min/IP (all routes)');
  console.log('  writeLimiter   → 30 writes/min/IP (POST/PATCH/DELETE tasks)');
  console.log('  authLimiter    → 10 attempts/15min/IP (login, register, refresh)');
  console.log('  requestId      → X-Request-Id on every response');
  console.log('\nSeeded users:');
  console.log('  alice@example.com / admin1234  (admin)');
  console.log('  bob@example.com   / member1234 (member)');
  console.log('\nTip: node --env-file=.env src/module-08/index.js');
  console.log('     to load secrets from .env file (Node >= 20.6)');
});
