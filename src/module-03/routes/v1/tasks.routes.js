// Tasks router — full CRUD for the /tasks resource.
// Mounted at: /api/v1/tasks (see routes/index.js)

import express from "express";
import * as taskStore from "../../store/tasks.store.js";

const router = express.Router();

// =============================================================================
// router.param() — fetch task once, share across all handlers for :taskId
// =============================================================================

// This runs before ANY route handler that contains :taskId
// The 4th argument (id) is the actual value of req.params.taskId
router.param("taskId", (req, res, next, id) => {
  const task = taskStore.findById(id);

  if (!task) {
    // 404 — task doesn't exist. Return early, don't call next().
    return res.status(404).json({ error: `Task with id '${id}' not found` });
  }

  req.task = task; // attach to req — downstream handlers use req.task
  next();
});

// =============================================================================
// COLLECTION ROUTES — no :taskId
// =============================================================================

// GET /tasks — list all tasks
// Supports filtering: ?status=todo|in-progress|done  ?priority=low|medium|high
router.get("/", (req, res) => {
  const { status, priority } = req.query;
  const tasks = taskStore.findAll({ status, priority });

  res.json({
    data: tasks,
    count: tasks.length,
    filters: { status, priority },
  });
});

// POST /tasks — create a new task
router.post("/", (req, res) => {
  const { title, description, priority, status, assignedTo } = req.body;

  // Basic validation — Module 05 will replace this with Zod
  if (!title || typeof title !== "string" || title.trim() === "") {
    return res.status(400).json({ error: "title is required and must be a non-empty string" });
  }

  const validStatuses = ["todo", "in-progress", "done"];
  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({
      error: `status must be one of: ${validStatuses.join(", ")}`,
    });
  }

  const validPriorities = ["low", "medium", "high"];
  if (priority && !validPriorities.includes(priority)) {
    return res.status(400).json({
      error: `priority must be one of: ${validPriorities.join(", ")}`,
    });
  }

  const task = taskStore.create({ title: title.trim(), description, priority, status, assignedTo });

  // 201 Created — correct status for successful resource creation
  res.status(201).json({ data: task });
});

// =============================================================================
// RESOURCE ROUTES — with :taskId (router.param fetches req.task)
// =============================================================================

// GET /tasks/:taskId — get a single task
// req.task is already fetched by router.param above — no need to fetch again
router.get("/:taskId", (req, res) => {
  res.json({ data: req.task });
});

// PATCH /tasks/:taskId — partial update
router.patch("/:taskId", (req, res) => {
  const { title, description, status, priority, assignedTo } = req.body;

  const validStatuses = ["todo", "in-progress", "done"];
  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({
      error: `status must be one of: ${validStatuses.join(", ")}`,
    });
  }

  // Only update fields that were provided — PATCH semantics
  const updates = {};
  if (title !== undefined) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (status !== undefined) updates.status = status;
  if (priority !== undefined) updates.priority = priority;
  if (assignedTo !== undefined) updates.assignedTo = assignedTo;

  const updated = taskStore.update(req.task.id, updates);
  res.json({ data: updated });
});

// PUT /tasks/:taskId — full replacement
router.put("/:taskId", (req, res) => {
  const { title, description, status, priority, assignedTo } = req.body;

  if (!title || typeof title !== "string" || title.trim() === "") {
    return res.status(400).json({ error: "title is required for PUT (full replacement)" });
  }

  // PUT replaces the entire resource — all fields must be provided
  const replaced = taskStore.update(req.task.id, {
    title: title.trim(),
    description: description ?? null,
    status: status ?? "todo",
    priority: priority ?? "medium",
    assignedTo: assignedTo ?? null,
  });

  res.json({ data: replaced });
});

// DELETE /tasks/:taskId — remove a task
router.delete("/:taskId", (req, res) => {
  taskStore.remove(req.task.id); // req.task was fetched by router.param
  res.status(204).end();         // 204 No Content — success with no body
});

export default router;
