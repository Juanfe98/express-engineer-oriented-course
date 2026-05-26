// =============================================================================
// MODULE 15: Auth Service
// =============================================================================
// TS PATTERN: ReturnType<typeof fn> — derive a service type from its factory.
//
// Instead of defining `interface AuthService { register(...): ...; login(...): ... }`
// manually and keeping it in sync, we let TypeScript infer it:
//   export type AuthService = ReturnType<typeof createAuthService>;
// The inferred type is always correct — it can't drift from the implementation.
// =============================================================================

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { authConfig } from '../config/auth.config.js';
import { ConflictError, UnauthorizedError } from '../errors/AppError.js';
import type { UsersRepository, TokensRepository } from '../repositories/types.js';
import type { RegisterInput, LoginInput } from '../schemas/auth.schema.js';

interface AuthServiceDeps {
  usersRepo:  UsersRepository;
  tokensRepo: TokensRepository;
}

interface TokenPair {
  accessToken:  string;
  refreshToken: string;
}

function createTokenPair(userId: string, role: string): TokenPair {
  const payload = { userId, role, jti: randomUUID() };

  const accessToken = jwt.sign(payload, authConfig.accessSecret, {
    expiresIn: authConfig.accessExpiry,
    algorithm: 'HS256',
  });

  const refreshToken = jwt.sign(payload, authConfig.refreshSecret, {
    expiresIn: authConfig.refreshExpiry,
    algorithm: 'HS256',
  });

  return { accessToken, refreshToken };
}

export function createAuthService({ usersRepo, tokensRepo }: AuthServiceDeps) {
  async function register(data: RegisterInput): Promise<TokenPair> {
    const existing = usersRepo.findByEmail(data.email);
    if (existing) throw new ConflictError('Email already registered');

    const hash = await bcrypt.hash(data.password, authConfig.bcryptRounds);
    const user = usersRepo.create({ email: data.email, hash, role: 'member' });

    const tokens = createTokenPair(user.id, user.role);
    tokensRepo.save(tokens.refreshToken, user.id);
    return tokens;
  }

  async function login(data: LoginInput): Promise<TokenPair> {
    const user = usersRepo.findByEmail(data.email);

    // Always run bcrypt compare — prevents timing attack that leaks whether email exists
    const hash   = user?.hash ?? '$2b$12$invalidhashpaddingtomatchlength000000000000000';
    const valid  = await bcrypt.compare(data.password, hash);

    if (!user || !valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokens = createTokenPair(user.id, user.role);
    tokensRepo.save(tokens.refreshToken, user.id);
    return tokens;
  }

  async function refresh(refreshToken: string): Promise<TokenPair> {
    if (!tokensRepo.exists(refreshToken)) {
      throw new UnauthorizedError('Refresh token reuse detected — log in again');
    }

    let payload: { userId: string; role: string };
    try {
      payload = jwt.verify(refreshToken, authConfig.refreshSecret, {
        algorithms: ['HS256'],
      }) as typeof payload;
    } catch {
      tokensRepo.delete(refreshToken);
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    // Rotate: delete old, issue new
    tokensRepo.delete(refreshToken);
    const tokens = createTokenPair(payload.userId, payload.role);
    tokensRepo.save(tokens.refreshToken, payload.userId);
    return tokens;
  }

  function logout(refreshToken: string): void {
    tokensRepo.delete(refreshToken);
  }

  return { register, login, refresh, logout };
}

export type AuthService = ReturnType<typeof createAuthService>;
