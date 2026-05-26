# Express.js SR Interview Course — Progress

## Goal
Prepare for a Senior Node.js / Express.js engineering interview.
Building a Task Management REST API progressively across 12 modules.

## Stack
- Express 5 (ESM, `"type": "module"`)
- Zod validation
- JWT auth (jsonwebtoken + bcryptjs)
- SQLite (better-sqlite3) as real DB option
- In-memory stores for fast iteration
- Vitest + Supertest (Module 10 — upcoming)

## How to Run Any Module
```bash
npm run m01   # port 3001 — Express Fundamentals
npm run m02   # port 3002 — Middleware
npm run m03   # port 3003 — Routing Architecture
npm run m04   # port 3004 — Layered Architecture
npm run m05   # port 3005 — Validation (Zod)
npm run m06   # port 3006 — Auth & Authorization (JWT + RBAC)
npm run m07   # port 3007 — Repository Pattern + DI
npm run m08   # port 3008 — Security
npm run m09   # port 3009 — Logging & Observability
npm run m10   # port 3010 — Testing (run `npm test` instead)
npm run m11   # port 3011 — Production Readiness
npm test      # run all tests
npm run test:m14   # run module-14 challenge tests only
```

---

## Completed Modules

### ✅ Module 01 — Express Fundamentals (`src/module-01/`)
- req/res lifecycle
- HTTP methods: GET, POST, PUT, PATCH, DELETE
- Route parameters vs query strings
- Body parsing (why `express.json()` is required)
- Correct HTTP status codes (200, 201, 204, 400, 401, 403, 404, 409, 422, 500)
- Route matching order gotcha (`/users/me` must come before `/users/:id`)
- Express 4 vs Express 5 differences

📄 Docs: `docs/module-01-fundamentals.md`

---

### ✅ Module 02 — Middleware Deep Dive (`src/module-02/`)
- Middleware pipeline: `(req, res, next) => void`
- `next()` vs `next(err)` — what each does
- Error middleware: must have exactly 4 params
- Middleware ordering — why it matters
- Custom middleware: request logger, auth check, request ID
- Third-party: morgan, helmet, cors
- `app.use()` vs `app.get()` scoping

📄 Docs: `docs/module-02-middleware.md`

---

### ✅ Module 03 — Routing Architecture (`src/module-03/`)
- `express.Router()` — mini Express apps
- Modular route files organized by domain
- API versioning via URL prefix (`/api/v1`, `/api/v2`)
- `router.param()` — fetch resource once, share across all handlers
- RESTful naming conventions (plural nouns, no verbs in paths)
- In-memory store (preview of Repository Pattern)
- Full Task Management CRUD API introduced

📄 Docs: `docs/module-03-routing.md`

---

### ✅ Module 04 — Layered Architecture (`src/module-04/`)
- **Routes → Controllers → Services → Repositories**
- Routes: pure wiring, nothing else
- Controllers: HTTP adapter (parse req, call service, send res)
- Services: business logic, no HTTP knowledge, no DB access
- Repositories: data access only
- Custom AppError hierarchy: `NotFoundError`, `ValidationError`, `ConflictError`, `ForbiddenError`, `UnauthorizedError`
- Error propagation: service throws → Express 5 catches → error handler formats
- Business rule example: `done → todo` status revert blocked in service

📄 Docs: `docs/module-04-layered-architecture.md`

---

### ✅ Module 05 — Validation & Error Handling (`src/module-05/`)
- Zod schema-first validation
- `z.parse()` vs `z.safeParse()` — why middleware uses safeParse
- Generic `validate(schema)` middleware — runs before controller
- Schemas: `listTasksSchema`, `createTaskSchema`, `updateTaskSchema`, `taskIdSchema`
- `z.coerce.number()` — essential for query string numbers (always strings)
- `z.string().trim()` — transform during parse, not after
- `z.enum()` with custom error messages
- `.refine()` — cross-field validation (PATCH body must have ≥1 field)
- `req.validated` instead of `req.body` — explicit signal data is clean
- 400 vs 422: malformed JSON vs semantic validation failure
- Services stripped of format validation — only business rules remain

📄 Docs: `docs/module-05-validation.md`

---

### ✅ Module 06 — Authentication & Authorization (`src/module-06/`)
- JWT structure: header.payload.signature
- Access token (15min) + Refresh token (7d) pattern
- `authenticate` middleware: verifies JWT, attaches `req.user`
- `authorize(...roles)` middleware: RBAC role check
- bcrypt password hashing (cost factor 12)
- Generic login error — prevents user enumeration
- Refresh token rotation with reuse detection
- `algorithms: ['HS256']` in `jwt.verify()` — blocks `alg:none` attack
- Dummy bcrypt comparison on failed email lookup — prevents timing attacks
- Token store (in-memory Map, would be Redis in prod)

Seeded users:
- `alice@example.com` / `admin1234` (admin)
- `bob@example.com` / `member1234` (member)

📄 Docs: `docs/module-06-auth.md`

---

### ✅ Module 07 — Repository Pattern & Dependency Injection (`src/module-07/`)
- Repository interface: `{ findAll, findById, create, update, remove }`
- Two implementations per entity: `makeInMemoryTasksRepository()` and `makeSqliteTasksRepository(db)`
- Services as factory functions: `createTasksService({ tasksRepo, usersRepo })`
- Controllers as factory functions: `createTasksController({ tasksService })`
- Routes as factory functions: `makeTasksRouter({ tasksController })`
- **Composition Root** in `index.js` — only file that knows concrete implementations
- SQLite with better-sqlite3: prepared statements, WAL mode, FK constraints
- `snake_case` → `camelCase` column mapping in repository (service never sees SQL names)
- Switch in-memory → SQLite by editing 5 lines in `index.js` only

📄 Docs: `docs/module-07-repository-pattern.md`

---

### ✅ Module 08 — Security (`src/module-08/`)
- `validateEnv()` — crash-fast on missing secrets in production
- `cors(corsOptions)` — origin allowlist pattern (not `cors()` wide open)
- `helmet(helmetOptions)` — 15 headers, each explained: CSP, HSTS, X-Frame-Options, etc.
- Node 20+ `--env-file=.env` — no dotenv package needed; concept + dotenv fallback for older Node
- Three rate limiters: `globalLimiter` (100/min), `writeLimiter` (30/min), `authLimiter` (10/15min)
- `requestId` middleware — `X-Request-Id` on every response (foundation for Module 09 logging)
- Input sanitization: why Zod + prepared statements is sufficient for JSON APIs
- OWASP Top 10 mapped to Express patterns
- `TooManyRequestsError` added to AppError hierarchy
- Rate limiter applied in routes (auth) and inline before router (writes) — correct placement
- In-memory store limitation: why Redis is required for multi-instance production deployments

📄 Docs: `docs/module-08-security.md`

---

## Remaining Modules

### ✅ Module 09 — Logging & Observability (`src/module-09/`)
- Pino structured logger: JSON in production, pino-pretty in dev
- Log levels: trace/debug/info/warn/error/fatal — rules for each
- `pino.child({ requestId })` — bind context once, correlate all downstream logs
- `requestLogger` middleware replaces morgan — structured fields, level by status code
- `res.on('finish')` — correct event for logging response duration
- Logger injected into services via parameter (not imported) — keeps services testable
- `noopLog` default — services work in unit tests without logger setup
- Business event logging in `auth.service.js` with `req.log` passed from controller
- Pino redaction: `authorization`, `password`, `token` fields auto-censored
- Error handler: 4xx → warn, 5xx → error, unexpected → error with full stack
- Log to stdout (not files) — production architecture explained
- Log sampling pattern for high-traffic (advanced, documented)

📄 Docs: `docs/module-09-logging.md`

### ✅ Module 10 — Testing (`src/module-10/`)
- **62 tests passing** — 4 test files, 0 failures
- `createApp()` factory pattern — the key to testable Express apps (no `listen()` in app.js)
- Optional repo injection: `createApp({ tasksRepo, usersRepo })` for full isolation
- **Unit tests** (`__tests__/unit/`) — fake repositories via DI, no mocking library needed
- **Integration tests** (`__tests__/integration/`) — supertest wraps app, real bcrypt/JWT
- `vi.mock('bcryptjs')` + `vi.mock('jsonwebtoken')` — mock external libs, not your own code
- Counter in jwt mock (`mock-token-N:userId:role`) — prevents same-string token collision
- `makeLogSpy()` pattern — inject spy logger, assert on `.warn.mock.calls`
- Rate limiter `skip: () => isTest` — prevents test suite from triggering 429s
- `jti: randomUUID()` added to JWT payload — fixes same-second token collision in rotation
- Tests found 2 real bugs: missing `validate()` on logout, `jti` missing from createTokenPair
- `beforeEach` fresh repo for unit tests, `beforeAll` fresh app for integration tests

📄 Docs: `docs/module-10-testing.md`

### ✅ Module 11 — Production Readiness (`src/module-11/`)
- `registerShutdownHandlers(server)` — SIGTERM/SIGINT drain in-flight requests before exit
- `.unref()` on force-exit timer — doesn't block clean exit when drain succeeds
- `unhandledRejection` + `uncaughtException` → log fatal + `process.exit(1)`
- `/health/live` — liveness probe: process alive? Returns 200 always (never check external deps)
- `/health/ready` — readiness probe: all deps healthy? Returns 200 or 503
- `Promise.allSettled(checks)` — parallel dep checks, partial failure still reports all results
- Health endpoints mounted BEFORE rate limiters (probes must never get 429)
- `compression()` middleware — gzip for responses > 1KB, `Vary: Accept-Encoding` confirms active
- `pm2.config.cjs` — `.cjs` extension (PM2 doesn't support ESM config)
- `instances: 'max'` cluster mode — one worker per CPU core
- `process.send('ready')` — PM2 waits for this before routing traffic to new worker
- `kill_timeout: 5000` — PM2 waits 5s for SIGTERM before SIGKILL
- `cluster.js` — shows how PM2 cluster works under the hood (primary + workers)
- Shared state problem: in-memory limiters broken in cluster → Redis required

📄 Docs: `docs/module-11-production.md`

### ✅ Module 12 — SR Interview Prep Q&A (`docs/module-12-sr-interview.md`)
- 15 sections covering all 11 modules in Q&A format
- Every question answered at SR depth (not just "what" but "why" and "trade-offs")
- Express 4 vs 5 comparison with code examples
- Architecture trade-off scenarios: scaling, multi-tenancy, sessions vs JWT, monolith vs microservices
- "What would you do differently?" — Redis, TypeScript, migrations, distributed tracing, OpenAPI
- 10 common SR code review mistakes with before/after examples
- Quick reference: all key patterns on one page

📄 Docs: `docs/module-12-sr-interview.md`

---

### ✅ Module 15 — TypeScript (`src/module-15/`)
Full TypeScript port of the Module 10 app. Covers every Express-TypeScript pattern a SR engineer is expected to know.

```bash
npm run m15        # port 3015
npm run typecheck  # tsc --noEmit — zero errors
```

Key TypeScript patterns taught (each annotated in source with `// TS PATTERN:`):

| Pattern | File |
|---------|------|
| `tsconfig.json` for Node.js ESM | `tsconfig.json` |
| Module augmentation (`req.user`, `req.id`, `req.validated`) | `types/express.d.ts` |
| Repository interfaces — structural typing for DI | `repositories/types.ts` |
| `z.infer<typeof schema>` — schema IS the type | `schemas/tasks.schema.ts` |
| `RequestHandler` / `ErrorRequestHandler` types | `middleware/*.ts` |
| `unknown` in catch blocks — not `any` | `middleware/errorHandler.ts` |
| `instanceof` narrowing in error handlers | `middleware/errorHandler.ts`, `middleware/authenticate.ts` |
| Strict null checks — `Task \| null` forces caller to handle | `repositories/tasks.repository.ts` |
| `ReturnType<typeof fn>` — derive type from factory | `services/*.ts` |
| `as const` — narrow string to literal type | `config/auth.config.ts` |
| `typeof` to derive type from value | `config/auth.config.ts` |
| Typed JWT payload (no implicit `any`) | `middleware/authenticate.ts` |
| `NonNullable<T>` + type guard helper | `middleware/authenticate.ts` |
| Zod v4 API (`error` not `errorMap`, no `required_error`) | `schemas/tasks.schema.ts` |

📄 Docs: `docs/module-15-typescript.md`

---

### ✅ Module 14 — Interview Coding Challenges (`src/module-14/`)

10 senior-level coding challenges. Each is HackerRank-style with starter code, test cases, and hidden answer sections.

| # | Challenge | Difficulty | Topics |
|---|-----------|------------|--------|
| 1 | Idempotency Key Middleware | Medium | Middleware, HTTP, Caching |
| 2 | JWT Security Audit (5 bugs) | Medium | Auth, JWT, bcrypt, Timing Attacks |
| 3 | Cursor-Based Pagination | Medium | REST API Design, SQL |
| 4 | Promise Pool | Hard | Async, Event Loop, Concurrency |
| 5 | Fix the N+1 Query | Medium | SQL, Repository Pattern |
| 6 | Sliding Window Rate Limiter | Hard | Redis, Lua, Distributed Systems |
| 7 | Cache-Aside + Stampede Protection | Hard | Redis, Caching, Concurrency |
| 8 | Write Tests for Broken Service | Hard | Vitest, DI, Fake Repos |
| 9 | Memory Leak Hunt (3 leaks) | Hard | Node.js Memory, EventEmitter |
| 10 | Circuit Breaker | Hard | State Machines, Resilience |

Starter code with test suites pre-written for challenges 4, 8, and 10.

```bash
npm run test:m14   # run all module-14 tests
```

📄 Docs: `docs/module-14-interview-challenges.md`

---

## Architecture Built Across Modules

```
src/module-08/             ← Most complete version
├── index.js               ← COMPOSITION ROOT + security stack ordering
├── config/
│   ├── auth.config.js
│   ├── cors.config.js     ← origin allowlist
│   └── env.js             ← validateEnv() + fail-fast pattern
├── errors/AppError.js     ← AppError hierarchy + TooManyRequestsError
├── middleware/
│   ├── validate.js
│   ├── authenticate.js
│   ├── authorize.js
│   ├── errorHandler.js    ← handles CORS errors too
│   ├── rateLimiter.js     ← globalLimiter + authLimiter + writeLimiter
│   ├── helmetConfig.js    ← headers deep-dive
│   └── sanitize.js        ← requestId + sanitization explanation
├── repositories/
├── services/
├── controllers/
├── schemas/
└── routes/
    ├── auth.routes.js     ← authLimiter applied on login/register/refresh
    └── v1/tasks.routes.js
```

```
src/module-07/             ← Repository Pattern reference
├── index.js               ← COMPOSITION ROOT — wires everything
├── config/auth.config.js
├── database/sqlite.js     ← SQLite setup + schema migrations
├── errors/AppError.js     ← AppError hierarchy
├── middleware/
│   ├── validate.js        ← generic Zod validation
│   ├── authenticate.js    ← JWT verification → req.user
│   ├── authorize.js       ← RBAC role check
│   └── errorHandler.js
├── repositories/          ← interface + 2 implementations each
│   ├── tasks.repository.js
│   ├── users.repository.js
│   └── tokens.repository.js
├── services/              ← factory functions, receive repos via DI
│   ├── tasks.service.js
│   └── auth.service.js
├── controllers/           ← factory functions, receive services via DI
│   ├── tasks.controller.js
│   └── auth.controller.js
├── schemas/               ← Zod schemas per endpoint
│   ├── auth.schema.js
│   └── tasks.schema.js
└── routes/                ← factory functions, receive controllers via DI
    ├── auth.routes.js
    └── v1/tasks.routes.js
```

## Key SR-Level Concepts Covered

| Concept | Module |
|---------|--------|
| Middleware pipeline mental model | 02 |
| Route matching order gotcha | 01, 03 |
| `next()` vs `next(err)` | 02 |
| 4-param error middleware | 02 |
| `express.Router()` + versioning | 03 |
| `router.param()` for deduplication | 03 |
| Routes → Controllers → Services → Repositories | 04 |
| Services have zero HTTP knowledge | 04, 07 |
| AppError hierarchy + centralized handler | 04, 05 |
| Zod `safeParse` + `validate` middleware | 05 |
| `z.coerce.number()` for query strings | 05 |
| 400 vs 422 distinction | 05 |
| JWT access + refresh token pattern | 06 |
| Refresh token rotation + reuse detection | 06 |
| `algorithms: ['HS256']` in jwt.verify | 06 |
| Generic login error (timing attack) | 06 |
| Repository interface + DI | 07 |
| Composition Root | 07 |
| Prepared statements + WAL mode | 07 |
| Column name mapping (snake → camel) | 07 |
| `validateEnv()` crash-fast pattern | 08 |
| CORS allowlist vs `cors()` wide open | 08 |
| Helmet header explanations (CSP, HSTS, X-Frame) | 08 |
| Node 20+ `--env-file` (no dotenv needed) | 08 |
| Three-tier rate limiting (global / write / auth) | 08 |
| In-memory limiter broken on multi-instance → Redis | 08 |
| Zod + prepared statements = sufficient sanitization | 08 |
| OWASP Top 10 mapped to Express patterns | 08 |
| `X-Request-Id` per-request correlation header | 08 |
| Pino vs Winston — why Pino is faster | 09 |
| `pino.child({ requestId })` — bind once, correlate everywhere | 09 |
| Log level selection rules (4xx=warn, 5xx=error) | 09 |
| Logger injected into services via parameter (not imported) | 09 |
| `noopLog` pattern for testable services | 09 |
| `createApp()` factory — testable Express apps | 10 |
| Fake repository pattern (DI without mocks) | 10 |
| `vi.mock()` for external libs (bcrypt, jwt) | 10 |
| `vi.fn()` log spy — assert on business events | 10 |
| Rate limiter `skip: () => isTest` | 10 |
| `jti` claim — unique token identity | 10 |
| `beforeEach` vs `beforeAll` — isolation strategy | 10 |
| Graceful shutdown — SIGTERM drain pattern | 11 |
| Liveness vs readiness probe distinction | 11 |
| Health endpoints before rate limiters | 11 |
| `.unref()` on shutdown timer | 11 |
| `process.send('ready')` — PM2 traffic routing | 11 |
| Cluster shared-state problem → Redis | 11 |
| `compression()` threshold + `Vary: Accept-Encoding` | 11 |
| Pino redaction — censor secrets before write | 09 |
| Log to stdout, not files — production reasoning | 09 |
| Express 4 vs 5 async error handling difference | 12 |
| Sessions vs JWT trade-offs (revocation, scaling) | 12 |
| Liveness vs readiness probe mistake (checking DB in liveness) | 12 |
| N+1 query pattern — detection and fix | 12 |
| Multi-tenancy architecture options (row / schema / DB) | 12 |
| When NOT to use microservices | 12 |
