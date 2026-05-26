import express from 'express';
import { validate } from '../../middleware/validate.js';
import * as ctrl from '../../controllers/users.controller.js';
import { createUserSchema, userIdSchema } from '../../schemas/users.schema.js';

const router = express.Router();

router.get('/',           ctrl.getAll);
router.post('/',          validate(createUserSchema), ctrl.create);
router.get('/:userId',    validate(userIdSchema),     ctrl.getById);
router.delete('/:userId', validate(userIdSchema),     ctrl.remove);

export default router;
