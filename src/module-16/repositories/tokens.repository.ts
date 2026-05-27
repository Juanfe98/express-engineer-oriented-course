// =============================================================================
// MODULE 16: Tokens Repository — @Service bound to TOKENS_REPO_TOKEN
// =============================================================================
// SYSTEM DESIGN NOTE — JWT refresh tokens need server-side state.
// Access tokens are stateless and short-lived (15m). Refresh tokens
// are stateful: we store every issued one. That lets us revoke them
// (logout, "log me out of all devices", suspected token theft). The
// in-memory Map here is the simplest possible implementation —
// production would be Redis with TTL = refresh-token expiry. Same
// TokensRepository interface, swappable in one line.
//
// SOLID — DIP again:
// AuthService injects TOKENS_REPO_TOKEN. It never imports this class.
// Tomorrow's RedisTokensRepository plugs in by editing exactly one
// line in di/container.ts. That's the entire promise of DI delivered.
// =============================================================================

import { Service } from 'typedi';
import { TOKENS_REPO_TOKEN } from '../di/tokens.js';
import type { TokensRepository } from '../domain/types.js';

@Service({ id: TOKENS_REPO_TOKEN })
export class InMemoryTokensRepository implements TokensRepository {
  // token → userId
  private readonly store = new Map<string, string>();

  save(token: string, userId: string): void {
    this.store.set(token, userId);
  }

  exists(token: string): boolean {
    return this.store.has(token);
  }

  delete(token: string): void {
    this.store.delete(token);
  }

  deleteAllForUser(userId: string): void {
    for (const [token, id] of this.store) {
      if (id === userId) this.store.delete(token);
    }
  }
}
