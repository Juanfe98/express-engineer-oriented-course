// Tasks routes — demonstrates both authenticate and authorize.
//
// All routes: require authentication (valid JWT).
// DELETE: additionally require admin role (RBAC).

import express from 'express';
import { validate } from '../../middleware/validate.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from '../../controllers/tasks.controller.js';
import {
  listTasksSchema,
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
} from '../../schemas/tasks.schema.js';

const router = express.Router();

// Apply authenticate to ALL routes in this router
router.use(authenticate);

router.get('/',           validate(listTasksSchema),  ctrl.getAll);
router.post('/',          validate(createTaskSchema), ctrl.create);
router.get('/:taskId',    validate(taskIdSchema),     ctrl.getById);
router.patch('/:taskId',  validate(updateTaskSchema), ctrl.update);

// authorize('admin') runs AFTER authenticate (req.user is already set)
router.delete('/:taskId', validate(taskIdSchema), authorize('admin'), ctrl.remove);

export default router;
