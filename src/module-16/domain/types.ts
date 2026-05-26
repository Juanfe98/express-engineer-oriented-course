// =============================================================================
// MODULE 16: Domain types & repository INTERFACES
// =============================================================================
// These interfaces are the *contracts*. Services depend on them. Concrete
// repositories implement them. The composition root (di/container.ts) is the
// ONLY place that knows which implementation backs each contract — swap
// in-memory for SQLite or Postgres by changing exactly one line there.
//
// This is the Dependency Inversion Principle in pure form:
//
//   "High-level modules should not depend on low-level modules.
//    Both should depend on abstractions."   — Robert C. Martin
//
// The "abstractions" here are these interfaces. The "high-level module"
// is the TasksService (business rules). The "low-level module" is the
// InMemoryTasksRepository (storage detail). Both depend on the interface;
// neither depends on the other.
// =============================================================================

// ─── Domain types ─────────────────────────────────────────────────────────────

export type TaskStatus = 'todo' | 'in-progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type UserRole = 'admin' | 'member';

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  email: string;
  hash: string;
  role: UserRole;
  createdAt: string;
}

// ─── Input types ──────────────────────────────────────────────────────────────

export type CreateTaskData = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateTaskData = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>;
export type CreateUserData = Pick<User, 'email' | 'hash' | 'role'>;

export interface TaskFilters {
  status?: TaskStatus;
  priority?: TaskPriority;
}

export interface PaginatedTasks {
  tasks: Task[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// ─── Repository interfaces (the contracts) ────────────────────────────────────

export interface TasksRepository {
  findAll(filters?: TaskFilters): Task[];
  findById(id: string): Task | null;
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
