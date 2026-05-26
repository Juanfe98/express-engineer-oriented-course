// =============================================================================
// MODULE 16: Tasks Repository — TypeDI @Service implementation
// =============================================================================
// This class *implements* TasksRepository. It is bound to TASKS_REPO_TOKEN in
// di/container.ts. Consumers (services, other repositories) inject the TOKEN,
// never this class. That gives us:
//
//   - Liskov Substitution: any class implementing TasksRepository is a valid
//     drop-in (in-memory today, SQLite tomorrow, Postgres for prod).
//   - Open/Closed: extending behaviour means writing a new implementation;
//     existing services don't change.
//   - Dependency Inversion: services depend on the interface, not on this
//     concrete class.
//
// Why a class and not a factory function (the module-15 style)?
//   TypeDI's killer feature is *constructor* dependency injection driven by
//   reflect-metadata. Classes give us that for free. Factory functions still
//   work — TypeDI supports them via `@Service({ factory: ... })` — but
//   classes are the idiomatic style and read much better with @Inject.
// =============================================================================

import { randomUUID } from 'node:crypto';
import { Service } from 'typedi';
import { TASKS_REPO_TOKEN } from '../di/tokens.js';
import type {
  Task,
  TasksRepository,
  CreateTaskData,
  UpdateTaskData,
  TaskFilters,
} from '../domain/types.js';

@Service({ id: TASKS_REPO_TOKEN })
export class InMemoryTasksRepository implements TasksRepository {
  // SINGLE RESPONSIBILITY: this class only knows how to *store* tasks.
  // It does not validate input (schemas do that) or apply business rules
  // (services do that). One reason to change → one place to edit.
  private readonly db = new Map<string, Task>();

  constructor() {
    const seed: Task[] = [
      { id: '1', title: 'Learn Express fundamentals', description: 'Module 01', status: 'done',         priority: 'high', assignedTo: '1',  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: '2', title: 'Understand middleware',       description: 'Module 02', status: 'in-progress', priority: 'high', assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: '3', title: 'Master DI with TypeDI',       description: 'Module 16', status: 'todo',        priority: 'high', assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ];
    seed.forEach((t) => this.db.set(t.id, t));
  }

  findAll({ status, priority }: TaskFilters = {}): Task[] {
    let tasks = Array.from(this.db.values());
    if (status)   tasks = tasks.filter((t) => t.status   === status);
    if (priority) tasks = tasks.filter((t) => t.priority === priority);
    return tasks;
  }

  findById(id: string): Task | null {
    return this.db.get(id) ?? null;
  }

  create(data: CreateTaskData): Task {
    const task: Task = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...data,
    };
    this.db.set(task.id, task);
    return { ...task };
  }

  update(id: string, data: UpdateTaskData): Task | null {
    const existing = this.db.get(id);
    if (!existing) return null;
    const updated: Task = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
    this.db.set(id, updated);
    return { ...updated };
  }

  remove(id: string): boolean {
    return this.db.delete(id);
  }
}
