// Root API router — mounts versioned sub-routers.
// Mounted at: /api (see module-03/index.js)
//
// Adding a v2 later: import v2Router and add router.use('/v2', v2Router)

import express from "express";
import v1Router from "./v1/index.js";

const router = express.Router();

router.use("/v1", v1Router);

export default router;
