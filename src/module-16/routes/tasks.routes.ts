// =============================================================================
// MODULE 16: Tasks Router — pulls controller from the container
// =============================================================================
// SYSTEM DESIGN NOTE — versioned routes (`/api/v1/tasks`):
// Pinning the route to a major version means we can ship v2 with
// breaking changes without breaking v1 clients (different router,
// different controller, same services). Mounting a router as a single
// `app.use('/api/v1/tasks', router)` keeps the version boundary explicit.
//
// SOLID NOTE — Separation of Concerns:
// A router is a thin function. It wires HTTP verbs to controller methods.
// It does not construct anything; it asks the container for an already
// wired-up TasksController. Routes are the topology layer; controllers
// are the HTTP layer; services are business; repos are storage. Each
// layer has one job.
//
// We pass `container` IN rather than calling `Container.get(...)`
// directly. That's IoC for the router itself: anyone — production or
// test — can hand it a different container.
// =============================================================================

import { Router } from 'express';
import type { ContainerInstance } from 'typedi';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { TasksController } from '../controllers/tasks.controller.js';
import {
  createTaskSchema,
  listTasksSchema,
  taskIdSchema,
  updateTaskSchema,
} from '../schemas/tasks.schema.js';

export function makeTasksRouter(container: ContainerInstance): Router {
  const c = container.get(TasksController);
  const router = Router();

  router.use(authenticate);

  router.get('/',           validate(listTasksSchema),  c.getAll);
  router.get('/:taskId',    validate(taskIdSchema),     c.getById);
  router.post('/',          validate(createTaskSchema), c.create);
  router.patch('/:taskId',  validate(updateTaskSchema), c.update);
  router.delete('/:taskId', validate(taskIdSchema),     c.remove);

  return router;
}
