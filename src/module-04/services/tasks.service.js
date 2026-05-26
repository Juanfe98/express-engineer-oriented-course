// Tasks Service — business logic layer.
//
// Rules:
//   1. No req or res — this layer knows nothing about HTTP
//   2. No direct DB access — call repository functions only
//   3. Throw AppError subclasses — never return error objects
//   4. Enforce domain invariants here (not in controllers or routes)
//
// This code could be called from an HTTP handler, a cron job,
// a CLI script, or a message queue consumer — none of them matter here.

import * as tasksRepo from '../repositories/tasks.repository.js';
import * as usersRepo from '../repositories/users.repository.js';
import { NotFoundError, ValidationError } from '../errors/AppError.js';

const VALID_STATUSES = ['todo', 'in-progress', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

// ─── Queries ──────────────────────────────────────────────────────────────────

export const getAll = ({ status, priority, page = 1, limit = 20 } = {}) => {
  // Business rule: validate filter values before hitting the data layer
  if (status && !VALID_STATUSES.includes(status)) {
    throw new ValidationError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    throw new ValidationError(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  const allTasks = tasksRepo.findAll({ status, priority });

  // Pagination logic belongs in the service — it's business logic, not HTTP logic
  const total = allTasks.length;
  const offset = (page - 1) * limit;
  const tasks = allTasks.slice(offset, offset + limit);

  return {
    tasks,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getById = (id) => {
  const task = tasksRepo.findById(id);
  // Service throws — controller doesn't need to check null
  if (!task) throw new NotFoundError('Task', id);
  return task;
};

// ─── Commands ─────────────────────────────────────────────────────────────────

export const create = async ({ title, description, priority, status, assignedTo }) => {
  // Input validation that requires domain knowledge
  const trimmedTitle = title?.trim();
  if (!trimmedTitle) throw new ValidationError('title cannot be empty');

  if (status && !VALID_STATUSES.includes(status)) {
    throw new ValidationError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    throw new ValidationError(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  // Business rule: assignedTo must reference an existing user
  // This requires a DB call — it can't live in a simple format validator
  if (assignedTo) {
    const user = usersRepo.findById(assignedTo);
    if (!user) throw new NotFoundError('User', assignedTo);
  }

  return tasksRepo.create({ title: trimmedTitle, description, priority, status, assignedTo });
};

export const update = (id, updates) => {
  // Verify task exists before updating
  const existing = tasksRepo.findById(id);
  if (!existing) throw new NotFoundError('Task', id);

  if (updates.status && !VALID_STATUSES.includes(updates.status)) {
    throw new ValidationError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  // Business rule: once a task is 'done', it cannot be moved back to 'todo'
  // This is a domain rule that absolutely belongs in the service, not the controller
  if (existing.status === 'done' && updates.status === 'todo') {
    throw new ValidationError("Cannot revert a completed task back to 'todo'");
  }

  if (updates.title !== undefined) {
    const trimmedTitle = updates.title?.trim();
    if (!trimmedTitle) throw new ValidationError('title cannot be empty');
    updates.title = trimmedTitle;
  }

  if (updates.assignedTo) {
    const user = usersRepo.findById(updates.assignedTo);
    if (!user) throw new NotFoundError('User', updates.assignedTo);
  }

  return tasksRepo.update(id, updates);
};

export const remove = (id) => {
  const deleted = tasksRepo.remove(id);
  if (!deleted) throw new NotFoundError('Task', id);
};
