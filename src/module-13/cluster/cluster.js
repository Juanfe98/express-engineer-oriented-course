// =============================================================================
// NODE.JS CLUSTER MODULE — How PM2 Cluster Mode Works Under the Hood
// =============================================================================
// This file shows what PM2's cluster mode does internally.
// You don't run this directly — use PM2 in production.
// Understanding it is important for SR interviews.
//
// Node.js is single-threaded. One process uses one CPU core.
// The cluster module lets you spawn multiple worker processes
// that all share the same port via the OS's SO_REUSEPORT or master-process routing.
//
// ARCHITECTURE:
//
//   Primary process
//   ├── does NOT handle requests
//   ├── forks N worker processes
//   ├── monitors workers (restarts crashed ones)
//   └── distributes incoming connections to workers (round-robin by default)
//
//   Worker 1 (full Express app)
//   Worker 2 (full Express app)
//   Worker N (full Express app)
//
// SHARED STATE PROBLEM:
//   Each worker is a separate process — they do NOT share memory.
//   In-memory rate limiters, in-memory session stores, in-memory caches
//   are NOT shared across workers. Worker 1's Map is not visible to Worker 2.
//   → Use Redis for anything that must be shared (rate limits, sessions, caches).
//
// Run: node src/module-11/cluster/cluster.js
// (educational — use PM2 in real production)
// =============================================================================

import cluster from 'cluster';
import os from 'os';
import { logger } from '../logger/index.js';

const NUM_WORKERS = os.availableParallelism?.() ?? os.cpus().length;

if (cluster.isPrimary) {
  logger.info({ workers: NUM_WORKERS }, 'primary process — forking workers');

  for (let i = 0; i < NUM_WORKERS; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    if (signal) {
      logger.warn({ workerId: worker.id, signal }, 'worker killed by signal — not restarting');
    } else if (code !== 0) {
      logger.warn({ workerId: worker.id, code }, 'worker crashed — restarting');
      cluster.fork(); // restart crashed workers
    } else {
      logger.info({ workerId: worker.id }, 'worker exited cleanly');
    }
  });

  cluster.on('online', (worker) => {
    logger.info({ workerId: worker.id, pid: worker.process.pid }, 'worker online');
  });

} else {
  // Worker process: run the actual Express app
  // This import starts the server in each worker
  const { createApp } = await import('../app.js');
  const { env } = await import('../config/env.js');
  const { registerShutdownHandlers } = await import('../shutdown/graceful.js');

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, workerId: cluster.worker.id, pid: process.pid }, 'worker listening');

    // Signal PM2 / process manager that this worker is ready to receive traffic
    if (process.send) process.send('ready');
  });

  registerShutdownHandlers(server);
}
