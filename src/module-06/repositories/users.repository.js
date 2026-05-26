// Users repository — now includes hashed passwords in the store.
// Seeded with pre-hashed passwords (bcryptjs hashSync used at module load time).

import bcrypt from 'bcryptjs';

const db = new Map();

// Pre-hash passwords at startup.
// bcrypt.hashSync is sync — fine for seed data, never use in a request handler.
// alice password: 'admin1234'  |  bob password: 'member1234'
const seed = [
  {
    id: '1',
    name: 'Alice Admin',
    email: 'alice@example.com',
    password: bcrypt.hashSync('admin1234', 10), // cost 10 for fast startup in dev
    role: 'admin',
    createdAt: new Date().toISOString(),
  },
  {
    id: '2',
    name: 'Bob Member',
    email: 'bob@example.com',
    password: bcrypt.hashSync('member1234', 10),
    role: 'member',
    createdAt: new Date().toISOString(),
  },
];
seed.forEach((u) => db.set(u.id, u));

export const findAll = () => Array.from(db.values());
export const findById = (id) => db.get(id) ?? null;
export const findByEmail = (email) =>
  Array.from(db.values()).find((u) => u.email === email) ?? null;

export const create = (data) => {
  const user = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString() };
  db.set(user.id, user);
  return user;
};

export const remove = (id) => {
  if (!db.has(id)) return false;
  db.delete(id);
  return true;
};
