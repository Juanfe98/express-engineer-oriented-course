# Module 10 — Testing

## What This Module Adds

A test suite for the Task Management API: unit tests with Vitest and integration tests with Supertest.

```
New files:
  app.js                                  ← createApp() factory — the testable pattern
  vitest.config.js                        ← test runner config
  __tests__/unit/tasks.service.test.js    ← 17 unit tests
  __tests__/unit/auth.service.test.js     ← 13 unit tests
  __tests__/integration/tasks.test.js     ← 17 integration tests
  __tests__/integration/auth.test.js      ← 15 integration tests
```

```
Run: npm test              (all 62 tests)
     npm run test:watch    (watch mode)
```

---

## 1. The Testable App Pattern — `createApp()`

This is the most important pattern in this module.

### Before (untestable)

```js
// index.js — imports this = starts a server
const app = express();
app.listen(3010);
export default app;
```

Importing this module binds to a port. You can't import the same module in multiple test files without port conflicts.

### After (testable)

```js
// app.js
export function createApp({ tasksRepo, usersRepo, tokensRepo } = {}) {
  const resolvedTasksRepo = tasksRepo ?? makeInMemoryTasksRepository();
  // ... wire services, controllers, routes
  return app; // no listen()
}

// index.js
const app = createApp();
app.listen(env.port, ...);
```

```js
// in tests
import { createApp } from '../../app.js';
import request from 'supertest';

const app = createApp();  // fresh repos, no port
const res = await request(app).get('/health');
```

`supertest(app)` opens an ephemeral connection internally — no port binding, no conflicts.

### Fresh Isolation Per Describe Block

```js
describe('POST /api/v1/tasks', () => {
  let app;
  beforeAll(() => { app = createApp(); }); // fresh in-memory repos
});

describe('DELETE /api/v1/tasks/:taskId', () => {
  let app;
  beforeAll(() => { app = createApp(); }); // another fresh set of repos
});
```

Each `createApp()` call gets its own in-memory repositories. Tests never share state.

---

## 2. Unit Tests vs Integration Tests

| | Unit | Integration |
|---|---|---|
| What's tested | One function in isolation | Full HTTP request/response cycle |
| Dependencies | Fake (injected) | Real (in-memory repos, real bcrypt, real JWT) |
| Speed | < 1ms per test | 2–350ms per test (bcrypt) |
| What they catch | Business logic bugs | Wiring bugs, middleware order, HTTP contracts |
| Mocking | `vi.mock()` for external libs | None |

---

## 3. Unit Tests — Fake Repository Pattern

No mocking library needed. Inject objects that satisfy the same interface:

```js
const makeFakeTasksRepo = (initial = []) => {
  let tasks = initial.map((t, i) => ({ id: String(i + 1), ...t }));
  let nextId = tasks.length + 1;

  return {
    findAll: ({ status, priority } = {}) => { ... },
    findById: (id) => tasks.find((t) => t.id === id) ?? null,
    create: (data) => { const task = { id: String(nextId++), ...data }; tasks.push(task); return task; },
    update: (id, updates) => { ... },
    remove: (id) => { ... },
  };
};

// In test:
const service = createTasksService({
  tasksRepo: makeFakeTasksRepo([{ title: 'Seed', status: 'todo', priority: 'high' }]),
  usersRepo: makeFakeUsersRepo(),
});
```

The service cannot distinguish the fake from the real repository. The interface is the contract.

### beforeEach for Fresh State

```js
describe('tasksService.update', () => {
  let service;

  beforeEach(() => {
    // Fresh repo each test — no state leaks between tests
    const tasksRepo = makeFakeTasksRepo([{ title: 'Active', status: 'in-progress', priority: 'high' }]);
    service = createTasksService({ tasksRepo, usersRepo: makeFakeUsersRepo() });
  });
});
```

---

## 4. Unit Tests — `vi.mock()` for External Libraries

Mock bcrypt (slow, ~100ms per hash) and jwt (unpredictable tokens):

```js
// Must appear before imports that use the mocked modules
// Vitest hoists vi.mock() calls to the top automatically

vi.mock('bcryptjs', () => ({
  default: {
    hash:    vi.fn((password) => Promise.resolve(`hashed:${password}`)),
    compare: vi.fn((password, hash) => Promise.resolve(hash === `hashed:${password}`)),
  },
}));

vi.mock('jsonwebtoken', () => {
  let counter = 0;
  return {
    default: {
      // Counter ensures unique tokens — same payload in same second otherwise produces identical string
      sign:   vi.fn((payload) => `mock-token-${counter++}:${payload.userId}:${payload.role}`),
      verify: vi.fn((token) => {
        const match = token.match(/^mock-token-\d+:([^:]+):([^:]+)$/);
        if (match) return { userId: match[1], role: match[2] };
        throw Object.assign(new Error('invalid'), { name: 'JsonWebTokenError' });
      }),
    },
  };
});
```

**Why mock external libs but not your own code?**  
External libraries are black boxes with side effects (I/O, CPU, time). Your code is under your control. Mock the boundary, not your own logic.

### Testing Logger Calls

The `noopLog` default on services makes them work without a logger. In tests that care about logging:

```js
const makeLogSpy = () => ({
  trace: vi.fn(), debug: vi.fn(), info: vi.fn(),
  warn: vi.fn(),  error: vi.fn(), fatal: vi.fn(),
});

it('logs warning on failed login — with email, never password', async () => {
  const log = makeLogSpy();
  await service.login({ email: 'alice@test.com', password: 'wrong' }, log).catch(() => {});

  expect(log.warn).toHaveBeenCalled();
  const [meta] = log.warn.mock.calls[0];
  expect(meta).toHaveProperty('email');
  expect(meta).not.toHaveProperty('password'); // NEVER log passwords
});
```

---

## 5. Integration Tests — Supertest

```js
import request from 'supertest';
import { createApp } from '../../app.js';

const app = createApp();

// GET
const res = await request(app)
  .get('/api/v1/tasks')
  .set('Authorization', `Bearer ${token}`);

expect(res.status).toBe(200);
expect(res.body.data).toBeInstanceOf(Array);

// POST
const res = await request(app)
  .post('/api/v1/tasks')
  .set('Authorization', `Bearer ${adminToken}`)
  .send({ title: 'Task', priority: 'high', status: 'todo' });

expect(res.status).toBe(201);
expect(res.body.data.id).toBeDefined();
```

`supertest` handles the HTTP connection internally — no `app.listen()` needed.

### Login Helper

```js
const loginAs = async (app, email, password) => {
  const res = await request(app).post('/auth/login').send({ email, password });
  return res.body.accessToken;
};
```

---

## 6. Test Organization

```
__tests__/
├── unit/
│   ├── tasks.service.test.js   ← pure logic, no HTTP, milliseconds
│   └── auth.service.test.js    ← mocked bcrypt/jwt, milliseconds
└── integration/
    ├── tasks.test.js           ← full HTTP, real bcrypt, seconds
    └── auth.test.js            ← full HTTP, real bcrypt, seconds
```

**Co-locate vs separate?**  
This module uses a centralized `__tests__/` directory. Some projects co-locate: `tasks.service.js` → `tasks.service.test.js` next to it. Both are valid — the key is consistency.

---

## 7. What Integration Tests Catch That Unit Tests Miss

Integration tests confirmed correctness of:
- Middleware wiring order (auth before validate before controller)
- Zod schema rejection (422 for invalid enum, non-numeric page)
- HTTP status codes (201 vs 200, 401 vs 403, 204 vs 200)
- Error response shape (`{ error: { type, message, status } }`)
- RBAC enforcement (member 403 on delete, admin 204)
- Token rotation end-to-end

**The tests also found two real bugs:**
1. Logout route was missing `validate(logoutSchema)` → `req.validated` was undefined
2. `createTokenPair` didn't include `jti` claim → same-second tokens were byte-identical, breaking rotation

Both bugs were fixed by the test suite. This is the value of integration tests.

---

## 8. Rate Limiter in Tests

In-memory rate limiters are module-level singletons. All test suites in a file share the same counter. Tests run far faster than real users, so the limiter fires prematurely.

**Fix: skip in test environment**

```js
const isTest = process.env.NODE_ENV === 'test'; // Vitest sets this automatically

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skip: () => isTest,   // ← skip in test
  ...
});
```

This does NOT mean rate limiting is untested. The limiter logic itself is verified via `RateLimit-*` headers in the response. But functional endpoint tests shouldn't be blocked by accumulated request counts.

---

## 9. The `jti` Claim — Why Tokens Need Unique IDs

```js
// Without jti: same payload in same second = identical tokens
jwt.sign({ userId: 1, role: 'admin' }, secret, { expiresIn: '7d' });
// iat = 1716652800 (seconds, not milliseconds)
// Two calls in the same second: same iat, same payload, same token

// With jti: always unique
jwt.sign({ userId: 1, role: 'admin', jti: randomUUID() }, secret, { expiresIn: '7d' });
// iat = 1716652800, jti = 'a1b2c3d4-...' (different per call)
// Two calls in the same second: different jti, different token
```

**Why this matters beyond tests:** Without `jti`, refresh token rotation is fragile in high-traffic systems. If two concurrent requests use the same refresh token at nearly the same time (race condition), the "new" token might be identical to the revoked one — rotation silently fails.

---

## SR Interview Questions

**Q: How do you make an Express app testable?**  
A: Export a `createApp()` factory that returns the configured app without calling `listen()`. Tests import `createApp()`, call it to get a fresh app, and pass it to supertest. This gives test isolation (fresh repos per test suite) and no port conflicts.

**Q: When do you unit test vs integration test?**  
A: Unit tests cover business logic, edge cases, and error paths — fast, exhaustive, zero I/O. Integration tests verify the full stack compiles correctly: middleware order, HTTP contracts, auth enforcement, response shapes. A bug at the integration level often means a wiring error, not a logic error.

**Q: How do you test logging without coupling tests to the logger?**  
A: Services accept an optional `log` parameter that defaults to a no-op. In tests, pass a spy object (`{ warn: vi.fn(), info: vi.fn(), ... }`). Assert that specific methods were called with specific arguments. The logger is never imported by tests directly.

**Q: Why mock bcrypt in unit tests?**  
A: bcrypt hash with cost 12 takes ~100ms. With 10 tests that use bcrypt, that's 1 second per test run just for hashing. Unit tests should run in milliseconds. Mock bcrypt: `hash = async (pw) => \`hashed:${pw}\``, `compare = async (pw, hash) => hash === \`hashed:${pw}\``. The logic under test is the service's behavior, not bcrypt's hashing correctness.

**Q: What's the `jti` claim and why does it matter?**  
A: `jti` (JWT ID) is a unique identifier per token. Without it, two tokens created for the same user in the same second are byte-identical. Token rotation breaks: the "new" token has the same string as the "revoked" one, so it gets re-saved under the revoked key. With `jti: randomUUID()`, every token is unique regardless of timing.
