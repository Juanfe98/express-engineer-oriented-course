// Identical interface to Module 04. In Module 07 (Repository Pattern) we'll
// see how to make this swappable via dependency injection.

const db = new Map();

const seed = [
  { id: '1', title: 'Learn Express fundamentals', description: 'Module 01', status: 'done', priority: 'high', assignedTo: '1', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: '2', title: 'Understand middleware', description: 'Module 02', status: 'in-progress', priority: 'high', assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { id: '3', title: 'Master Zod validation', description: 'Module 05', status: 'todo', priority: 'high', assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];
seed.forEach((t) => db.set(t.id, t));

export const findAll = ({ status, priority } = {}) => {
  let tasks = Array.from(db.values());
  if (status) tasks = tasks.filter((t) => t.status === status);
  if (priority) tasks = tasks.filter((t) => t.priority === priority);
  return tasks;
};

export const findById = (id) => db.get(id) ?? null;

export const create = (data) => {
  const task = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  db.set(task.id, task);
  return task;
};

export const update = (id, data) => {
  const existing = db.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
  db.set(id, updated);
  return updated;
};

export const remove = (id) => {
  if (!db.has(id)) return false;
  db.delete(id);
  return true;
};
