// In-memory task store.
// Uses a Map for O(1) lookups by ID.
// This is a preview of the Repository Pattern from Module 07.
// The interface (findAll, findById, create, update, remove) will stay the same
// when we swap this for a real database.

const db = new Map();

// Seed with sample data so the API isn't empty on first run
const seed = [
  {
    id: "1",
    title: "Learn Express fundamentals",
    description: "Complete Module 01",
    status: "done",
    priority: "high",
    assignedTo: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "2",
    title: "Understand middleware pipeline",
    description: "Complete Module 02",
    status: "in-progress",
    priority: "high",
    assignedTo: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "3",
    title: "Build routing architecture",
    description: "Complete Module 03",
    status: "todo",
    priority: "medium",
    assignedTo: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

seed.forEach((task) => db.set(task.id, task));

// Return all tasks, optionally filtered by status and/or priority
export const findAll = ({ status, priority } = {}) => {
  let tasks = Array.from(db.values());
  if (status) tasks = tasks.filter((t) => t.status === status);
  if (priority) tasks = tasks.filter((t) => t.priority === priority);
  return tasks;
};

// Return a single task by ID, or null if not found
export const findById = (id) => db.get(id) ?? null;

// Create a new task with auto-generated ID and timestamps
export const create = (data) => {
  const task = {
    id: crypto.randomUUID(),
    title: data.title,
    description: data.description ?? null,
    status: data.status ?? "todo",
    priority: data.priority ?? "medium",
    assignedTo: data.assignedTo ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.set(task.id, task);
  return task;
};

// Merge updates into an existing task, refresh updatedAt
export const update = (id, data) => {
  const existing = db.get(id);
  if (!existing) return null;

  const updated = {
    ...existing,
    ...data,
    id,                                     // prevent ID from being changed
    updatedAt: new Date().toISOString(),
  };
  db.set(id, updated);
  return updated;
};

// Delete a task. Returns true if deleted, false if not found.
export const remove = (id) => {
  if (!db.has(id)) return false;
  db.delete(id);
  return true;
};
