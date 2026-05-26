// In-memory user store.
// Same interface pattern as tasks.store.js.

const db = new Map();

const seed = [
  {
    id: "1",
    name: "Alice Admin",
    email: "alice@example.com",
    role: "admin",
    createdAt: new Date().toISOString(),
  },
  {
    id: "2",
    name: "Bob Member",
    email: "bob@example.com",
    role: "member",
    createdAt: new Date().toISOString(),
  },
];

seed.forEach((user) => db.set(user.id, user));

export const findAll = () => Array.from(db.values());

export const findById = (id) => db.get(id) ?? null;

export const findByEmail = (email) =>
  Array.from(db.values()).find((u) => u.email === email) ?? null;

export const create = (data) => {
  // Check for duplicate email — real DB would enforce this via unique constraint
  if (findByEmail(data.email)) return null;

  const user = {
    id: crypto.randomUUID(),
    name: data.name,
    email: data.email,
    role: data.role ?? "member",
    createdAt: new Date().toISOString(),
  };
  db.set(user.id, user);
  return user;
};

export const remove = (id) => {
  if (!db.has(id)) return false;
  db.delete(id);
  return true;
};
