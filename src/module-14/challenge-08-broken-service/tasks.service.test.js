// Challenge 8: Write tests that expose all 4 bugs in tasks.service.js
// Your tests should FAIL against the broken implementation above.
// After writing tests, fix the service and verify they all pass.

import { describe, it, expect, beforeEach } from 'vitest';
import { createTasksService } from './tasks.service.js';
import { NotFoundError, ForbiddenError, ValidationError } from './errors/AppError.js';

// ─── Fake Repository ──────────────────────────────────────────────────────────

function makeFakeTasksRepository(initial = []) {
  const tasks = new Map(initial.map(t => [t.id, { ...t }]));
  let seq = initial.length;

  return {
    async create(data) {
      const task = { id: `task-${++seq}`, status: 'todo', ...data };
      tasks.set(task.id, task);
      return { ...task };
    },
    async findAll(filters = {}) {
      return [...tasks.values()].filter(t =>
        (!filters.status || t.status === filters.status) &&
        (!filters.userId || t.userId === filters.userId)
      );
    },
    async findById(id) {
      return tasks.has(id) ? { ...tasks.get(id) } : null;
    },
    async update(id, data) {
      if (!tasks.has(id)) return null;
      const updated = { ...tasks.get(id), ...data };
      tasks.set(id, updated);
      return { ...updated };
    },
    async remove(id) {
      const task = tasks.get(id);
      tasks.delete(id);
      return task ?? null;
    },
  };
}

// ─── Test Users ───────────────────────────────────────────────────────────────

const admin = { id: 'u-admin', role: 'admin' };
const alice = { id: 'u-alice', role: 'member' };
const bob   = { id: 'u-bob',   role: 'member' };

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('TasksService', () => {
  let tasksRepo;
  let service;

  beforeEach(() => {
    tasksRepo = makeFakeTasksRepository();
    service   = createTasksService({ tasksRepo });
  });

  describe('create', () => {
    it('creates a task with valid data', async () => {
      const task = await service.create({ title: 'Fix bug' }, alice);
      expect(task.title).toBe('Fix bug');
      expect(task.userId).toBe(alice.id);
      expect(task.status).toBe('todo');
    });

    // TODO: write a test that exposes Bug 1
    // Expected: create({ title: '   ' }, alice) should throw ValidationError
    // Actual:   it silently creates a task with blank title
    it.todo('Bug 1 — rejects blank title after trim');
  });

  describe('findAll', () => {
    beforeEach(async () => {
      // Seed: alice owns task-1, bob owns task-2
      await tasksRepo.create({ title: 'Alice task', userId: alice.id });
      await tasksRepo.create({ title: 'Bob task',   userId: bob.id });
    });

    it('admin sees all tasks', async () => {
      const tasks = await service.findAll({}, admin);
      expect(tasks).toHaveLength(2);
    });

    // TODO: write a test that exposes Bug 2
    // Expected: alice (member) should only see her own tasks
    // Actual:   she sees all tasks including bob's
    it.todo('Bug 2 — member only sees own tasks');
  });

  describe('update', () => {
    let aliceTask;

    beforeEach(async () => {
      aliceTask = await tasksRepo.create({ title: 'Alice task', userId: alice.id, status: 'done' });
    });

    it('allows owner to update their task', async () => {
      const updated = await service.update(aliceTask.id, { title: 'Updated' }, alice);
      expect(updated.title).toBe('Updated');
    });

    it('blocks non-owner from updating', async () => {
      await expect(
        service.update(aliceTask.id, { title: 'Hijack' }, bob)
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    // TODO: write a test that exposes Bug 3
    // Expected: update(id, { status: 'todo' }, alice) on a 'done' task → ForbiddenError
    // Actual:   transition is allowed
    it.todo('Bug 3 — cannot revert done task to todo or in-progress');
  });

  describe('remove', () => {
    let aliceTask;

    beforeEach(async () => {
      aliceTask = await tasksRepo.create({ title: 'Alice task', userId: alice.id });
    });

    it('allows owner to delete their task', async () => {
      await expect(service.remove(aliceTask.id, alice)).resolves.toBeDefined();
    });

    // TODO: write a test that exposes Bug 4
    // Expected: bob (not owner, not admin) trying to delete alice's task → ForbiddenError
    // Actual:   deletion succeeds
    it.todo('Bug 4 — non-owner cannot delete another user\'s task');
  });

  describe('bulkCreate', () => {
    it('throws if items is empty', async () => {
      await expect(service.bulkCreate([], alice)).rejects.toBeInstanceOf(ValidationError);
    });

    it('throws if items is not an array', async () => {
      await expect(service.bulkCreate(null, alice)).rejects.toBeInstanceOf(ValidationError);
    });

    // TODO: write a test that exposes Bug 5 (bonus)
    // Expected: bulkCreate([{ title: '  ' }], alice) → ValidationError
    // Actual:   blank title slips through
    it.todo('Bug 5 (bonus) — bulkCreate rejects items with blank title');
  });
});
