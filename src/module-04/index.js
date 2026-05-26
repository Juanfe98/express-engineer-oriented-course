// =============================================================================
// MODULE 04: Layered Architecture
// =============================================================================
// What this file teaches:
//   - Routes → Controllers → Services → Repositories
//   - Custom AppError hierarchy (NotFoundError, ValidationError, etc.)
//   - Services enforce business rules (not controllers, not routes)
//   - Repositories are the only layer that touches the data store
//   - Error propagation: service throws → Express 5 catches → error handler formats
//
// Same API as Module 03 — same endpoints, same data.
// What changed: the code is now organized into proper layers.
//
// Key insight: routes/v1/tasks.routes.js is now 10 lines of pure routing.
// All the complexity is in the right place.
//
// Run: node src/module-04/index.js  (or: npm run m04)
// =============================================================================

import express from 'express';
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors';
import apiRouter from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';
import { AppError } from './errors/AppError.js';

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.use('/api', apiRouter);

// 404 for unmatched routes — use AppError so the error handler formats it cleanly
app.use((req, res, next) => {
  next(new AppError(`No route: ${req.method} ${req.path}`, 404));
});

app.use(errorHandler);

const PORT = process.env.PORT || 3004;

app.listen(PORT, () => {
  console.log(`\nModule 04 — Layered Architecture → http://localhost:${PORT}`);
  console.log('\nLayer breakdown:');
  console.log('  routes/          → pure routing (10 lines each)');
  console.log('  controllers/     → parse req, call service, send res');
  console.log('  services/        → business logic, no HTTP knowledge');
  console.log('  repositories/    → data access only');
  console.log('  errors/          → AppError hierarchy');
  console.log('\nInteresting tests:');
  console.log(`  # Create task assigned to user "1" (exists)`);
  console.log(`  POST /api/v1/tasks  body: { title, assignedTo: "1" }`);
  console.log(`  # Try assigning to non-existent user → 404 from SERVICE`);
  console.log(`  POST /api/v1/tasks  body: { title, assignedTo: "fake-id" }`);
  console.log(`  # Mark task done, then try reverting to todo → 400 business rule`);
  console.log(`  PATCH /api/v1/tasks/1  body: { status: "todo" }  (task 1 is "done")`);
});
