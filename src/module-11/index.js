// =============================================================================
// MODULE 11: Production Readiness — Entry Point
// =============================================================================
// Run: npm run m11
//
// What this adds to index.js:
//   1. server = app.listen(...)        → keep the server reference (needed for graceful shutdown)
//   2. registerShutdownHandlers(server) → SIGTERM/SIGINT drain in-flight requests
//   3. process.send('ready')           → signal PM2 that app is accepting traffic
// =============================================================================

import { validateEnv, env } from './config/env.js';
import { logger } from './logger/index.js';
import { createApp } from './app.js';
import { registerShutdownHandlers } from './shutdown/graceful.js';

validateEnv();

const app = createApp({
  // In a real app with SQLite or a real DB, you'd pass a readiness check:
  //
  // readinessChecks: [
  //   { name: 'database', fn: () => db.prepare('SELECT 1').get() },
  // ]
  //
  // For this module: no external deps, so readiness = liveness.
});

// Keep the server reference — required for graceful shutdown (server.close())
const server = app.listen(env.port, () => {
  logger.info(
    { port: env.port, env: env.nodeEnv, pid: process.pid },
    'Module 11 — Production Readiness started'
  );
  logger.info('Health: http://localhost:' + env.port + '/health/live');
  logger.info('Health: http://localhost:' + env.port + '/health/ready');
  logger.info('Seeded: alice@example.com/admin1234 (admin), bob@example.com/member1234 (member)');

  // Signal PM2/k8s that the process is ready to receive traffic.
  // PM2 waits for this before routing connections to this worker.
  if (process.send) process.send('ready');
});

// Register SIGTERM/SIGINT handlers — enables graceful shutdown.
// Pass cleanup functions as the second argument (close DB, flush logs, etc.)
registerShutdownHandlers(server, [
  // async () => { await db.close(); logger.info('database closed'); },
]);
