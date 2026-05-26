// Tasks Repository — three implementations, one interface.
//
//   makeInMemoryTasksRepository()            — in-memory Map (dev/test)
//   makeSqliteTasksRepository(db)            — SQLite with prepared statements
//   makeRedisCachedTasksRepository(inner, redis) — cache-aside wrapper for any inner repo
//
// The cache wrapper is a decorator: it wraps any implementation and adds Redis caching.
// Services receive one of these objects via DI. They don't know which.
//
// CACHE-ASIDE PATTERN (lazy loading):
//   1. Read: check Redis → hit → return cached / miss → read DB → write cache → return
//   2. Write: update DB → invalidate affected cache keys
//
// ALTERNATIVE PATTERNS (not implemented here, but worth knowing):
//   Write-through: write to cache AND DB on every mutation (keeps cache warm but slower writes)
//   Write-behind:  write to cache, async flush to DB (fast writes, risk of data loss)
//   Cache-aside is the safest default — simple, correct, no cache/DB drift on failures.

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

// ─── Redis Cache-Aside Wrapper ────────────────────────────────────────────────
// Decorates any tasks repository (in-memory OR SQLite) with Redis caching.
// The inner repo does the real work; this layer adds cache-aside on top.
//
// KEY DESIGN:
//   tasks:one:{id}      → single task JSON (TTL = TASK_TTL)
//   tasks:list:{hash}   → list of tasks for a given filter combo (TTL = LIST_TTL)
//   tasks:list:keys     → Redis SET of all active list cache keys
//                         Used to invalidate all list caches on any write.
//
// WHY A TRACKER SET FOR LIST KEYS?
//   Filter combinations (status × priority × none = 4+ combos) create many
//   possible cache keys. On any write we need to invalidate all of them.
//   Options:
//     1. KEYS tasks:list:* — O(N) scan, blocks Redis — NEVER in production
//     2. SCAN — correct but complex
//     3. Version counter — bump a version key, old keys expire by TTL
//     4. Tracker SET — track active keys in a SET, DEL them all on write ← used here
//
//   The tracker SET approach is O(M) where M = distinct filter combos seen.
//   In practice this is tiny (< 10 keys). Safe for production.

export const makeRedisCachedTasksRepository = (innerRepo, redis) => {
  const TASK_TTL = 60;  // seconds — individual task
  const LIST_TTL = 30;  // shorter for lists — more likely to change

  const oneKey     = (id)     => `tasks:one:${id}`;
  const listKey    = (filters) => `tasks:list:${JSON.stringify(filters)}`;
  const LIST_TRACKER = 'tasks:list:keys'; // Redis SET of active list cache keys

  // Invalidate all list caches by fetching tracked keys and deleting them
  const invalidateLists = async () => {
    const keys = await redis.smembers(LIST_TRACKER);
    if (keys.length > 0) {
      await redis.del(...keys, LIST_TRACKER);
    }
  };

  return {
    findAll: async (filters = {}) => {
      const key = listKey(filters);
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached); // cache HIT — skip DB

      const tasks = await Promise.resolve(innerRepo.findAll(filters)); // cache MISS
      // Store result and track the key for future invalidation
      await redis.setex(key, LIST_TTL, JSON.stringify(tasks));
      await redis.sadd(LIST_TRACKER, key);
      await redis.expire(LIST_TRACKER, LIST_TTL + 5); // keep tracker alive slightly longer
      return tasks;
    },

    findById: async (id) => {
      const key = oneKey(id);
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached); // cache HIT

      const task = await Promise.resolve(innerRepo.findById(id)); // cache MISS
      if (task) await redis.setex(key, TASK_TTL, JSON.stringify(task));
      return task;
    },

    create: async (data) => {
      const task = await Promise.resolve(innerRepo.create(data));
      // List caches are stale — new task not in any cached list
      await invalidateLists();
      return task;
    },

    update: async (id, data) => {
      const task = await Promise.resolve(innerRepo.update(id, data));
      if (task) {
        await redis.del(oneKey(id)); // stale individual cache
        await invalidateLists();     // stale list caches (status/priority may have changed)
      }
      return task;
    },

    remove: async (id) => {
      const removed = await Promise.resolve(innerRepo.remove(id));
      if (removed) {
        await redis.del(oneKey(id));
        await invalidateLists();
      }
      return removed;
    },
  };
};
