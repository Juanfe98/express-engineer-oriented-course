// Tasks routes — validate() runs before each controller handler.
// The schema catches format/type errors. The service catches business rule errors.

import express from 'express';
import { validate } from '../../middleware/validate.js';
import * as ctrl from '../../controllers/tasks.controller.js';
import {
  listTasksSchema,
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
} from '../../schemas/tasks.schema.js';

const router = express.Router();

router.get('/',           validate(listTasksSchema),  ctrl.getAll);
router.post('/',          validate(createTaskSchema), ctrl.create);
router.get('/:taskId',    validate(taskIdSchema),     ctrl.getById);
router.patch('/:taskId',  validate(updateTaskSchema), ctrl.update);
router.delete('/:taskId', validate(taskIdSchema),     ctrl.remove);

export default router;
