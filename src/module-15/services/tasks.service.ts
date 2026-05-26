// =============================================================================
// MODULE 15: Tasks Service — Typed Factory Function
// =============================================================================
// TS PATTERN: Typed dependency injection via interface.
//
// The function accepts `{ tasksRepo: TasksRepository, usersRepo: UsersRepository }`.
// TypeScript enforces that whatever is passed satisfies the interface contract.
// If an implementation is missing `findById`, TypeScript errors at the call site
// (in index.ts), not deep inside the service. This is structural typing at work.
//
// STRICT NULL HANDLING:
//   `tasksRepo.findById(id)` returns `Task | null`.
//   We must check for null before proceeding — TypeScript will not let us
//   call `task.title` on a `Task | null` value without narrowing first.
// =============================================================================

import { NotFoundError, ValidationError } from '../errors/AppError.js';
import type { TasksRepository, UsersRepository, PaginatedTasks, Task } from '../repositories/types.js';
import type { CreateTaskInput, UpdateTaskInput, ListTasksQuery } from '../schemas/tasks.schema.js';

// TS PATTERN: Declare the deps shape as an interface, not inline.
// Easier to read, reusable, and shows up cleanly in documentation.
interface TasksServiceDeps {
  tasksRepo: TasksRepository;
  usersRepo: UsersRepository;
}

// TS PATTERN: Return type of createTasksService is inferred from the returned object.
// You could annotate it explicitly, but inference is fine here and reduces duplication.
export function createTasksService({ tasksRepo, usersRepo }: TasksServiceDeps) {
  function getAll(query: ListTasksQuery): PaginatedTasks {
    const { status, priority, page, limit } = query;
    const allTasks = tasksRepo.findAll({ status, priority });
    const total    = allTasks.length;
    const tasks    = allTasks.slice((page - 1) * limit, page * limit);
    return { tasks, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  function getById(id: string): Task {
    // TS PATTERN: narrowing `Task | null` — must handle null before use
    const task = tasksRepo.findById(id);
    if (!task) throw new NotFoundError('Task', id);
    return task; // TypeScript now knows task is Task (not null)
  }

  function create(data: CreateTaskInput): Task {
    if (data.assignedTo) {
      const user = usersRepo.findById(data.assignedTo);
      if (!user) throw new NotFoundError('User', data.assignedTo);
    }
    return tasksRepo.create({
      title:       data.title,
      description: data.description ?? null,
      priority:    data.priority,
      status:      data.status,
      assignedTo:  data.assignedTo ?? null,
    });
  }

  function update(id: string, data: UpdateTaskInput): Task {
    const existing = tasksRepo.findById(id);
    if (!existing) throw new NotFoundError('Task', id);

    if (existing.status === 'done' && data.status === 'todo') {
      throw new ValidationError("Cannot revert a completed task back to 'todo'");
    }

    if (data.assignedTo) {
      const user = usersRepo.findById(data.assignedTo);
      if (!user) throw new NotFoundError('User', data.assignedTo);
    }

    const updated = tasksRepo.update(id, data);
    if (!updated) throw new NotFoundError('Task', id); // concurrent delete race
    return updated;
  }

  function remove(id: string): void {
    const deleted = tasksRepo.remove(id);
    if (!deleted) throw new NotFoundError('Task', id);
  }

  return { getAll, getById, create, update, remove };
}

export type TasksService = ReturnType<typeof createTasksService>;
