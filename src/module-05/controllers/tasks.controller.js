// Tasks Controller — reads from req.validated (not raw req.body).
// Data is already parsed, trimmed, defaulted, and type-safe.

import * as tasksService from '../services/tasks.service.js';

export const getAll = (req, res) => {
  // req.validated.query has coerced page/limit (numbers), not strings
  const { query } = req.validated;
  const result = tasksService.getAll(query);
  res.json({ data: result.tasks, meta: result.meta });
};

export const getById = (req, res) => {
  const { params } = req.validated;
  const task = tasksService.getById(params.taskId);
  res.json({ data: task });
};

export const create = (req, res) => {
  const { body } = req.validated;
  // body.title is already trimmed, body.priority has default 'medium', etc.
  const task = tasksService.create(body);
  res.status(201).json({ data: task });
};

export const update = (req, res) => {
  const { params, body } = req.validated;
  const updated = tasksService.update(params.taskId, body);
  res.json({ data: updated });
};

export const remove = (req, res) => {
  const { params } = req.validated;
  tasksService.remove(params.taskId);
  res.status(204).end();
};
