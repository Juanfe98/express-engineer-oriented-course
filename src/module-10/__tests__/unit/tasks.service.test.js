// =============================================================================
// UNIT TESTS — tasks.service.js
// =============================================================================
// Unit tests:
//   - Test ONE unit in isolation (here: the service)
//   - Inject fake collaborators (repositories) — no real DB, no HTTP
//   - Run in milliseconds — 0 I/O
//   - Verify business rules, edge cases, error paths
//
// THE FAKE REPOSITORY PATTERN:
//   We don't mock the import — we inject an object that satisfies the same interface.
//   { findAll, findById, create, update, remove }
//   This is pure dependency injection — no mocking library needed.
//   The service can't tell the difference. Neither can the test.
// =============================================================================

import { describe, it, expect, beforeEach } from 'vitest';
import { createTasksService } from '../../services/tasks.service.js';
import { NotFoundError, ValidationError } from '../../errors/AppError.js';

// ─── Fake Repository Builders ─────────────────────────────────────────────────
// Each test gets a fresh repo via beforeEach — no state leaks between tests.

const makeFakeTasksRepo = (initial = []) => {
  let tasks = initial.map((t, i) => ({ id: String(i + 1), ...t }));
  let nextId = tasks.length + 1;

  return {
    findAll: ({ status, priority } = {}) => {
      let result = [...tasks];
      if (status)   result = result.filter((t) => t.status === status);
      if (priority) result = result.filter((t) => t.priority === priority);
      return result;
    },
    findById: (id) => tasks.find((t) => t.id === id) ?? null,
    create: (data) => {
      const task = { id: String(nextId++), status: 'todo', priority: 'medium', ...data };
      tasks.push(task);
      return task;
    },
    update: (id, updates) => {
      const i = tasks.findIndex((t) => t.id === id);
      if (i === -1) return null;
      tasks[i] = { ...tasks[i], ...updates };
      return tasks[i];
    },
    remove: (id) => {
      const i = tasks.findIndex((t) => t.id === id);
      if (i === -1) return false;
      tasks.splice(i, 1);
      return true;
    },
  };
};

const makeFakeUsersRepo = (initial = []) => {
  const users = initial.map((u, i) => ({ id: String(i + 1), ...u }));
  return {
    findAll:     ()     => [...users],
    findById:    (id)   => users.find((u) => u.id === id) ?? null,
    findByEmail: (email) => users.find((u) => u.email === email) ?? null,
    create: (data) => { const u = { id: String(users.length + 1), ...data }; users.push(u); return u; },
  };
};

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('tasksService.getAll', () => {
  let service;

  beforeEach(() => {
    const tasksRepo = makeFakeTasksRepo([
      { title: 'Task A', status: 'todo',        priority: 'high'   },
      { title: 'Task B', status: 'in-progress', priority: 'medium' },
      { title: 'Task C', status: 'todo',        priority: 'low'    },
    ]);
    service = createTasksService({ tasksRepo, usersRepo: makeFakeUsersRepo() });
  });

  it('returns all tasks with metadata', () => {
    const result = service.getAll();
    expect(result.tasks).toHaveLength(3);
    expect(result.meta.total).toBe(3);
    expect(result.meta.page).toBe(1);
  });

  it('filters by status', () => {
    const result = service.getAll({ status: 'todo' });
    expect(result.tasks).toHaveLength(2);
    expect(result.tasks.every((t) => t.status === 'todo')).toBe(true);
  });

  it('filters by priority', () => {
    const result = service.getAll({ priority: 'high' });
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].title).toBe('Task A');
  });

  it('paginates correctly', () => {
    const page1 = service.getAll({ page: 1, limit: 2 });
    const page2 = service.getAll({ page: 2, limit: 2 });
    expect(page1.tasks).toHaveLength(2);
    expect(page2.tasks).toHaveLength(1);
    expect(page1.meta.totalPages).toBe(2);
  });
});

describe('tasksService.getById', () => {
  let service;

  beforeEach(() => {
    const tasksRepo = makeFakeTasksRepo([{ title: 'Existing task', status: 'todo', priority: 'medium' }]);
    service = createTasksService({ tasksRepo, usersRepo: makeFakeUsersRepo() });
  });

  it('returns task when found', () => {
    const task = service.getById('1');
    expect(task.title).toBe('Existing task');
  });

  it('throws NotFoundError for unknown id', () => {
    expect(() => service.getById('999')).toThrow(NotFoundError);
  });

  it('NotFoundError message includes the id', () => {
    expect(() => service.getById('999')).toThrow("Task with id '999' not found");
  });
});

describe('tasksService.create', () => {
  let service;

  beforeEach(() => {
    const tasksRepo = makeFakeTasksRepo();
    const usersRepo = makeFakeUsersRepo([{ name: 'Alice', email: 'alice@test.com', role: 'admin' }]);
    service = createTasksService({ tasksRepo, usersRepo });
  });

  it('creates and returns new task', () => {
    const task = service.create({ title: 'New task', priority: 'high', status: 'todo' });
    expect(task.id).toBeDefined();
    expect(task.title).toBe('New task');
  });

  it('creates task with assignedTo when user exists', () => {
    const task = service.create({ title: 'Assigned', status: 'todo', priority: 'low', assignedTo: '1' });
    expect(task.assignedTo).toBe('1');
  });

  it('throws NotFoundError when assignedTo user does not exist', () => {
    expect(() =>
      service.create({ title: 'Task', status: 'todo', priority: 'low', assignedTo: '999' })
    ).toThrow(NotFoundError);
  });
});

describe('tasksService.update', () => {
  let service;

  beforeEach(() => {
    const tasksRepo = makeFakeTasksRepo([
      { title: 'Active task', status: 'in-progress', priority: 'high' },
      { title: 'Done task',   status: 'done',         priority: 'low'  },
    ]);
    service = createTasksService({ tasksRepo, usersRepo: makeFakeUsersRepo() });
  });

  it('updates task fields', () => {
    const updated = service.update('1', { title: 'Updated title' });
    expect(updated.title).toBe('Updated title');
    expect(updated.status).toBe('in-progress'); // unchanged
  });

  it('throws NotFoundError for unknown task', () => {
    expect(() => service.update('999', { title: 'x' })).toThrow(NotFoundError);
  });

  it('throws ValidationError when reverting done → todo', () => {
    // Business rule: completed tasks cannot go back to todo
    expect(() => service.update('2', { status: 'todo' })).toThrow(ValidationError);
  });

  it('allows done → in-progress (only done → todo is blocked)', () => {
    // Verify the rule is specific, not a blanket block on changing done tasks
    const updated = service.update('2', { status: 'in-progress' });
    expect(updated.status).toBe('in-progress');
  });
});

describe('tasksService.remove', () => {
  let service;

  beforeEach(() => {
    const tasksRepo = makeFakeTasksRepo([{ title: 'To delete', status: 'todo', priority: 'low' }]);
    service = createTasksService({ tasksRepo, usersRepo: makeFakeUsersRepo() });
  });

  it('removes existing task without error', () => {
    expect(() => service.remove('1')).not.toThrow();
  });

  it('throws NotFoundError for unknown task', () => {
    expect(() => service.remove('999')).toThrow(NotFoundError);
  });

  it('task is gone after removal', () => {
    service.remove('1');
    expect(() => service.getById('1')).toThrow(NotFoundError);
  });
});
