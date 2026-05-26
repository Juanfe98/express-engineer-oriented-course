// Users Repository — in-memory and SQLite implementations.

import bcrypt from 'bcryptjs';

// ─── Column mapper ─────────────────────────────────────────────────────────────
const mapRow = (row) => ({
  id:        row.id,
  name:      row.name,
  email:     row.email,
  password:  row.password,
  role:      row.role,
  createdAt: row.created_at,
});

// ─── In-Memory ─────────────────────────────────────────────────────────────────
export const makeInMemoryUsersRepository = () => {
  const db = new Map();

  const seed = [
    { id: '1', name: 'Alice Admin', email: 'alice@example.com', password: bcrypt.hashSync('admin1234', 10),  role: 'admin',  createdAt: new Date().toISOString() },
    { id: '2', name: 'Bob Member',  email: 'bob@example.com',   password: bcrypt.hashSync('member1234', 10), role: 'member', createdAt: new Date().toISOString() },
  ];
  seed.forEach((u) => db.set(u.id, u));

  return {
    findAll:      ()      => Array.from(db.values()),
    findById:     (id)    => db.get(id) ?? null,
    findByEmail:  (email) => Array.from(db.values()).find((u) => u.email === email) ?? null,

    create: (data) => {
      const user = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString() };
      db.set(user.id, user);
      return user;
    },

    remove: (id) => {
      if (!db.has(id)) return false;
      db.delete(id);
      return true;
    },
  };
};

// ─── SQLite ────────────────────────────────────────────────────────────────────
export const makeSqliteUsersRepository = (db) => {
  const stmts = {
    findAll:     db.prepare('SELECT * FROM users'),
    findById:    db.prepare('SELECT * FROM users WHERE id = ?'),
    findByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    insert:      db.prepare('INSERT INTO users (id, name, email, password, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    remove:      db.prepare('DELETE FROM users WHERE id = ?'),
  };

  return {
    findAll:     ()      => stmts.findAll.all().map(mapRow),
    findById:    (id)    => { const r = stmts.findById.get(id);    return r ? mapRow(r) : null; },
    findByEmail: (email) => { const r = stmts.findByEmail.get(email); return r ? mapRow(r) : null; },

    create: (data) => {
      const now = new Date().toISOString();
      const id  = crypto.randomUUID();
      stmts.insert.run(id, data.name, data.email, data.password, data.role ?? 'member', now);
      return { id, ...data, createdAt: now };
    },

    remove: (id) => {
      const result = stmts.remove.run(id);
      return result.changes > 0;
    },
  };
};
