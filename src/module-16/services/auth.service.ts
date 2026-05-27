// =============================================================================
// MODULE 16: Auth Service — class with TypeDI constructor injection
// =============================================================================
// SYSTEM DESIGN NOTE — defence-in-depth in `login()`:
// We ALWAYS run `bcrypt.compare` even when the email is unknown. Why?
// Because `bcrypt.compare` is slow (deliberately). If we skipped it on
// unknown-email, the response time on "unknown email" vs "wrong
// password" would differ, leaking *which emails exist* in our system
// (a timing-attack-driven enumeration). The dummy hash value with the
// right cost factor keeps the timing constant. Subtle, important.
//
// SOLID — every principle, again:
//   • SRP: this service implements the auth domain only — register,
//     login, refresh, logout, token rotation. Storage of users and
//     refresh tokens is delegated; config is injected.
//   • OCP: want SSO? Add a separate SsoService class; don't edit this one.
//   • LSP: any UsersRepository / TokensRepository implementation works.
//   • ISP: we depend on three narrow interfaces, not one giant "auth DB".
//   • DIP: every collaborator is injected via a Token.
//
// SOLID NOTE — refresh-token rotation:
// `refresh()` deletes the presented refresh token and issues a new one.
// If an attacker steals an old refresh token and tries to reuse it,
// it's already been invalidated — and the legitimate user's session
// (using the new token) breaks loudly so they notice. This is a classic
// "use-once" credential design, possible because TokensRepository
// provides `delete` and `exists` — small interface, big policy power.
// =============================================================================

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { Inject, Service } from 'typedi';
import {
  AUTH_CONFIG_TOKEN,
  TOKENS_REPO_TOKEN,
  USERS_REPO_TOKEN,
} from '../di/tokens.js';
import { ConflictError, UnauthorizedError } from '../errors/AppError.js';
import type { AuthConfig } from '../config/auth.config.js';
import type { TokensRepository, UsersRepository } from '../domain/types.js';
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.js';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Service()
export class AuthService {
  constructor(
    @Inject(USERS_REPO_TOKEN)  private readonly usersRepo:  UsersRepository,
    @Inject(TOKENS_REPO_TOKEN) private readonly tokensRepo: TokensRepository,
    @Inject(AUTH_CONFIG_TOKEN) private readonly cfg:        AuthConfig,
  ) {}

  async register(data: RegisterInput): Promise<TokenPair> {
    const existing = this.usersRepo.findByEmail(data.email);
    if (existing) throw new ConflictError('Email already registered');

    const hash = await bcrypt.hash(data.password, this.cfg.bcryptRounds);
    const user = this.usersRepo.create({ email: data.email, hash, role: 'member' });

    const tokens = this.createTokenPair(user.id, user.role);
    this.tokensRepo.save(tokens.refreshToken, user.id);
    return tokens;
  }

  async login(data: LoginInput): Promise<TokenPair> {
    const user = this.usersRepo.findByEmail(data.email);
    // Always run bcrypt compare — prevents timing-based account enumeration.
    const hash = user?.hash ?? '$2b$12$invalidhashpaddingtomatchlength000000000000000';
    const valid = await bcrypt.compare(data.password, hash);

    if (!user || !valid) throw new UnauthorizedError('Invalid email or password');

    const tokens = this.createTokenPair(user.id, user.role);
    this.tokensRepo.save(tokens.refreshToken, user.id);
    return tokens;
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    if (!this.tokensRepo.exists(refreshToken)) {
      throw new UnauthorizedError('Refresh token reuse detected — log in again');
    }

    let payload: { userId: string; role: string };
    try {
      payload = jwt.verify(refreshToken, this.cfg.refreshSecret, {
        algorithms: ['HS256'],
      }) as typeof payload;
    } catch {
      this.tokensRepo.delete(refreshToken);
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    this.tokensRepo.delete(refreshToken);
    const tokens = this.createTokenPair(payload.userId, payload.role);
    this.tokensRepo.save(tokens.refreshToken, payload.userId);
    return tokens;
  }

  logout(refreshToken: string): void {
    this.tokensRepo.delete(refreshToken);
  }

  private createTokenPair(userId: string, role: string): TokenPair {
    const payload = { userId, role, jti: randomUUID() };

    const accessToken = jwt.sign(payload, this.cfg.accessSecret, {
      expiresIn: this.cfg.accessExpiry,
      algorithm: 'HS256',
    });

    const refreshToken = jwt.sign(payload, this.cfg.refreshSecret, {
      expiresIn: this.cfg.refreshExpiry,
      algorithm: 'HS256',
    });

    return { accessToken, refreshToken };
  }
}
