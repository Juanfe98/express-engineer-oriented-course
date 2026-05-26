# Module 04: Layered Architecture

## The Problem with Module 03

Look at `module-03/routes/v1/tasks.routes.js`. Each route handler does everything:

```javascript
// All of this is in one route handler — it's a mess of responsibilities:
router.post('/', (req, res) => {
  const { title, description, priority, status } = req.body; // parsing HTTP
  if (!title || typeof title !== 'string') { ... }           // input validation
  const validStatuses = ['todo', 'in-progress', 'done'];     // business rules?
  if (status && !validStatuses.includes(status)) { ... }     // or validation?
  const task = taskStore.create({ title.trim(), ... });       // data access
  res.status(201).json({ data: task });                       // HTTP response
});
```

This violates **Single Responsibility Principle**. As the app grows:
- Business logic bleeds into routes
- You can't test business rules without spinning up HTTP
- Swapping the database requires touching route handlers
- Logic is duplicated across routes

The fix: **separate the code into distinct layers, each with one job**.

---

## The Four Layers

```
                    HTTP Request
                         │
                         ▼
┌────────────────────────────────────────────┐
│              Route Layer                   │
│  router.get('/tasks', ctrl.getAll)         │
│  Wire URL paths to controller methods.     │
│  NOTHING else.                             │
└────────────────────┬───────────────────────┘
                     │ calls
                     ▼
┌────────────────────────────────────────────┐
│            Controller Layer                │
│  Parse req → call service → send res       │
│  Knows about HTTP. Not about DB.           │
│  Not about business rules.                 │
└────────────────────┬───────────────────────┘
                     │ calls
                     ▼
┌────────────────────────────────────────────┐
│             Service Layer                  │
│  Business logic and rules.                 │
│  Orchestrates repositories.                │
│  Knows NOTHING about HTTP (no req/res).    │
│  Throws domain errors (NotFoundError).     │
└────────────────────┬───────────────────────┘
                     │ calls
                     ▼
┌────────────────────────────────────────────┐
│           Repository Layer                 │
│  Data access only. Read/write to store.    │
│  No business logic. Returns data or null.  │
└────────────────────┬───────────────────────┘
                     │
                     ▼
               Data Store
         (Map / PostgreSQL / MongoDB)
```

**Dependency direction is one-way:** Routes → Controllers → Services → Repositories. A service never imports from a controller. A repository never imports from a service.

---

## Layer Responsibilities

### Route Layer
```javascript
// tasks.routes.js — ONLY this
import { tasksController as ctrl } from '../../controllers/tasks.controller.js';

router.get('/',         ctrl.getAll);
router.post('/',        ctrl.create);
router.get('/:taskId',  ctrl.getById);
router.patch('/:taskId', ctrl.update);
router.delete('/:taskId', ctrl.remove);
```

No logic. No validation. No data access. Just wiring.

---

### Controller Layer

The controller is the **HTTP adapter** — it translates between HTTP and your domain:

```javascript
// What a controller does:
const create = async (req, res) => {
  // 1. Extract data from req (HTTP concern)
  const { title, description, priority } = req.body;

  // 2. Call the service (business concern — not controller's job to know what happens)
  const task = await tasksService.create({ title, description, priority });

  // 3. Send HTTP response (HTTP concern)
  res.status(201).json({ data: task });
};
```

What a controller does NOT do:
- Validate business rules ("can this user create tasks?") → service
- Access the database directly → repository
- Contain `if/else` trees of business logic → service

---

### Service Layer

The service is the **heart of your application**. It contains rules that would exist even if you had no HTTP layer:

```javascript
const create = async ({ title, description, priority, assignedTo }) => {
  // Business rule: assignedTo user must exist if provided
  if (assignedTo) {
    const user = await usersRepository.findById(assignedTo);
    if (!user) throw new NotFoundError('User', assignedTo);
  }

  // Business rule: title must be non-empty after trimming
  const trimmedTitle = title?.trim();
  if (!trimmedTitle) throw new ValidationError('title cannot be empty');

  return tasksRepository.create({
    title: trimmedTitle,
    description,
    priority,
    assignedTo,
  });
};
```

Key: if you removed Express entirely and built a CLI tool, the service would still work unchanged.

---

### Repository Layer

The repository is a **data access object** — a clean interface to your data store:

```javascript
// Repository interface — same interface whether using in-memory or PostgreSQL
const findById = (id) => db.get(id) ?? null;
const create = (data) => { /* insert into data store */ };
const update = (id, data) => { /* update in data store */ };
const remove = (id) => { /* delete from data store */ };
```

The service doesn't know if you're using a Map, PostgreSQL, or MongoDB. It only calls these methods. This is the **Repository Pattern** — Module 07 will go deep on this.

---

## Custom Error Classes

Raw `new Error('not found')` doesn't carry HTTP status. Custom error classes fix this:

```javascript
// Base class
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.name = this.constructor.name; // 'NotFoundError', 'ValidationError', etc.
  }
}

// Specific errors — thrown by the service layer
class NotFoundError extends AppError {
  constructor(resource, id) {
    super(`${resource} with id '${id}' not found`);
    this.statusCode = 404;
  }
}

class ValidationError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

class ConflictError extends AppError {
  constructor(message) {
    super(message);
    this.statusCode = 409;
  }
}
```

The error handler checks for `AppError` instances:

```javascript
const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  // Unknown errors → 500
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
};
```

Service throws `NotFoundError` → bubbles up through controller (Express 5 catches it) → error handler formats the 404.

---

## Why This Architecture Wins in Interviews

**Testability:** Each layer can be tested independently:
```javascript
// Test the service with a FAKE repository — no HTTP, no DB
const fakeRepo = { findById: () => null };
const svc = new TasksService(fakeRepo);
await expect(svc.getById('fake-id')).rejects.toThrow(NotFoundError); // ✅
```

**Replaceability:** Swap in-memory store for PostgreSQL — only the repository changes. Controllers and services don't know the difference.

**Reusability:** The service layer can be called from:
- HTTP handlers (Express)
- CLI scripts
- WebSocket handlers
- Cron jobs
- Message queue consumers

---

## File Structure — Module 04

```
src/module-04/
├── index.js                      ← app entry, middleware, mount routes
├── errors/
│   └── AppError.js               ← custom error hierarchy
├── repositories/
│   ├── tasks.repository.js       ← data access for tasks
│   └── users.repository.js       ← data access for users
├── services/
│   ├── tasks.service.js          ← task business logic
│   └── users.service.js          ← user business logic
├── controllers/
│   ├── tasks.controller.js       ← HTTP ↔ service adapter
│   └── users.controller.js
├── middleware/
│   └── errorHandler.js           ← centralized error handling
└── routes/
    ├── index.js                  ← /api
    └── v1/
        ├── index.js              ← /api/v1
        ├── tasks.routes.js       ← pure routing
        └── users.routes.js       ← pure routing
```

Compare to Module 03 — same features, but now each file has ONE clear responsibility.

---

## Running Module 04

```bash
npm run m04
```

Same Task Management API, same endpoints — but now properly layered:
```bash
# All the same endpoints as Module 03
curl http://localhost:3004/health
curl http://localhost:3004/api/v1/tasks

# Create a task assigned to an existing user (user ID "1" is seeded)
curl -X POST http://localhost:3004/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Layered task","priority":"high","assignedTo":"1"}'

# Try assigning to a non-existent user — service throws NotFoundError
curl -X POST http://localhost:3004/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Bad task","assignedTo":"nonexistent-id"}'

# Pagination via service
curl "http://localhost:3004/api/v1/tasks?page=1&limit=2"
```

---

## SR Interview Questions — Module 04

---

### Q1: Explain the Controller-Service-Repository pattern and the responsibility of each layer.

**Answer:**

**Routes** wire HTTP paths to controller methods — nothing else.

**Controllers** are HTTP adapters: they extract data from `req` (params, query, body), call service methods, and format/send the `res`. They know about HTTP but not about business rules or data storage.

**Services** contain all business logic. They don't know about HTTP — no `req` or `res` objects. They call repositories for data access, enforce business rules, and throw domain errors. The same service could be called from an HTTP handler, a CLI script, or a cron job.

**Repositories** handle data access only. They provide a clean interface (`findById`, `create`, `update`, `remove`) that hides the underlying data store. The service doesn't know if it's a Map, PostgreSQL, or Redis.

---

### Q2: What's the difference between input validation and business rule validation? Where does each go?

**Answer:**

**Input validation** checks the shape and format of the data: "is title a non-empty string?", "is priority one of these values?". This belongs at the controller or a validation middleware layer (Module 05 will use Zod for this). It happens before the service is even called.

**Business rule validation** checks domain invariants: "can this user be assigned tasks?", "can a done task be moved back to todo?", "is this email already taken?". This belongs in the service layer because it requires knowledge of the domain and may need to query the database.

Rule of thumb: if validating the rule requires a DB lookup, it's a business rule → service. If it's just checking the value's format or type → input validation → controller/middleware.

---

### Q3: Why should the service layer have no knowledge of `req` or `res`?

**Answer:**

If the service imports from Express or accepts `req`/`res`, it becomes coupled to HTTP. This means:

1. **You can't reuse it outside HTTP** — CLI scripts, cron jobs, WebSocket handlers, message queue consumers would all have to fake `req`/`res` objects to call the service.
2. **You can't unit test it without HTTP** — you'd have to mock Express objects in tests.
3. **You can't swap the transport layer** — if you wanted to expose the same logic via gRPC or GraphQL, the service would refuse to cooperate.

The service receives plain JavaScript data (strings, objects, numbers) and returns plain JavaScript data. That's what makes it truly reusable.

---

### Q4: How does error propagation work across layers?

**Answer:**

Services throw custom error instances (e.g., `NotFoundError`, `ValidationError`). Controllers don't catch these — they let them bubble up. In Express 5, since async errors are automatically forwarded to the error handler, no try/catch is needed in controllers.

The error handler receives the custom error, checks `instanceof AppError` to determine the HTTP status code, and formats the response. This means error formatting is centralized in one place — you don't format 404 responses in every route handler.

The chain: `service throws NotFoundError` → `Express 5 catches it in the async handler` → `error handler formats 404 response`.

---

### Q5: How does this architecture improve testability?

**Answer:**

Each layer can be tested in isolation:

- **Repository tests**: call repository functions directly, assert data store state. No HTTP needed.
- **Service tests**: inject fake/mock repositories (just objects with the same interface), assert that the service throws the right errors and calls the right repo methods. No HTTP, no real DB.
- **Controller tests**: use `supertest` to make HTTP requests, inject a fake service. Assert correct status codes and response shapes. No real business logic runs.

This is the key benefit: you can test business logic (the most important part) without any infrastructure dependencies. Tests run fast and failures are localized to the layer that broke.

---

*Next: Module 05 — Validation & Error Handling (Zod, custom errors, consistent API error format)*
