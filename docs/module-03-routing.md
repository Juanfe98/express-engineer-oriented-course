# Module 03: Routing Architecture

## The Problem with `app.METHOD()` Everywhere

In small apps, registering all routes on `app` directly works. But as the app grows:

```javascript
// ❌ Unscalable — everything on app
app.get('/users', getAllUsers);
app.get('/users/:id', getUser);
app.post('/users', createUser);
app.put('/users/:id', updateUser);
app.delete('/users/:id', deleteUser);

app.get('/tasks', getAllTasks);
app.get('/tasks/:id', getTask);
app.post('/tasks', createTask);
// ... 50 more routes
```

Problems:
- Single massive file — hard to navigate
- Can't apply middleware to a group of routes without touching each one
- Can't version the API without duplicating everything
- Impossible to test routes in isolation

---

## `express.Router()` — Mini Express Apps

`express.Router()` creates a **mini Express application** with its own middleware and route registry. It's then mounted on the main `app` at a path prefix.

```javascript
import express from 'express';

const router = express.Router();

// Define routes on the router
router.get('/', getAllUsers);
router.get('/:id', getUser);
router.post('/', createUser);
router.put('/:id', updateUser);
router.delete('/:id', deleteUser);

// Mount the router on the main app at a prefix
app.use('/users', router);

// Result: 
//   GET /users       → getAllUsers
//   GET /users/:id   → getUser
//   POST /users      → createUser
//   etc.
```

The route paths on the router are relative to the mount point. `/` on a router mounted at `/users` becomes `/users`.

---

## Why Router?

1. **Isolation** — apply middleware to a group without affecting others
2. **Separation of concerns** — one file per domain (users, tasks, orders)
3. **Testability** — mount a router in a test without starting the full app
4. **Versioning** — mount the same router at `/v1/users` and `/v2/users` with different behavior

```javascript
// Apply auth only to protected routes
const protectedRouter = express.Router();
protectedRouter.use(requireAuth); // all routes in this router require auth

protectedRouter.get('/profile', getProfile);
protectedRouter.put('/profile', updateProfile);

app.use('/user', protectedRouter);
// GET /user/profile  → requires auth ✅
```

---

## Modular Route Organization

A scalable pattern for structuring routes:

```
src/
├── routes/
│   ├── index.js           ← aggregates all routers, mounts them
│   └── v1/
│       ├── index.js       ← aggregates v1 routers
│       ├── tasks.routes.js
│       └── users.routes.js
```

Each file exports a configured `express.Router()`. The aggregator mounts them:

```javascript
// routes/v1/index.js
import express from 'express';
import tasksRouter from './tasks.routes.js';
import usersRouter from './users.routes.js';

const v1Router = express.Router();
v1Router.use('/tasks', tasksRouter);
v1Router.use('/users', usersRouter);

export default v1Router;

// routes/index.js
import express from 'express';
import v1Router from './v1/index.js';

const router = express.Router();
router.use('/v1', v1Router);

export default router;

// app.js / index.js
app.use('/api', router);

// Final URLs:
//   GET /api/v1/tasks
//   GET /api/v1/users/:id
```

---

## API Versioning Strategies

| Strategy | Example | Pros | Cons |
|----------|---------|------|------|
| **URL prefix** | `/api/v1/users` | Simple, explicit, easy to test | "Dirty" URLs, clients must update base URL |
| **Accept header** | `Accept: application/vnd.api+json;version=2` | Clean URLs | Harder to test, not cacheable by CDN |
| **Custom header** | `X-API-Version: 2` | Clean URLs | Non-standard, easy to forget |
| **Query string** | `/users?version=2` | Easy to implement | Pollutes URLs, cache issues |

**Recommendation:** URL prefix versioning is the most common choice in the industry. It's explicit, easy to test in a browser, and works well with CDN caching. Most companies (Stripe, GitHub, Twilio) use it.

```javascript
// Route v1 and v2 to different router implementations
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router); // new behavior added incrementally

// Or: share router, version specific endpoints
const v1Router = express.Router();
const v2Router = express.Router();

// Most endpoints shared
v1Router.get('/users', getUsers);
v2Router.get('/users', getUsers);

// Only the changed endpoint is different
v1Router.get('/users/:id', getUserV1); // returns { name, email }
v2Router.get('/users/:id', getUserV2); // returns { name, email, avatar, preferences }
```

---

## `router.param()` — Parameter Pre-processing

`router.param()` registers a callback that runs **before any route handler** when a specific param is present in the path:

```javascript
// Without router.param() — duplicated fetch in every handler
router.get('/:taskId', async (req, res) => {
  const task = await findTaskById(req.params.taskId); // duplicated
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

router.put('/:taskId', async (req, res) => {
  const task = await findTaskById(req.params.taskId); // duplicated
  if (!task) return res.status(404).json({ error: 'Task not found' });
  // ... update logic
});

router.delete('/:taskId', async (req, res) => {
  const task = await findTaskById(req.params.taskId); // duplicated again
  if (!task) return res.status(404).json({ error: 'Task not found' });
  // ... delete logic
});
```

```javascript
// With router.param() — fetch once, available everywhere
router.param('taskId', async (req, res, next, id) => {
  const task = await findTaskById(id);
  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }
  req.task = task; // attach to req
  next();
});

// Now all routes using :taskId get req.task for free
router.get('/:taskId', (req, res) => res.json(req.task));
router.put('/:taskId', (req, res) => {
  const updated = { ...req.task, ...req.body };
  res.json(updated);
});
router.delete('/:taskId', (req, res) => {
  // req.task already fetched and validated
  res.status(204).end();
});
```

The param callback signature: `(req, res, next, value)` — the 4th argument is the actual value of the param.

---

## RESTful Route Conventions

Conventions for naming routes in a REST API:

```
Collection routes (no ID):
  GET    /tasks       → list all tasks (with filtering via query strings)
  POST   /tasks       → create a new task

Resource routes (with ID):
  GET    /tasks/:id   → get a specific task
  PUT    /tasks/:id   → replace a specific task
  PATCH  /tasks/:id   → partially update a specific task
  DELETE /tasks/:id   → delete a specific task

Nested routes (relationships):
  GET    /tasks/:taskId/comments    → all comments for a task
  POST   /tasks/:taskId/comments   → add a comment to a task
```

**Naming conventions:**
- Plural nouns for collections: `/tasks`, `/users`, `/orders` — not `/task`, `/getUser`
- No verbs in paths: not `/createTask`, `/deleteUser` — use HTTP method for the verb
- Lowercase, hyphen-separated: `/task-items` not `/taskItems`

---

## The In-Memory Store (Preview of Repository Pattern)

In Module 03 we use an in-memory store — a simple `Map` that holds data while the server is running. This data disappears on restart.

This is intentional: we're building the interface that Module 07 (Repository Pattern) will replace with a real database. The key insight: **routes and controllers don't need to know how data is stored**.

```javascript
// tasks.store.js — simple in-memory implementation
const db = new Map();

export const findAll = () => Array.from(db.values());
export const findById = (id) => db.get(id) ?? null;
export const create = (data) => { /* ... */ };
export const update = (id, data) => { /* ... */ };
export const remove = (id) => db.delete(id);
```

In Module 07, we'll swap this for a PostgreSQL or MongoDB implementation using the **same interface**. The routes don't change.

---

## Running Module 03

```bash
node src/module-03/index.js
```

```bash
# Health check
curl http://localhost:3003/health

# Tasks API
curl http://localhost:3003/api/v1/tasks
curl -X POST http://localhost:3003/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Learn Express","priority":"high"}'

# After creating a task, use the returned ID:
curl http://localhost:3003/api/v1/tasks/<id>
curl -X PATCH http://localhost:3003/api/v1/tasks/<id> \
  -H "Content-Type: application/json" \
  -d '{"status":"in-progress"}'
curl -X DELETE http://localhost:3003/api/v1/tasks/<id>

# Filter by status or priority
curl "http://localhost:3003/api/v1/tasks?status=todo"
curl "http://localhost:3003/api/v1/tasks?priority=high"

# Users API
curl http://localhost:3003/api/v1/users
curl -X POST http://localhost:3003/api/v1/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com"}'
```

---

## SR Interview Questions — Module 03

---

### Q1: What is `express.Router()` and why would you use it over registering all routes on `app`?

**Answer:**

`express.Router()` creates an isolated mini-application with its own middleware and route registry. You use it because:

1. **Organization** — routes are split by domain (users.routes.js, tasks.routes.js)
2. **Scoped middleware** — auth, validation, or logging applied to a group of routes without affecting others
3. **Versioning** — mount the same or different routers at `/v1` and `/v2`
4. **Testability** — you can import and test a router in isolation without starting the full app

Without Router, you end up with a single massive app.js that's hard to navigate, and you can't apply middleware to a subset of routes without touching each individually.

---

### Q2: How would you implement API versioning in Express?

**Answer:**

URL prefix versioning is the standard approach:

```javascript
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);
```

Within v2Router, you include all v1 routes and only override/add what changed. The v1 router stays frozen — no breaking changes. Clients that haven't migrated keep using v1; new clients target v2.

Alternative strategies (Accept header, custom header) have cleaner URLs but are harder to test and don't play well with CDN caching. Most production APIs (Stripe, GitHub, Twilio) use URL versioning for this reason.

---

### Q3: Explain the separation of concerns in your Module 03 file structure.

**Answer:**

```
routes/     — define endpoints, delegate to handlers
store/      — data access (will become repositories in Module 07)
```

The routes know nothing about how data is stored. The store knows nothing about HTTP. This means:

- You can swap the in-memory store for a real database without touching routes
- You can test the store functions without starting the HTTP server
- You can test route handlers by mocking the store

Each layer has one job and communicates through a defined interface.

---

### Q4: What is `router.param()` and when would you use it?

**Answer:**

`router.param('paramName', callback)` registers a function that runs automatically whenever a route in that router contains the named parameter. The callback has signature `(req, res, next, value)`.

Use it when you need to fetch a resource by ID for multiple routes and don't want to duplicate the fetch/not-found logic. Example: all of `GET /:taskId`, `PATCH /:taskId`, `DELETE /:taskId` need the task to exist — param middleware fetches it once and attaches to `req.task`.

The alternative (repeating the fetch in every handler) is error-prone — you might handle the 404 differently in each handler, or forget to check in one of them.

---

### Q5: How would you handle 404 (resource not found) vs 404 (route not found)?

**Answer:**

These are different problems:

**Route not found** (no route matched the request): register a catch-all middleware after all routes using `app.use()`. It runs only if no route sent a response. Forward to the error handler with `status: 404`.

**Resource not found** (route matched but resource doesn't exist in DB): inside the route handler, when the DB returns null, throw/create an error with `status: 404` and call `next(err)`.

```javascript
// Route not found — catch-all after all routes
app.use((req, res, next) => {
  next(Object.assign(new Error(`No route: ${req.method} ${req.path}`), { status: 404 }));
});

// Resource not found — inside a route handler
app.get('/tasks/:id', async (req, res, next) => {
  const task = await findById(req.params.id);
  if (!task) {
    return next(Object.assign(new Error('Task not found'), { status: 404 }));
  }
  res.json(task);
});
```

The error handler formats both the same way to the client, but the distinction is important for logging — route-not-found is a client error, resource-not-found might be a data integrity issue.

---

*Next: Module 04 — Layered Architecture (Routes → Controllers → Services → Repositories)*
