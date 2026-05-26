// Challenge 8: Write Tests for a Broken Service
// Docs: docs/module-14-interview-challenges.md#challenge-8-write-tests-for-a-broken-service
//
// This service has 4 bugs. Write tests in tasks.service.test.js that expose all of them.
// Tests should FAIL against this code and PASS against a correct implementation.

import { NotFoundError, ForbiddenError, ValidationError } from './errors/AppError.js';

export function createTasksService({ tasksRepo }) {
  return {
    async create(data, requestingUser) {
      // Expected rules:
      //   - title required, must not be blank after trim
      //   - default status: 'todo'
      return tasksRepo.create({
        ...data,
        userId: requestingUser.id,
      });
    },

    async findAll(filters, requestingUser) {
      // Expected rules:
      //   - admins see all tasks
      //   - members see only tasks where userId === requestingUser.id
      const tasks = await tasksRepo.findAll(filters);
      return tasks; // BUG: ignores requestingUser.role
    },

    async update(id, data, requestingUser) {
      // Expected rules:
      //   - task must exist
      //   - only owner or admin may update
      //   - status 'done' → any other status is forbidden
      const task = await tasksRepo.findById(id);
      if (!task) throw new NotFoundError(`Task ${id} not found`);

      if (requestingUser.role !== 'admin' && task.userId !== requestingUser.id) {
        throw new ForbiddenError('Not your task');
      }

      // BUG: no guard for done → todo or done → in-progress transition
      return tasksRepo.update(id, { ...task, ...data });
    },

    async remove(id, requestingUser) {
      // Expected rules:
      //   - task must exist
      //   - only owner or admin may delete
      const task = await tasksRepo.findById(id);
      if (!task) throw new NotFoundError(`Task ${id} not found`);

      // BUG: no ownership/admin check
      return tasksRepo.remove(id);
    },

    async bulkCreate(items, requestingUser) {
      // Expected rules:
      //   - items must be a non-empty array
      //   - each item's title must not be blank (same rule as create)
      //   - all-or-nothing: if any invalid, throw before any create
      if (!Array.isArray(items) || items.length === 0) {
        throw new ValidationError('items must be a non-empty array');
      }

      // BUG: no per-item title validation — blank titles slip through
      return Promise.all(
        items.map(item => tasksRepo.create({ ...item, userId: requestingUser.id }))
      );
    },
  };
}
