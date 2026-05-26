// Tasks Service — business logic only.
//
// Compare to Module 04: all format validation is gone (Zod handles it).
// Only business invariants remain here:
//   1. assignedTo user must exist
//   2. status transitions (done → todo blocked)
//
// This is the service at its cleanest — pure domain logic.

import * as tasksRepo from '../repositories/tasks.repository.js';
import * as usersRepo from '../repositories/users.repository.js';
import { NotFoundError, ValidationError } from '../errors/AppError.js';

export const getAll = ({ status, priority, page = 1, limit = 20 } = {}) => {
  const allTasks = tasksRepo.findAll({ status, priority });
  const total = allTasks.length;
  const tasks = allTasks.slice((page - 1) * limit, page * limit);
  return { tasks, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
};

export const getById = (id) => {
  const task = tasksRepo.findById(id);
  if (!task) throw new NotFoundError('Task', id);
  return task;
};

export const create = ({ title, description, priority, status, assignedTo }) => {
  // Business rule only — format already validated by Zod
  if (assignedTo) {
    const user = usersRepo.findById(assignedTo);
    if (!user) throw new NotFoundError('User', assignedTo);
  }
  return tasksRepo.create({ title, description, priority, status, assignedTo });
};

export const update = (id, updates) => {
  const existing = tasksRepo.findById(id);
  if (!existing) throw new NotFoundError('Task', id);

  // Domain rule: once done, cannot revert to todo
  if (existing.status === 'done' && updates.status === 'todo') {
    throw new ValidationError("Cannot revert a completed task back to 'todo'");
  }

  if (updates.assignedTo) {
    const user = usersRepo.findById(updates.assignedTo);
    if (!user) throw new NotFoundError('User', updates.assignedTo);
  }

  return tasksRepo.update(id, updates);
};

export const remove = (id) => {
  if (!tasksRepo.remove(id)) throw new NotFoundError('Task', id);
};
