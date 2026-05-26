import * as tasksService from '../services/tasks.service.js';

export const getAll = (req, res) => {
  const { query } = req.validated;
  const result = tasksService.getAll(query);
  res.json({ data: result.tasks, meta: result.meta });
};

export const getById = (req, res) => {
  const task = tasksService.getById(req.validated.params.taskId);
  res.json({ data: task });
};

export const create = (req, res) => {
  const task = tasksService.create(req.validated.body);
  res.status(201).json({ data: task });
};

export const update = (req, res) => {
  const { params, body } = req.validated;
  const updated = tasksService.update(params.taskId, body);
  res.json({ data: updated });
};

export const remove = (req, res) => {
  tasksService.remove(req.validated.params.taskId);
  res.status(204).end();
};
