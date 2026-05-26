# Module 09 — Logging & Observability

## What This Module Adds

Module 08 had `morgan('dev')` — unstructured strings, useless in production.  
Module 09 replaces it with Pino: structured JSON logs with request correlation.

```
New files:
  logger/index.js              ← Pino setup: levels, redaction, pino-pretty in dev
  middleware/requestLogger.js  ← replaces morgan, creates child logger per request
```

```
Updated files:
  middleware/errorHandler.js   ← uses req.log / logger, logs 4xx as warn, 5xx as error
  services/auth.service.js     ← logs business events, accepts optional log parameter
  controllers/auth.controller.js ← passes req.log to service calls
```

---

## 1. Why Structured Logging?

```js
// console.log / morgan — unstructured string
"GET /api/v1/tasks 200 12ms"

// Pino — structured JSON
{
  "level": 30,
  "time": 1716652800000,
  "requestId": "a1b2c3d4-...",
  "userId": 1,
  "method": "GET",
  "url": "/api/v1/tasks",
  "statusCode": 200,
  "duration": 12,
  "msg": "request completed"
}
```

With structured logs you can:
- Filter: `all 500s in the last hour`
- Trace: `every log line for requestId=a1b2c3d4`
- Alert: `p99 duration > 500ms`
- Correlate: `all errors from userId=42`

With string logs you can only `grep` — and grep doesn't scale.

---

## 2. Pino Setup

```js
// logger/index.js
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),

  transport: isDev
    ? { target: 'pino-pretty', options: { colorize: true } }
    : undefined,  // production: raw JSON to stdout

  redact: {
    paths: ['req.headers.authorization', 'body.password', '*.token', '*.refreshToken'],
    censor: '[Redacted]',
  },
});
```

### pino-pretty — Dev Only

| Environment | Output | Why |
|-------------|--------|-----|
| Development | pino-pretty (colored, human-readable) | Developer UX |
| Production | Raw JSON | Log aggregators (Datadog, CloudWatch) expect JSON |

**Never use pino-pretty in production** — it's synchronous, slow, and breaks JSON ingestion.

---

## 3. Log Levels

```
trace  10   fine-grained: loop iterations, DB query params
debug  20   coarse: function entry/exit, branch taken
info   30   normal operations: request done, user logged in
warn   40   unexpected but recoverable: deprecated API, retry
error  50   operation failed: DB down, external API error
fatal  60   crash imminent: process.exit() about to be called
```

### Level Rules

| Situation | Level |
|-----------|-------|
| Request completed 2xx | `info` |
| Request completed 4xx | `warn` |
| Request completed 5xx | `error` |
| Operational AppError | `warn` |
| Unhandled / unexpected error | `error` with full stack |
| Startup, shutdown | `info` |
| Debug details in dev | `debug` |
| Process crash | `fatal` |

Production: `LOG_LEVEL=info` — trace/debug never written.  
Incident debugging: `LOG_LEVEL=debug` — enable temporarily, revert after.

---

## 4. Child Logger Pattern — Request Correlation

This is the key pattern of this module.

```js
// requestLogger middleware
req.log = logger.child({
  requestId,
  userId: req.user?.userId,
});
```

A child logger is a new logger instance with extra fields **permanently bound**.  
Every call on `req.log` automatically includes `requestId` and `userId`.

```js
// Anywhere downstream — no need to pass requestId manually
req.log.info({ taskId: 5 }, 'task created');
// → { "requestId": "a1b2c3d4", "userId": 1, "taskId": 5, "msg": "task created" }

req.log.warn({ email }, 'login failed');
// → { "requestId": "a1b2c3d4", "email": "alice@...", "msg": "login failed" }
```

When a bug is reported with a requestId, you can find every log line from that request:
```bash
cat app.log | grep "a1b2c3d4"
# → startup, request received, service call, response — full trace
```

---

## 5. Logging Business Events in Services

Services log **business events** — not HTTP details (those belong in `requestLogger`).

```js
// auth.service.js — what to log
log.info({ userId: user.id, role: user.role }, 'user registered');
log.warn({ email }, 'login failed — invalid credentials');
log.warn('refresh attempt with unknown token — possible token reuse attack');
log.error({ userId: payload.userId }, 'refresh token valid but user not found');
```

### Passing the Logger via DI

The service does NOT import the logger. It receives it as a parameter:

```js
// service — accepts optional log parameter
const login = async ({ email, password }, log = noopLog) => { ... };

// controller — passes req.log (child with requestId bound)
login: async (req, res) => {
  const result = await authService.login(req.validated.body, req.log);
  res.json(result);
},
```

**Why not import logger directly into the service?**
```js
// DON'T DO THIS
import { logger } from '../logger/index.js';  // hardcoded dependency

// DO THIS
const login = async ({ email, password }, log = noopLog) => { ... }  // injected
```

With an injected logger:
- Unit tests pass a spy: `log.warn = jest.fn()` — verify what was logged
- Unit tests pass `noopLog` — no output, no setup
- The service has no import-time side effects

---

## 6. What NOT to Log

```js
// NEVER — leaks credentials to log aggregators, S3 buckets, Splunk
log.info({ password: req.body.password }, 'login attempt');
log.info({ token: refreshToken }, 'refreshing token');
console.log(process.env);  // logs ALL env vars including secrets

// FINE — email is not a secret (it's a username)
log.warn({ email }, 'login failed');

// FINE — userId is an internal identifier, not a credential
log.info({ userId: user.id }, 'user logged in');
```

### Pino Redaction as Safety Net

```js
redact: {
  paths: ['req.headers.authorization', 'body.password', '*.token'],
  censor: '[Redacted]',
}
```

Even if a callsite accidentally logs `{ body }` where body contains a password,  
pino replaces it with `[Redacted]` before writing. Defence in depth.

---

## 7. Request Logger vs Morgan

```js
// morgan
app.use(morgan('dev'));
// → "GET /api/v1/tasks 200 12 ms - 254"   ← one string, no fields

// requestLogger (this module)
app.use(requestLogger);
// → { "requestId":"...", "method":"GET", "url":"...", "statusCode":200, "duration":12, "msg":"request completed" }
```

### Log Level Based on Status Code

```js
const level = res.statusCode >= 500 ? 'error'
            : res.statusCode >= 400 ? 'warn'
            : 'info';
req.log[level]({ ... }, 'request completed');
```

Lets you set alerts on `level=error` count without parsing status codes separately.

### `res.on('finish')` — Why This Event?

```
Request in  →  handler runs  →  res.send()  →  'finish' event  →  log
```

`res.on('finish')` fires after the response is flushed to the network.  
This is the correct place to log duration — not before `res.send()`.

---

## 8. Error Handler Logging

```js
// Operational (AppError) — expected client error → warn
if (err.statusCode >= 500) {
  log.error({ err }, 'application error');
} else {
  log.warn({ type: err.name, status: err.statusCode }, err.message);
}

// Truly unexpected → error with full stack
log.error({ err }, 'unhandled error');
```

`{ err }` — passing the Error object to pino: pino serializes `.message`, `.stack`, `.name` automatically via its built-in error serializer.

---

## 9. Production Logging Architecture

```
Node.js process
  → writes JSON to stdout
  → stdout captured by Docker / systemd / PM2
  → shipped to log aggregator (Datadog, CloudWatch, Grafana Loki)
  → aggregator indexes JSON fields
  → you query: level=error AND env=production AND time>now-1h
```

**Never write logs to files in production** — disk fills up, rotation is fragile,  
and containerized apps don't have persistent storage. Always log to stdout.

---

## 10. Log Sampling (Advanced)

At very high request volumes (10k+ req/s), logging every request is expensive.  
Solution: log a sample of successful requests, all errors.

```js
// Example: log 10% of 2xx, 100% of 4xx/5xx
res.on('finish', () => {
  if (res.statusCode < 400 && Math.random() > 0.1) return; // skip 90% of successes
  req.log[level]({ method, url, statusCode, duration }, 'request completed');
});
```

Not implemented here (low traffic course API) but important to know for SR interviews.

---

## SR Interview Questions

**Q: Why replace morgan with structured logging?**  
A: morgan outputs strings. In production you need queryable structured data — filter all 500s in the last hour, trace a specific request by ID, alert on p99 latency. You can't do that with strings.

**Q: What's a child logger and why use it?**  
A: `logger.child({ requestId })` creates a new logger that prepends `requestId` to every log call automatically. Without it, you'd have to pass `requestId` to every function that logs — error-prone and verbose. Bind context once at the request boundary, use everywhere.

**Q: Where should the logger live in a layered architecture?**  
A: The root logger is a singleton in `logger/index.js`. Controllers extract `req.log` (child with requestId) and pass it to services as a parameter — not imported. This keeps services testable: pass a spy in tests, `noopLog` for isolation.

**Q: What log level for a 404 response?**  
A: `warn`. 404 is unexpected from the server's perspective (client asked for something that doesn't exist) but not a server failure. 5xx = `error`, 4xx = `warn`, 2xx = `info`.

**Q: Why log to stdout, not a file?**  
A: Containers don't have persistent storage. File rotation is fragile and hard to configure consistently. Log aggregators (Datadog, CloudWatch) are designed to ingest from stdout. Let the infrastructure handle shipping — your app's job is to emit structured JSON.

**Q: How does pino stay fast?**  
A: Async I/O — log writes happen in a separate thread via `worker_threads`. The hot path (request handler) never blocks on I/O. Winston formats synchronously; pino delegates formatting to a transport worker. At 10k req/s, this difference matters.
