// =============================================================================
// MODULE 15: Tokens Repository — In-Memory Implementation
// =============================================================================

import type { TokensRepository } from './types.js';

export function makeInMemoryTokensRepository(): TokensRepository {
  // token string → userId
  const store = new Map<string, string>();

  return {
    save(token: string, userId: string): void {
      store.set(token, userId);
    },

    exists(token: string): boolean {
      return store.has(token);
    },

    delete(token: string): void {
      store.delete(token);
    },

    deleteAllForUser(userId: string): void {
      for (const [token, id] of store) {
        if (id === userId) store.delete(token);
      }
    },
  };
}
