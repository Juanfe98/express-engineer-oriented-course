// =============================================================================
// MODULE 03: Routing Architecture
// =============================================================================
// What this file teaches:
//   - express.Router() for modular route organization
//   - Mounting routers with path prefixes (versioning)
//   - Aggregating routers through multiple levels
//   - router.param() for param pre-processing
//   - Full CRUD Task Management API
//   - RESTful naming conventions
//
// File structure:
//   routes/
//     index.js           ← mounts /v1 (and /v2 in the future)
//     v1/
//       index.js         ← mounts /tasks and /users
//       tasks.routes.js  ← full CRUD for tasks
//       users.routes.js  ← CRUD for users
//   store/
//     tasks.store.js     ← in-memory data (preview of Repository Pattern)
//     users.store.js
//
// Final URL structure:
//   GET    /api/v1/tasks
//   POST   /api/v1/tasks
//   GET    /api/v1/tasks/:taskId
//   PATCH  /api/v1/tasks/:taskId
//   PUT    /api/v1/tasks/:taskId
//   DELETE /api/v1/tasks/:taskId
//   GET    /api/v1/users
//   POST   /api/v1/users
//   GET    /api/v1/users/:userId
//   DELETE /api/v1/users/:userId
//
// Run: node src/module-03/index.js
// =============================================================================

import express from "express";
import morgan from "morgan";
import helmet from "helmet";
import cors from "cors";
import apiRouter from "./routes/index.js";

const app = express();

// ---------------------------------------------------------------------------
// Global middleware
// ---------------------------------------------------------------------------

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());

// ---------------------------------------------------------------------------
// Health check — outside the /api prefix, no auth required
// Standard in production apps: load balancers and k8s use this
// ---------------------------------------------------------------------------

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// API routes — all versioned routes live under /api
// ---------------------------------------------------------------------------

// This single line wires up the entire route hierarchy:
//   app → /api → v1Router → tasksRouter / usersRouter
app.use("/api", apiRouter);

// ---------------------------------------------------------------------------
// 404 handler — runs when no route above matched
// Must use app.use() not app.get() — catches all HTTP methods
// ---------------------------------------------------------------------------

app.use((req, res, next) => {
  const err = new Error(`Not Found: ${req.method} ${req.path}`);
  err.status = 404;
  next(err);
});

// ---------------------------------------------------------------------------
// Centralized error handler — 4 params, registered last
// ---------------------------------------------------------------------------

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`[ERROR] ${err.message}`);
  const status = err.status ?? err.statusCode ?? 500;
  res.status(status).json({
    error: {
      message: err.message,
      status,
    },
  });
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------

const PORT = process.env.PORT || 3003;

app.listen(PORT, () => {
  console.log(`\nModule 03 — Routing Architecture → http://localhost:${PORT}`);
  console.log("\nRoutes:");
  console.log(`  GET    /health`);
  console.log(`  GET    /api/v1/tasks`);
  console.log(`  GET    /api/v1/tasks?status=todo`);
  console.log(`  GET    /api/v1/tasks?priority=high`);
  console.log(`  POST   /api/v1/tasks          body: { title, priority?, status?, description? }`);
  console.log(`  GET    /api/v1/tasks/:taskId`);
  console.log(`  PATCH  /api/v1/tasks/:taskId  body: partial task`);
  console.log(`  PUT    /api/v1/tasks/:taskId  body: full task`);
  console.log(`  DELETE /api/v1/tasks/:taskId`);
  console.log(`  GET    /api/v1/users`);
  console.log(`  POST   /api/v1/users          body: { name, email, role? }`);
  console.log(`  GET    /api/v1/users/:userId`);
  console.log(`  DELETE /api/v1/users/:userId`);
});
