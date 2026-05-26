// Auth Service — receives usersRepo, tokensRepo via DI.
//
// Services log BUSINESS EVENTS — not HTTP details (those belong in requestLogger).
// Business events: user registered, login failed, token refreshed, suspicious activity.
//
// The log parameter is a child logger pre-bound with the requestId,
// passed from the controller. The service has no knowledge of HTTP.

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { authConfig } from '../config/auth.config.js';
import { UnauthorizedError, ConflictError } from '../errors/AppError.js';

// No-op logger — satisfies the interface when no logger is provided.
// Lets the service work in unit tests without injecting a logger.
const noopLog = { trace: () => {}, debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, fatal: () => {} };

export const createAuthService = ({ usersRepo, tokensRepo }) => {
  const createTokenPair = (user) => {
    // jti (JWT ID): unique per token. Without it, two tokens created in the same
    // second for the same user produce byte-identical strings — token rotation
    // silently breaks because "new token" === "old revoked token".
    const payload = { userId: user.id, role: user.role, jti: randomUUID() };
    const accessToken  = jwt.sign(payload, authConfig.accessSecret,  { expiresIn: authConfig.accessExpiry,  algorithm: 'HS256' });
    const refreshToken = jwt.sign(payload, authConfig.refreshSecret, { expiresIn: authConfig.refreshExpiry, algorithm: 'HS256' });
    tokensRepo.save(refreshToken);
    return { accessToken, refreshToken };
  };

  const sanitizeUser = ({ password, ...user }) => user;

  // log: child logger with requestId bound — passed from controller
  const register = async ({ name, email, password, role }, log = noopLog) => {
    if (usersRepo.findByEmail(email)) {
      log.warn({ email }, 'registration failed — email already exists');
      throw new ConflictError(`Email '${email}' is already registered`);
    }
    const hashedPassword = await bcrypt.hash(password, authConfig.bcryptRounds);
    const user = usersRepo.create({ name, email, password: hashedPassword, role });
    log.info({ userId: user.id, role: user.role }, 'user registered');
    return { user: sanitizeUser(user), ...createTokenPair(user) };
  };

  const login = async ({ email, password }, log = noopLog) => {
    const user = usersRepo.findByEmail(email);
    const dummy = '$2a$12$invalidhashfortimingattackprevention00000000000000000';
    const valid = await bcrypt.compare(password, user ? user.password : dummy);
    if (!user || !valid) {
      // Log email but NEVER log the password — even as "attempted password"
      log.warn({ email }, 'login failed — invalid credentials');
      throw new UnauthorizedError('Invalid email or password');
    }
    log.info({ userId: user.id, role: user.role }, 'user logged in');
    return { user: sanitizeUser(user), ...createTokenPair(user) };
  };

  const refresh = (refreshToken, log = noopLog) => {
    if (!tokensRepo.exists(refreshToken)) {
      // Not in store — could be reuse attack or already-used token
      log.warn('refresh attempt with unknown token — possible token reuse attack');
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    let payload;
    try {
      payload = jwt.verify(refreshToken, authConfig.refreshSecret, { algorithms: ['HS256'] });
    } catch {
      tokensRepo.revoke(refreshToken);
      log.warn('refresh token failed jwt.verify — revoked');
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    tokensRepo.revoke(refreshToken);
    const user = usersRepo.findById(payload.userId);
    if (!user) {
      log.error({ userId: payload.userId }, 'refresh token valid but user not found');
      throw new UnauthorizedError('User account no longer exists');
    }
    log.debug({ userId: user.id }, 'token refreshed');
    return createTokenPair(user);
  };

  const logout = (refreshToken, log = noopLog) => {
    tokensRepo.revoke(refreshToken);
    log.debug('user logged out');
  };

  return { register, login, refresh, logout };
};
