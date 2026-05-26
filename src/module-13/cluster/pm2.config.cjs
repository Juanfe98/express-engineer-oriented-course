// =============================================================================
// PM2 ECOSYSTEM FILE — Production Process Management
// =============================================================================
// PM2 is a production process manager for Node.js.
// It handles: clustering, auto-restart on crash, log management, monitoring.
//
// USAGE:
//   pm2 start ecosystem.config.cjs          — start all apps
//   pm2 reload ecosystem.config.cjs         — zero-downtime reload
//   pm2 stop all                            — stop all processes
//   pm2 logs                                — tail logs
//   pm2 monit                               — live monitoring dashboard
//   pm2 startup                             — generate systemd/init.d startup script
//   pm2 save                                — persist current process list
//
// CLUSTER MODE vs FORK MODE:
//   fork    — single process, easier to debug
//   cluster — multiple processes sharing one port (like Node.js cluster module)
//
// Note: This file uses .cjs extension because PM2 doesn't support ESM config files.
// The app itself can still use ESM ("type": "module").
// =============================================================================

module.exports = {
  apps: [
    {
      name: 'express-course-m11',
      script: 'src/module-11/index.js',

      // cluster mode: spawn one worker per CPU core
      // Each worker is a full Node.js process — true parallelism for CPU-bound work
      // For I/O-bound apps (most Express APIs), 2x CPU count can work too
      instances: 'max',   // or: 2, 4, or a specific number
      exec_mode: 'cluster',

      // Environment variables per deployment environment
      env: {
        NODE_ENV: 'development',
        PORT: 3011,
        LOG_LEVEL: 'debug',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3011,
        LOG_LEVEL: 'info',
        // Secrets come from a secrets manager in real prod — not hardcoded here
      },

      // Auto-restart policy
      watch: false,                // don't watch files (use CI/CD to deploy)
      max_memory_restart: '500M',  // restart if memory exceeds 500MB (memory leak guard)
      restart_delay: 4000,         // wait 4s before restarting a crashed process

      // Log management (PM2 rotates these logs)
      out_file: './logs/app-out.log',
      error_file: './logs/app-error.log',
      merge_logs: true,            // combine logs from all cluster instances

      // Graceful shutdown
      kill_timeout: 5000,          // wait 5s for SIGTERM before SIGKILL
      listen_timeout: 3000,        // wait 3s for process to emit 'ready' signal
      shutdown_with_message: true, // send shutdown message to app (can use process.on('message'))

      // Zero-downtime reload behavior
      // `pm2 reload` sends SIGTERM to one worker, waits for it to drain,
      // then starts a new worker, before moving to the next old worker.
      // All existing connections finish before the old worker exits.
    },
  ],
};
