// Tasks routes — pure routing. Nothing else.
// Compare this to module-03/routes/v1/tasks.routes.js — that file mixed
// routing, validation, and data access. This file only wires paths to handlers.

import express from 'express';
import * as tasksController from '../../controllers/tasks.controller.js';

const router = express.Router();

router.get('/',          tasksController.getAll);
router.post('/',         tasksController.create);
router.get('/:taskId',   tasksController.getById);
router.patch('/:taskId', tasksController.update);
router.delete('/:taskId', tasksController.remove);

export default router;
