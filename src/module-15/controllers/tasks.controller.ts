// =============================================================================
// MODULE 15: Tasks Controller — Typed Factory
// =============================================================================
// TS PATTERN: Cast `req.validated` at the controller boundary only.
//
// `req.validated` is typed `unknown` (set by validate middleware).
// The controller knows exactly which schema was used on each route, so
// it is the correct place to cast. One explicit cast here is better than
// `any` spread through the codebase.
//
//   const { body } = req.validated as z.infer<typeof createTaskSchema>;
//   body.title   // ✓ TypeScript knows this is string
//   body.missing // ✗ TypeScript errors — not in the schema
//
// PATTERN for req.user: use requireUser() helper from authenticate.ts.
// It throws UnauthorizedError if user is missing and narrows the type.
// =============================================================================

import type { RequestHandler } from 'express';
import type { TasksService } from '../services/tasks.service.js';
import type { CreateTaskInput, UpdateTaskInput, ListTasksQuery, TaskIdParams } from '../schemas/tasks.schema.js';

interface TasksControllerDeps {
  tasksService: TasksService;
}

export function createTasksController({ tasksService }: TasksControllerDeps) {
  const getAll: RequestHandler = (req, res) => {
    const { query } = req.validated as { query: ListTasksQuery };
    const result = tasksService.getAll(query);
    res.json(result);
  };

  const getById: RequestHandler = (req, res) => {
    const { params } = req.validated as { params: TaskIdParams };
    const task = tasksService.getById(params.taskId);
    res.json(task);
  };

  const create: RequestHandler = (req, res) => {
    const { body } = req.validated as { body: CreateTaskInput };
    const task = tasksService.create(body);
    res.status(201).json(task);
  };

  const update: RequestHandler = (req, res) => {
    const { params, body } = req.validated as { params: TaskIdParams; body: UpdateTaskInput };
    const task = tasksService.update(params.taskId, body);
    res.json(task);
  };

  const remove: RequestHandler = (req, res) => {
    const { params } = req.validated as { params: TaskIdParams };
    tasksService.remove(params.taskId);
    res.status(204).send();
  };

  return { getAll, getById, create, update, remove };
}
