// V1 router — aggregates all v1 resource routers.
// Mounted at: /api/v1 (see routes/index.js)

import express from "express";
import tasksRouter from "./tasks.routes.js";
import usersRouter from "./users.routes.js";

const v1Router = express.Router();

// Mount resource routers at their resource paths
// Note: paths here are relative to where this router is mounted (/api/v1)
v1Router.use("/tasks", tasksRouter);
v1Router.use("/users", usersRouter);

export default v1Router;
