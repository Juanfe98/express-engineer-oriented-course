// Auth Service — receives usersRepo, tokensRepo via DI.
//
// CHANGE FROM MODULE 11:
//   tokensRepo methods are now async (Redis is async by nature).
//   createTokenPair, refresh, and logout are now async.
//   Services don't know it's Redis — they just await the interface.

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { authConfig } from '../config/auth.config.js';
import { UnauthorizedError, ConflictError } from '../errors/AppError.js';

const noopLog = { trace: () => {}, debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, fatal: () => {} };

export const createAuthService = ({ usersRepo, tokensRepo }) => {
  const createTokenPair = async (user) => {
    const payload = { userId: user.id, role: user.role, jti: randomUUID() };
    const accessToken  = jwt.sign(payload, authConfig.accessSecret,  { expiresIn: authConfig.accessExpiry,  algorithm: 'HS256' });
    const refreshToken = jwt.sign(payload, authConfig.refreshSecret, { expiresIn: authConfig.refreshExpiry, algorithm: 'HS256' });
    await tokensRepo.save(refreshToken); // async — Redis SETEX
    return { accessToken, refreshToken };
  };

  const sanitizeUser = ({ password, ...user }) => user;

  const register = async ({ name, email, password, role }, log = noopLog) => {
    if (usersRepo.findByEmail(email)) {
      log.warn({ email }, 'registration failed — email already exists');
      throw new ConflictError(`Email '${email}' is already registered`);
    }
    const hashedPassword = await bcrypt.hash(password, authConfig.bcryptRounds);
    const user = usersRepo.create({ name, email, password: hashedPassword, role });
    log.info({ userId: user.id, role: user.role }, 'user registered');
    return { user: sanitizeUser(user), ...(await createTokenPair(user)) };
  };

  const login = async ({ email, password }, log = noopLog) => {
    const user = usersRepo.findByEmail(email);
    const dummy = '$2a$12$invalidhashfortimingattackprevention00000000000000000';
    const valid = await bcrypt.compare(password, user ? user.password : dummy);
    if (!user || !valid) {
      log.warn({ email }, 'login failed — invalid credentials');
      throw new UnauthorizedError('Invalid email or password');
    }
    log.info({ userId: user.id, role: user.role }, 'user logged in');
    return { user: sanitizeUser(user), ...(await createTokenPair(user)) };
  };

  const refresh = async (refreshToken, log = noopLog) => {
    if (!(await tokensRepo.exists(refreshToken))) {
      log.warn('refresh attempt with unknown token — possible token reuse attack');
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    let payload;
    try {
      payload = jwt.verify(refreshToken, authConfig.refreshSecret, { algorithms: ['HS256'] });
    } catch {
      await tokensRepo.revoke(refreshToken);
      log.warn('refresh token failed jwt.verify — revoked');
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    await tokensRepo.revoke(refreshToken);
    const user = usersRepo.findById(payload.userId);
    if (!user) {
      log.error({ userId: payload.userId }, 'refresh token valid but user not found');
      throw new UnauthorizedError('User account no longer exists');
    }
    log.debug({ userId: user.id }, 'token refreshed');
    return createTokenPair(user);
  };

  const logout = async (refreshToken, log = noopLog) => {
    await tokensRepo.revoke(refreshToken);
    log.debug('user logged out');
  };

  return { register, login, refresh, logout };
};
