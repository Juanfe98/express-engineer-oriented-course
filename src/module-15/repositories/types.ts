// =============================================================================
// MODULE 15: Domain Types & Repository Interfaces
// =============================================================================
// TS PATTERN: Separate your domain types from implementation details.
//
// These interfaces define the CONTRACT that every repository implementation
// must satisfy. Services depend only on these interfaces — they never import
// a concrete repository class. This is the TypeScript enforcement of DI.
//
// INTERFACE vs TYPE ALIAS for repository contracts:
//   Both work. `interface` is preferred for object shapes that will be
//   implemented by classes or factory functions — it gives better error
//   messages ("Object does not implement interface TasksRepository: missing findAll")
//   vs the more cryptic type alias errors.
//
// STRICT NULL CHECKS:
//   `findById` returns `Task | null`, not `Task | undefined`.
//   Convention: use `null` for "intentionally absent", `undefined` for
//   "not provided". Repository lookups are intentional — use `null`.
//   Callers must handle the null case explicitly.
// =============================================================================

// ─── Domain Types ─────────────────────────────────────────────────────────────

export type TaskStatus   = 'todo' | 'in-progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type UserRole     = 'admin' | 'member';

export interface Task {
  id:          string;
  title:       string;
  description: string | null;
  status:      TaskStatus;
  priority:    TaskPriority;
  assignedTo:  string | null;
  createdAt:   string;
  updatedAt:   string;
}

export interface User {
  id:        string;
  email:     string;
  hash:      string;
  role:      UserRole;
  createdAt: string;
}

// Returned from auth middleware — hash is never sent downstream
export type AuthUser = Pick<User, 'id' | 'role'> & { userId: string };

// ─── Input Types ──────────────────────────────────────────────────────────────

// TS PATTERN: Use Omit/Pick to derive input types from domain types.
// Avoids maintaining two parallel type definitions.

export type CreateTaskData = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateTaskData = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>;

export interface TaskFilters {
  status?:   TaskStatus;
  priority?: TaskPriority;
}

export interface PaginatedTasks {
  tasks: Task[];
  meta: {
    total:      number;
    page:       number;
    limit:      number;
    totalPages: number;
  };
}

export type CreateUserData = Pick<User, 'email' | 'hash' | 'role'>;

// ─── Repository Interfaces ────────────────────────────────────────────────────

// TS PATTERN: Interfaces decouple the service from the implementation.
// Swap in-memory → SQLite → Postgres by changing 5 lines in index.ts only.

export interface TasksRepository {
  findAll(filters?: TaskFilters): Task[];
  findById(id: string): Task | null;            // strict null: caller must check
  create(data: CreateTaskData): Task;
  update(id: string, data: UpdateTaskData): Task | null;
  remove(id: string): boolean;
}

export interface UsersRepository {
  findByEmail(email: string): User | null;
  findById(id: string): User | null;
  create(data: CreateUserData): User;
}

export interface TokensRepository {
  save(token: string, userId: string): void;
  exists(token: string): boolean;
  delete(token: string): void;
  deleteAllForUser(userId: string): void;
}
