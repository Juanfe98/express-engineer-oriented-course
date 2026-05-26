// =============================================================================
// MODULE 15: Tasks Repository — In-Memory Implementation
// =============================================================================
// TS PATTERN: Implement an interface with a factory function.
//
// The return type annotation `: TasksRepository` is the key line.
// TypeScript will error at compile time if any method is missing or
// has the wrong signature — the interface is enforced, not just documented.
// =============================================================================

import type {
  Task,
  TasksRepository,
  CreateTaskData,
  UpdateTaskData,
  TaskFilters,
} from './types.js';

export function makeInMemoryTasksRepository(): TasksRepository {
  const db = new Map<string, Task>();

  const seed: Task[] = [
    { id: '1', title: 'Learn Express fundamentals', description: 'Module 01', status: 'done',        priority: 'high',   assignedTo: '1',  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: '2', title: 'Understand middleware',       description: 'Module 02', status: 'in-progress', priority: 'high',   assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: '3', title: 'Master repository pattern',   description: 'Module 07', status: 'todo',        priority: 'high',   assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  ];
  seed.forEach((t) => db.set(t.id, t));

  return {
    findAll({ status, priority }: TaskFilters = {}): Task[] {
      let tasks = Array.from(db.values());
      if (status)   tasks = tasks.filter((t) => t.status   === status);
      if (priority) tasks = tasks.filter((t) => t.priority === priority);
      return tasks;
    },

    findById(id: string): Task | null {
      // TS PATTERN: ?? null — Map.get returns undefined on miss; we normalize to null.
      return db.get(id) ?? null;
    },

    create(data: CreateTaskData): Task {
      const task: Task = {
        id:        crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...data,
      };
      db.set(task.id, task);
      return { ...task };
    },

    update(id: string, data: UpdateTaskData): Task | null {
      const existing = db.get(id);
      if (!existing) return null;
      const updated: Task = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
      db.set(id, updated);
      return { ...updated };
    },

    remove(id: string): boolean {
      return db.delete(id);
    },
  };
}
