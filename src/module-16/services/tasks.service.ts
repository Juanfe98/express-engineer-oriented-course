// =============================================================================
// MODULE 16: Tasks Service — class with TypeDI constructor injection
// =============================================================================
//
//   ╭──────────────────────────────────────────────────────────────────────╮
//   │  WHY DEPENDENCY INJECTION?  (the short version)                      │
//   │                                                                      │
//   │  Without DI:                                                         │
//   │      import { tasksRepo } from '../repositories/tasksRepo';          │
//   │      class TasksService { ... uses tasksRepo directly ... }          │
//   │                                                                      │
//   │  • This service is now welded to that specific repository module.    │
//   │  • You cannot test it without hitting the real database / Map.       │
//   │  • You cannot swap implementations without editing this file.        │
//   │                                                                      │
//   │  With DI:                                                            │
//   │      constructor(                                                    │
//   │        @Inject(TASKS_REPO_TOKEN) private tasksRepo: TasksRepository, │
//   │      ) {}                                                            │
//   │                                                                      │
//   │  • The service asks for an "abstraction" (the interface).            │
//   │  • The container decides which concrete class fulfils that.          │
//   │  • Tests pass a stub. Production passes the real one. No edits.      │
//   ╰──────────────────────────────────────────────────────────────────────╯
//
// SOLID principles this design exercises:
//
//   S — Single Responsibility:
//       This class implements *task business rules* and nothing else.
//       Storage is delegated to TasksRepository; validation is delegated to
//       Zod schemas; HTTP is delegated to controllers. One reason to change.
//
//   O — Open/Closed:
//       Want a "ProTasksService" with audit logging? Extend or replace this
//       class and rebind. Existing controllers don't change. The system is
//       open for extension, closed for modification.
//
//   L — Liskov Substitution:
//       Any TasksRepository implementation must honour the contract in
//       domain/types.ts. The service treats them all uniformly.
//
//   I — Interface Segregation:
//       Notice the interfaces are *small* (5–6 methods each). We never
//       force a consumer to depend on more than it uses. If a future
//       service needs only `findById`, give it a narrower interface.
//
//   D — Dependency Inversion:
//       The service depends on `TasksRepository` (abstraction), not on
//       `InMemoryTasksRepository` (concrete class). Token-based injection
//       is how we enforce that at the import level — there is no import of
//       a concrete repo class in this file.
//
// Other design principles satisfied automatically by adopting DI:
//
//   • Inversion of Control — the framework calls us, we don't call it.
//   • Composition over inheritance — behaviour comes from injected
//     collaborators, not from a deep class hierarchy.
//   • Separation of Concerns — each layer (controller / service / repo)
//     owns one thing and exposes a small contract to the next.
//   • Tell, don't ask — controllers tell services what to do; services
//     tell repositories. Nobody asks "are you the real implementation?".
//   • Explicit dependencies — every collaborator is named in the
//     constructor. No hidden globals, no service-locator pattern.
// =============================================================================

import { Inject, Service } from 'typedi';
import { NotFoundError, ValidationError } from '../errors/AppError.js';
import { TASKS_REPO_TOKEN, USERS_REPO_TOKEN } from '../di/tokens.js';
import type {
  TasksRepository,
  UsersRepository,
  PaginatedTasks,
  Task,
} from '../domain/types.js';
import type {
  CreateTaskInput,
  UpdateTaskInput,
  ListTasksQuery,
} from '../schemas/tasks.schema.js';

@Service()
export class TasksService {
  constructor(
    @Inject(TASKS_REPO_TOKEN) private readonly tasksRepo: TasksRepository,
    @Inject(USERS_REPO_TOKEN) private readonly usersRepo: UsersRepository,
  ) {}

  getAll(query: ListTasksQuery): PaginatedTasks {
    const { status, priority, page, limit } = query;
    const allTasks = this.tasksRepo.findAll({ status, priority });
    const total = allTasks.length;
    const tasks = allTasks.slice((page - 1) * limit, page * limit);
    return {
      tasks,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  getById(id: string): Task {
    const task = this.tasksRepo.findById(id);
    if (!task) throw new NotFoundError('Task', id);
    return task;
  }

  create(data: CreateTaskInput): Task {
    if (data.assignedTo) {
      const user = this.usersRepo.findById(data.assignedTo);
      if (!user) throw new NotFoundError('User', data.assignedTo);
    }
    return this.tasksRepo.create({
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      status: data.status,
      assignedTo: data.assignedTo ?? null,
    });
  }

  update(id: string, data: UpdateTaskInput): Task {
    const existing = this.tasksRepo.findById(id);
    if (!existing) throw new NotFoundError('Task', id);

    if (existing.status === 'done' && data.status === 'todo') {
      throw new ValidationError("Cannot revert a completed task back to 'todo'");
    }

    if (data.assignedTo) {
      const user = this.usersRepo.findById(data.assignedTo);
      if (!user) throw new NotFoundError('User', data.assignedTo);
    }

    const updated = this.tasksRepo.update(id, data);
    if (!updated) throw new NotFoundError('Task', id);
    return updated;
  }

  remove(id: string): void {
    const deleted = this.tasksRepo.remove(id);
    if (!deleted) throw new NotFoundError('Task', id);
  }
}
