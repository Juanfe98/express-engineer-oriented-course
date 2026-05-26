// =============================================================================
// MODULE 16: Composition Root — the ONE place that knows concrete bindings
// =============================================================================
// EVERY OTHER FILE in module-16 depends on abstractions:
//
//   • services depend on repository INTERFACES (via Tokens)
//   • controllers depend on service CLASSES (concrete, but small contract)
//   • routes depend on controller CLASSES
//
// Only this file decides:
//
//   • "InMemoryTasksRepository implements TasksRepository"
//   • "authConfig is the AuthConfig the app uses"
//
// SYSTEM DESIGN NOTE — Composition Root pattern (Mark Seemann):
// Every long-lived app has a "wiring graph": which classes connect to
// which. If that graph is spread across the codebase you get implicit
// coupling — touching one file ripples everywhere. Concentrating wiring
// into a single boring file (this one) means the graph is explicit,
// reviewable in one diff, and trivially swappable for tests or new
// backends. It is the architectural twin of `main()` in C: the only
// place allowed to know "the real world".
//
// Want a SQLite-backed repo in prod and an in-memory one in tests?
// Change the binding in this file. Nothing else.
// =============================================================================

import { Container, type ContainerInstance } from 'typedi';

import { authConfig } from '../config/auth.config.js';
import {
  AUTH_CONFIG_TOKEN,
  TASKS_REPO_TOKEN,
  TOKENS_REPO_TOKEN,
  USERS_REPO_TOKEN,
} from './tokens.js';

// Importing the repo modules is a SIDE EFFECT — their @Service decorators
// run at import time and register each class against the global TypeDI
// container. We use the named import so tsc keeps the side-effect import
// in the emitted graph.
import { InMemoryTasksRepository }  from '../repositories/tasks.repository.js';
import { InMemoryUsersRepository }  from '../repositories/users.repository.js';
import { InMemoryTokensRepository } from '../repositories/tokens.repository.js';

export interface ContainerOverrides {
  tasksRepo?:  InstanceType<typeof InMemoryTasksRepository>;
  usersRepo?:  InstanceType<typeof InMemoryUsersRepository>;
  tokensRepo?: InstanceType<typeof InMemoryTokensRepository>;
  authConfig?: typeof authConfig;
}

/**
 * Configure the application container.
 *
 * Production calls this with no args (the @Service decorators have already
 * bound each repo to its interface Token at module load — we only need
 * to bind the config value).
 *
 * Tests pass overrides. A test stub set here clobbers the @Service binding
 * for the rest of the process; tests should restore state via
 * `Container.reset()` + re-import in `afterEach`, OR — preferred — use
 * scoped containers via `Container.of('test-xyz')`.
 *
 * IMPORTANT: do NOT call `Container.reset()` here. Resetting the global
 * container would wipe every @Service registration the decorators put in
 * place, including the ones in `repositories/`, `services/`, and
 * `controllers/`. The container would then construct *the class itself*
 * instead of an instance — silent, infuriating bug.
 */
export function buildContainer(overrides: ContainerOverrides = {}): ContainerInstance {
  // `Container.of('default')` returns the default ContainerInstance — the
  // same one the @Service decorators register against. We bind every Token
  // here explicitly so the composition root reads as one obvious truth
  // table: TOKEN → concrete value. (We *could* rely solely on the
  // `@Service({ id: TOKEN })` decorators on the repos, but binding here
  // too means the wiring is grep-able from a single file.)
  const c = Container.of('default');

  c.set(AUTH_CONFIG_TOKEN, overrides.authConfig ?? authConfig);
  c.set(TASKS_REPO_TOKEN,  overrides.tasksRepo  ?? new InMemoryTasksRepository());
  c.set(USERS_REPO_TOKEN,  overrides.usersRepo  ?? new InMemoryUsersRepository());
  c.set(TOKENS_REPO_TOKEN, overrides.tokensRepo ?? new InMemoryTokensRepository());

  return c;
}
