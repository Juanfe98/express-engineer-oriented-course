// Auth Service — registration, login, token refresh, logout.
//
// Key security principles implemented here:
//   1. Constant-time password comparison (bcrypt.compare)
//   2. Generic error messages for auth failures (don't reveal if email exists)
//   3. Refresh token rotation (revoke old, issue new)
//   4. Password hash never returned to client (sanitizeUser)

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { authConfig } from '../config/auth.config.js';
import * as usersRepo from '../repositories/users.repository.js';
import * as tokensRepo from '../repositories/tokens.repository.js';
import { UnauthorizedError, ConflictError } from '../errors/AppError.js';

// ─── Public service methods ───────────────────────────────────────────────────

export const register = async ({ name, email, password, role }) => {
  const existing = usersRepo.findByEmail(email);
  if (existing) throw new ConflictError(`Email '${email}' is already registered`);

  // Hash is intentionally slow — this is the bcrypt design
  const hashedPassword = await bcrypt.hash(password, authConfig.bcryptRounds);

  const user = usersRepo.create({ name, email, password: hashedPassword, role });
  const tokens = createTokenPair(user);

  return { user: sanitizeUser(user), ...tokens };
};

export const login = async ({ email, password }) => {
  const user = usersRepo.findByEmail(email);

  // Use bcrypt.compare even if user not found — prevents timing-based user enumeration.
  // The dummy hash ensures the comparison takes similar time either way.
  const dummyHash = '$2a$12$invalidhashfortimingattackprevention00000000000000000';
  const passwordToCheck = user ? user.password : dummyHash;
  const valid = await bcrypt.compare(password, passwordToCheck);

  if (!user || !valid) {
    // Same error whether email doesn't exist OR password is wrong.
    // Don't leak which one failed — user enumeration risk.
    throw new UnauthorizedError('Invalid email or password');
  }

  const tokens = createTokenPair(user);
  return { user: sanitizeUser(user), ...tokens };
};

export const refresh = (refreshToken) => {
  // Step 1: verify the token is in our store (not revoked/logged-out)
  if (!tokensRepo.exists(refreshToken)) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  // Step 2: verify cryptographic validity
  let payload;
  try {
    payload = jwt.verify(refreshToken, authConfig.refreshSecret, {
      algorithms: ['HS256'], // prevent algorithm confusion attacks
    });
  } catch {
    // Token is in store but cryptographically invalid — revoke it
    tokensRepo.revoke(refreshToken);
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  // Step 3: rotate — revoke old token BEFORE issuing new one
  tokensRepo.revoke(refreshToken);

  const user = usersRepo.findById(payload.userId);
  if (!user) {
    // User was deleted after token was issued
    throw new UnauthorizedError('User account no longer exists');
  }

  return createTokenPair(user);
};

export const logout = (refreshToken) => {
  // Revoke the refresh token — access token is short-lived and will expire naturally.
  // Client is responsible for discarding the access token from memory.
  tokensRepo.revoke(refreshToken);
};

// ─── Internal helpers ─────────────────────────────────────────────────────────

const createTokenPair = (user) => {
  const payload = {
    userId: user.id,
    role: user.role,
    // Avoid putting email, name, etc. — keep payload minimal
  };

  const accessToken = jwt.sign(payload, authConfig.accessSecret, {
    expiresIn: authConfig.accessExpiry,
    algorithm: 'HS256',
  });

  const refreshToken = jwt.sign(payload, authConfig.refreshSecret, {
    expiresIn: authConfig.refreshExpiry,
    algorithm: 'HS256',
  });

  tokensRepo.save(refreshToken); // register it as valid

  return { accessToken, refreshToken };
};

// Never send the password hash to clients
const sanitizeUser = ({ password, ...user }) => user;
