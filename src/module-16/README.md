# Module 16 — TypeDI: Production-grade DI in Express + TypeScript

> Same app as module-15. Same endpoints, same Zod schemas, same error model.
> The change: every dependency edge in the graph goes through a TypeDI
> container. The result: code that's testable, swappable, and SOLID by
> construction — not by hope.

## Run

```bash
npm install                   # picks up typedi + reflect-metadata
npm run m16                   # compiles + starts server on http://localhost:3016
npm run typecheck:m16         # type-checks module-16 only
npm run build:m16             # just compile, no run
```

> Why `tsc` instead of `tsx` for this module? `tsx` is built on `esbuild`,
> which intentionally ignores `emitDecoratorMetadata`. Without that
> metadata TypeDI can't read constructor parameter types. We compile with
> `tsc` (which honours every flag) to `dist/module-16/` and run that
> output with `node`. The trade-off is a one-second build step before
> the server starts; the win is real, reflection-driven DI.

## The 60-second pitch

**Without DI:**
```ts
import { tasksRepo } from '../repositories/tasksRepo';

export class TasksService {
  getAll() { return tasksRepo.findAll(); }   // welded to one impl
}
```

**With DI (TypeDI):**
```ts
@Service()
export class TasksService {
  constructor(
    @Inject(TASKS_REPO_TOKEN) private repo: TasksRepository, // interface!
  ) {}
  getAll() { return this.repo.findAll(); }
}
```

The service doesn't care which implementation of `TasksRepository` it
gets. The composition root (`di/container.ts`) is the only file that
makes that decision.

## SOLID, applied

| Principle | Where you see it in module-16 |
|---|---|
| **S — Single Responsibility** | A repo only persists. A service only enforces rules. A controller only adapts HTTP. Each has *one* reason to change. |
| **O — Open / Closed** | Adding a `RedisTokensRepository` means a new class + one line in `di/container.ts`. `AuthService` is not touched. |
| **L — Liskov Substitution** | Any class implementing `TasksRepository` plugs in. The service treats all impls the same. |
| **I — Interface Segregation** | `TasksRepository` has 5 methods. Nothing more. Consumers never depend on methods they don't call. |
| **D — Dependency Inversion** | Services depend on `Token<TasksRepository>` (abstraction), never on `InMemoryTasksRepository` (concrete). The arrow points to the abstraction in both directions. |

## Other principles you get for free

- **Inversion of Control** — the container constructs and owns objects; consumers just declare what they need.
- **Composition Root** — `di/container.ts` is the single place where concrete bindings live.
- **Explicit Dependencies** — every collaborator appears in the constructor signature; no hidden singletons; no service locator.
- **Composition over Inheritance** — behaviour comes from injected collaborators, not from extending a base class.
- **Separation of Concerns** — `routes/` ↔ `controllers/` ↔ `services/` ↔ `repositories/` form a strict one-way dependency chain.
- **Tell-Don't-Ask** — controllers tell services what to do; nobody asks "are you the real implementation?".

## File map

```
src/module-16/
├── di/
│   ├── tokens.ts             # interface tokens (DIP enforcement)
│   └── container.ts          # composition root — the only "concrete" file
├── domain/
│   └── types.ts              # domain types + repository interfaces
├── repositories/             # @Service({ id: TOKEN }) implementations
│   ├── tasks.repository.ts
│   ├── users.repository.ts
│   └── tokens.repository.ts
├── services/                 # @Service classes — business rules
│   ├── tasks.service.ts
│   └── auth.service.ts
├── controllers/              # @Service classes — HTTP adapters
│   ├── tasks.controller.ts
│   └── auth.controller.ts
├── routes/                   # routers that pull controllers from container
│   ├── tasks.routes.ts
│   └── auth.routes.ts
├── middleware/               # request-id, validate, authenticate, errors
├── schemas/                  # Zod schemas (also act as types via z.infer)
├── errors/AppError.ts        # typed error hierarchy
├── config/auth.config.ts     # config — bound to AUTH_CONFIG_TOKEN
├── types/express.d.ts        # ambient request augmentation
├── app.ts                    # createApp(overrides) — uses the container
├── index.ts                  # entry; imports 'reflect-metadata' first
└── tsconfig.json             # enables experimentalDecorators + emitDecoratorMetadata
```

## Testing pattern

`createApp({ tokensRepo: new FakeTokensRepo() })` — that's it. The whole
graph rebuilds with one collaborator swapped. No monkey-patching, no
`jest.mock(...)`, no spaghetti.

## Why not just keep using factory functions like module-15?

You absolutely can; module-15 is also clean. The trade-offs:

| Concern | Factory functions (m15) | TypeDI (m16) |
|---|---|---|
| Boilerplate per service | low | very low |
| Wiring boilerplate in composition root | grows linearly | constant |
| Interface-based DI | manual via deps interface | first-class via `Token<T>` |
| Test isolation | passes deps as args | rebuild container with overrides |
| Cognitive load | nil | one library to learn |
| Bundle / startup cost | nil | ~30 KB + reflect-metadata |

Pick whichever suits your team. The patterns transfer either way.
