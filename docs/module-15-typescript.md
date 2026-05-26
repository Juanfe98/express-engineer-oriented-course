# Module 15 — TypeScript

Full TypeScript port of the Module 10 app. Every file is annotated with `// TS PATTERN:` comments pointing out what TypeScript adds and why.

```bash
npm run m15        # start on port 3015
npm run typecheck  # tsc --noEmit — should be zero errors
```

---

## Why TypeScript for Node.js / Express

Most SR Node.js positions require TypeScript. It adds:

1. **Compile-time contract enforcement** — wrong function signatures, missing fields, and null access errors caught before the code runs
2. **Self-documenting code** — types replace most comments; `Task | null` is more honest than `// may return null`
3. **Safer refactors** — rename a property → TypeScript shows every callsite that breaks
4. **Better IDE support** — autocomplete and go-to-definition on your own types, not just third-party libs

---

## tsconfig.json Explained

```json
{
  "compilerOptions": {
    "target": "ES2022",        // Node 20+ supports all ES2022 features natively
    "module": "NodeNext",      // correct for "type":"module" in package.json
    "moduleResolution": "NodeNext", // requires .js extensions in import paths
    "strict": true,            // enables strictNullChecks, noImplicitAny, etc.
    "esModuleInterop": true,   // default imports from CJS modules (import express from 'express')
    "skipLibCheck": true,      // don't check node_modules .d.ts — faster
    "noEmit": true             // type-check only; tsx handles transpilation
  }
}
```

**`"module": "NodeNext"` + `.js` extensions:**

With `NodeNext`, TypeScript requires explicit `.js` extensions in import paths:

```typescript
import { AppError } from './errors/AppError.js'; // ← .js, not .ts
```

At runtime, `tsx` resolves `AppError.js` → `AppError.ts`. This is the production-correct setup. The alternative `"moduleResolution": "bundler"` doesn't require extensions but is intended for webpack/vite, not Node.js.

---

## Pattern 1: Module Augmentation

**File:** `src/module-15/types/express.d.ts`

Express allows extending its `Request` type via the `Express` global namespace. Every middleware that adds a property (`req.user`, `req.id`, `req.validated`) must declare it here.

```typescript
declare namespace Express {
  interface Request {
    id: string;
    user?: { userId: string; role: 'admin' | 'member' };
    validated?: unknown;
  }
}
```

**Without this file:** TypeScript errors on every `req.user` access:
```
Property 'user' does not exist on type 'Request<ParamsDictionary, ...>'
```

**Key rule:** The file must have no `import` or `export` at the top level. As soon as you add one, TypeScript treats it as a module and the `declare namespace` becomes local — it no longer merges with Express's types.

---

## Pattern 2: Repository Interfaces

**File:** `src/module-15/repositories/types.ts`

The repository interface is the TypeScript enforcement of Dependency Injection:

```typescript
export interface TasksRepository {
  findAll(filters?: TaskFilters): Task[];
  findById(id: string): Task | null;     // strict null — caller must check
  create(data: CreateTaskData): Task;
  update(id: string, data: UpdateTaskData): Task | null;
  remove(id: string): boolean;
}
```

The implementation annotates its return type:

```typescript
export function makeInMemoryTasksRepository(): TasksRepository { ... }
//                                           ^^^^^^^^^^^^^^^^^
// TypeScript errors if any method is missing or has the wrong signature
```

**`interface` vs `type` for repositories:**

Both work. `interface` is preferred for object shapes that multiple things will implement — the error messages are clearer ("does not implement interface TasksRepository: missing findAll").

---

## Pattern 3: `z.infer<>` — Schema as Type

**File:** `src/module-15/schemas/tasks.schema.ts`

Old approach (manual duplication):
```typescript
// Zod schema
const createTaskSchema = z.object({ body: z.object({ title: z.string() }) });
// Manual interface — must be kept in sync with the schema above
interface CreateTaskBody { title: string; }
```

Zod approach:
```typescript
// Schema only — type is derived automatically
export const createTaskSchema = z.object({
  body: z.object({ title: z.string().trim().min(1) }),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>['body'];
// CreateTaskInput = { title: string }
// If the schema changes, the type updates automatically
```

**`z.infer<>` gives the OUTPUT type** (after transforms like `.trim()`, `.default()`, `.coerce.number()`). The input type (before transforms) is `z.input<typeof schema>`.

**Zod v4 breaking changes vs Zod v3:**

| Zod v3 | Zod v4 |
|--------|--------|
| `z.enum(['a','b'], { errorMap: () => ({message: '...'}) })` | `z.enum(['a','b'], { error: '...' })` |
| `z.string({ required_error: '...' })` | `z.string({ error: '...' })` |
| `.default({})` on object with field-level defaults | Must provide full default: `.default({ page: 1, limit: 20 })` |

---

## Pattern 4: `RequestHandler` and `ErrorRequestHandler`

**Files:** `src/module-15/middleware/*.ts`

`RequestHandler` is the correct TypeScript type for Express middleware:

```typescript
import type { RequestHandler } from 'express';

// Without type annotation — TypeScript infers param types as `any`
app.use((req, res, next) => { ... });

// With RequestHandler — params are typed correctly
export const requestId: RequestHandler = (req, _res, next) => {
  req.id = crypto.randomUUID(); // ✓ req.id is declared in our augmentation
  next();
};
```

For error middleware (4-param), use `ErrorRequestHandler`:

```typescript
import type { ErrorRequestHandler } from 'express';

const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // err is typed as `unknown` in Express 5 (was `any` in Express 4 @types)
  ...
};
```

---

## Pattern 5: `unknown` in Catch Blocks

**File:** `src/module-15/middleware/errorHandler.ts`

This is the most important TypeScript difference from JavaScript.

```typescript
// JavaScript — err is `any`: dangerous, no type checking
try { ... } catch (err) {
  console.log(err.message); // ✓ no error even if err is a string
}

// TypeScript strict — err is `unknown`: must narrow before accessing
try { ... } catch (err) {
  console.log(err.message); // ✗ ERROR: Object is of type 'unknown'

  // Correct: narrow first
  if (err instanceof Error) {
    console.log(err.message); // ✓ TypeScript knows err.message exists
  }
}
```

In the error handler, the full narrowing chain:

```typescript
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    // ✓ err.statusCode, err.name available
    res.status(err.statusCode).json({ ... });
    return;
  }

  // For non-Error throws (throw 'oops' or throw 42):
  const message = err instanceof Error ? err.message : String(err);
  res.status(500).json({ error: { message } });
};
```

---

## Pattern 6: Strict Null Checks

**Files:** `src/module-15/repositories/*.ts`, `src/module-15/services/tasks.service.ts`

`findById` returns `Task | null`:

```typescript
interface TasksRepository {
  findById(id: string): Task | null;
}
```

In the service, TypeScript forces you to handle null:

```typescript
function getById(id: string): Task {
  const task = tasksRepo.findById(id);

  // Without null check:
  return task; // ✗ ERROR: Type 'Task | null' is not assignable to type 'Task'

  // With null check:
  if (!task) throw new NotFoundError('Task', id);
  return task; // ✓ TypeScript now knows task is Task
}
```

**`null` vs `undefined` convention:**
- `null` = intentionally absent (use for repo lookups — "no task found")
- `undefined` = not provided (use for optional function params)

---

## Pattern 7: `ReturnType<typeof fn>`

**Files:** `src/module-15/services/tasks.service.ts`, `src/module-15/services/auth.service.ts`

Factory functions return anonymous object types. Instead of defining a manual interface that can drift:

```typescript
// Manual interface — must stay in sync with createTasksService by hand:
interface TasksService {
  getAll(q: ListTasksQuery): PaginatedTasks;
  getById(id: string): Task;
  // ...
}

// Derived type — always correct, zero maintenance:
export type TasksService = ReturnType<typeof createTasksService>;
```

Controllers use this type for their deps:

```typescript
interface TasksControllerDeps {
  tasksService: TasksService; // ReturnType<typeof createTasksService>
}
```

---

## Pattern 8: `as const`

**File:** `src/module-15/config/auth.config.ts`

```typescript
export const authConfig = {
  accessExpiry: '15m',   // type: string (mutable)
} as const;
// with `as const`:
// accessExpiry: '15m'   — TypeScript knows the exact literal, not just string
// The whole object is readonly — no accidental mutation
```

Useful when a library overload requires the literal type:
```typescript
jwt.sign(payload, secret, { expiresIn: '15m' }); // ✓ literal
const expiry = '15m'; // type: string — wouldn't match a literal-typed overload
```

---

## Annotated File Reading Order

Study these files in this order. Each builds on the previous.

| Step | File | Key patterns |
|------|------|-------------|
| 1 | `types/express.d.ts` | Module augmentation |
| 2 | `repositories/types.ts` | Domain types, repo interfaces, `T \| null` |
| 3 | `schemas/tasks.schema.ts` | `z.infer<>`, Zod v4 API |
| 4 | `middleware/errorHandler.ts` | `unknown` in catch, `ErrorRequestHandler` |
| 5 | `middleware/authenticate.ts` | Typed JWT payload, `instanceof` narrowing |
| 6 | `middleware/validate.ts` | Generic `RequestHandler` factory |
| 7 | `middleware/authorize.ts` | Rest params with union literal type |
| 8 | `repositories/tasks.repository.ts` | Interface implementation, `?? null` |
| 9 | `services/tasks.service.ts` | Strict null handling, typed factory deps |
| 10 | `config/auth.config.ts` | `as const`, `typeof` for type derivation |
| 11 | `controllers/tasks.controller.ts` | `req.validated` cast pattern |
| 12 | `app.ts` | Typed `createApp()` deps, `Partial<>` |

---

## SR Interview Questions: TypeScript + Express

**Q: How do you add `req.user` to Express's Request type?**

Module augmentation. Create a `.d.ts` file with no top-level imports/exports, declare `namespace Express`, and extend `interface Request`. TypeScript merges it globally.

**Q: What's wrong with `any` in a catch block?**

`any` bypasses type checking — you can access `.message` on a thrown string without TypeScript complaining. `unknown` forces you to narrow before accessing any property, which reflects reality: anything can be thrown.

**Q: Why does `findById` return `Task | null` instead of `Task | undefined`?**

Convention: `null` signals "intentionally absent" (the query ran, nothing matched). `undefined` signals "not provided" (optional param). This distinction matters for strict null checks and communicates intent.

**Q: What does `ReturnType<typeof createTasksService>` give you?**

The inferred return type of the factory function. If the service grows a new method, the type updates automatically. No need to maintain a parallel `interface TasksService`.

**Q: What does `"module": "NodeNext"` require in import paths?**

Explicit `.js` extensions: `import { foo } from './foo.js'`. TypeScript resolves `.js` to `.ts` at type-check time. `tsx` resolves it at runtime. Omitting the extension causes a runtime error with Node.js native ESM.

**Q: What's the difference between `z.infer<>` and `z.input<>`?**

`z.infer<>` gives the output type (after transforms: `.trim()`, `.default()`, `.coerce.number()`). `z.input<>` gives the input type (before transforms). For validating request bodies you want the output type — the validated, transformed data.
