// Tasks routes — factory function receiving controller and middleware via DI.

import express from 'express';
import { validate } from '../../middleware/validate.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import {
  listTasksSchema,
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
} from '../../schemas/tasks.schema.js';

export const makeTasksRouter = ({ tasksController }) => {
  const router = express.Router();

  router.use(authenticate);

  router.get('/',           validate(listTasksSchema),  tasksController.getAll);
  router.post('/',          validate(createTaskSchema), tasksController.create);
  router.get('/:taskId',    validate(taskIdSchema),     tasksController.getById);
  router.patch('/:taskId',  validate(updateTaskSchema), tasksController.update);
  router.delete('/:taskId', validate(taskIdSchema), authorize('admin'), tasksController.remove);

  return router;
};
