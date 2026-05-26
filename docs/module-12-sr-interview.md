# Module 12 — SR Interview Prep Q&A

Complete reference for a Senior Node.js / Express.js interview. Covers all 11 modules. Each section maps to real interview questions with answer depth expected at the SR level.

---

## Table of Contents

1. [Express Fundamentals](#1-express-fundamentals)
2. [Middleware Pipeline](#2-middleware-pipeline)
3. [Routing Architecture](#3-routing-architecture)
4. [Layered Architecture](#4-layered-architecture)
5. [Validation & Error Handling](#5-validation--error-handling)
6. [Authentication & Authorization](#6-authentication--authorization)
7. [Repository Pattern & Dependency Injection](#7-repository-pattern--dependency-injection)
8. [Security](#8-security)
9. [Logging & Observability](#9-logging--observability)
10. [Testing Strategy](#10-testing-strategy)
11. [Production Readiness](#11-production-readiness)
12. [Express 4 vs Express 5](#12-express-4-vs-express-5)
13. [Architecture Trade-off Scenarios](#13-architecture-trade-off-scenarios)
14. [What Would You Do Differently?](#14-what-would-you-do-differently)
15. [Common SR Code Review Mistakes](#15-common-sr-code-review-mistakes)

---

## 1. Express Fundamentals

**Q: Walk me through the Express request/response lifecycle.**

Every incoming HTTP request passes through the Express middleware chain in registration order. Each middleware function receives `(req, res, next)`. Calling `next()` passes control forward; calling `res.send()` / `res.json()` ends the cycle. If no middleware sends a response, the client hangs. Express 5 wraps async middleware in try/catch — unhandled rejections automatically call `next(err)`.

```
Request → middleware 1 → middleware 2 → route handler → response
                                            ↓ if throws
                                     error middleware (4 params)
```

**Q: What HTTP status codes should a REST API use and when?**

| Code | Meaning | When |
|------|---------|------|
| 200 | OK | GET, PUT, PATCH success |
| 201 | Created | POST creates resource |
| 204 | No Content | DELETE success, no body |
| 400 | Bad Request | Malformed JSON, wrong content-type |
| 401 | Unauthorized | Missing or invalid token |
| 403 | Forbidden | Valid token, insufficient permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate email, version conflict |
| 422 | Unprocessable Entity | Structurally valid JSON, semantic validation failure |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unhandled exception |

Key distinctions:
- 400 vs 422: 400 = can't parse the request; 422 = parsed but validation failed
- 401 vs 403: 401 = who are you? 403 = I know who you are, but no

**Q: Why does `/users/me` need to be registered before `/users/:id`?**

Express matches routes in registration order. `:id` matches any string, including `"me"`. If `/users/:id` is first, `GET /users/me` hits the `:id` route with `id = "me"` — then `findById("me")` returns 404 or throws. Put static routes before parameterized ones.

**Q: Why is `express.json()` required?**

HTTP delivers bodies as raw byte streams. Without `express.json()`, `req.body` is `undefined`. The middleware reads the stream, calls `JSON.parse()`, and attaches the result to `req.body`. It also checks `Content-Type: application/json` — sends 400 if header is wrong.

---

## 2. Middleware Pipeline

**Q: What's the difference between `next()` and `next(err)`?**

- `next()` — passes control to the next **regular** middleware in the chain
- `next(err)` — skips all regular middleware and jumps to the nearest **error** middleware (4-param function)

Express identifies error middleware by arity: `(err, req, res, next)`. Missing the fourth parameter means Express won't treat it as an error handler.

**Q: What does middleware ordering determine?**

Execution order. Middleware registered first runs first. Critical implications:
- `express.json()` must come before any route handler that reads `req.body`
- Auth middleware must run before protected routes
- Rate limiters must come after health endpoints (or use `skip`)
- Error handler must be **last** — otherwise it never receives errors

**Q: How does Express 5 change async error handling vs Express 4?**

Express 4: async errors must be caught manually and passed to `next(err)`:
```js
// Express 4 — required pattern
router.get('/tasks', async (req, res, next) => {
  try {
    const tasks = await tasksService.findAll();
    res.json(tasks);
  } catch (err) {
    next(err); // mandatory — uncaught rejection crashes Node 15+
  }
});
```

Express 5: wraps async middleware automatically:
```js
// Express 5 — rejection calls next(err) automatically
router.get('/tasks', async (req, res) => {
  const tasks = await tasksService.findAll();
  res.json(tasks);
});
```

This reduces boilerplate significantly but the behavior difference is subtle — interviewers test this.

**Q: When would you write a custom middleware vs using a library?**

Custom: request ID generation, auth checks, tenant resolution, audit logging, feature flags — anything business-specific.  
Library: CORS, security headers, compression, rate limiting, body parsing — solved problems with security implications where community maintenance matters.

---

## 3. Routing Architecture

**Q: What is `express.Router()` and why use it?**

`Router()` creates a mini Express application: its own middleware stack and route handlers. Benefits:
- Modular route files organized by domain
- Middleware scoped to a router doesn't affect others
- Can be mounted at any prefix: `app.use('/api/v1/tasks', tasksRouter)`
- Enables API versioning without touching existing routes

**Q: How do you implement API versioning?**

URL prefix versioning is the most common in REST APIs:

```js
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);
```

Alternative strategies: `Accept-Version` header, `Accept: application/vnd.api+json; version=2` content negotiation. URL prefix wins for discoverability and cacheability.

**Q: What is `router.param()` and what problem does it solve?**

Runs a callback whenever a named route parameter appears — once, before any route handler. Solves duplication: instead of `findTaskById()` in every handler that uses `:taskId`, define it once:

```js
router.param('taskId', async (req, res, next, taskId) => {
  const task = await tasksRepo.findById(taskId);
  if (!task) throw new NotFoundError('Task not found');
  req.task = task;
  next();
});

router.get('/:taskId', (req, res) => res.json(req.task));       // task already fetched
router.patch('/:taskId', (req, res) => { /* req.task available */ });
router.delete('/:taskId', (req, res) => { /* req.task available */ });
```

**Q: RESTful naming conventions?**

- Plural nouns for collections: `/tasks`, `/users`, not `/task`, `/getUser`
- No verbs in paths: `/tasks/:id/complete` not `/completeTask/:id`
- Hierarchy for relationships: `/users/:id/tasks`
- Actions that don't map to CRUD: use noun-like names or POST: `POST /auth/refresh`

---

## 4. Layered Architecture

**Q: Explain the Routes → Controllers → Services → Repositories pattern.**

| Layer | Responsibility | Knows about |
|-------|---------------|-------------|
| Routes | Wire URL + method to controller | HTTP verbs, URL params |
| Controllers | HTTP adapter: parse req, call service, format res | HTTP (req/res), service interface |
| Services | Business logic, orchestration | Domain objects, repositories |
| Repositories | Data access only | DB/storage, data mapping |

Key rule: **each layer knows only the layer below it**. Services have zero HTTP knowledge — they never touch `req` or `res`. Repositories have zero business logic — no validation, no auth checks.

**Q: Why should services have no HTTP knowledge?**

Services become reusable across contexts: REST API, CLI scripts, cron jobs, gRPC handlers, GraphQL resolvers. If a service takes `req`, it's coupled to Express. If it takes domain arguments, it can be called from anywhere.

```js
// Bad — coupled to HTTP
async function createTask(req) {
  const { title } = req.body;
  if (req.user.role !== 'admin') throw new Error('forbidden');
}

// Good — pure domain
async function createTask({ title, userId, userRole }) {
  if (userRole !== 'admin') throw new ForbiddenError('Insufficient permissions');
}
```

**Q: How should errors propagate through layers?**

Services throw typed domain errors (`NotFoundError`, `ForbiddenError`). Controllers don't catch — they let Express 5 propagate automatically. The centralized error handler in middleware catches everything, formats it consistently:

```js
// error handler pattern
(err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  logger.error({ err }, 'unexpected error');
  res.status(500).json({ error: 'Internal server error' });
}
```

Never leak stack traces to clients in production.

---

## 5. Validation & Error Handling

**Q: Why use Zod's `safeParse` in middleware instead of `parse`?**

`parse` throws on failure — would need try/catch in every middleware.  
`safeParse` returns `{ success, data, error }` — cleaner flow without try/catch in the middleware itself. The middleware handles the error case uniformly:

```js
const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({ body: req.body, params: req.params, query: req.query });
  if (!result.success) {
    return next(new ValidationError(result.error.issues));
  }
  req.validated = result.data;
  next();
};
```

**Q: Why `req.validated` instead of using `req.body` directly in controllers?**

Explicit signal: data in `req.validated` is guaranteed clean, typed, and transformed. Data in `req.body` is raw user input. Controllers that use `req.body` bypass validation silently — no compiler catches it. Using `req.validated` makes the contract visible.

**Q: Why `z.coerce.number()` for query string parameters?**

HTTP query strings are always strings. `?page=2` gives `req.query.page === "2"` (string). `z.number()` would fail; `z.coerce.number()` calls `Number("2")` first, then validates. Same applies to boolean query params.

**Q: What's the difference between 400 and 422?**

- 400 Bad Request: request is malformed — can't parse it. Example: invalid JSON syntax, wrong Content-Type, missing required header.
- 422 Unprocessable Entity: request is syntactically valid (parsed OK) but semantically wrong. Example: `{ "status": "invalid_value" }` — valid JSON, but `invalid_value` isn't an allowed enum.

Using 400 for everything loses information. 422 tells clients their data is structurally sound but logically wrong.

**Q: How do you handle cross-field validation with Zod?**

`.refine()` on the schema level:

```js
const updateTaskSchema = z.object({
  title: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field required for PATCH' }
);
```

For dependent field validation (e.g., `endDate` must be after `startDate`), `.superRefine()` gives access to all field values and lets you add errors to specific fields.

---

## 6. Authentication & Authorization

**Q: Explain the JWT access + refresh token pattern.**

| Token | Lifetime | Storage | Purpose |
|-------|----------|---------|---------|
| Access token | 15 min | Memory / Authorization header | Authenticate requests |
| Refresh token | 7 days | HttpOnly cookie | Get new access tokens |

Flow:
```
Login → { accessToken (15m), refreshToken (7d) }
Request → Authorization: Bearer <accessToken>
Token expires → POST /auth/refresh → new { accessToken, refreshToken }
Logout → invalidate refreshToken in store
```

Short access token lifetime limits damage from theft — attacker gets at most 15 minutes without the refresh token.

**Q: What is refresh token rotation and why does reuse detection matter?**

Rotation: every `/auth/refresh` call invalidates the old refresh token and issues a new one. Stateless refresh tokens can't be invalidated, so rotation requires a token store (in-memory Map, Redis in production).

Reuse detection: if old refresh token is presented again after rotation, it means either the client has a bug or the token was stolen. Invalidate ALL tokens for that user immediately — forces re-login.

```js
const stored = tokensRepo.findByToken(refreshToken);
if (!stored) {
  // Token not in store — either expired or was already used (reuse!)
  // Find user's tokens by userId and revoke all of them
  tokensRepo.revokeAllForUser(userId);
  throw new UnauthorizedError('Token reuse detected');
}
```

**Q: What security holes does `algorithms: ['HS256']` in `jwt.verify()` close?**

Without the `algorithms` option, an attacker can forge tokens with `alg: "none"` — the signature is ignored entirely. By explicitly allowlisting `['HS256']`, any token claiming a different algorithm is rejected before verification.

**Q: How do you prevent timing attacks on login?**

Never reveal which part failed. Both "email not found" and "wrong password" return the same generic message. More critically: always run bcrypt.compare even when email doesn't exist — otherwise a timing difference reveals valid emails:

```js
const user = await usersRepo.findByEmail(email);
const dummyHash = '$2b$12$invalidhashstring'; // bcrypt-format dummy

// Always run compare — prevents timing oracle
const isValid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
if (!user || !isValid) throw new UnauthorizedError('Invalid credentials');
```

**Q: Why cost factor 12 for bcrypt?**

bcrypt's work factor is exponential: cost 12 = 2^12 iterations. Should take ~250ms on your server. Too low (< 10) = fast to brute-force. Too high (> 14) = DoS risk (100 concurrent logins × 500ms = server saturation). Benchmark on your hardware and choose the highest cost that fits within your response time budget.

---

## 7. Repository Pattern & Dependency Injection

**Q: What problem does the Repository pattern solve?**

Decouples business logic from data access. Services work against an interface — they never import database libraries. Swapping SQLite for PostgreSQL means rewriting the repository, not the service.

```js
// Repository interface (implicit in JS, explicit in TypeScript)
{
  findAll: (filters) => Promise<Task[]>,
  findById: (id) => Promise<Task | null>,
  create: (data) => Promise<Task>,
  update: (id, data) => Promise<Task>,
  remove: (id) => Promise<void>,
}
```

**Q: What is a Composition Root and why does it matter?**

Single place in the application that assembles all concrete dependencies. Only the Composition Root knows which implementations to use. Everything else works against interfaces.

```js
// Composition Root (index.js) — only file that knows "SQLite"
const db = openDatabase();
const tasksRepo = makeSqliteTasksRepository(db);      // concrete
const tasksService = createTasksService({ tasksRepo }); // injected
const tasksController = createTasksController({ tasksService });
const app = createApp({ tasksController, ... });
```

Benefits: swap implementations in one place; test in isolation by injecting fakes; clear dependency graph.

**Q: Why factory functions instead of classes for services/repositories?**

In ESM JavaScript with closures, factory functions are idiomatic:
- No `this` binding issues
- Closed over dependencies (no `this.repo` = cleaner)
- Easier to test — call the factory with fake deps, get an isolated instance
- No inheritance chains to debug

Classes work too — choice is stylistic. The key is the DI pattern, not the syntax.

**Q: How do you handle `snake_case` columns from SQLite in camelCase JS code?**

Map in the repository layer — services never see SQL names:

```js
const mapRow = (row) => ({
  id: String(row.id),
  title: row.title,
  userId: row.user_id,        // snake → camel
  createdAt: row.created_at,  // snake → camel
});

const findAll = () => stmt.all().map(mapRow);
```

Services work with `task.userId` throughout. If the DB schema changes column names, only the repository mapping changes.

**Q: Why WAL mode for SQLite?**

WAL (Write-Ahead Log) allows concurrent reads while a write is in progress. Default journal mode (DELETE) locks the entire file for any write, blocking all readers. For a REST API with concurrent requests, WAL dramatically improves throughput. Enable with:

```js
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON'); // enforce referential integrity
```

---

## 8. Security

**Q: What does `validateEnv()` at startup accomplish?**

Fail-fast: crash immediately in production if required env vars are missing. The alternative is discovering missing `JWT_SECRET` when the first user tries to log in — a production incident, not a startup error.

```js
const validateEnv = () => {
  const required = ['JWT_SECRET', 'JWT_REFRESH_SECRET'];
  if (process.env.NODE_ENV === 'production') {
    const missing = required.filter(k => !process.env[k]);
    if (missing.length) throw new Error(`Missing env vars: ${missing.join(', ')}`);
  }
};
```

**Q: Why `cors()` with no options is dangerous?**

`cors()` with no config sets `Access-Control-Allow-Origin: *` — any domain can make browser requests to your API, including malicious sites. Use an allowlist:

```js
const allowedOrigins = new Set(['https://app.example.com', 'http://localhost:3000']);
cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) callback(null, true);
    else callback(new Error('CORS: origin not allowed'));
  }
})
```

`!origin` allows server-to-server requests (curl, Postman) which have no Origin header.

**Q: What security headers does Helmet provide? Name the important ones.**

| Header | What it does |
|--------|-------------|
| `Content-Security-Policy` | Controls where resources (scripts, styles, images) can load from. Blocks XSS by whitelisting origins. |
| `Strict-Transport-Security` | Forces HTTPS for `max-age` seconds. Prevents protocol downgrade attacks. |
| `X-Frame-Options: DENY` | Prevents clickjacking — page can't be embedded in an iframe. |
| `X-Content-Type-Options: nosniff` | Prevents MIME sniffing — browser trusts declared Content-Type. |
| `Referrer-Policy: no-referrer` | Stops sending the Referer header — prevents leaking internal URLs. |
| `X-XSS-Protection: 0` | Disables old browser XSS filter (set to 0 because the filter itself had bugs). CSP replaces it. |

**Q: Why three rate limiters instead of one?**

Different endpoints have different attack surfaces:

| Limiter | Target | Limit | Why |
|---------|--------|-------|-----|
| `globalLimiter` | All routes | 100/min | General abuse, prevents scraping |
| `authLimiter` | Login, register, refresh | 10/15min | Brute-force prevention |
| `writeLimiter` | POST/PUT/PATCH/DELETE | 30/min | Expensive operations, spam |

One global limiter at 100/min doesn't protect login (100 password attempts per minute per IP is enough to brute-force a PIN-based password).

**Q: Does Zod validation replace SQL injection protection?**

For JSON APIs using parameterized queries (prepared statements), yes. Zod validates shape and type. Prepared statements prevent SQL injection by separating query structure from values. Together they're sufficient. You'd add additional sanitization for:
- HTML rendering (use a template engine's escaping, not sanitization)
- File uploads (validate mime type, scan with antivirus)
- LDAP/NoSQL operators (different injection vectors)

---

## 9. Logging & Observability

**Q: Why Pino over Winston?**

Pino is ~5x faster than Winston. It uses async logging (writes to a worker thread) and JSON serialization with zero-cost field access. At 10,000+ req/sec, logger overhead is measurable. Winston is synchronous by default.

Key Pino advantages:
- JSON output without `JSON.stringify` overhead (uses fast-json-stringify)
- `pino.child()` for context propagation
- Built-in redaction with path expressions
- `pino-pretty` for human-readable dev output

**Q: What log levels should you use and when?**

| Level | When |
|-------|------|
| `trace` | Per-loop iteration, high-frequency internal details. Disable in prod. |
| `debug` | Query results, intermediate computation. Enable to diagnose specific issues. |
| `info` | Normal business events: user registered, task created, server started. |
| `warn` | Recoverable issues: 4xx errors, retried operations, deprecated usage. |
| `error` | 5xx errors, unhandled exceptions, failed external calls. |
| `fatal` | Unrecoverable — log then `process.exit(1)`. |

Rule of thumb: 4xx = warn, 5xx = error.

**Q: How do you correlate logs for a single request?**

`pino.child({ requestId })` — creates a child logger with the requestId bound to every log line it emits. Attach to `req.log` in middleware, pass to services:

```js
// middleware
req.log = logger.child({ requestId, userId: req.user?.userId });

// controller
await tasksService.create({ title, userId }, { log: req.log });

// service
async function create(data, { log = noopLog } = {}) {
  log.info({ taskId: task.id }, 'task created');
}
```

In Kibana/Datadog: filter by `requestId` — get every log line for that one request, including DB queries, business events, and the final response time.

**Q: Why inject logger into services instead of importing it?**

Imported logger creates a hard dependency — unit tests must have Pino configured. Injected logger means unit tests pass `noopLog` (a silent logger object) and services work without any logger setup. Separation of concerns: services don't know about the logging infrastructure.

```js
const noopLog = {
  trace: () => {}, debug: () => {}, info: () => {},
  warn: () => {}, error: () => {}, fatal: () => {},
  child: () => noopLog,
};
```

**Q: What should you log to stdout vs stderr vs files?**

**Stdout only.** In containerized environments (Docker, Kubernetes), the container runtime captures stdout. A log aggregator (Fluentd, Datadog agent) ships it to your log platform. Writing to files inside a container creates ephemeral logs that disappear when the pod dies and complicates log rotation. `process.stdout` is reliable, consistent, and infrastructure-agnostic.

**Q: What is log redaction and why is it critical?**

Pino's redaction removes sensitive fields before the log line is written — it never reaches disk or log aggregators:

```js
redact: {
  paths: ['req.headers.authorization', 'body.password', '*.token', '*.refreshToken'],
  censor: '[Redacted]',
}
```

Without redaction: passwords and JWTs appear in plaintext in your log platform. Anyone with log access can impersonate users. Security audits flag unredacted credentials as critical findings.

---

## 10. Testing Strategy

**Q: What is the `createApp()` factory pattern and why does it matter?**

The single most important testability pattern for Express. `createApp()` returns a configured Express app without calling `app.listen()`. Tests import the factory, call it with fake dependencies, and wrap with `supertest` — no real server, no port conflicts, full isolation.

```js
// app.js
export function createApp({ tasksRepo, usersRepo } = {}) {
  const resolvedTasksRepo = tasksRepo ?? makeInMemoryTasksRepository();
  // ... wire everything
  return app; // no listen()
}

// index.js (thin wrapper)
const app = createApp();
app.listen(env.port);

// test
const app = createApp({
  tasksRepo: makeFakeTasksRepo([{ title: 'Test task', status: 'todo' }]),
});
const res = await request(app).get('/api/v1/tasks');
```

**Q: What's the difference between unit tests and integration tests in this context?**

| | Unit Tests | Integration Tests |
|---|-----------|------------------|
| What's real | Nothing (fake repos, mocked libs) | Everything (real bcrypt, real JWT, real Express) |
| Speed | < 1ms per test | ~50-200ms per test |
| What they verify | Business logic in isolation | HTTP layer, auth flow, full request path |
| Dependencies | `vi.mock()` for bcrypt/jwt | Real implementations |
| Repository | Fake (DI injected) | In-memory real repo |

Both are needed. Unit tests find logic bugs fast. Integration tests catch wiring bugs — missing middleware, wrong status codes, incorrect response shapes.

**Q: Why fake repositories instead of mocking the repository?**

A mock (`vi.fn()`) verifies call signatures — you assert `tasksRepo.findById` was called with `"123"`. A fake implements the interface with in-memory storage — it verifies behavior: "after calling `create()`, `findAll()` returns the new task." Fakes test actual behavior, not implementation details.

```js
const makeFakeTasksRepo = (initial = []) => {
  let tasks = [...initial];
  let nextId = initial.length + 1;
  return {
    findAll: (filters) => tasks.filter(t => !filters.status || t.status === filters.status),
    findById: (id) => tasks.find(t => t.id === id) ?? null,
    create: (data) => { const t = { id: String(nextId++), ...data }; tasks.push(t); return t; },
    update: (id, data) => { /* ... */ },
    remove: (id) => { tasks = tasks.filter(t => t.id !== id); },
  };
};
```

**Q: Why `vi.mock()` for bcrypt and jwt but not your own code?**

bcrypt is computationally expensive by design — real hashing in unit tests slows the suite from milliseconds to seconds. jwt.sign/verify in unit tests is fast but adds environment complexity (secrets). Mock external libraries you don't own. Don't mock your own code — if you mock `tasksService`, you're testing the mock, not the service.

**Q: How do you prevent rate limiters from breaking tests?**

Rate limiters are module-level singletons — their counters persist across test files in the same Vitest run. After 100 requests in one test file, the next file gets 429s.

Solution: `skip: () => process.env.NODE_ENV === 'test'` evaluated at module parse time. Vitest sets `NODE_ENV=test` before importing any module, so the skip function returns `true` for all limiter checks throughout the test run.

**Q: What is the `jti` claim in JWT and why was it added?**

`jti` (JWT ID) is a unique identifier for a token. Without it, two tokens created for the same user in the same second are byte-identical (same payload, same signature). This breaks refresh token rotation: both tokens look the same to the store, so reuse detection fires incorrectly.

```js
const createTokenPair = (payload) => ({
  accessToken: jwt.sign({ ...payload, jti: randomUUID() }, ACCESS_SECRET, { expiresIn: '15m' }),
  refreshToken: jwt.sign({ ...payload, jti: randomUUID() }, REFRESH_SECRET, { expiresIn: '7d' }),
});
```

Also useful in production: `jti` lets you revoke specific tokens without invalidating all tokens for a user.

---

## 11. Production Readiness

**Q: What is graceful shutdown and why does it matter in Kubernetes?**

Kubernetes sends SIGTERM before terminating a pod (during rolling deploys, scale-down, or eviction). Without a handler, Node.js exits immediately — all in-flight requests get connection reset errors.

Graceful shutdown:
1. Receive SIGTERM
2. `server.close()` — stop accepting new connections
3. Wait for in-flight requests to complete
4. Run cleanup (close DB, flush log buffers)
5. `process.exit(0)`

Without it: 100 in-flight requests → 100 client errors per deploy. With it: zero client-visible errors during rolling updates.

**Q: What's the difference between liveness and readiness probes?**

| | Liveness `/health/live` | Readiness `/health/ready` |
|---|------------------------|--------------------------|
| K8s action on failure | Restart the pod | Remove from load balancer |
| Should check DB? | Never | Always |
| Purpose | Is the process alive? | Can the process handle traffic? |

Merging them is a common mistake: if the DB goes down and the liveness probe checks DB → pod gets restarted. Restarting doesn't fix the DB. The pod should stay alive but offline until the DB recovers. Use readiness for external dependencies.

```js
// Liveness — only checks if event loop is responsive
app.get('/health/live', (req, res) => {
  res.json({ status: 'ok', uptime: Math.floor(process.uptime()) });
});

// Readiness — checks all critical dependencies
app.get('/health/ready', async (req, res) => {
  const results = await Promise.allSettled(checks.map(async (check) => {
    await check.fn();
    return { name: check.name, status: 'ok' };
  }));
  const allHealthy = results.every(r => r.status === 'fulfilled');
  res.status(allHealthy ? 200 : 503).json({ ... });
});
```

**Q: Why must health endpoints be mounted before rate limiters?**

Kubernetes probes every pod every few seconds. If the health endpoint gets rate-limited (429), Kubernetes sees a failing liveness probe and restarts a healthy pod. The pod is fine — the rate limiter lied to the orchestrator. Mount health endpoints before `app.use(globalLimiter)`.

**Q: Why does cluster mode break in-memory rate limiting?**

Each cluster worker is a separate OS process — no shared memory. Worker 1's `express-rate-limit` counter Map is invisible to Worker 2. With 8 workers and a 100 req/min limit, a client can make 800 requests before any worker fires the limit.

Solution: Redis as shared store via `rate-limit-redis`. The same applies to sessions, caches, and any other in-memory shared state.

**Q: What does `.unref()` do on the shutdown timeout?**

```js
setTimeout(() => { process.exit(1); }, 30_000).unref();
```

`.unref()` tells Node.js's event loop: "don't keep the process alive just because this timer is pending." Without `.unref()`: after all requests drain and `server.close()` fires `process.exit(0)`, the process would still stay alive for up to 30 seconds waiting for the force-exit timer. With `.unref()`: the timer exists as a safety net but doesn't block clean exit.

**Q: What does `process.send('ready')` do in PM2?**

PM2 cluster mode waits for this signal before routing traffic to a worker. Without it, PM2 routes immediately after forking — before `app.listen()` has bound to the port. During zero-downtime reload, this would send requests to a worker that isn't ready yet.

```js
app.listen(port, () => {
  logger.info({ port }, 'server listening');
  if (process.send) process.send('ready'); // typeof process.send === 'function' only under PM2
});
```

**Q: Why `pm2.config.cjs` instead of `.js`?**

The project uses `"type": "module"` in package.json — all `.js` files are treated as ESM. PM2's config loader uses `require()` (CommonJS). ESM files can't be `require()`'d. The `.cjs` extension forces CommonJS parsing regardless of `"type": "module"`.

---

## 12. Express 4 vs Express 5

| Feature | Express 4 | Express 5 |
|---------|-----------|-----------|
| Async error handling | Manual `try/catch` + `next(err)` | Automatic — rejected Promise calls `next(err)` |
| Router method signatures | Loose | Stricter — `router.param()` callback signature changed |
| Wildcard routes | `*` matches everything | Must use `(.*)` or explicit patterns |
| `req.query` | Not parsed strictly | Better parsing, rejects invalid params |
| `res.json()` | `circular-json` workaround needed | Built-in circular reference detection |
| Status | Stable since 2014 | Stable since 2024 |

Most important difference for SR interviews: **async error propagation**. In Express 4, forgetting `try/catch` in an async handler means the rejection goes unhandled (Node 15+: process crash). In Express 5, it's handled automatically.

```js
// Express 4 — forgetting try/catch is a bug
app.get('/tasks', async (req, res, next) => {
  try {
    const tasks = await db.query('SELECT * FROM tasks');
    res.json(tasks);
  } catch (err) {
    next(err); // MUST do this
  }
});

// Express 5 — rejection is forwarded automatically
app.get('/tasks', async (req, res) => {
  const tasks = await db.query('SELECT * FROM tasks'); // throws → next(err)
  res.json(tasks);
});
```

---

## 13. Architecture Trade-off Scenarios

**Scenario: "Our API is getting hammered. What do you look at first?"**

Systematic approach:
1. **Identify the bottleneck**: Is it CPU (compute-bound), memory, I/O (DB queries), or network? Use `node --inspect` + clinic.js / flame graphs.
2. **DB queries**: N+1 queries are the most common culprit. Check query counts with slow query logs.
3. **Missing indexes**: `EXPLAIN QUERY PLAN` in SQLite, `EXPLAIN ANALYZE` in PostgreSQL.
4. **Connection pool exhaustion**: If DB connections are maxed, new requests wait. Check pool metrics.
5. **Rate limit tuning**: Are legitimate users being limited?
6. **Horizontal scaling**: If CPU is maxed per instance, add instances (cluster mode or k8s HPA).
7. **Caching**: Hot read paths — can results be cached in Redis?

**Scenario: "Should we use sessions or JWTs?"**

| | Sessions | JWTs |
|---|----------|------|
| State | Server-side (DB/Redis) | Client-side (stateless) |
| Revocation | Instant (delete from store) | Requires refresh token store |
| Horizontal scaling | Requires shared session store | Scales trivially |
| Payload size | Session ID only (~32 bytes) | Claims payload (~200-500 bytes) |
| Logout | Guaranteed | Best-effort (until expiry) |

SR answer: JWTs win for microservices (each service validates locally). Sessions win for monoliths with instant revocation requirements (e.g., banking). The "JWTs are stateless and need no DB" claim is partially false if you implement refresh token rotation — you need a token store anyway.

**Scenario: "We need to add multi-tenancy. What changes?"**

1. **Data isolation**: Row-level (shared DB with `tenant_id` column + RLS) vs schema-level vs DB-level. Row-level is simplest; DB-level is most isolated.
2. **Auth layer**: Add `tenantId` to JWT payload. Add `authorize({ tenantId: req.user.tenantId })` guard to all routes.
3. **Repository layer**: All queries gain a `tenantId` filter — one missed query is a data breach.
4. **Rate limiting**: Per-tenant limits, not global. One tenant's traffic shouldn't starve others.
5. **Logging**: Add `tenantId` to every log line via child logger.

**Scenario: "How would you migrate from in-memory to PostgreSQL?"**

With the Repository pattern already in place:
1. Write `makePostgresTasksRepository(pool)` implementing the same interface
2. Change one line in Composition Root: `makeInMemoryTasksRepository()` → `makePostgresTasksRepository(pool)`
3. Services and controllers: zero changes
4. Write migration tests against the new repo implementation

Without the Repository pattern: search-and-replace database calls across services, update tests, debug logic mixed with SQL. The pattern earns its complexity at exactly this moment.

**Scenario: "Should we use microservices?"**

SR answer: start with a well-structured monolith. The Repository pattern, layered architecture, and DI we built are exactly the right foundation. When you actually need to scale a specific domain independently (and you'll know when), extract that domain into a service — the clean interfaces make it tractable.

Microservices costs: distributed tracing, network latency, distributed transactions (saga pattern or 2PC), service discovery, more complex deployments. These are real costs. "We might need to scale" is not enough justification to pay them upfront.

---

## 14. What Would You Do Differently?

**"What would you add to this codebase before shipping to production?"**

1. **TypeScript** — the biggest safety net. Catches missing `await`, wrong function signatures, missing fields. The repository interface becomes explicit.

2. **Database migrations** — Knex, Drizzle, or Prisma Migrate. Versioned, reversible schema changes. Never run raw SQL against production manually.

3. **Redis** — rate limiter store, refresh token store, session cache. In-memory implementations break in cluster mode and don't survive restarts.

4. **Distributed tracing** — OpenTelemetry spans across services. `requestId` is request-level; traces are operation-level (span each DB query, each external call).

5. **CI/CD pipeline** — run tests, typecheck, and linting on every PR. Block merges on failure.

6. **Secret rotation** — JWT secrets should be rotatable without downtime. Keep current + previous secret, accept tokens from both during rotation window.

7. **API documentation** — OpenAPI/Swagger spec generated from Zod schemas (zod-to-openapi). Clients shouldn't read source code to understand the API.

8. **Pagination cursor-based** — offset pagination breaks under concurrent inserts. Cursor-based (`WHERE id > lastId LIMIT 20`) is stable.

**"What's the biggest mistake teams make with Express architecture?"**

Business logic in route handlers. Routes accumulate:
- Validation
- Auth checks  
- DB queries
- Emails
- Cache invalidation

It starts small and grows. After 6 months, handlers are 200 lines and untestable. The Layered Architecture pattern directly prevents this — but it requires discipline to enforce in code reviews.

**"What would you do about the in-memory token store?"**

Redis with TTL matching the token expiry. Key design:
```
SETEX refresh:${jti} 604800 ${userId}  ← 7 days
SMEMBERS user:${userId}:tokens          ← all active token JTIs for revoke-all
```

For reuse detection: when a refresh token is presented, `GET refresh:${jti}` — if null, token was already rotated or revoked. `DEL` on use, then `SET` new token. All operations are O(1).

---

## 15. Common SR Code Review Mistakes

These are what senior engineers look for in your code:

**1. Business logic in route handlers**
```js
// Bad
router.post('/tasks', async (req, res) => {
  if (req.body.status === 'done' && !req.body.completedAt) {
    req.body.completedAt = new Date();
  }
  const task = await db.prepare('INSERT INTO tasks...').run(req.body);
  res.json(task);
});
```
Put business rules in services, queries in repositories.

**2. Generic catch swallowing errors**
```js
try {
  await tasksService.create(data);
} catch (err) {
  res.status(500).json({ error: 'Something went wrong' }); // ← what went wrong?
}
```
Use typed errors. Let the centralized error handler format the response. Log the real error.

**3. JWT secret hardcoded or defaulted to weak string**
```js
jwt.sign(payload, process.env.JWT_SECRET || 'secret'); // ← "secret" in prod if env missing
```
`validateEnv()` prevents this. Never default secrets.

**4. `cors()` wide open**
```js
app.use(cors()); // Access-Control-Allow-Origin: *
```
Use an allowlist. The default is fine for public CDN content, not for an authenticated API.

**5. Missing `await` in async functions**
```js
const task = tasksRepo.findById(id); // Promise, not Task
if (!task) throw new NotFoundError(); // always throws — task is a Promise object (truthy)
```
TypeScript catches this. In JS, add `// @ts-check` or enable strict linting.

**6. N+1 queries**
```js
const tasks = await tasksRepo.findAll();
const enriched = await Promise.all(tasks.map(t => usersRepo.findById(t.userId)));
```
100 tasks = 101 queries. Use JOINs, or batch-fetch users with `WHERE id IN (...)`.

**7. Logging sensitive data**
```js
logger.info({ user }, 'login successful'); // logs entire user object, including passwordHash
```
Log IDs and non-sensitive fields only. Use Pino redaction for defense-in-depth.

**8. Not validating on logout**
```js
router.post('/auth/logout', authenticate, async (req, res) => {
  const { refreshToken } = req.body; // undefined if no validate middleware
  tokensRepo.remove(refreshToken);   // removes undefined — silently no-ops
  res.sendStatus(204);
});
```
Add `validate(logoutSchema)` before the handler. `req.validated.body.refreshToken` guarantees the field exists.

**9. Comparing dates without `new Date()`**
```js
if (task.dueDate < Date.now()) // comparing string vs number → always wrong
```
Always parse dates consistently. Store as ISO strings in DB, parse to `Date` in repository.

**10. Rate limiter after auth middleware**
```js
app.use(authenticate);    // authenticates first
app.use(authLimiter);     // too late — unauthenticated requests already processed
app.use(router);
```
Rate limiting must run before or at the same time as auth. Auth attacks (brute force) come from unauthenticated requests.

---

## Quick Reference — Key Patterns Summary

```
createApp() factory          → testable Express (no listen in app.js)
req.validated                → data is clean (never req.body in controllers)
noopLog default              → services testable without logger
router.param()               → fetch resource once, share across handlers
Composition Root             → only file that knows concrete implementations
fake repositories            → DI without mocking library
pino.child({ requestId })    → correlate all logs for one request
server.close() + .unref()    → graceful shutdown pattern
/health/live before limiters → K8s probe safety
jti: randomUUID()            → unique token identity, reuse detection
algorithms: ['HS256']        → blocks alg:none JWT attack
dummy bcrypt on bad email    → prevents timing oracle
skip: () => isTest           → rate limiter bypass in test suite
validateEnv() crash-fast     → missing secrets fail at startup, not runtime
```

---

*Built across Modules 01–11. Every pattern above has a working implementation in `src/`.*
