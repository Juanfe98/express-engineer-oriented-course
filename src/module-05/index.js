// =============================================================================
// MODULE 05: Validation & Error Handling
// =============================================================================
// What this module adds on top of Module 04:
//   - Zod schemas for all endpoints (schemas/)
//   - Generic validate() middleware (middleware/validate.js)
//   - All input validation moved OUT of services and INTO schemas
//   - Services now contain ONLY business rules
//   - Controllers read from req.validated (not raw req.body)
//   - Consistent API error format for all error types
//   - 422 for validation failures, 400 for bad JSON, 4xx/5xx for everything else
//
// Run: npm run m05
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
app.use(express.json()); // returns 400 for malformed JSON automatically

app.get('/health', (req, res) => {
  res.json({ status: 'ok', module: '05 - Validation', uptime: process.uptime() });
});

app.use('/api', apiRouter);

app.use((req, res, next) => {
  next(new AppError(`No route: ${req.method} ${req.path}`, 404));
});

app.use(errorHandler);

const PORT = process.env.PORT || 3005;

app.listen(PORT, () => {
  console.log(`\nModule 05 — Validation & Error Handling → http://localhost:${PORT}`);
  console.log('\nTest all validation cases:');
  console.log(`  # 422 — missing required title`);
  console.log(`  curl -X POST http://localhost:${PORT}/api/v1/tasks -H "Content-Type: application/json" -d '{"priority":"high"}'`);
  console.log(`  # 422 — multiple errors at once (empty title + invalid priority + invalid status)`);
  console.log(`  curl -X POST http://localhost:${PORT}/api/v1/tasks -H "Content-Type: application/json" -d '{"title":"","priority":"urgent","status":"pending"}'`);
  console.log(`  # 422 — invalid UUID for assignedTo`);
  console.log(`  curl -X POST http://localhost:${PORT}/api/v1/tasks -H "Content-Type: application/json" -d '{"title":"t","assignedTo":"not-a-uuid"}'`);
  console.log(`  # 404 — valid UUID but user doesn't exist (business rule, not Zod)`);
  console.log(`  curl -X POST http://localhost:${PORT}/api/v1/tasks -H "Content-Type: application/json" -d '{"title":"t","assignedTo":"00000000-0000-0000-0000-000000000000"}'`);
  console.log(`  # 422 — invalid query string`);
  console.log(`  curl "http://localhost:${PORT}/api/v1/tasks?status=invalid"`);
  console.log(`  # Pagination with coercion — page='2' → page=2 (number)`);
  console.log(`  curl "http://localhost:${PORT}/api/v1/tasks?page=2&limit=1"`);
  console.log(`  # 400 — malformed JSON`);
  console.log(`  curl -X POST http://localhost:${PORT}/api/v1/tasks -H "Content-Type: application/json" -d 'not json'`);
});
