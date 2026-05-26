import express from 'express';
import tasksRouter from './tasks.routes.js';
import usersRouter from './users.routes.js';

const v1Router = express.Router();
v1Router.use('/tasks', tasksRouter);
v1Router.use('/users', usersRouter);

export default v1Router;
