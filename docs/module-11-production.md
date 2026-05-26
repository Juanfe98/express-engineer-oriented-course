# Module 11 — Production Readiness

## What This Module Adds

```
New files:
  shutdown/graceful.js         ← SIGTERM/SIGINT graceful drain
  middleware/healthCheck.js    ← /health/live (liveness) + /health/ready (readiness)
  middleware/compression.js    ← gzip response compression
  cluster/pm2.config.cjs       ← PM2 ecosystem file (production process manager)
  cluster/cluster.js           ← Node.js cluster module (how PM2 works under the hood)
```

---

## 1. Graceful Shutdown

### The Problem Without It

```
Kubernetes sends SIGTERM
↓
Process killed immediately (default)
↓
100 in-flight requests → connection reset
↓
100 clients get errors
```

### The Solution

```js
const shutdown = async (signal) => {
  logger.info({ signal }, 'shutdown signal received — draining connections');

  // Stop accepting NEW connections
  // Existing requests finish their current response, then their connection closes
  server.close(async () => {
    // Run cleanup: close DB, flush log buffers, release external resources
    for (const fn of cleanupFns) await fn();
    logger.info('graceful shutdown complete');
    process.exit(0);
  });

  // Safety net: if requests don't drain within 30s, force exit
  setTimeout(() => {
    logger.error('shutdown timeout — forcing exit');
    process.exit(1);
  }, 30_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
```

### Signal Reference

| Signal | Sender | Meaning |
|--------|--------|---------|
| `SIGTERM` | Kubernetes, PM2, Docker stop, systemd | "Please stop gracefully" |
| `SIGINT` | Ctrl+C (terminal), some process managers | "Interrupt / stop now" |
| `SIGKILL` | Kubernetes (after grace period), `kill -9` | "Stop immediately, no handler runs" |

You can handle SIGTERM and SIGINT. You cannot handle SIGKILL.

### Kubernetes Rolling Deploy Sequence

```
1. k8s sends SIGTERM to old pod
2. old pod: stop accepting new requests
3. old pod: drain in-flight requests (up to terminationGracePeriodSeconds)
4. new pod: starts and passes readiness probe
5. k8s: routes new traffic to new pod
6. old pod: exits cleanly (or SIGKILL if timeout exceeded)
```

### `.unref()` on the Force-Exit Timer

```js
setTimeout(() => { process.exit(1); }, 30_000).unref();
```

`.unref()` tells the event loop: "don't keep the process alive just because this timer exists."  
Without it: even if all requests drain and `server.close()` fires, the process stays alive for 30 seconds waiting for the timer. With `.unref()`: the timer exists but doesn't prevent clean exit.

### Always Handle These

```js
// Unhandled promise rejections crash Node.js 15+ automatically, but be explicit:
process.on('unhandledRejection', (reason) => {
  logger.fatal({ reason }, 'unhandled promise rejection — exiting');
  process.exit(1);
});

// Uncaught sync exception — process is in unknown state, don't try to recover:
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception — exiting');
  process.exit(1);
});
```

---

## 2. Health Check Endpoints

### Two Probes, Two Jobs

| | `/health/live` | `/health/ready` |
|---|---|---|
| K8s probe type | Liveness | Readiness |
| On failure | Restart the container | Remove from load balancer |
| Should check | Can the process respond? | Are all dependencies healthy? |
| Checks DB | Never | Always |
| Response time | < 10ms | < 100ms |

### Liveness — Always Respond

```js
app.get('/health/live', (req, res) => {
  // If we reached here, event loop is running — that's the whole check
  res.json({ status: 'ok', uptime: Math.floor(process.uptime()) });
});
```

Never check external dependencies in liveness. If the DB is down, the pod shouldn't be restarted — it should be removed from traffic (readiness). A restart won't fix an external DB failure.

### Readiness — Check All Critical Dependencies

```js
app.get('/health/ready', async (req, res) => {
  const results = await Promise.allSettled(checks.map(async (check) => {
    await check.fn(); // throws if dependency is unhealthy
    return { name: check.name, status: 'ok' };
  }));

  const allHealthy = results.every((r) => r.status === 'fulfilled');
  res.status(allHealthy ? 200 : 503).json({ ... });
});
```

503 Service Unavailable → k8s removes pod from Service endpoints → load balancer stops sending traffic → pod is not killed but just idle until deps recover.

### Always Mount Health Checks Before Auth/Rate Limiting

```js
// Health probes must respond even under load or during startup
app.get('/health/live',  makeLivenessHandler());   // ← before globalLimiter
app.get('/health/ready', makeReadinessHandler());   // ← before auth
app.use(globalLimiter);  // ← rate limiting after health
```

If a liveness probe gets rate-limited (429), k8s restarts a healthy pod unnecessarily.

### Kubernetes Probe Config

```yaml
livenessProbe:
  httpGet:
    path: /health/live
    port: 3011
  initialDelaySeconds: 5    # wait before first check (app startup time)
  periodSeconds: 10
  failureThreshold: 3        # restart after 3 consecutive failures

readinessProbe:
  httpGet:
    path: /health/ready
    port: 3011
  initialDelaySeconds: 5
  periodSeconds: 5
  failureThreshold: 2        # remove from rotation after 2 failures
```

---

## 3. Response Compression

```js
import compression from 'compression';

app.use(compression({
  threshold: 1024,  // only compress responses > 1KB
  level: 6,         // 1=fastest, 9=best ratio, 6=balanced
}));
```

### How It Works

```
Client:  GET /api/v1/tasks
         Accept-Encoding: gzip, br

Server:  Content-Encoding: gzip
         Vary: Accept-Encoding
         [gzip-compressed JSON body]

Client:  decompresses transparently
```

### When It Fires

| Situation | Compressed? |
|-----------|-------------|
| Response > 1KB, JSON | Yes |
| Response < 1KB | No (threshold) |
| JPEG, PNG, MP4 | No (already compressed) |
| `Cache-Control: no-transform` in request | No (client opt-out) |

### Brotli vs Gzip

Brotli (`br`) compresses ~20-26% smaller than gzip for text. Node.js `compression` package uses zlib (gzip/deflate). For Brotli in Node.js, use `shrink-ray-current` or handle at the reverse proxy level.

### Production Tip: Let nginx Handle It

```nginx
gzip on;
gzip_types application/json;
gzip_min_length 1024;
brotli on;  # nginx brotli module
```

Offloading compression to nginx frees Node.js CPU and allows hardware-accelerated Brotli. Set `NODE_COMPRESSION=false` in your app when a proxy handles it.

---

## 4. PM2 — Production Process Manager

PM2 gives you:
- **Cluster mode**: N workers sharing one port (uses all CPU cores)
- **Auto-restart**: restarts crashed workers automatically
- **Zero-downtime reload**: `pm2 reload` rolls workers one by one
- **Log management**: rotates log files, merges cluster logs
- **Monitoring**: `pm2 monit` live dashboard

### `pm2.config.cjs` — Not `.js`

PM2 doesn't support ESM config files. The `.cjs` extension forces CommonJS parsing even in projects with `"type": "module"`.

### Key Config Fields

```js
module.exports = {
  apps: [{
    script: 'src/module-11/index.js',
    instances: 'max',    // one worker per CPU core
    exec_mode: 'cluster',

    kill_timeout: 5000,              // wait 5s for SIGTERM before SIGKILL
    listen_timeout: 3000,            // wait 3s for 'ready' signal from worker
    shutdown_with_message: true,     // enable process.send('ready')
  }]
};
```

### `process.send('ready')` — Readiness Signal

```js
// In index.js, after app.listen callback:
app.listen(env.port, () => {
  if (process.send) process.send('ready');
});
```

PM2 waits for this signal before routing traffic to a new worker.  
Without it: PM2 routes traffic immediately after fork, before the server is listening.

### Zero-Downtime Reload

```
pm2 reload ecosystem.config.cjs
↓
Worker 1: receives SIGTERM → drains → exits
New Worker 1: starts → emits 'ready' → receives traffic
Worker 2: receives SIGTERM → drains → exits
New Worker 2: starts → emits 'ready' → receives traffic
...
```

Traffic never fully stops. This is rolling update at the process level.

---

## 5. Node.js Cluster Module — How PM2 Cluster Works

```
Primary process (non-blocking, just manages)
├── fork() × N workers (N = CPU cores)
├── OS distributes connections across workers (round-robin)
└── monitors workers → cluster.on('exit') → fork() new one

Worker 1 ─── full Express app ─── handles requests
Worker 2 ─── full Express app ─── handles requests
Worker N ─── full Express app ─── handles requests
```

### The Shared State Problem

Each worker is a **separate process** — no shared memory:

```
Worker 1: in-memory rate limiter = 99 requests
Worker 2: in-memory rate limiter = 99 requests
→ client can make 99 × N requests before any limiter fires
```

Anything shared across workers must use an external store:

| Resource | Solution |
|----------|----------|
| Rate limiter | Redis (rate-limit-redis) |
| Session store | Redis |
| Cache | Redis |
| Logs | stdout → log aggregator |
| Uploads | S3, not local disk |

---

## Startup Sequence (Production)

```
1. validateEnv()               — crash if secrets missing
2. createApp()                 — wire all dependencies
3. app.listen(port, callback)  — bind to port
4.   callback fires:
       logger.info(...)        — log startup info
       process.send('ready')   — signal PM2 to route traffic
5. registerShutdownHandlers(server) — register SIGTERM/SIGINT
```

---

## SR Interview Questions

**Q: What is graceful shutdown and why does it matter?**  
A: When a process receives SIGTERM, it calls `server.close()` to stop accepting new connections, waits for in-flight requests to complete, runs cleanup (close DB, flush buffers), then exits. Without it, SIGTERM kills in-flight requests mid-response, clients get connection reset errors, and database transactions are abandoned.

**Q: What's the difference between liveness and readiness probes?**  
A: Liveness checks if the process is alive (can it respond at all?). On failure, k8s restarts the pod. Readiness checks if the pod is ready to handle traffic (are all dependencies healthy?). On failure, k8s removes the pod from the load balancer rotation but does NOT restart it. Merging them causes unnecessary pod restarts when an external dependency is down.

**Q: Why mount health endpoints before rate limiters?**  
A: Kubernetes probes the health endpoint on every pod every few seconds. If the probe gets rate-limited (429), k8s sees a failing liveness check and restarts a healthy pod. Health probes are infrastructure, not user traffic — they must bypass rate limiting.

**Q: How does PM2 achieve zero-downtime reload?**  
A: `pm2 reload` sends SIGTERM to workers one at a time. Each old worker drains in-flight requests, then exits. A new worker starts, emits `process.send('ready')`, and PM2 routes traffic to it before terminating the next old worker. Traffic continues flowing throughout.

**Q: Why does cluster mode break in-memory rate limiting?**  
A: Each worker is a separate process — no shared memory. Worker 1's in-memory Map is invisible to Worker 2. If the limit is 100 req/min and there are 8 workers, a client can make 800 requests before any single worker fires. Use Redis for shared rate limit state across workers.

**Q: What does `.unref()` do on the shutdown timer?**  
A: `.unref()` tells Node.js's event loop not to keep the process alive just because this timer is pending. Without it, even after all connections drain and `server.close()` fires, the process stays alive 30 seconds waiting for the force-exit timer to fire. With `.unref()`, the timer exists for safety but doesn't prevent clean exit after `process.exit(0)` runs.
