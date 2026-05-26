// =============================================================================
// MODULE 07: Repository Pattern — COMPOSITION ROOT
// =============================================================================
// THIS FILE is the most important thing to read in this module.
//
// The Composition Root is the single place where all dependencies are
// instantiated and wired together. Every other file receives its dependencies
// as parameters — nothing is hardcoded.
//
// To switch from in-memory to SQLite: comment/uncomment 5 lines below.
// Services, controllers, routes — NOTHING else changes.
//
// Run: npm run m07
// =============================================================================

import express from 'express';
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';

import { AppError } from './errors/AppError.js';
import errorHandler from './middleware/errorHandler.js';

// Repositories
import { makeInMemoryTasksRepository, makeSqliteTasksRepository } from './repositories/tasks.repository.js';
import { makeInMemoryUsersRepository, makeSqliteUsersRepository } from './repositories/users.repository.js';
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

// ─── 1. CHOOSE YOUR DATA LAYER ────────────────────────────────────────────────
// Comment one block, uncomment the other. Nothing else changes.

// Option A: In-memory (default — fast, no persistence, resets on restart)
const tasksRepo = makeInMemoryTasksRepository();
const usersRepo = makeInMemoryUsersRepository();
const dataLayer = 'in-memory';

// Option B: SQLite (persistent — data survives restarts)
// Uncomment the lines below and comment the three lines above to switch.
// import { createSqliteDatabase } from './database/sqlite.js';
// const __dirname = path.dirname(fileURLToPath(import.meta.url));
// mkdirSync(path.join(__dirname, '../../data'), { recursive: true });
// const sqliteDb = createSqliteDatabase(path.join(__dirname, '../../data/module07.db'));
// const tasksRepo = makeSqliteTasksRepository(sqliteDb);
// const usersRepo = makeSqliteUsersRepository(sqliteDb);
// const dataLayer = 'sqlite';

// ─── 2. WIRE SERVICES ─────────────────────────────────────────────────────────
const tokensRepo   = makeTokensRepository();
const tasksService = createTasksService({ tasksRepo, usersRepo });
const authService  = createAuthService({ usersRepo, tokensRepo });

// ─── 3. WIRE CONTROLLERS ──────────────────────────────────────────────────────
const tasksController = createTasksController({ tasksService });
const authController  = createAuthController({ authService });

// ─── 4. WIRE ROUTES ───────────────────────────────────────────────────────────
const tasksRouter = makeTasksRouter({ tasksController });
const authRouter  = makeAuthRouter({ authController });

// ─── 5. BUILD APP ─────────────────────────────────────────────────────────────
const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', module: '07 - Repository Pattern', dataLayer });
});

app.use('/auth', authRouter);
app.use('/api/v1/tasks', tasksRouter);

app.use((req, res, next) => {
  next(new AppError(`No route: ${req.method} ${req.path}`, 404));
});

app.use(errorHandler);

const PORT = process.env.PORT || 3007;

app.listen(PORT, () => {
  console.log(`\nModule 07 — Repository Pattern → http://localhost:${PORT}`);
  console.log(`Data layer: ${dataLayer}`);
  console.log('\nTo switch to SQLite: edit the "CHOOSE YOUR DATA LAYER" block in index.js');
  console.log('\nDependency chain:');
  console.log('  index.js (Composition Root)');
  console.log('    → makeInMemoryTasksRepository() or makeSqliteTasksRepository(db)');
  console.log('    → createTasksService({ tasksRepo, usersRepo })');
  console.log('    → createTasksController({ tasksService })');
  console.log('    → makeTasksRouter({ tasksController })');
  console.log('    → app.use(\'/api/v1/tasks\', tasksRouter)');
  console.log('\nSeeded users:');
  console.log('  alice@example.com / admin1234  (admin)');
  console.log('  bob@example.com   / member1234 (member)');
});
