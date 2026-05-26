# Senior Node.js / Express.js Interview Course

A self-paced course that builds a production-grade Task Management REST API from scratch across 13 progressive modules, then tests your knowledge with 10 senior-level coding challenges.

**Goal:** pass a senior Node.js / Express.js technical interview.

---

## Prerequisites

- Node.js 20+ (`node --version`)
- npm 9+
- Docker or Redis installed locally (required for modules 13 and challenge 6/7)

```bash
# Verify
node --version   # v20.x or higher
npm --version    # 9.x or higher
```

---

## Setup

```bash
git clone <repo>
cd express-course
npm install
```

That's it. No `.env` file needed for modules 01–12. Module 13 requires Redis (see that module's section).

---

## How This Course Works

Each module is a self-contained Express app in `src/module-NN/`. Every module **adds one concept on top of the previous one** — the same Task Management API grows more production-ready with each step.

For each module:

1. **Read the doc** in `docs/module-NN-*.md` — explains the concepts and the "why"
2. **Read the source code** in `src/module-NN/` — fully commented, working implementation
3. **Run the server** with `npm run mNN` and hit the endpoints with curl or Postman
4. **Then close the file and re-implement it yourself** — that's how the concepts stick

The module docs are the primary learning material. The source code is the reference answer.

---

## Learning Path

Work through these in order. Each module depends on the previous.

---

### Module 01 — Express Fundamentals
**Time: ~2 hours**

The foundation. Understand this deeply before moving on — everything else builds on it.

```bash
npm run m01        # starts on port 3001
```

**What you'll learn:**
- What `app` actually is (an event emitter, a function, a middleware stack)
- The `req` / `res` / `next` lifecycle end to end
- Every HTTP method: GET, POST, PUT, PATCH, DELETE
- Route params (`/tasks/:id`) vs query strings (`?status=todo`)
- Why `express.json()` is required (body is a stream, not a string)
- Correct HTTP status codes — 200, 201, 204, 400, 401, 403, 404, 409, 422, 500
- The route ordering gotcha: `/users/me` **must** come before `/users/:id`
- Express 4 vs Express 5 key differences

📄 Read first: `docs/module-01-fundamentals.md`
💻 Source: `src/module-01/index.js`

---

### Module 02 — Middleware Deep Dive
**Time: ~2 hours**

Middleware is the single most important concept in Express. SR interviewers will probe this hard.

```bash
npm run m02        # starts on port 3002
```

**What you'll learn:**
- The middleware pipeline as a linked list: `(req, res, next) => void`
- `next()` vs `next(err)` — exactly what each does to the pipeline
- Why error middleware must have exactly 4 parameters
- Why ordering matters — a wrong order causes silent bugs
- Writing custom middleware: request logger, auth check, request ID injection
- Third-party: `morgan`, `helmet`, `cors`
- `app.use()` vs `app.get()` scoping

📄 Read first: `docs/module-02-middleware.md`
💻 Source: `src/module-02/index.js`

---

### Module 03 — Routing Architecture
**Time: ~1.5 hours**

```bash
npm run m03        # starts on port 3003
```

**What you'll learn:**
- `express.Router()` — treat it as a mini Express app
- Organizing routes by domain (tasks, users, auth)
- API versioning via URL prefix (`/api/v1`, `/api/v2`)
- `router.param()` — fetch a resource once, share it across all handlers on that route
- RESTful naming: plural nouns, no verbs in paths

📄 Read first: `docs/module-03-routing.md`
💻 Source: `src/module-03/index.js`

---

### Module 04 — Layered Architecture
**Time: ~3 hours**

The architecture pattern used in every serious Express codebase. Understand the boundaries cold.

```bash
npm run m04        # starts on port 3004
```

**What you'll learn:**
- The 4-layer stack: **Routes → Controllers → Services → Repositories**
- Routes: pure wiring, zero logic
- Controllers: HTTP adapter only (parse req, call service, send res) — no business logic
- Services: business logic, zero HTTP knowledge, zero DB access
- Repositories: data access only, zero business logic
- Custom `AppError` hierarchy: `NotFoundError`, `ValidationError`, `ConflictError`, `ForbiddenError`
- How errors propagate: service throws → Express 5 auto-catches → error handler formats

📄 Read first: `docs/module-04-layered-architecture.md`
💻 Source: `src/module-04/index.js`

---

### Module 05 — Validation & Error Handling
**Time: ~2.5 hours**

```bash
npm run m05        # starts on port 3005
```

**What you'll learn:**
- Zod schema-first validation — define the shape, parse reality against it
- `z.parse()` vs `z.safeParse()` — why middleware must use `safeParse`
- Generic `validate(schema)` middleware — runs before every controller
- `z.coerce.number()` — essential: query string numbers are always strings
- `z.string().trim()` — transform during parse, not after
- `z.enum()` with custom error messages
- `.refine()` — cross-field validation
- `req.validated` instead of `req.body` — explicit signal data is clean
- 400 vs 422: malformed JSON vs valid JSON with wrong semantics

📄 Read first: `docs/module-05-validation.md`
💻 Source: `src/module-05/index.js`

---

### Module 06 — Authentication & Authorization
**Time: ~3 hours**

JWT auth done correctly. Every bug here is a security incident in production.

```bash
npm run m06        # starts on port 3006
# Test accounts:
#   alice@example.com / admin1234  (admin)
#   bob@example.com   / member1234 (member)
```

**What you'll learn:**
- JWT structure: `header.payload.signature` — what each part is
- Access token (15 min) + Refresh token (7 days) — why two tokens
- `authenticate` middleware: verify JWT, attach `req.user`
- `authorize(...roles)` middleware: RBAC role check
- bcrypt password hashing — cost factor 12, why not higher, why not lower
- Generic login error message — prevents user enumeration
- Refresh token rotation with reuse detection
- `algorithms: ['HS256']` in `jwt.verify()` — blocks the `alg:none` attack
- Dummy bcrypt comparison on failed email lookup — prevents timing attacks

📄 Read first: `docs/module-06-auth.md`
💻 Source: `src/module-06/index.js`

---

### Module 07 — Repository Pattern & Dependency Injection
**Time: ~3 hours**

The pattern that makes large Express codebases maintainable and testable.

```bash
npm run m07        # starts on port 3007
```

**What you'll learn:**
- Repository interface: `{ findAll, findById, create, update, remove }`
- Two implementations per entity: in-memory (fast) and SQLite (real)
- Services as factory functions: `createTasksService({ tasksRepo, usersRepo })`
- Controllers as factory functions: `createTasksController({ tasksService })`
- **Composition Root** — the one file that knows concrete implementations (only `index.js`)
- SQLite with `better-sqlite3`: prepared statements, WAL mode, FK constraints
- `snake_case` → `camelCase` column mapping — service never sees SQL names
- Swapping in-memory → SQLite by editing 5 lines in `index.js` only

📄 Read first: `docs/module-07-repository-pattern.md`
💻 Source: `src/module-07/`

---

### Module 08 — Security
**Time: ~2.5 hours**

```bash
npm run m08        # starts on port 3008
```

**What you'll learn:**
- `validateEnv()` — crash fast on missing secrets; never start with defaults
- CORS allowlist pattern — why `cors()` wide-open is dangerous
- `helmet()` — 15 security headers, each one explained (CSP, HSTS, X-Frame-Options, etc.)
- Node 20+ `--env-file=.env` — no dotenv package needed
- Three-tier rate limiting: `globalLimiter` (100/min), `writeLimiter` (30/min), `authLimiter` (10/15min)
- `X-Request-Id` per-request header — foundation for distributed tracing
- Why Zod + prepared statements = sufficient sanitization for JSON APIs
- OWASP Top 10 mapped to Express patterns
- Why in-memory rate limiters break in multi-instance deployments → Redis

📄 Read first: `docs/module-08-security.md`
💻 Source: `src/module-08/`

---

### Module 09 — Logging & Observability
**Time: ~2 hours**

```bash
npm run m09        # starts on port 3009
```

**What you'll learn:**
- Pino structured logger — JSON in production, human-readable in dev
- Log levels: trace / debug / info / warn / error / fatal — when to use each
- `pino.child({ requestId })` — bind context once, correlate all downstream logs
- `requestLogger` middleware: structured fields, level by status code
- Logger injected into services via parameter — never imported — keeps services testable
- `noopLog` default — services work in unit tests with zero setup
- Pino redaction: `authorization`, `password`, `token` auto-censored before write
- Why log to stdout, not files (12-factor app principle)

📄 Read first: `docs/module-09-logging.md`
💻 Source: `src/module-09/`

---

### Module 10 — Testing
**Time: ~4 hours**

The most important module for interviews. Know this inside out.

```bash
npm test           # runs all 62 tests
```

**What you'll learn:**
- `createApp()` factory pattern — the only way to test an Express app properly
- Optional repo injection: `createApp({ tasksRepo, usersRepo })` for full isolation
- **Unit tests** — fake repositories via DI, zero mocking library needed
- **Integration tests** — supertest wraps the real app, real bcrypt / JWT
- `vi.mock('bcryptjs')` — mock external libs, not your own code
- `makeLogSpy()` pattern — inject spy logger, assert on `.warn.mock.calls`
- Rate limiter `skip: () => isTest` — prevents test suite from triggering 429s
- `jti: randomUUID()` on JWT payload — prevents same-second token collision in rotation tests
- `beforeEach` fresh repo for unit tests vs `beforeAll` for integration tests

📄 Read first: `docs/module-10-testing.md`
💻 Source: `src/module-10/`

---

### Module 11 — Production Readiness
**Time: ~2.5 hours**

```bash
npm run m11        # starts on port 3011
```

**What you'll learn:**
- Graceful shutdown: `SIGTERM` / `SIGINT` → drain in-flight requests → `process.exit(0)`
- `.unref()` on force-exit timer — doesn't block clean exit when drain succeeds
- `unhandledRejection` + `uncaughtException` → log fatal + `process.exit(1)`
- `/health/live` — liveness probe: is the process alive? **Never** check external deps here
- `/health/ready` — readiness probe: are all dependencies healthy?
- `Promise.allSettled(checks)` — parallel dep checks, partial failure still reports all results
- Health endpoints mounted **before** rate limiters — probes must never get 429
- `compression()` — gzip for responses > 1KB
- `pm2.config.cjs`, `instances: 'max'` cluster mode, `process.send('ready')`

📄 Read first: `docs/module-11-production.md`
💻 Source: `src/module-11/`

---

### Module 13 — Redis Caching
**Time: ~2 hours**

**Requires Redis:**
```bash
docker run -d -p 6379:6379 --name redis redis:7-alpine
# or
brew services start redis
```

```bash
npm run m13        # starts on port 3013
```

**What you'll learn:**
- Cache-aside pattern: check cache → miss → fetch from DB → cache → return
- `makeRedisCachedTasksRepository()` — wraps any repository transparently
- Redis token store — replaces in-memory Map, works across multiple instances
- `redisHealthCheck` in `/health/ready` — readiness now includes Redis
- `closeRedis()` in graceful shutdown

💻 Source: `src/module-13/`

---

### Module 12 — SR Interview Q&A
**Time: ~3 hours (read + review)**

Not a runnable module — a doc-only deep-dive into interview-style questions across all topics.

**15 sections:**
- Express fundamentals Q&A
- Middleware Q&A
- Architecture trade-offs (monolith vs microservices, sessions vs JWT, etc.)
- Security Q&A
- Testing Q&A
- "What would you do differently in production?"
- 10 common SR code review mistakes with before/after examples
- Quick reference card: all key patterns on one page

📄 Read: `docs/module-12-sr-interview.md`

---

### Module 15 — TypeScript
**Time: ~3 hours**

Full TypeScript port of Module 10. Every Express-TypeScript pattern a SR engineer is expected to know, annotated in source with `// TS PATTERN:` comments.

```bash
npm run m15        # starts on port 3015
npm run typecheck  # type-check the whole module — should be zero errors
```

**What you'll learn:**

- **Module augmentation** — extending Express `Request` with `req.user`, `req.id`, `req.validated` without touching the library
- **Repository interfaces** — TypeScript's structural typing enforces the DI contract at compile time
- **`z.infer<typeof schema>`** — derive TypeScript types from Zod schemas; schema and type can never drift
- **`RequestHandler` / `ErrorRequestHandler`** — the correct types for Express middleware functions
- **`unknown` in catch blocks** — why `any` in error handlers is wrong and how to narrow correctly
- **`instanceof` narrowing** — how TypeScript understands error class hierarchies
- **Strict null checks** — `Task | null` from `findById` forces callers to handle the missing case
- **`ReturnType<typeof fn>`** — derive service/controller types from factory functions (no manual interface)
- **`as const`** — narrowing `string` to a literal type (e.g. `'15m'` not `string`)
- **Zod v4 API changes** — `error` vs `errorMap`, `required_error` removed, `.default({})` breaking change
- **`NonNullable<T>` + type guard helper** — `requireUser(req)` throws and narrows in one call

**Key files to study in order:**

```
types/express.d.ts          ← module augmentation (start here)
repositories/types.ts       ← domain types + repo interfaces
schemas/tasks.schema.ts     ← z.infer<> pattern + Zod v4 API
middleware/errorHandler.ts  ← unknown in catch, ErrorRequestHandler
middleware/authenticate.ts  ← typed JWT payload, instanceof narrowing
middleware/validate.ts      ← generic RequestHandler factory
services/tasks.service.ts   ← strict null handling, ReturnType<>
```

📄 Read first: `docs/module-15-typescript.md`
💻 Source: `src/module-15/`

---

### Module 14 — Interview Coding Challenges
**Time: varies per challenge (see table)**

10 hands-on challenges in the style of senior-level technical screens.

```bash
npm run test:m14   # run all challenge tests
```

| # | Challenge | Difficulty | Time | Start File |
|---|-----------|------------|------|------------|
| 1 | Idempotency Key Middleware | Medium | 45 min | `src/module-14/challenge-01-idempotency/` |
| 2 | JWT Security Audit (5 bugs) | Medium | 40 min | `src/module-14/challenge-02-jwt-audit/auth.js` |
| 3 | Cursor-Based Pagination | Medium | 50 min | `src/module-14/challenge-03-cursor-pagination/` |
| 4 | Promise Pool | Hard | 60 min | `src/module-14/challenge-04-promise-pool/promise-pool.js` |
| 5 | Fix the N+1 Query | Medium | 40 min | `src/module-14/challenge-05-n-plus-one/` |
| 6 | Sliding Window Rate Limiter | Hard | 60 min | `src/module-14/challenge-06-rate-limiter/sliding-window.js` |
| 7 | Cache-Aside + Stampede Protection | Hard | 60 min | `src/module-14/challenge-07-cache-aside/cache-aside.js` |
| 8 | Write Tests for Broken Service | Hard | 75 min | `src/module-14/challenge-08-broken-service/tasks.service.test.js` |
| 9 | Memory Leak Hunt (3 leaks) | Hard | 60 min | `src/module-14/challenge-09-memory-leak/app.js` |
| 10 | Circuit Breaker | Hard | 75 min | `src/module-14/challenge-10-circuit-breaker/circuit-breaker.js` |

**How to attempt a challenge:**

1. Read the problem in `docs/module-14-interview-challenges.md`
2. Set a timer for the stated time limit
3. Open the starter file — implement the stub
4. Run `npm run test:m14` — get all tests green
5. Only then open the `<details>` answer block in the doc

Challenges 4, 8, and 10 have test suites already written. For the others, the test cases are described in the doc — write the tests yourself or use curl / manual testing.

📄 Full challenge specs: `docs/module-14-interview-challenges.md`

---

## Running Any Module

```bash
npm run m01    # port 3001 — Module 01
npm run m02    # port 3002 — Module 02
npm run m03    # port 3003 — Module 03
npm run m04    # port 3004 — Module 04
npm run m05    # port 3005 — Module 05
npm run m06    # port 3006 — Module 06
npm run m07    # port 3007 — Module 07
npm run m08    # port 3008 — Module 08
npm run m09    # port 3009 — Module 09
npm run m10    # port 3010 — Module 10 (use npm test instead)
npm run m11    # port 3011 — Module 11
npm run m13    # port 3013 — Module 13 (requires Redis)
npm run m15    # port 3015 — Module 15 (TypeScript)
```

## Testing

```bash
npm test             # run all tests (module 10 suite — 62 tests)
npm run test:watch   # watch mode
npm run test:m14     # module-14 challenge tests only
npm run test:coverage
```

---

## Quick Curl Reference

Once any module is running, use these to explore the API.

```bash
BASE=http://localhost:3006   # change port per module

# Register
curl -s -X POST $BASE/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"password123"}' | jq

# Login — save token
TOKEN=$(curl -s -X POST $BASE/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"admin1234"}' | jq -r '.accessToken')

# Create task
curl -s -X POST $BASE/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"My first task"}' | jq

# List tasks
curl -s $BASE/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN" | jq

# Health check (modules 11+)
curl -s $BASE/health/live | jq
curl -s $BASE/health/ready | jq
```

---

## Stack

| Dependency | Purpose |
|------------|---------|
| `express` ^5 | Web framework (ESM, async error handling built-in) |
| `zod` | Schema validation |
| `jsonwebtoken` | JWT sign / verify |
| `bcryptjs` | Password hashing |
| `better-sqlite3` | SQLite — synchronous, no async overhead |
| `ioredis` | Redis client (module 13) |
| `helmet` | Security headers |
| `cors` | Cross-origin policy |
| `morgan` | HTTP request logger (early modules) |
| `pino` + `pino-pretty` | Structured logging (module 09+) |
| `express-rate-limit` | Rate limiting |
| `compression` | gzip responses |
| `vitest` + `supertest` | Testing (module 10+) |

All source is ESM (`"type": "module"` in `package.json`). Use `import`, not `require`.

---

## File Structure

```
express-course/
├── README.md                        ← you are here
├── PROGRESS.md                      ← module completion tracker + concept index
├── package.json
├── vitest.config.js
│
├── docs/                            ← learning material — read before source
│   ├── module-01-fundamentals.md
│   ├── module-02-middleware.md
│   ├── module-03-routing.md
│   ├── module-04-layered-architecture.md
│   ├── module-05-validation.md
│   ├── module-06-auth.md
│   ├── module-07-repository-pattern.md
│   ├── module-08-security.md
│   ├── module-09-logging.md
│   ├── module-10-testing.md
│   ├── module-11-production.md
│   ├── module-12-sr-interview.md    ← Q&A interview prep
│   └── module-14-interview-challenges.md  ← coding challenge specs
│
└── src/
    ├── module-01/   Express fundamentals
    ├── module-02/   Middleware
    ├── module-03/   Routing
    ├── module-04/   Layered architecture
    ├── module-05/   Validation + error handling
    ├── module-06/   Auth + authorization
    ├── module-07/   Repository pattern + DI + SQLite
    ├── module-08/   Security  ← most complete non-testing version
    ├── module-09/   Logging + observability
    ├── module-10/   Testing   ← most complete version with tests
    ├── module-11/   Production readiness
    ├── module-13/   Redis caching
    └── module-14/   Interview coding challenges
        ├── challenge-01-idempotency/
        ├── challenge-02-jwt-audit/
        ├── challenge-03-cursor-pagination/
        ├── challenge-04-promise-pool/      ← has test suite
        ├── challenge-05-n-plus-one/
        ├── challenge-06-rate-limiter/
        ├── challenge-07-cache-aside/
        ├── challenge-08-broken-service/    ← has test suite
        ├── challenge-09-memory-leak/
        └── challenge-10-circuit-breaker/   ← has test suite
```

---

## Suggested Study Plan

**Week 1 — Foundations**
- Day 1: Modules 01–02 (fundamentals + middleware)
- Day 2: Modules 03–04 (routing + layered architecture)
- Day 3: Module 05 (validation)
- Day 4: Module 06 (auth)
- Day 5: Review + implement module 04 from scratch without looking

**Week 2 — Production Patterns**
- Day 1: Module 07 (repository pattern + DI)
- Day 2: Module 08 (security)
- Day 3: Module 09 (logging)
- Day 4: Module 10 (testing) — spend extra time here
- Day 5: Modules 11 + 13 (production + Redis)

**Week 3 — Interview Prep**
- Day 1: Module 15 TypeScript — read `types/express.d.ts`, `repositories/types.ts`, `middleware/errorHandler.ts`
- Day 2–3: Module 12 Q&A doc — read and answer questions out loud
- Day 4–6: Module 14 challenges — attempt each timed, one per session
- Weekend: Re-do 2–3 modules from scratch without looking at the source

---

## Progress Tracker

See `PROGRESS.md` for:
- Detailed bullet-point summary of every concept covered per module
- The full SR-level concept table (maps every topic to its module)
- Architecture diagrams for modules 07 and 08
