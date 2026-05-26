// =============================================================================
// MODULE 06: Authentication & Authorization
// =============================================================================
// What this module adds on top of Module 05:
//   - POST /auth/register — create account, receive token pair
//   - POST /auth/login    — verify credentials, receive token pair
//   - POST /auth/refresh  — rotate refresh token, receive new pair
//   - POST /auth/logout   — revoke refresh token
//   - authenticate middleware — verifies JWT access token on every /api/v1/* route
//   - authorize middleware  — RBAC: only admins can DELETE tasks
//   - bcrypt password hashing in auth service
//   - Refresh token rotation (reuse detection)
//   - Generic "invalid credentials" error (no user enumeration)
//
// Seeded users:
//   alice@example.com / admin1234  (role: admin)
//   bob@example.com   / member1234 (role: member)
//
// Run: npm run m06
// =============================================================================

import express from 'express';
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors';
import router from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';
import { AppError } from './errors/AppError.js';

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', module: '06 - Auth & Authorization' });
});

app.use('/', router);

app.use((req, res, next) => {
  next(new AppError(`No route: ${req.method} ${req.path}`, 404));
});

app.use(errorHandler);

const PORT = process.env.PORT || 3006;

app.listen(PORT, () => {
  console.log(`\nModule 06 — Auth & Authorization → http://localhost:${PORT}`);
  console.log('\nSeeded users:');
  console.log('  alice@example.com / admin1234  (admin)');
  console.log('  bob@example.com   / member1234 (member)');
  console.log('\nPublic endpoints:');
  console.log('  POST /auth/register');
  console.log('  POST /auth/login');
  console.log('  POST /auth/refresh');
  console.log('  POST /auth/logout    (needs valid access token)');
  console.log('\nProtected endpoints (need Authorization: Bearer <token>):');
  console.log('  GET    /v1/tasks     (any authenticated user)');
  console.log('  POST   /v1/tasks     (any authenticated user)');
  console.log('  PATCH  /v1/tasks/:id (any authenticated user)');
  console.log('  DELETE /v1/tasks/:id (admin only → 403 for members)');
});
