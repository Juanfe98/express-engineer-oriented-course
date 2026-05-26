// Tasks Controller — HTTP adapter layer.
//
// Responsibility: translate between HTTP (req/res) and the service layer.
// Does NOT contain business logic. Does NOT access the database.
//
// Notice how thin these handlers are — they extract data, call a service,
// send a response. That's it. All the real work is in tasks.service.js.
//
// Express 5: async errors thrown by the service are automatically forwarded
// to the error handler. No try/catch needed here.

import * as tasksService from '../services/tasks.service.js';

// GET /tasks?status=...&priority=...&page=...&limit=...
export const getAll = (req, res) => {
  const { status, priority } = req.query;
  // Parse numbers from query strings — query values are always strings
  const page = req.query.page ? Number(req.query.page) : 1;
  const limit = req.query.limit ? Number(req.query.limit) : 20;

  // Delegate entirely to service — controller doesn't know about pagination logic
  const result = tasksService.getAll({ status, priority, page, limit });

  res.json({
    data: result.tasks,
    meta: result.meta,
  });
};

// GET /tasks/:taskId
export const getById = (req, res) => {
  // Service throws NotFoundError if not found — Express 5 auto-forwards to error handler
  const task = tasksService.getById(req.params.taskId);
  res.json({ data: task });
};

// POST /tasks
export const create = async (req, res) => {
  const { title, description, priority, status, assignedTo } = req.body;

  // Service handles all validation and business rules
  const task = await tasksService.create({ title, description, priority, status, assignedTo });

  res.status(201).json({ data: task });
};

// PATCH /tasks/:taskId — partial update
export const update = (req, res) => {
  const { taskId } = req.params;
  // Destructure only known fields — never spread req.body directly into a service call
  // (could allow a client to inject internal fields like id, createdAt)
  const { title, description, status, priority, assignedTo } = req.body;

  const updated = tasksService.update(taskId, {
    title,
    description,
    status,
    priority,
    assignedTo,
  });

  res.json({ data: updated });
};

// DELETE /tasks/:taskId
export const remove = (req, res) => {
  tasksService.remove(req.params.taskId);
  res.status(204).end();
};
