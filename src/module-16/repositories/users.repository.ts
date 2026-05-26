// =============================================================================
// MODULE 16: Users Repository — @Service bound to USERS_REPO_TOKEN
// =============================================================================
// SYSTEM DESIGN NOTE — the Repository Pattern:
// The repository is the boundary between business logic and storage.
// The service asks "find me this user" without caring whether it's a
// Map, SQLite, or Postgres behind it. The pattern was named by Eric
// Evans (DDD) but the value is universal: persistence becomes a
// swappable detail.
//
// SOLID — Single Responsibility, Open/Closed, Liskov, DIP:
//   • SRP: This class persists users. It does NOT hash passwords (the
//     service does, with bcrypt) and does NOT validate emails (Zod
//     does). One reason to change: the storage mechanism.
//   • OCP: Switching to Postgres means a new SqlUsersRepository — this
//     class isn't touched.
//   • LSP: any UsersRepository implementation is interchangeable.
//   • DIP: consumers depend on USERS_REPO_TOKEN, never on this class.
// =============================================================================

import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Service } from 'typedi';
import { USERS_REPO_TOKEN } from '../di/tokens.js';
import type { User, UsersRepository, CreateUserData } from '../domain/types.js';

@Service({ id: USERS_REPO_TOKEN })
export class InMemoryUsersRepository implements UsersRepository {
  private readonly db = new Map<string, User>();

  constructor() {
    const seed: User[] = [
      { id: '1', email: 'alice@example.com', hash: bcrypt.hashSync('admin1234', 12),  role: 'admin',  createdAt: new Date().toISOString() },
      { id: '2', email: 'bob@example.com',   hash: bcrypt.hashSync('member1234', 12), role: 'member', createdAt: new Date().toISOString() },
    ];
    seed.forEach((u) => this.db.set(u.id, u));
  }

  findByEmail(email: string): User | null {
    return Array.from(this.db.values()).find((u) => u.email === email) ?? null;
  }

  findById(id: string): User | null {
    return this.db.get(id) ?? null;
  }

  create(data: CreateUserData): User {
    const user: User = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      ...data,
    };
    this.db.set(user.id, user);
    return { ...user };
  }
}
