// =============================================================================
// UNIT TESTS — auth.service.js
// =============================================================================
// auth.service.js has two external dependencies that are slow or stateful:
//   - bcryptjs  → hashing takes ~100ms at cost 12 — unacceptable in unit tests
//   - jsonwebtoken → produces unpredictable tokens — hard to assert on
//
// vi.mock() replaces the entire module with a controlled fake.
// The fake bcrypt: hash returns "hashed:<password>", compare checks that contract.
// The fake jwt: sign returns deterministic strings, verify returns a fixed payload.
//
// Rule: mock at the boundary of YOUR code. We own auth.service — we don't own bcrypt.
// Mock bcrypt/jwt because they're external libraries with side effects (I/O, time).
// Don't mock your own classes or functions — test them for real.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mocks must be declared before imports of the modules that use them.
// vi.mock() is hoisted to the top of the file by Vitest automatically.
vi.mock('bcryptjs', () => ({
  default: {
    hash:    vi.fn((password)       => Promise.resolve(`hashed:${password}`)),
    compare: vi.fn((password, hash) => Promise.resolve(hash === `hashed:${password}`)),
    hashSync: vi.fn((password)      => `hashed:${password}`),
  },
}));

vi.mock('jsonwebtoken', () => {
  // Counter ensures each sign() call returns a unique token.
  // Without this, token rotation tests fail: rotate produces the same string
  // as the original, so the revoked token gets re-saved under the same key.
  let counter = 0;
  return {
    default: {
      sign: vi.fn((payload) => `mock-token-${counter++}:${payload.userId}:${payload.role}`),
      verify: vi.fn((token) => {
        const match = token.match(/^mock-token-\d+:([^:]+):([^:]+)$/);
        if (match) return { userId: match[1], role: match[2] };
        throw Object.assign(new Error('invalid signature'), { name: 'JsonWebTokenError' });
      }),
    },
  };
});

import { createAuthService } from '../../services/auth.service.js';
import { ConflictError, UnauthorizedError } from '../../errors/AppError.js';

// ─── Fake Repos ───────────────────────────────────────────────────────────────
const makeFakeUsersRepo = (initial = []) => {
  const users = [...initial];
  let nextId = users.length + 1;
  return {
    findAll:     ()      => [...users],
    findById:    (id)    => users.find((u) => u.id === id) ?? null,
    findByEmail: (email) => users.find((u) => u.email === email) ?? null,
    create: (data) => {
      const u = { id: String(nextId++), ...data };
      users.push(u);
      return u;
    },
  };
};

const makeFakeTokensRepo = () => {
  const store = new Set();
  return {
    save:   (token) => store.add(token),
    exists: (token) => store.has(token),
    revoke: (token) => store.delete(token),
  };
};

// No-op log spy — lets us assert on log calls in tests that care about logging
const makeLogSpy = () => ({
  trace: vi.fn(),
  debug: vi.fn(),
  info:  vi.fn(),
  warn:  vi.fn(),
  error: vi.fn(),
  fatal: vi.fn(),
});

// ─── Test Suite ───────────────────────────────────────────────────────────────

describe('authService.register', () => {
  let service, usersRepo, tokensRepo;

  beforeEach(() => {
    usersRepo  = makeFakeUsersRepo();
    tokensRepo = makeFakeTokensRepo();
    service    = createAuthService({ usersRepo, tokensRepo });
  });

  it('creates user and returns tokens', async () => {
    const result = await service.register({
      name: 'Test User', email: 'test@test.com', password: 'secret123', role: 'member',
    });
    expect(result.user.email).toBe('test@test.com');
    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
  });

  it('does not expose password in returned user', async () => {
    const result = await service.register({
      name: 'Test', email: 'test@test.com', password: 'secret', role: 'member',
    });
    expect(result.user.password).toBeUndefined();
  });

  it('throws ConflictError when email already registered', async () => {
    usersRepo = makeFakeUsersRepo([
      { id: '1', name: 'Existing', email: 'dupe@test.com', password: 'hashed:pass', role: 'member' },
    ]);
    service = createAuthService({ usersRepo, tokensRepo });

    await expect(
      service.register({ name: 'New', email: 'dupe@test.com', password: 'pass', role: 'member' })
    ).rejects.toThrow(ConflictError);
  });

  it('logs registration event with userId and role', async () => {
    const log = makeLogSpy();
    await service.register({ name: 'T', email: 't@t.com', password: 'pass', role: 'admin' }, log);
    expect(log.info).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'admin' }),
      'user registered'
    );
  });
});

describe('authService.login', () => {
  let service;
  const seedUser = { id: '1', name: 'Alice', email: 'alice@test.com', password: 'hashed:password123', role: 'admin' };

  beforeEach(() => {
    service = createAuthService({
      usersRepo:  makeFakeUsersRepo([seedUser]),
      tokensRepo: makeFakeTokensRepo(),
    });
  });

  it('returns tokens on valid credentials', async () => {
    const result = await service.login({ email: 'alice@test.com', password: 'password123' });
    expect(result.accessToken).toBeDefined();
    expect(result.user.email).toBe('alice@test.com');
  });

  it('throws UnauthorizedError on wrong password', async () => {
    await expect(
      service.login({ email: 'alice@test.com', password: 'wrong' })
    ).rejects.toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError for unknown email', async () => {
    await expect(
      service.login({ email: 'nobody@test.com', password: 'anything' })
    ).rejects.toThrow(UnauthorizedError);
  });

  it('generic error message — does not reveal whether email or password was wrong', async () => {
    // Prevents user enumeration: attacker cannot distinguish "no account" from "bad password"
    const wrongEmail = await service.login({ email: 'nobody@test.com', password: 'x' }).catch((e) => e);
    const wrongPass  = await service.login({ email: 'alice@test.com', password: 'x' }).catch((e) => e);
    expect(wrongEmail.message).toBe(wrongPass.message);
  });

  it('logs warning on failed login — with email, never password', async () => {
    const log = makeLogSpy();
    await service.login({ email: 'alice@test.com', password: 'wrong' }, log).catch(() => {});

    expect(log.warn).toHaveBeenCalled();
    const [meta] = log.warn.mock.calls[0];
    expect(meta).toHaveProperty('email');
    expect(meta).not.toHaveProperty('password'); // NEVER log passwords
  });
});

describe('authService.refresh', () => {
  let service, tokensRepo;
  const seedUser = { id: '1', name: 'Alice', email: 'alice@test.com', password: 'hashed:pass', role: 'admin' };

  beforeEach(() => {
    tokensRepo = makeFakeTokensRepo();
    service = createAuthService({ usersRepo: makeFakeUsersRepo([seedUser]), tokensRepo });
  });

  it('returns new token pair and rotates refresh token', async () => {
    const { refreshToken: original } = await service.login(
      { email: 'alice@test.com', password: 'pass' }
    );
    const result = service.refresh(original);
    expect(result.accessToken).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    // Old token is revoked — cannot be used again
    expect(() => service.refresh(original)).toThrow(UnauthorizedError);
  });

  it('throws UnauthorizedError for unknown token', () => {
    expect(() => service.refresh('not-in-store')).toThrow(UnauthorizedError);
  });

  it('logs warning on unknown token (possible reuse attack)', () => {
    const log = makeLogSpy();
    try { service.refresh('unknown', log); } catch {}
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('token reuse')
    );
  });
});

describe('authService.logout', () => {
  let service, tokensRepo;

  beforeEach(() => {
    tokensRepo = makeFakeTokensRepo();
    service = createAuthService({
      usersRepo: makeFakeUsersRepo([
        { id: '1', name: 'Bob', email: 'bob@test.com', password: 'hashed:pass', role: 'member' },
      ]),
      tokensRepo,
    });
  });

  it('revokes the refresh token', async () => {
    const { refreshToken } = await service.login({ email: 'bob@test.com', password: 'pass' });
    expect(tokensRepo.exists(refreshToken)).toBe(true);

    service.logout(refreshToken);
    expect(tokensRepo.exists(refreshToken)).toBe(false);
  });
});
