// Tasks Service — receives repositories via DI.
// No imports from the data layer. Testable with any object that satisfies the interface.

import { NotFoundError, ValidationError } from '../errors/AppError.js';

export const createTasksService = ({ tasksRepo, usersRepo }) => {
  const getAll = ({ status, priority, page = 1, limit = 20 } = {}) => {
    const allTasks = tasksRepo.findAll({ status, priority });
    const total    = allTasks.length;
    const tasks    = allTasks.slice((page - 1) * limit, page * limit);
    return { tasks, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  };

  const getById = (id) => {
    const task = tasksRepo.findById(id);
    if (!task) throw new NotFoundError('Task', id);
    return task;
  };

  const create = ({ title, description, priority, status, assignedTo }) => {
    if (assignedTo) {
      const user = usersRepo.findById(assignedTo);
      if (!user) throw new NotFoundError('User', assignedTo);
    }
    return tasksRepo.create({ title, description, priority, status, assignedTo });
  };

  const update = (id, updates) => {
    const existing = tasksRepo.findById(id);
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

  const remove = (id) => {
    if (!tasksRepo.remove(id)) throw new NotFoundError('Task', id);
  };

  return { getAll, getById, create, update, remove };
};
