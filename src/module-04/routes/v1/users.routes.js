// Users routes — pure routing.

import express from 'express';
import * as usersController from '../../controllers/users.controller.js';

const router = express.Router();

router.get('/',         usersController.getAll);
router.post('/',        usersController.create);
router.get('/:userId',  usersController.getById);
router.delete('/:userId', usersController.remove);

export default router;
