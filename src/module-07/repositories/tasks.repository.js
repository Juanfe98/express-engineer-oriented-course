// Tasks Repository — two implementations, one interface.
//
// Both factories return the same shape:
//   { findAll, findById, create, update, remove }
//
// Services receive one of these objects via DI. They don't know which.

// ─── Column mapper ────────────────────────────────────────────────────────────
// SQL uses snake_case, JavaScript uses camelCase.
// This translation belongs in the repository — services never see SQL column names.
const mapRow = (row) => ({
  id:          row.id,
  title:       row.title,
  description: row.description ?? null,
  status:      row.status,
  priority:    row.priority,
  assignedTo:  row.assigned_to,
  createdAt:   row.created_at,
  updatedAt:   row.updated_at,
});

// ─── In-Memory Implementation ─────────────────────────────────────────────────
export const makeInMemoryTasksRepository = () => {
  const db = new Map();

  // Seed
  const seed = [
    { id: '1', title: 'Learn Express fundamentals', description: 'Module 01', status: 'done',        priority: 'high',   assignedTo: '1',  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: '2', title: 'Understand middleware',       description: 'Module 02', status: 'in-progress', priority: 'high',   assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: '3', title: 'Master repository pattern',   description: 'Module 07', status: 'todo',        priority: 'high',   assignedTo: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  ];
  seed.forEach((t) => db.set(t.id, t));

  return {
    findAll: ({ status, priority } = {}) => {
      let tasks = Array.from(db.values());
      if (status)   tasks = tasks.filter((t) => t.status === status);
      if (priority) tasks = tasks.filter((t) => t.priority === priority);
      return tasks;
    },

    findById: (id) => db.get(id) ?? null,

    create: (data) => {
      const task = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      db.set(task.id, task);
      return task;
    },

    update: (id, data) => {
      const existing = db.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
      db.set(id, updated);
      return updated;
    },

    remove: (id) => {
      if (!db.has(id)) return false;
      db.delete(id);
      return true;
    },
  };
};

// ─── SQLite Implementation ────────────────────────────────────────────────────
// Receives the better-sqlite3 Database instance from the composition root.
// Uses prepared statements — compiled once, run many times, SQL-injection-safe.

export const makeSqliteTasksRepository = (db) => {
  // Prepare statements at construction time — only compiled once
  const stmts = {
    findAll:    db.prepare('SELECT * FROM tasks'),
    findStatus: db.prepare('SELECT * FROM tasks WHERE status = ?'),
    findPrio:   db.prepare('SELECT * FROM tasks WHERE priority = ?'),
    findBoth:   db.prepare('SELECT * FROM tasks WHERE status = ? AND priority = ?'),
    findById:   db.prepare('SELECT * FROM tasks WHERE id = ?'),
    insert:     db.prepare('INSERT INTO tasks (id, title, description, status, priority, assigned_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    update:     db.prepare('UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, assigned_to = ?, updated_at = ? WHERE id = ?'),
    remove:     db.prepare('DELETE FROM tasks WHERE id = ?'),
  };

  return {
    findAll: ({ status, priority } = {}) => {
      let rows;
      if (status && priority) rows = stmts.findBoth.all(status, priority);
      else if (status)        rows = stmts.findStatus.all(status);
      else if (priority)      rows = stmts.findPrio.all(priority);
      else                    rows = stmts.findAll.all();
      return rows.map(mapRow);
    },

    findById: (id) => {
      const row = stmts.findById.get(id);
      return row ? mapRow(row) : null;
    },

    create: (data) => {
      const now  = new Date().toISOString();
      const id   = crypto.randomUUID();
      stmts.insert.run(id, data.title, data.description ?? null, data.status ?? 'todo', data.priority ?? 'medium', data.assignedTo ?? null, now, now);
      return { id, ...data, createdAt: now, updatedAt: now };
    },

    update: (id, data) => {
      const existing = stmts.findById.get(id);
      if (!existing) return null;
      const merged  = { ...mapRow(existing), ...data };
      const now     = new Date().toISOString();
      stmts.update.run(merged.title, merged.description, merged.status, merged.priority, merged.assignedTo ?? null, now, id);
      return { ...merged, id, updatedAt: now };
    },

    remove: (id) => {
      const result = stmts.remove.run(id);
      return result.changes > 0;
    },
  };
};
