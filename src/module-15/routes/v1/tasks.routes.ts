// =============================================================================
// MODULE 15: Tasks Router — Typed Factory
// =============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate }     from '../../middleware/validate.js';
import {
  listTasksSchema,
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
} from '../../schemas/tasks.schema.js';
import type { createTasksController } from '../../controllers/tasks.controller.js';

interface TasksRouterDeps {
  tasksController: ReturnType<typeof createTasksController>;
}

export function makeTasksRouter({ tasksController }: TasksRouterDeps): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/',        validate(listTasksSchema), tasksController.getAll);
  router.get('/:taskId', validate(taskIdSchema),    tasksController.getById);
  router.post('/',       validate(createTaskSchema), tasksController.create);
  router.patch('/:taskId', validate(updateTaskSchema), tasksController.update);
  router.delete('/:taskId', validate(taskIdSchema),   tasksController.remove);

  return router;
}
