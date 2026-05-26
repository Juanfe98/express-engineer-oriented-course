// Users router — basic CRUD for the /users resource.
// Mounted at: /api/v1/users (see routes/v1/index.js)

import express from "express";
import * as userStore from "../../store/users.store.js";

const router = express.Router();

// router.param — fetch user once, share across all :userId routes
router.param("userId", (req, res, next, id) => {
  const user = userStore.findById(id);
  if (!user) {
    return res.status(404).json({ error: `User with id '${id}' not found` });
  }
  req.user = user;
  next();
});

// GET /users
router.get("/", (req, res) => {
  const users = userStore.findAll();
  res.json({ data: users, count: users.length });
});

// POST /users
router.post("/", (req, res) => {
  const { name, email, role } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: "name and email are required" });
  }

  // Simple email format check — Module 05 replaces with Zod
  if (!email.includes("@")) {
    return res.status(400).json({ error: "email must be a valid email address" });
  }

  const user = userStore.create({ name, email, role });

  if (!user) {
    // create() returns null on duplicate email
    return res.status(409).json({ error: "Email already in use" }); // 409 Conflict
  }

  res.status(201).json({ data: user });
});

// GET /users/:userId
router.get("/:userId", (req, res) => {
  res.json({ data: req.user });
});

// DELETE /users/:userId
router.delete("/:userId", (req, res) => {
  userStore.remove(req.user.id);
  res.status(204).end();
});

export default router;
