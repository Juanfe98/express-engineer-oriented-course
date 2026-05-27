// =============================================================================
// MODULE 16: Injection Tokens
// =============================================================================
// WHY TOKENS?
// ----------
// TypeDI can auto-resolve dependencies by class — if you ask for `TasksService`,
// it constructs and caches one. That works for CONCRETE classes. But our
// repositories are INTERFACES (TasksRepository, UsersRepository, ...) and
// TypeScript interfaces don't exist at runtime — there's nothing for TypeDI
// to look up.
//
// A `Token<T>` solves that. It is a unique runtime object that carries a
// compile-time type parameter T. We bind a Token to a concrete implementation
// in di/container.ts and inject the Token everywhere the interface is needed.
//
// This is the textbook implementation of the Dependency Inversion Principle:
// every service-to-repo edge is a Token (an abstraction), never a concrete
// class import. Swap implementations by rewiring the Token in one place.
//
// Naming convention: SCREAMING_SNAKE_CASE + _TOKEN suffix. Makes injection
// sites obvious — `@Inject(TASKS_REPO_TOKEN)` reads as "give me whatever is
// bound to that contract".
// =============================================================================

import { Token } from 'typedi';
import type {
  TasksRepository,
  UsersRepository,
  TokensRepository,
} from '../domain/types.js';
import type { AuthConfig } from '../config/auth.config.js';

export const TASKS_REPO_TOKEN  = new Token<TasksRepository>('TasksRepository');
export const USERS_REPO_TOKEN  = new Token<UsersRepository>('UsersRepository');
export const TOKENS_REPO_TOKEN = new Token<TokensRepository>('TokensRepository');

// Config values can also be tokenised. Now AuthService doesn't import the
// concrete config — it asks for whatever is bound to AUTH_CONFIG_TOKEN.
// In tests we bind a stub config; in prod we bind the real one. Same pattern
// as repositories, applied to plain values.
export const AUTH_CONFIG_TOKEN = new Token<AuthConfig>('AuthConfig');
