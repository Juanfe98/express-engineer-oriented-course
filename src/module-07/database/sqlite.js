// SQLite database setup.
// Creates the database file, enables WAL mode, and runs schema migrations.
// Called once at app startup from the composition root (index.js).

import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

export const createSqliteDatabase = (filename) => {
  const db = new Database(filename);

  // WAL (Write-Ahead Logging): allows concurrent reads during writes.
  // Default journal mode locks the whole file on any write — bad for web apps.
  db.pragma('journal_mode = WAL');

  // Enforce foreign key constraints (disabled by default in SQLite)
  db.pragma('foreign_keys = ON');

  // Create tables — idempotent (safe to run on every startup)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      email      TEXT UNIQUE NOT NULL,
      password   TEXT NOT NULL,
      role       TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      description TEXT,
      status      TEXT NOT NULL DEFAULT 'todo',
      priority    TEXT NOT NULL DEFAULT 'medium',
      assigned_to TEXT REFERENCES users(id),
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    );
  `);

  // Seed if empty — only runs on fresh database
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (id, name, email, password, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const now = new Date().toISOString();
    insertUser.run('1', 'Alice Admin',  'alice@example.com', bcrypt.hashSync('admin1234',  10), 'admin',  now);
    insertUser.run('2', 'Bob Member',   'bob@example.com',   bcrypt.hashSync('member1234', 10), 'member', now);

    const insertTask = db.prepare(
      'INSERT INTO tasks (id, title, description, status, priority, assigned_to, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertTask.run('1', 'Learn Express fundamentals', 'Module 01', 'done',        'high',   '1',  now, now);
    insertTask.run('2', 'Understand middleware',       'Module 02', 'in-progress', 'high',   null, now, now);
    insertTask.run('3', 'Master repository pattern',   'Module 07', 'todo',        'high',   null, now, now);
  }

  return db;
};
