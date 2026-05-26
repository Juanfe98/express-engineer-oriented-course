// Tasks Service — receives repositories via DI.
//
// CHANGE FROM MODULE 11:
//   All methods are now async — the cache-aside repository uses Redis (async by nature).
//   The service doesn't know it's Redis; it just awaits the repository interface.
//   This is DI's payoff: the service code barely changed, only async/await added.

import { NotFoundError, ValidationError } from '../errors/AppError.js';

export const createTasksService = ({ tasksRepo, usersRepo }) => {
  const getAll = async ({ status, priority, page = 1, limit = 20 } = {}) => {
    const allTasks = await tasksRepo.findAll({ status, priority });
    const total    = allTasks.length;
    const tasks    = allTasks.slice((page - 1) * limit, page * limit);
    return { tasks, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  };

  const getById = async (id) => {
    const task = await tasksRepo.findById(id);
    if (!task) throw new NotFoundError('Task', id);
    return task;
  };

  const create = async ({ title, description, priority, status, assignedTo }) => {
    if (assignedTo) {
      const user = usersRepo.findById(assignedTo);
      if (!user) throw new NotFoundError('User', assignedTo);
    }
    return tasksRepo.create({ title, description, priority, status, assignedTo });
  };

  const update = async (id, updates) => {
    const existing = await tasksRepo.findById(id);
    if (!existing) throw new NotFoundError('Task', id);
    if (existing.status === 'done' && updates.status === 'todo') {
      throw new ValidationError("Cannot revert a completed task back to 'todo'");
    }
    if (updates.assignedTo) {
      const user = usersRepo.findById(updates.assignedTo);
      if (!user) throw new NotFoundError('User', updates.assignedTo);
    }
    return tasksRepo.update(id, updates);
  };

  const remove = async (id) => {
    if (!(await tasksRepo.remove(id))) throw new NotFoundError('Task', id);
  };

  return { getAll, getById, create, update, remove };
};
