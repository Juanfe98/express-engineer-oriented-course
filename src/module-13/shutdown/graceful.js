// =============================================================================
// GRACEFUL SHUTDOWN
// =============================================================================
// WHY:
//   Without graceful shutdown, SIGTERM kills the process immediately.
//   In-flight requests die mid-response. Database transactions are abandoned.
//   Clients get connection reset errors.
//
// WITH graceful shutdown:
//   1. Process receives SIGTERM (from Kubernetes, PM2, Docker, systemd)
//   2. Stop accepting new connections (server.close())
//   3. Wait for in-flight requests to complete
//   4. Close DB connections, flush logs, release resources
//   5. Exit cleanly
//
// SIGNALS:
//   SIGTERM  — "please stop" — sent by orchestrators (k8s, PM2, Docker stop)
//   SIGINT   — Ctrl+C in terminal — sent by the developer
//   Both should trigger the same graceful shutdown sequence.
//
// TIMEOUT:
//   If in-flight requests don't finish within the deadline, force-exit.
//   30 seconds is a common default — long enough for most requests,
//   short enough that the orchestrator doesn't give up and SIGKILL.
//
// UNCAUGHT EXCEPTIONS:
//   Log and exit. Do not try to recover — the process may be in an
//   inconsistent state. Let the process manager restart a fresh instance.
// =============================================================================

import { logger } from '../logger/index.js';

const SHUTDOWN_TIMEOUT_MS = 30_000; // 30 seconds

export function registerShutdownHandlers(server, cleanupFns = []) {
  let isShuttingDown = false;

  const shutdown = async (signal) => {
    // Prevent double-shutdown if both SIGTERM and SIGINT fire
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, 'shutdown signal received — draining connections');

    // Stop accepting new connections
    // Existing connections finish their current request, then close
    server.close(async (err) => {
      if (err) {
        logger.error({ err }, 'error closing HTTP server');
        process.exit(1);
      }

      // Run cleanup functions in sequence (close DB, flush logs, etc.)
      for (const fn of cleanupFns) {
        try {
          await fn();
        } catch (cleanupErr) {
          logger.error({ err: cleanupErr }, 'cleanup function failed');
        }
      }

      logger.info('graceful shutdown complete');
      process.exit(0);
    });

    // Force exit if requests take too long
    setTimeout(() => {
      logger.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'shutdown timeout — forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref(); // .unref() — don't keep process alive for this timer alone
  };

  // OS signals
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  // Unhandled promise rejection — log and exit (never silently swallow)
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason }, 'unhandled promise rejection — exiting');
    process.exit(1);
  });

  // Uncaught synchronous exception — same: log and exit
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'uncaught exception — exiting');
    process.exit(1);
  });

  logger.debug('shutdown handlers registered (SIGTERM, SIGINT, unhandledRejection, uncaughtException)');
}
