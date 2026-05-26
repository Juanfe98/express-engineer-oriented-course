// =============================================================================
// MODULE 15: Users Repository — In-Memory Implementation
// =============================================================================

import bcrypt from 'bcryptjs';
import type { User, UsersRepository, CreateUserData } from './types.js';

export function makeInMemoryUsersRepository(): UsersRepository {
  const db = new Map<string, User>();

  // Seed — hash is pre-computed to avoid async in constructor
  const seedUsers: Omit<User, never>[] = [
    { id: '1', email: 'alice@example.com', hash: bcrypt.hashSync('admin1234', 12),  role: 'admin',  createdAt: new Date().toISOString() },
    { id: '2', email: 'bob@example.com',   hash: bcrypt.hashSync('member1234', 12), role: 'member', createdAt: new Date().toISOString() },
  ];
  seedUsers.forEach((u) => db.set(u.id, u));

  return {
    findByEmail(email: string): User | null {
      return Array.from(db.values()).find((u) => u.email === email) ?? null;
    },

    findById(id: string): User | null {
      return db.get(id) ?? null;
    },

    create(data: CreateUserData): User {
      const user: User = {
        id:        crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        ...data,
      };
      db.set(user.id, user);
      return { ...user };
    },
  };
}
