# Module 07: Repository Pattern & Dependency Injection

## The Problem We're Solving

In Modules 03–06, every service module directly imported its repository:

```javascript
// services/tasks.service.js — direct import
import * as tasksRepo from '../repositories/tasks.repository.js'; // hardcoded

export const getById = (id) => {
  const task = tasksRepo.findById(id); // can't swap without changing this file
};
```

This is a **hardcoded dependency**. The service doesn't depend on an interface — it depends on a specific implementation. Consequences:

1. **Can't test the service without the repository** — no way to inject a fake
2. **Can't swap implementations** — want PostgreSQL? Edit every service file
3. **Violates Dependency Inversion Principle** — high-level modules shouldn't depend on low-level details

---

## The Repository Pattern Formally

A repository is an abstraction over data persistence. It provides a collection-like interface for accessing domain objects:

```
┌──────────────────────────────────────────────────────────┐
│                   Repository Interface                   │
│  findAll(filters?)  → Task[]                             │
│  findById(id)       → Task | null                        │
│  create(data)       → Task                               │
│  update(id, data)   → Task | null                        │
│  remove(id)         → boolean                            │
└──────────┬───────────────────────────┬───────────────────┘
           │                           │
           ▼                           ▼
┌─────────────────────┐   ┌──────────────────────────┐
│  InMemory           │   │  SQLite                   │
│  Implementation     │   │  Implementation           │
│  (Map-based)        │   │  (better-sqlite3)         │
│  fast, no setup     │   │  persistent, real SQL     │
└─────────────────────┘   └──────────────────────────┘
```

Both implementations satisfy the same interface. The service doesn't know which one it's using.

---

## Dependency Injection — Factory Function Pattern

Instead of importing a dependency directly, **receive it as a parameter**:

```javascript
// Without DI — hardcoded
import * as tasksRepo from '../repositories/tasks.repository.js';
export const createTasksService = () => { /* uses tasksRepo from import */ };

// With DI — injected
export const createTasksService = ({ tasksRepo, usersRepo }) => {
  // tasksRepo is whatever was passed in — in-memory, SQLite, or a test double
  return {
    getAll:  (filters) => { /* ... */ },
    getById: (id)      => { /* ... */ },
    create:  (data)    => { /* ... */ },
    update:  (id, d)   => { /* ... */ },
    remove:  (id)      => { /* ... */ },
  };
};
```

**The service no longer imports anything from the data layer.** It works with whatever satisfies the interface.

---

## The Composition Root

The Composition Root is the **single place in the app where all dependencies are wired together**. In an Express app, that's `index.js`:

```javascript
// index.js — COMPOSITION ROOT
// This is the only file that knows which implementations are used.
// Every other file is oblivious to the concrete choices made here.

// ── Choose implementations ──────────────────────────────
// Option A: In-memory (fast, no persistence)
const tasksRepo = makeInMemoryTasksRepository();
const usersRepo = makeInMemoryUsersRepository();

// Option B: SQLite (persistent, real SQL — uncomment to switch)
// const sqliteDb = createSqliteDatabase('./data/module07.db');
// const tasksRepo = makeSqliteTasksRepository(sqliteDb);
// const usersRepo = makeSqliteUsersRepository(sqliteDb);
// ───────────────────────────────────────────────────────

// ── Wire services ───────────────────────────────────────
const tokensRepo  = makeTokensRepository();
const tasksService = createTasksService({ tasksRepo, usersRepo });
const authService  = createAuthService({ usersRepo, tokensRepo });

// ── Wire controllers ────────────────────────────────────
const tasksController = createTasksController({ tasksService });
const authController  = createAuthController({ authService });

// ── Wire routes ─────────────────────────────────────────
const tasksRouter = makeTasksRouter({ tasksController });
const authRouter  = makeAuthRouter({ authController });
```

**To switch from in-memory to SQLite:** comment 2 lines, uncomment 3. Zero changes to services, controllers, or routes.

---

## Testability — The Real Win

```javascript
// Unit test for tasks service — no real database, no HTTP
import { createTasksService } from '../services/tasks.service.js';

describe('TasksService.create()', () => {
  it('throws NotFoundError when assignedTo user does not exist', () => {
    // Inject a fake repository — just an object with the right interface
    const fakeTasksRepo = {
      findAll: () => [],
      findById: () => null,
      create: (d) => ({ id: '1', ...d }),
      update: () => null,
      remove: () => false,
    };

    const fakeUsersRepo = {
      findById: () => null, // always returns null — user doesn't exist
    };

    const service = createTasksService({
      tasksRepo: fakeTasksRepo,
      usersRepo: fakeUsersRepo,
    });

    expect(() => service.create({ title: 'Test', assignedTo: 'fake-user' }))
      .toThrow(NotFoundError);
  });
});
```

No SQLite. No HTTP server. No seeding. Just the business logic under test.

---

## Two SQLite Concepts Worth Knowing

### Prepared Statements

```javascript
// Without prepared statement — vulnerable to SQL injection, slow
db.exec(`SELECT * FROM tasks WHERE id = '${id}'`); // ❌

// With prepared statement — safe, fast (compiled once, run many times)
const stmt = db.prepare('SELECT * FROM tasks WHERE id = ?');
stmt.get(id); // ✅ — id is a parameter, not interpolated
```

### WAL Mode

```javascript
db.pragma('journal_mode = WAL');
```

Write-Ahead Logging allows concurrent reads while a write is happening. The default journal mode locks the entire file for any write. WAL is almost always better for web apps.

---

## Column Name Mapping

SQL conventions use `snake_case`, JavaScript uses `camelCase`. The repository is the boundary where this translation happens:

```javascript
// SQLite row: { assigned_to: '1', created_at: '2026-01-01', ... }
// JavaScript:  { assignedTo: '1',  createdAt:  '2026-01-01', ... }

const mapRowToTask = (row) => ({
  id:          row.id,
  title:       row.title,
  description: row.description,
  status:      row.status,
  priority:    row.priority,
  assignedTo:  row.assigned_to,  // snake → camel
  createdAt:   row.created_at,
  updatedAt:   row.updated_at,
});
```

This mapping lives in the repository — neither the service nor the controller knows about SQL column names.

---

## Repository Pattern vs ORM vs Raw SQL

| | Raw SQL | Repository Pattern | ORM (Prisma/TypeORM) |
|--|---------|-------------------|----------------------|
| Control | Full | Full | Limited by ORM |
| Type safety | Manual | Manual | Excellent |
| Boilerplate | High | Medium | Low |
| Testability | Hard | Excellent | Good |
| Query flexibility | Unlimited | Unlimited | Good (raw escape) |
| Abstraction leaks | None | None | Possible |
| Learning curve | SQL knowledge | Medium | ORM knowledge |

**When to choose each:**
- **Raw SQL**: maximum control, performance-critical queries, complex SQL
- **Repository pattern**: testability is paramount, want DB-agnostic code, team knows SQL
- **ORM**: rapid development, TypeScript type safety, standard CRUD is 90% of work

In interviews, knowing the trade-offs beats picking a winner.

---

## Running Module 07

```bash
npm run m07
```

**Switch to SQLite** by editing `src/module-07/index.js` — comment in-memory, uncomment SQLite block. Data persists in `data/module07.db`.

```bash
# Same API as Module 06
curl -X POST http://localhost:3007/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"admin1234"}'

# Save token and use protected routes
TOKEN=<accessToken>

curl http://localhost:3007/api/v1/tasks \
  -H "Authorization: Bearer $TOKEN"

# With SQLite: create a task and restart the server — data persists
curl -X POST http://localhost:3007/api/v1/tasks \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Persistent task","priority":"high"}'
```

---

## SR Interview Questions — Module 07

---

### Q1: What is the Repository Pattern and what problem does it solve?

**Answer:**

The Repository Pattern is an abstraction layer between the business logic (services) and the data access layer. It presents a collection-like interface (`findAll`, `findById`, `create`, `update`, `remove`) regardless of whether the underlying store is a Map, SQLite, PostgreSQL, or Redis.

Problems it solves:
1. **Testability** — services can be tested with fake repositories, no real database needed
2. **Replaceability** — swap implementations without touching business logic
3. **Separation of concerns** — services don't know about SQL, ORMs, or connection pools

Without it: changing the database requires touching every service. With it: change the repository, everything else stays the same.

---

### Q2: What is Dependency Injection and how does it differ from importing?

**Answer:**

With a regular import, the module is hardcoded: `import * as repo from './repo.js'` — the module decides its own dependency. You can't change it from outside.

With DI, the dependency is passed in: `createTasksService({ tasksRepo })` — the caller decides what `tasksRepo` is. The service just calls methods on whatever it receives.

The Dependency Inversion Principle (the D in SOLID) states that high-level modules (services) should depend on abstractions (interfaces), not on low-level concretions (specific database implementations). DI is how you implement this in JavaScript without a framework.

---

### Q3: What is the Composition Root and why does it matter?

**Answer:**

The Composition Root is the single place where all dependencies are instantiated and wired together — typically the `index.js` entry point. Every other module receives its dependencies as parameters.

It matters because:
- **One place to change** — swapping a database implementation is one block change in `index.js`
- **Explicit dependency graph** — reading `index.js` shows you exactly how everything connects
- **No "magic"** — no IoC containers scanning for decorators or scanning the filesystem

The alternative (each module creates its own dependencies) leads to scattered construction logic and hidden coupling.

---

### Q4: How would you unit test a service that has database dependencies?

**Answer:**

Inject a fake repository that satisfies the same interface but stores data in memory and returns controlled values:

```javascript
// The fake needs ONLY the methods the service actually calls
const fakeRepo = {
  findById: jest.fn().mockReturnValue(null), // simulate missing record
  create: jest.fn().mockImplementation((d) => ({ id: '1', ...d })),
};

const service = createTasksService({ tasksRepo: fakeRepo, usersRepo: {} });

await expect(service.getById('missing')).rejects.toThrow(NotFoundError);
expect(fakeRepo.findById).toHaveBeenCalledWith('missing');
```

No database connection. No HTTP server. Test runs in milliseconds.
This only works if the service receives its repos via DI — which is why the pattern exists.

---

### Q5: Repository pattern vs ORM — when would you choose each?

**Answer:**

Choose **ORM** (Prisma, TypeORM) when:
- Team is writing TypeScript and wants auto-generated types from the schema
- The app is CRUD-heavy and complex queries are rare
- Rapid development speed is the priority
- You're OK accepting the ORM's abstraction for 20% of edge cases

Choose **Repository Pattern** when:
- Testability is critical (easier to mock repositories than ORM clients)
- The team writes complex SQL or database-specific queries
- You need to support multiple database backends
- You want clear ownership: "this file handles data access, that file handles business logic"

In practice: many production apps use an ORM but wrap it behind repository functions to preserve testability. You get ORM ergonomics + the ability to inject fakes in tests.

---

*Next: Module 08 — Security (rate limiting, CORS, input sanitization, environment config)*
