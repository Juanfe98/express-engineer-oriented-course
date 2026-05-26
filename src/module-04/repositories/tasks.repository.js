// Tasks Repository — data access only.
//
// This layer's only job: read and write task data from the store.
// No business logic. No HTTP. No error throwing (return null, not throw).
//
// The service layer calls these functions and handles the null cases
// by throwing domain errors (NotFoundError).
//
// In Module 07, this file's internals get replaced with a real DB client
// (e.g. node-postgres or Prisma). The interface — findAll, findById, create,
// update, remove — stays exactly the same. Services don't change.

const db = new Map();

// Seed data
const seed = [
  {
    id: '1',
    title: 'Learn Express fundamentals',
    description: 'Complete Module 01',
    status: 'done',
    priority: 'high',
    assignedTo: '1', // Alice
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '2',
    title: 'Understand middleware pipeline',
    description: 'Complete Module 02',
    status: 'in-progress',
    priority: 'high',
    assignedTo: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '3',
    title: 'Master layered architecture',
    description: 'Complete Module 04',
    status: 'todo',
    priority: 'high',
    assignedTo: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];
seed.forEach((t) => db.set(t.id, t));

export const findAll = ({ status, priority } = {}) => {
  let tasks = Array.from(db.values());
  if (status) tasks = tasks.filter((t) => t.status === status);
  if (priority) tasks = tasks.filter((t) => t.priority === priority);
  return tasks;
};

// Returns the task or null — never throws. Callers handle the null case.
export const findById = (id) => db.get(id) ?? null;

export const create = (data) => {
  const task = {
    id: crypto.randomUUID(),
    title: data.title,
    description: data.description ?? null,
    status: data.status ?? 'todo',
    priority: data.priority ?? 'medium',
    assignedTo: data.assignedTo ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.set(task.id, task);
  return task;
};

// Returns the updated task or null if not found
export const update = (id, data) => {
  const existing = db.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
  db.set(id, updated);
  return updated;
};

// Returns true if deleted, false if not found
export const remove = (id) => {
  if (!db.has(id)) return false;
  db.delete(id);
  return true;
};
