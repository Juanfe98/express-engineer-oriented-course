# Module 14 — Senior Node.js / Express Interview Coding Challenges

10 challenges covering the full stack of what a senior Node.js/Express engineer is expected to know cold. Each is scoped for a real technical screen: time-boxed, unambiguous constraints, realistic context, hidden test cases.

---

## Index

| # | Title | Difficulty | Time | Topic |
|---|-------|------------|------|-------|
| 1 | [Idempotency Key Middleware](#challenge-1-idempotency-key-middleware) | Medium | 45 min | Middleware |
| 2 | [JWT Security Audit](#challenge-2-jwt-security-audit) | Medium | 40 min | Auth / Security |
| 3 | [Cursor-Based Pagination](#challenge-3-cursor-based-pagination) | Medium | 50 min | REST API Design |
| 4 | [Promise Pool](#challenge-4-promise-pool) | Hard | 60 min | Async / Node.js Runtime |
| 5 | [Fix the N+1 Query](#challenge-5-fix-the-n1-query) | Medium | 40 min | Database |
| 6 | [Sliding Window Rate Limiter](#challenge-6-sliding-window-rate-limiter) | Hard | 60 min | System Design |
| 7 | [Cache-Aside with Stampede Protection](#challenge-7-cache-aside-with-stampede-protection) | Hard | 60 min | Caching |
| 8 | [Write Tests for a Broken Service](#challenge-8-write-tests-for-a-broken-service) | Hard | 75 min | Testing |
| 9 | [Memory Leak Hunt](#challenge-9-memory-leak-hunt) | Hard | 60 min | Performance |
| 10 | [Circuit Breaker](#challenge-10-circuit-breaker) | Hard | 75 min | System Design |

---

## Challenge 1: Idempotency Key Middleware

**Difficulty:** Medium
**Time Limit:** 45 minutes
**Category:** Node.js / Express
**Topics:** Middleware, HTTP, Caching, Concurrency

---

### Problem Statement

You are building middleware for a financial API where POST requests (payments, transfers, order creation) must be safe to retry. If a client sends the same request twice due to a network timeout, the second request must not create a second resource.

Implement `makeIdempotencyMiddleware({ store })`. When a request includes an `X-Idempotency-Key` header, the middleware must:

1. **New key** — mark as `in-flight`, let the request proceed, cache the response when it finishes.
2. **In-flight key** — another request with the same key arrived while the first is still processing. Return `409 Conflict` immediately.
3. **Completed key** — replay the cached response exactly (same status code, same body).
4. **No key** — pass through without interference.
5. **Non-mutating method (GET, HEAD, OPTIONS)** — pass through even if key is present.

The store is injected (in-memory Map in tests, Redis in production):

```js
// Store contract:
// store.get(key)          → Promise<Entry | null>
// store.set(key, entry)   → Promise<void>
// store.delete(key)       → Promise<void>
//
// Entry shape:
// { status: 'in-flight' | 'completed', statusCode?: number, body?: unknown, headers?: object }
```

### Starter Code

```js
// middleware/idempotency.js

export function makeIdempotencyMiddleware({ store, ttlMs = 5 * 60 * 1000 }) {
  const IDEMPOTENT_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

  return async function idempotency(req, res, next) {
    if (!IDEMPOTENT_METHODS.has(req.method)) return next();

    const key = req.headers['x-idempotency-key'];
    if (!key) return next();

    // TODO: implement idempotency logic here
    // Hint: you'll need to intercept res.json() to capture the response
    next();
  };
}
```

### Input / Output

**Input:** HTTP request with optional `X-Idempotency-Key` header.
**Output:**
- First request with key: normal response, cached for `ttlMs`
- Repeated request (completed): exact replay, header `X-Idempotency-Replay: true`
- Repeated request (in-flight): `409 Conflict`, body `{ error: 'Request in progress', retryAfter: 1 }`

### Constraints

- Keys are arbitrary strings, max 255 characters
- Store operations may be async (always await them)
- The intercepted response must replay `statusCode`, `Content-Type`, and `body` exactly
- `ttlMs` is the TTL for completed entries; in-flight entries should be cleaned up on error/completion
- `1 ≤ ttlMs ≤ 3_600_000`

### Examples

```
POST /payments
X-Idempotency-Key: pay_abc123
Body: { amount: 100 }

→ 201 { id: "payment_1", amount: 100 }   (first call — processed)
```

```
POST /payments
X-Idempotency-Key: pay_abc123
Body: { amount: 100 }

→ 201 { id: "payment_1", amount: 100 }   (second call — replayed)
   X-Idempotency-Replay: true
```

```
POST /payments
X-Idempotency-Key: pay_abc123      ← same key, but first request still running

→ 409 { error: 'Request in progress', retryAfter: 1 }
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | POST without key | Passes through, no caching |
| 2 | GET with key | Passes through (non-mutating) |
| 3 | POST with new key | Processes normally, caches response |
| 4 | POST with same key (completed) | 201 replay, `X-Idempotency-Replay: true` header |
| 5 | POST with same key (in-flight) | 409 with retryAfter |
| 6 | POST with key, handler throws 500 | Error response NOT cached, key cleaned from store |
| 7 | Two concurrent POSTs with same new key | One processes, one gets 409 |

### Notes

Intercepting `res.json()` is the canonical approach. Wrap it:

```js
const originalJson = res.json.bind(res);
res.json = (body) => {
  // capture statusCode + body, then call originalJson(body)
};
```

---

## Challenge 2: JWT Security Audit

**Difficulty:** Medium
**Time Limit:** 40 minutes
**Category:** Node.js / Security
**Topics:** JWT, Authentication, bcrypt, Timing Attacks, OWASP

---

### Problem Statement

The following `auth.js` module was written by a junior developer and shipped to production. A security audit flagged it as vulnerable. Your job: **identify every security bug and provide the corrected code** with a comment explaining each fix.

There are exactly **5 bugs**. Partial credit for fewer.

```js
// auth.js — find and fix all security bugs

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const SECRET = process.env.JWT_SECRET || 'supersecret';       // line 6

const users = new Map(); // email → { id, email, hash, role }

export async function register(email, password) {
  if (users.has(email)) throw new Error('Email already registered');

  const hash = await bcrypt.hash(password, 8);                // line 14
  const user = { id: crypto.randomUUID(), email, hash, role: 'member' };
  users.set(email, user);

  return { token: createToken(user) };
}

export function createToken(user) {
  return jwt.sign(                                             // line 22
    { sub: user.id, email: user.email, role: user.role },
    SECRET
  );
}

export async function login(email, password) {
  const user = users.get(email);
  if (!user) {                                                 // line 30
    throw new Error('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.hash);
  if (!valid) throw new Error('Invalid email or password');

  return { token: createToken(user) };
}

export function verifyToken(token) {
  return jwt.verify(token, SECRET);                           // line 40
}

export async function changePassword(userId, oldPassword, newPassword) {
  const user = [...users.values()].find(u => u.id === userId);
  if (!user) throw new Error('User not found');

  if (oldPassword === newPassword) {                          // line 47
    throw new Error('New password must differ from old');
  }

  const valid = await bcrypt.compare(oldPassword, user.hash);
  if (!valid) throw new Error('Wrong password');

  user.hash = await bcrypt.hash(newPassword, 8);
}
```

### What to Submit

For each bug:

```
Bug N — Line X: <one-line description>
Risk: <what an attacker can do>
Fix:
  <corrected code>
```

Then provide the fully corrected `auth.js` at the end.

### Constraints

- All 5 bugs are exploitable in a real production system
- "Security through obscurity" is not a fix — correct the actual flaw
- Do not introduce new bugs while fixing existing ones

### Test Cases (for verifying your fixed version)

| # | Test | Expected |
|---|------|----------|
| 1 | `createToken(user)` — decode without secret | Token must have `exp` claim |
| 2 | `jwt.verify(token, SECRET, { algorithms: [] })` with a none-alg token | Must throw |
| 3 | `login('nonexistent@x.com', 'pw')` timing vs `login('real@x.com', 'wrong')` | Elapsed time must be similar |
| 4 | `process.env.JWT_SECRET = undefined; verifyToken(token)` | Must throw (no fallback secret) |
| 5 | `bcrypt.getRounds(hash)` after register | Must return ≥ 12 |

### Notes

All 5 bugs are in the lines specifically commented with their line numbers. This is intentional — in a real audit you would scan the whole file. Here the line numbers are given to keep the challenge focused on *explaining* and *fixing*, not on searching.

---

## Challenge 3: Cursor-Based Pagination

**Difficulty:** Medium
**Time Limit:** 50 minutes
**Category:** Node.js / REST API
**Topics:** Pagination, SQL, API Design, Base64 Encoding

---

### Problem Statement

You are implementing `GET /tasks` for a task management API. The current implementation uses offset pagination (`?page=1&limit=20`), which has two problems at scale: it becomes slow on large tables (deep offsets require scanning skipped rows) and it produces duplicate or missing items when rows are inserted between pages.

Replace it with **cursor-based pagination**. A cursor encodes the position of the last item seen. The next page starts strictly after that position.

Implement `findPage` in the repository and the `listTasks` controller action.

### Function Signatures

```js
// repositories/tasks.repository.js

export function makeTasksRepository({ db }) {
  return {
    /**
     * @param {object} params
     * @param {string|null} params.cursor  - opaque string from previous response, null for first page
     * @param {number} params.limit        - items per page (1–100)
     * @param {object} params.filters      - { status?: 'todo'|'in-progress'|'done', assigneeId?: string }
     * @returns {Promise<{ items: Task[], nextCursor: string|null, hasMore: boolean }>}
     */
    async findPage({ cursor, limit, filters }) {
      // TODO
    }
  };
}

// Cursor encoding — implement these helpers
export function encodeCursor(position) {
  // position: { id: string, createdAt: string }
  // returns: opaque base64url string
}

export function decodeCursor(cursor) {
  // returns: { id: string, createdAt: string }
  // throws: InvalidCursorError if malformed
}
```

```js
// controllers/tasks.controller.js

export function createTasksController({ tasksService }) {
  return {
    async listTasks(req, res) {
      // Query params: cursor (optional), limit (default 20, max 100), status, assigneeId
      // Response shape:
      // {
      //   data: Task[],
      //   pagination: {
      //     nextCursor: string | null,
      //     hasMore: boolean,
      //     limit: number
      //   }
      // }
      // TODO
    }
  };
}
```

### Schema (SQLite)

```sql
CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'todo',
  assignee_id TEXT,
  created_at  TEXT NOT NULL,   -- ISO 8601, e.g. '2024-01-15T10:30:00.000Z'
  updated_at  TEXT NOT NULL
);
```

### Constraints

- Sort order: `created_at ASC, id ASC` (stable — id breaks ties when timestamps collide)
- Cursor must be opaque to the client (base64url-encode the position)
- Invalid cursor → `400 Bad Request` with `{ error: 'Invalid cursor' }`
- `limit` must be coerced to integer; clamp to `[1, 100]`; default `20`
- When `hasMore` is `false`, `nextCursor` must be `null`
- `nextCursor` is based on the **last item in the current page**, not the next item

### Examples

```
GET /tasks?limit=2

→ 200 {
    data: [{ id: "t1", ... }, { id: "t2", ... }],
    pagination: { nextCursor: "eyJpZCI6InQyIiwiY3JlYXRlZEF0IjoiMjAyNC0wMS0xNVQxMDozMDowMC4wMDBaIn0", hasMore: true, limit: 2 }
  }
```

```
GET /tasks?limit=2&cursor=eyJpZCI6InQyIiwiY3JlYXRlZEF0IjoiMjAyNC0wMS0xNVQxMDozMDowMC4wMDBaIn0

→ 200 {
    data: [{ id: "t3", ... }],
    pagination: { nextCursor: null, hasMore: false, limit: 2 }
  }
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | First page, 3 tasks exist, limit=2 | 2 items, hasMore=true, nextCursor set |
| 2 | Second page using nextCursor from #1 | 1 item, hasMore=false, nextCursor=null |
| 3 | `cursor` = garbage string | 400 `{ error: 'Invalid cursor' }` |
| 4 | `limit=0` | Clamped to 1 |
| 5 | `limit=999` | Clamped to 100 |
| 6 | Two tasks with identical `created_at` | Both appear on correct pages (id tiebreak works) |
| 7 | `?status=done` filter | Only done tasks returned, pagination still works |
| 8 | Empty table | `data: []`, `hasMore: false`, `nextCursor: null` |

---

## Challenge 4: Promise Pool

**Difficulty:** Hard
**Time Limit:** 60 minutes
**Category:** Node.js / Async
**Topics:** Concurrency, Event Loop, Promises, Performance

---

### Problem Statement

You are building a data migration tool that needs to process a large list of records by calling an external API. The API enforces a maximum of `N` concurrent connections. Calling all tasks simultaneously would exceed the limit and cause rate limit errors. Calling them sequentially would take too long.

Implement `promisePool(tasks, concurrency)` that executes async tasks with bounded concurrency. Results must be returned in the **same order as the input array**, regardless of completion order. A failing task must not abort the pool — its slot should be returned as an `Error` instance.

### Function Signature

```js
/**
 * Execute async tasks with bounded concurrency.
 *
 * @param {Array<() => Promise<T>>} tasks       - Array of zero-argument async functions
 * @param {number}                  concurrency  - Max simultaneous in-flight tasks
 * @returns {Promise<Array<T | Error>>}          - Results in same order as tasks; errors are Error instances
 */
export async function promisePool(tasks, concurrency) {
  // TODO
}
```

### Input Format

- `tasks`: `Array<() => Promise<T>>` — each element is a **factory** (function returning a Promise), not a Promise itself. Tasks are cold until called.
- `concurrency`: integer, `1 ≤ concurrency ≤ tasks.length`

### Output Format

`Promise<Array<T | Error>>` — resolved when all tasks complete. Index `i` holds either the resolved value of `tasks[i]()` or the `Error` it threw.

### Constraints

- `0 ≤ tasks.length ≤ 10,000`
- `1 ≤ concurrency ≤ 1,000`
- If `tasks` is empty, return `[]`
- A task throwing must not affect other tasks
- No external libraries — use only the Node.js standard library

### Examples

```js
import { promisePool } from './promise-pool.js';

const delay = (ms, val) => new Promise(res => setTimeout(() => res(val), ms));

const tasks = [
  () => delay(100, 'A'),
  () => delay(50,  'B'),
  () => delay(75,  'C'),
  () => Promise.reject(new Error('D failed')),
  () => delay(10,  'E'),
];

const results = await promisePool(tasks, 2);
console.log(results);
// ['A', 'B', 'C', Error('D failed'), 'E']
// Order matches input, not completion order
```

**Timeline with concurrency=2:**
```
t=0:    task[0] (100ms) starts,  task[1] (50ms) starts
t=50:   task[1] done → task[2] (75ms) starts
t=100:  task[0] done → task[3] starts (immediate reject)
t=100:  task[3] rejects → task[4] (10ms) starts
t=110:  task[4] done
t=125:  task[2] done
All done at t=125
```

### Test Cases

| # | Input | concurrency | Expected |
|---|-------|-------------|----------|
| 1 | `[]` | 1 | `[]` |
| 2 | 5 tasks resolving to `[1,2,3,4,5]` | 1 | `[1,2,3,4,5]` — sequential |
| 3 | 5 tasks resolving to `[1,2,3,4,5]` | 5 | `[1,2,3,4,5]` — all parallel |
| 4 | Task at index 2 throws | 3 | Result at index 2 is `Error`, others resolve normally |
| 5 | 1000 tasks, concurrency=10 | 10 | Exactly 10 in-flight at any moment |
| 6 | All tasks throw | 2 | Array of `Error` instances, length === tasks.length |
| 7 | `concurrency > tasks.length` | >len | All run immediately, no hang |

### Notes

The naive solution (`Promise.all` chunks) is wrong — it waits for the slowest task in each chunk before starting the next. The correct solution uses a **sliding window**: start the next task as soon as any running task finishes.

---

## Challenge 5: Fix the N+1 Query

**Difficulty:** Medium
**Time Limit:** 40 minutes
**Category:** Node.js / Database
**Topics:** SQL, Query Optimization, Repository Pattern, Performance

---

### Problem Statement

The following repository function fetches all tasks along with their assignee's name and email. It works correctly on small datasets but causes severe performance degradation in production: a table with 500 tasks makes **501 database queries** on every API call.

Your job:

1. Identify the N+1 query problem and explain **why** it is N+1.
2. Rewrite `getTasksWithAssignees` to use **exactly 2 queries** regardless of how many tasks exist.
3. The output shape must be identical to the original.

```js
// repositories/tasks.repository.js
// BROKEN — has N+1 query problem

import Database from 'better-sqlite3';

const db = new Database('tasks.db');

/**
 * @returns {Array<{ id, title, status, createdAt, assignee: { id, name, email } | null }>}
 */
export function getTasksWithAssignees() {
  const tasks = db.prepare('SELECT * FROM tasks').all();

  // BUG: one extra query per task
  return tasks.map((task) => {
    const assignee = task.assignee_id
      ? db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(task.assignee_id)
      : null;

    return {
      id: task.id,
      title: task.title,
      status: task.status,
      createdAt: task.created_at,
      assignee: assignee ?? null,
    };
  });
}
```

### Schema

```sql
CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  status      TEXT NOT NULL,
  assignee_id TEXT REFERENCES users(id),
  created_at  TEXT NOT NULL
);

CREATE TABLE users (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);
```

### Function Signature (fixed version)

```js
/**
 * Fetch all tasks with their assignee in exactly 2 queries.
 * @returns {Array<{ id, title, status, createdAt, assignee: { id, name, email } | null }>}
 */
export function getTasksWithAssignees() {
  // TODO: fix the N+1 problem
}
```

### Constraints

- Exactly 2 SQL queries, regardless of number of tasks or users
- `better-sqlite3` is synchronous — no async/await
- Tasks with `assignee_id = null` must have `assignee: null` in the output
- Do not use a SQL JOIN (this is intentional — practice the in-memory join technique)
- Output order: same as `tasks` table insertion order

### Examples

```
Tasks table:
  { id: 't1', title: 'Fix bug', assignee_id: 'u1', ... }
  { id: 't2', title: 'Write docs', assignee_id: null, ... }
  { id: 't3', title: 'Deploy', assignee_id: 'u1', ... }

Users table:
  { id: 'u1', name: 'Alice', email: 'alice@example.com' }

Output:
  [
    { id: 't1', ..., assignee: { id: 'u1', name: 'Alice', email: 'alice@example.com' } },
    { id: 't2', ..., assignee: null },
    { id: 't3', ..., assignee: { id: 'u1', name: 'Alice', email: 'alice@example.com' } },
  ]
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | 0 tasks | `[]`, 2 queries still execute (or 1 if tasks is empty — acceptable) |
| 2 | 1 task, no assignee | `[{ ..., assignee: null }]` |
| 3 | 500 tasks, 50 unique assignees | Exactly 2 queries; output length 500 |
| 4 | Multiple tasks same assignee | Assignee object not duplicated in queries |
| 5 | Task assignee_id references non-existent user | `assignee: null` (graceful — don't throw) |

### Notes

The fix involves:
1. Fetch all tasks (1 query)
2. Collect unique `assignee_id` values
3. Fetch those users with `WHERE id IN (?, ?, ...)` (1 query)
4. Build a `Map<id, user>` for O(1) lookup
5. Map tasks → enrich with `assigneeMap.get(task.assignee_id) ?? null`

The `IN (...)` query uses a parameterized placeholder per id. For `better-sqlite3`:
```js
const placeholders = ids.map(() => '?').join(', ');
db.prepare(`SELECT ... WHERE id IN (${placeholders})`).all(...ids);
```

---

## Challenge 6: Sliding Window Rate Limiter

**Difficulty:** Hard
**Time Limit:** 60 minutes
**Category:** Node.js / System Design
**Topics:** Redis, Rate Limiting, Lua Scripts, Distributed Systems

---

### Problem Statement

Implement a **sliding window rate limiter** backed by Redis. Unlike the fixed window algorithm (which allows a burst of 2× `maxRequests` at window boundaries), the sliding window counts all requests within the last `windowMs` milliseconds at the time of each new request.

The implementation must be **atomic** — a race condition between two concurrent requests must not allow both to slip through when the limit is exactly 1 request remaining.

### Class Signature

```js
// rate-limiter/sliding-window.js

export class SlidingWindowRateLimiter {
  #redis;
  #windowMs;
  #maxRequests;

  /**
   * @param {object} options
   * @param {import('ioredis').Redis} options.redis
   * @param {number} options.windowMs      - Window size in milliseconds (e.g. 60_000 for 1 minute)
   * @param {number} options.maxRequests   - Max requests allowed per window
   */
  constructor({ redis, windowMs, maxRequests }) {
    // TODO
  }

  /**
   * Check if a request identified by `key` is allowed.
   * If allowed, record the request.
   * If denied, do NOT record it.
   *
   * @param {string} key  - Identifier (e.g. IP address, user ID, API key)
   * @returns {Promise<RateLimitResult>}
   */
  async isAllowed(key) {
    // TODO
  }
}

/**
 * @typedef {object} RateLimitResult
 * @property {boolean} allowed       - Whether this request should proceed
 * @property {number}  remaining     - Requests remaining in current window (0 if denied)
 * @property {number}  resetAfter    - Ms until oldest request exits the window (0 if allowed with slots remaining)
 * @property {number}  limit         - The configured maxRequests
 */
```

### Redis Key Design

Use a Redis **Sorted Set** where:
- **key**: `ratelimit:{key}` (e.g. `ratelimit:user_123`)
- **score**: Unix timestamp in milliseconds (when the request was made)
- **member**: unique request ID (use `crypto.randomUUID()`)

### Constraints

- The implementation must be **atomic** — use a Lua script evaluated via `redis.eval()`
- `windowMs`: `1_000 ≤ windowMs ≤ 86_400_000`
- `maxRequests`: `1 ≤ maxRequests ≤ 10_000`
- Key must auto-expire from Redis (don't leave keys forever)
- `remaining` must never be negative

### Algorithm

```
1. ZREMRANGEBYSCORE key -inf (now - windowMs)   → remove expired entries
2. count = ZCARD key                             → count active entries
3. if count < maxRequests:
     ZADD key now uuid                           → record this request
     EXPIRE key ceil(windowMs / 1000)            → set TTL
     return { allowed: true, remaining: maxRequests - count - 1 }
   else:
     oldest = ZRANGE key 0 0 WITHSCORES         → get oldest timestamp
     resetAfter = oldest.score + windowMs - now
     return { allowed: false, remaining: 0, resetAfter }
```

### Examples

```js
const limiter = new SlidingWindowRateLimiter({
  redis,
  windowMs: 60_000,   // 1 minute
  maxRequests: 3
});

await limiter.isAllowed('user_1')  // { allowed: true,  remaining: 2, limit: 3, resetAfter: 0 }
await limiter.isAllowed('user_1')  // { allowed: true,  remaining: 1, limit: 3, resetAfter: 0 }
await limiter.isAllowed('user_1')  // { allowed: true,  remaining: 0, limit: 3, resetAfter: 0 }
await limiter.isAllowed('user_1')  // { allowed: false, remaining: 0, limit: 3, resetAfter: ~60000 }
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | First request | `allowed: true`, `remaining: maxRequests - 1` |
| 2 | `maxRequests` requests | All allowed; last has `remaining: 0` |
| 3 | `maxRequests + 1`th request | `allowed: false`, `resetAfter > 0` |
| 4 | Different keys | Independent limits |
| 5 | Wait for window to expire | New requests allowed again |
| 6 | 100 concurrent requests, limit=1 | Exactly 1 allowed (atomicity test) |
| 7 | `resetAfter` accuracy | Within 50ms of expected value |

### Notes

The Lua script template:

```lua
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local max = tonumber(ARGV[3])
local uid = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)

if count < max then
  redis.call('ZADD', key, now, uid)
  redis.call('EXPIRE', key, math.ceil(window / 1000))
  return {1, max - count - 1, 0}
else
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local resetAfter = tonumber(oldest[2]) + window - now
  return {0, 0, resetAfter}
end
```

With ioredis: `redis.eval(script, 1, redisKey, now, windowMs, maxRequests, uuid)`

---

## Challenge 7: Cache-Aside with Stampede Protection

**Difficulty:** Hard
**Time Limit:** 60 minutes
**Category:** Node.js / Caching
**Topics:** Redis, Cache-Aside Pattern, Thundering Herd, Concurrency

---

### Problem Statement

You are implementing a caching layer for a user profile API. The `GET /users/:id` endpoint is called 10,000 times per second. User data changes infrequently, so caching it for 60 seconds dramatically reduces database load.

The naive cache-aside implementation has a **thundering herd** (cache stampede) problem: when a cached entry expires, all 10,000 requests/second simultaneously miss the cache and hammer the database with the same query.

Implement `CacheAside` with stampede protection: when multiple concurrent requests miss the cache for the same key, only **one** fetch function is called; all others await that same result.

### Class Signature

```js
// cache/cache-aside.js

export class CacheAside {
  #redis;
  #ttlMs;
  #inFlight;   // Map<string, Promise<any>>

  /**
   * @param {object} options
   * @param {import('ioredis').Redis} options.redis
   * @param {number} options.ttlMs   - Cache TTL in milliseconds
   */
  constructor({ redis, ttlMs = 60_000 }) {
    // TODO
  }

  /**
   * Get a value from cache. On miss, call fetchFn, cache the result, and return it.
   * Concurrent misses for the same key share one fetchFn invocation.
   *
   * @template T
   * @param {string}           key      - Cache key
   * @param {() => Promise<T>} fetchFn  - Called only on cache miss (and only once per concurrent miss group)
   * @returns {Promise<T>}
   */
  async get(key, fetchFn) {
    // TODO
  }

  /**
   * Remove a key from cache immediately (e.g. after mutation).
   * @param {string} key
   */
  async invalidate(key) {
    // TODO
  }

  /**
   * Invalidate all keys matching a glob pattern.
   * @param {string} pattern  - Redis glob, e.g. 'user:*'
   */
  async invalidatePattern(pattern) {
    // TODO
  }
}
```

### Constraints

- Redis stores values as JSON strings (`JSON.stringify` / `JSON.parse`)
- If `fetchFn` throws, the error must propagate to all concurrent waiters; nothing is cached
- `ttlMs` is per-key; use Redis `PX` option (millisecond TTL)
- `invalidatePattern` may call `redis.keys(pattern)` (acceptable for low-traffic use)
- The in-flight Map is process-local (single instance). Note in a comment why this is still acceptable and when it would not be.
- `1_000 ≤ ttlMs ≤ 3_600_000`

### Examples

```js
let dbCallCount = 0;
const fetchUser = async () => {
  dbCallCount++;
  await delay(50); // simulate DB latency
  return { id: 'u1', name: 'Alice' };
};

// Cache miss — first call
const r1 = await cache.get('user:u1', fetchUser);   // calls fetchUser
const r2 = await cache.get('user:u1', fetchUser);   // hits cache

console.log(dbCallCount); // 1

// Simulate 10 concurrent misses (cache empty)
await Promise.all(Array.from({ length: 10 }, () =>
  cache.get('user:u1', fetchUser)
));
console.log(dbCallCount); // still 2 (not 11)
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Cache miss | Calls `fetchFn`, caches result, returns value |
| 2 | Cache hit | Returns cached value without calling `fetchFn` |
| 3 | 10 concurrent misses same key | `fetchFn` called exactly once |
| 4 | `fetchFn` throws | Error propagates to all waiters, nothing cached |
| 5 | `invalidate(key)` then get | Miss again, `fetchFn` called |
| 6 | TTL expiry | After `ttlMs` ms, next get is a miss |
| 7 | Different keys concurrently | Each key fetched independently |
| 8 | `invalidatePattern('user:*')` | All matching keys removed |

### Notes

The stampede protection uses a local `Map<key, Promise>`:

```
get(key):
  1. Check Redis — hit → return parsed value
  2. Check #inFlight — hit → return existing Promise (don't call fetchFn again)
  3. Miss both → create Promise: call fetchFn, cache result, delete from #inFlight
               → store Promise in #inFlight
               → return Promise
```

On error: the in-flight Promise must still be deleted from the Map (use `finally`), otherwise future misses for that key would try to await a rejected, already-settled Promise.

---

## Challenge 8: Write Tests for a Broken Service

**Difficulty:** Hard
**Time Limit:** 75 minutes
**Category:** Node.js / Testing
**Topics:** Vitest, Unit Testing, DI, Fake Repositories, Bug Detection

---

### Problem Statement

The following `TasksService` has **4 bugs**. Your job is to write a Vitest test suite that exposes all 4. You must write the tests **before** looking at the answer section — tests should fail against the provided code, then pass against a correct implementation.

The service uses the repository pattern with dependency injection. Use a **fake in-memory repository** (no mocks) so tests are fast and deterministic.

### The Broken Service

```js
// services/tasks.service.js

import { NotFoundError, ForbiddenError, ValidationError } from '../errors/AppError.js';

export function createTasksService({ tasksRepo }) {
  return {
    async create(data, requestingUser) {
      // Accepts: { title: string, status?: string, assigneeId?: string }
      // Rules:
      //   - title required, must not be blank after trim
      //   - default status: 'todo'
      //   - only admins can set assigneeId to a different user
      return tasksRepo.create({
        ...data,
        userId: requestingUser.id,
      });
    },

    async findAll(filters, requestingUser) {
      // Rules:
      //   - admins see all tasks
      //   - members see only their own tasks
      const tasks = await tasksRepo.findAll(filters);
      return tasks;  // BUG: returns all tasks regardless of role
    },

    async update(id, data, requestingUser) {
      // Rules:
      //   - task must exist
      //   - only owner or admin may update
      //   - status 'done' → 'todo' or 'in-progress' is forbidden
      const task = await tasksRepo.findById(id);
      if (!task) throw new NotFoundError(`Task ${id} not found`);

      if (requestingUser.role !== 'admin' && task.userId !== requestingUser.id) {
        throw new ForbiddenError('Not your task');
      }

      // BUG: no guard for done→todo or done→in-progress transition
      return tasksRepo.update(id, { ...task, ...data });
    },

    async remove(id, requestingUser) {
      // Rules:
      //   - task must exist
      //   - only owner or admin may delete
      const task = await tasksRepo.findById(id);
      if (!task) throw new NotFoundError(`Task ${id} not found`);

      // BUG: missing ownership/admin check — anyone can delete any task
      return tasksRepo.remove(id);
    },

    async bulkCreate(items, requestingUser) {
      // Rules:
      //   - items must be a non-empty array
      //   - each item validated same as create
      //   - all-or-nothing: if any item is invalid, none are created
      if (!Array.isArray(items) || items.length === 0) {
        throw new ValidationError('items must be a non-empty array');
      }

      // BUG: validates nothing per-item — blank titles slip through
      return Promise.all(items.map(item =>
        tasksRepo.create({ ...item, userId: requestingUser.id })
      ));
    },
  };
}
```

### Fake Repository to Use in Tests

```js
// tests/fakes/fake-tasks-repository.js

export function makeFakeTasksRepository(initial = []) {
  const tasks = new Map(initial.map(t => [t.id, { ...t }]));
  let seq = initial.length;

  return {
    async create(data) {
      const task = { id: `task-${++seq}`, status: 'todo', ...data };
      tasks.set(task.id, task);
      return { ...task };
    },
    async findAll(filters = {}) {
      return [...tasks.values()].filter(t =>
        (!filters.status || t.status === filters.status) &&
        (!filters.userId || t.userId === filters.userId)
      );
    },
    async findById(id) {
      return tasks.has(id) ? { ...tasks.get(id) } : null;
    },
    async update(id, data) {
      if (!tasks.has(id)) return null;
      const updated = { ...tasks.get(id), ...data };
      tasks.set(id, updated);
      return { ...updated };
    },
    async remove(id) {
      const task = tasks.get(id);
      tasks.delete(id);
      return task ?? null;
    },
  };
}
```

### Your Task

Write a Vitest test file `tests/unit/tasks.service.test.js` with tests that:

1. **Expose Bug 1** — `create()` allows blank title (e.g., `'  '`)
2. **Expose Bug 2** — `findAll()` returns all tasks to a member, not just their own
3. **Expose Bug 3** — `update()` allows transitioning a `done` task back to `todo`
4. **Expose Bug 4** — `remove()` allows a member to delete another user's task
5. Additionally write **passing tests** for all happy paths and the non-buggy rules

### Constraints

- Use Vitest (`import { describe, it, expect, beforeEach } from 'vitest'`)
- No mocking — use `makeFakeTasksRepository` only
- Test setup: fresh repository per test (`beforeEach`)
- Each bug must be caught by at least one `expect` that **fails** against the broken code
- Happy path tests must pass against both broken and fixed versions

### Test File Skeleton

```js
// tests/unit/tasks.service.test.js
import { describe, it, expect, beforeEach } from 'vitest';
import { createTasksService } from '../../src/module-14/services/tasks.service.js';
import { makeFakeTasksRepository } from '../fakes/fake-tasks-repository.js';
import { NotFoundError, ForbiddenError, ValidationError } from '../../src/module-14/errors/AppError.js';

const admin  = { id: 'u-admin',  role: 'admin'  };
const alice  = { id: 'u-alice',  role: 'member' };
const bob    = { id: 'u-bob',    role: 'member' };

describe('TasksService', () => {
  let tasksRepo;
  let service;

  beforeEach(() => {
    tasksRepo = makeFakeTasksRepository();
    service   = createTasksService({ tasksRepo });
  });

  describe('create', () => {
    // TODO: your tests here
  });

  describe('findAll', () => {
    // TODO: your tests here
  });

  describe('update', () => {
    // TODO: your tests here
  });

  describe('remove', () => {
    // TODO: your tests here
  });

  describe('bulkCreate', () => {
    // TODO: your tests here
  });
});
```

### Hidden Answer (expand after writing tests)

<details>
<summary>Bugs revealed — read only after writing your tests</summary>

**Bug 1 — `create()` line 11:** `title` is never validated. Fix:
```js
if (!data.title || data.title.trim() === '') {
  throw new ValidationError('title is required');
}
```

**Bug 2 — `findAll()` line 21:** `tasksRepo.findAll(filters)` is called without injecting `userId` for members. Fix:
```js
const effectiveFilters = requestingUser.role === 'admin'
  ? filters
  : { ...filters, userId: requestingUser.id };
return tasksRepo.findAll(effectiveFilters);
```

**Bug 3 — `update()` line 33:** No status transition guard. Fix:
```js
if (task.status === 'done' && data.status && data.status !== 'done') {
  throw new ForbiddenError('Cannot revert a completed task');
}
```

**Bug 4 — `remove()` line 43:** No ownership check. Fix:
```js
if (requestingUser.role !== 'admin' && task.userId !== requestingUser.id) {
  throw new ForbiddenError('Not your task');
}
```

**Bug 5 (bonus) — `bulkCreate()` line 52:** Each item's title not validated. Fix: validate each item before any `create` call.

</details>

---

## Challenge 9: Memory Leak Hunt

**Difficulty:** Hard
**Time Limit:** 60 minutes
**Category:** Node.js / Performance
**Topics:** Memory Management, EventEmitter, Garbage Collection, Timers

---

### Problem Statement

The following Express application was deployed to production two weeks ago. Memory usage starts at 80MB on boot and grows steadily to 2GB over 48 hours, at which point Node.js crashes with an out-of-memory error. The deployment team restarts the process; the cycle repeats.

There are **3 distinct memory leaks** in this code. Identify each one, explain why it leaks, and provide the fix.

```js
// app.js — 3 memory leaks hidden here

import express from 'express';
import { EventEmitter } from 'node:events';

const app = express();
app.use(express.json());

// ─── Leak 1 ──────────────────────────────────────────────────────────────────

app.use((req, res, next) => {
  // Attach a per-request error reporter to catch unhandled promise rejections
  process.on('unhandledRejection', (reason) => {
    console.error(`[${req.id}] Unhandled rejection:`, reason);
  });
  next();
});

// ─── Leak 2 ──────────────────────────────────────────────────────────────────

const userCache = new Map();

app.get('/users/:id', async (req, res) => {
  const { id } = req.params;

  if (!userCache.has(id)) {
    const user = await db.findUserById(id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    userCache.set(id, user);
  }

  res.json(userCache.get(id));
});

// ─── Leak 3 ──────────────────────────────────────────────────────────────────

const bus = new EventEmitter();

app.post('/jobs', async (req, res) => {
  const jobId = crypto.randomUUID();

  // Notify the client when the job completes
  bus.once(`job:${jobId}:complete`, (result) => {
    // This handler is registered but if the job never completes (or client
    // disconnects), it stays in the EventEmitter forever
  });

  await jobQueue.enqueue({ id: jobId, ...req.body });
  res.status(202).json({ jobId });
});

// ─── Leak 3b (bonus) ─────────────────────────────────────────────────────────

app.get('/slow', (req, res) => {
  const timeoutId = setTimeout(() => {
    if (!res.headersSent) {
      res.status(503).json({ error: 'Request timed out' });
    }
  }, 30_000);

  slowDatabaseQuery().then((result) => {
    res.json(result);
    // BUG: timeout not cleared — timer keeps the event loop alive
  }).catch((err) => {
    res.status(500).json({ error: err.message });
  });
});
```

### What to Submit

For each leak:

```
Leak N — Location: <describe which middleware/route>
Root Cause: <why memory grows without bound>
Proof: <what you would observe in heap snapshot / process.memoryUsage()>
Fix:
  <corrected code>
```

### Constraints

- Fix each leak with minimal code change (do not rewrite the whole function)
- Your fixes must not change the observable behavior of the endpoint
- Explain the fix — don't just remove code without explaining why that resolves the leak

### Test Cases

| # | Scenario | How to verify fix |
|---|----------|-------------------|
| 1 | Send 10,000 POST requests | `process.listenerCount('unhandledRejection')` stays at 1 |
| 2 | Request 10,000 different user IDs | `userCache.size` stays bounded |
| 3 | Enqueue 10,000 jobs, none complete | `bus.eventNames().length` stays near 0 |
| 4 | Hit `/slow` 1,000 times, all succeed fast | No `setTimeout` callbacks remain after response |

### Notes

Tools to use when diagnosing in production:
- `process.memoryUsage().heapUsed` — track over time
- `node --inspect` + Chrome DevTools heap snapshot — find objects with high retention
- `process.listenerCount(eventName)` — detect listener accumulation
- `clinic.js` / `0x` — flame graph for CPU / heap allocation profiling

---

## Challenge 10: Circuit Breaker

**Difficulty:** Hard
**Time Limit:** 75 minutes
**Category:** Node.js / System Design
**Topics:** Design Patterns, State Machines, Resilience, External API Integration

---

### Problem Statement

Your service calls an external payment provider API. When the payment provider has an outage, every in-flight request waits 30 seconds before timing out, exhausting your thread pool and causing cascading failures across your service.

Implement a **Circuit Breaker** — a stateful wrapper that detects repeated failures and fast-fails requests during an outage, giving the downstream system time to recover.

### State Machine

```
         5 failures             success              
CLOSED ──────────────→ OPEN ──────────────→ CLOSED
                         │                    ↑
                         │  recoveryTimeout   │
                         └────────────────────┘
                         (try one request →  HALF_OPEN)
                              failure → back to OPEN
```

- **CLOSED** (normal): all requests pass through. Count consecutive failures.
- **OPEN** (tripped): all requests immediately throw `CircuitOpenError`. After `recoveryTimeout` ms, transition to HALF_OPEN.
- **HALF_OPEN** (testing): allow one request through. Success → CLOSED (reset count). Failure → back to OPEN.

### Class Signature

```js
// circuit-breaker.js

export class CircuitBreakerError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CircuitBreakerError';
  }
}

export class CircuitOpenError extends CircuitBreakerError {
  constructor() {
    super('Circuit breaker is OPEN — request rejected');
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  #state = 'CLOSED';
  #failures = 0;
  #lastFailureTime = null;
  #halfOpenInFlight = false;

  /**
   * @param {object} options
   * @param {number}   options.failureThreshold  - Consecutive failures before opening (default: 5)
   * @param {number}   options.recoveryTimeout   - Ms before attempting HALF_OPEN (default: 30_000)
   * @param {function} options.onStateChange     - Called with (newState, oldState) on transitions
   * @param {function} options.isFailure         - Predicate: (error) → boolean. Default: always true.
   *                                               Use to ignore 4xx errors (client fault, not provider fault)
   */
  constructor({
    failureThreshold = 5,
    recoveryTimeout = 30_000,
    onStateChange = () => {},
    isFailure = () => true,
  } = {}) {
    // TODO
  }

  /**
   * Execute fn through the circuit breaker.
   * @template T
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   * @throws {CircuitOpenError} if state is OPEN
   */
  async execute(fn) {
    // TODO
  }

  getState() { return this.#state; }
  getFailures() { return this.#failures; }
}
```

### Constraints

- `failureThreshold`: `1 ≤ failureThreshold ≤ 100`
- `recoveryTimeout`: `100 ≤ recoveryTimeout ≤ 300_000`
- `onStateChange(newState, oldState)` must be called synchronously on every state transition
- In HALF_OPEN, if a second request arrives while the test request is still in-flight, it must be rejected with `CircuitOpenError` (not allowed to pile up)
- Failure counter resets on successful request in CLOSED state
- `isFailure` allows ignoring 4xx errors: `isFailure = (err) => err.status >= 500`
- Thread safety: calls to `execute` may be concurrent

### Examples

```js
const breaker = new CircuitBreaker({
  failureThreshold: 3,
  recoveryTimeout: 1000,
  onStateChange: (next, prev) => console.log(`${prev} → ${next}`),
});

// Simulate 3 failures
for (let i = 0; i < 3; i++) {
  await breaker.execute(() => Promise.reject(new Error('provider down')))
    .catch(() => {});
}
// Console: "CLOSED → OPEN"
console.log(breaker.getState()); // 'OPEN'

// Request during outage — fast fail
await breaker.execute(() => fetch('/payment'))
  .catch(err => console.log(err.name)); // 'CircuitOpenError'

// Wait for recovery
await delay(1100);
console.log(breaker.getState()); // still 'OPEN' until next execute() checks

// Test request in HALF_OPEN
await breaker.execute(() => Promise.resolve('ok'));
// Console: "OPEN → HALF_OPEN", "HALF_OPEN → CLOSED"
console.log(breaker.getState()); // 'CLOSED'
```

### Test Cases

| # | Scenario | Expected |
|---|----------|----------|
| 1 | `failureThreshold` failures | State → OPEN, `onStateChange('OPEN', 'CLOSED')` called |
| 2 | Request in OPEN state | Throws `CircuitOpenError` immediately (no fn call) |
| 3 | Successful request in CLOSED | Failure counter resets |
| 4 | `failureThreshold - 1` failures, then success | Stays CLOSED |
| 5 | After `recoveryTimeout` + success | OPEN → HALF_OPEN → CLOSED |
| 6 | After `recoveryTimeout` + failure | OPEN → HALF_OPEN → OPEN |
| 7 | Two concurrent requests in HALF_OPEN | First passes through, second throws `CircuitOpenError` |
| 8 | `isFailure` returns false for 4xx | 4xx errors don't count toward threshold |
| 9 | `onStateChange` called on every transition | All transitions logged in correct order |

### Notes

The HALF_OPEN → OPEN/CLOSED transition happens inside `execute()` after the test request resolves or rejects. The `#halfOpenInFlight` flag prevents a second concurrent request from sneaking in during the test.

Express middleware integration (bonus — not required):

```js
export function makeCircuitBreakerMiddleware(breaker) {
  return async (req, res, next) => {
    try {
      await breaker.execute(() => Promise.resolve());
      next();
    } catch (err) {
      if (err instanceof CircuitOpenError) {
        return res.status(503).json({
          error: 'Service temporarily unavailable',
          retryAfter: Math.ceil(breaker.getRecoveryTimeRemaining() / 1000),
        });
      }
      next(err);
    }
  };
}
```

---

## Answer Reference

Skeleton implementations for self-study. **Attempt each challenge before reading.**

<details>
<summary>Challenge 4: Promise Pool — Reference Implementation</summary>

```js
export async function promisePool(tasks, concurrency) {
  if (tasks.length === 0) return [];

  const results = new Array(tasks.length);
  let nextIndex = 0;

  async function runNext() {
    const index = nextIndex++;
    if (index >= tasks.length) return;

    try {
      results[index] = await tasks[index]();
    } catch (err) {
      results[index] = err instanceof Error ? err : new Error(String(err));
    }

    await runNext();
  }

  const workers = Array.from(
    { length: Math.min(concurrency, tasks.length) },
    runNext
  );

  await Promise.all(workers);
  return results;
}
```

</details>

<details>
<summary>Challenge 5: N+1 Fix — Reference Implementation</summary>

```js
export function getTasksWithAssignees() {
  const tasks = db.prepare('SELECT * FROM tasks').all();

  const assigneeIds = [...new Set(
    tasks.map(t => t.assignee_id).filter(Boolean)
  )];

  const assigneeMap = new Map();
  if (assigneeIds.length > 0) {
    const placeholders = assigneeIds.map(() => '?').join(', ');
    const users = db
      .prepare(`SELECT id, name, email FROM users WHERE id IN (${placeholders})`)
      .all(...assigneeIds);
    users.forEach(u => assigneeMap.set(u.id, u));
  }

  return tasks.map(task => ({
    id: task.id,
    title: task.title,
    status: task.status,
    createdAt: task.created_at,
    assignee: task.assignee_id ? assigneeMap.get(task.assignee_id) ?? null : null,
  }));
}
```

</details>

<details>
<summary>Challenge 9: Memory Leak Answers</summary>

**Leak 1 — `process.on('unhandledRejection')` in middleware:**
Called once per request → listener count grows forever. Node.js emits a `MaxListenersExceededWarning` at 11 listeners but does not stop adding them. Fix: register the handler once at startup, outside the middleware.

```js
// At startup — once
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

// Middleware no longer needs this handler at all
app.use((req, res, next) => next());
```

**Leak 2 — Unbounded `userCache` Map:**
`userCache` never evicts. A service that sees 1M unique user IDs over its lifetime holds 1M objects in memory forever. Fix: use an LRU cache with a max size, or use Redis (which has its own eviction policy).

```js
import { LRUCache } from 'lru-cache';
const userCache = new LRUCache({ max: 10_000, ttl: 60_000 });
```

**Leak 3 — EventEmitter listener never removed:**
`bus.once('job:X:complete', handler)` registers a listener that stays until the event fires. For jobs that never complete (or that fail silently), the listener lives forever. At 10,000 req/min with a 1% non-completion rate, that's 100 stuck listeners per minute. Fix: pair with a timeout that removes the listener.

```js
const handler = (result) => { clearTimeout(cleanup); };
const cleanup = setTimeout(() => bus.removeListener(`job:${jobId}:complete`, handler), 60_000);
bus.once(`job:${jobId}:complete`, handler);
```

**Leak 3b — Timer not cleared:**
After `slowDatabaseQuery()` resolves, the 30-second timeout is still pending. Each request leaves a timer alive until it fires. Fix: `clearTimeout` in both success and error paths.

```js
slowDatabaseQuery()
  .then(result => { clearTimeout(timeoutId); res.json(result); })
  .catch(err => { clearTimeout(timeoutId); res.status(500).json({ error: err.message }); });
```

</details>
