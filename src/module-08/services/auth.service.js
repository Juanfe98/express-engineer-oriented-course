// Auth Service — receives usersRepo and tokensRepo via DI.

import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { authConfig } from '../config/auth.config.js';
import { UnauthorizedError, ConflictError } from '../errors/AppError.js';

export const createAuthService = ({ usersRepo, tokensRepo }) => {
  const createTokenPair = (user) => {
    const payload = { userId: user.id, role: user.role };
    const accessToken  = jwt.sign(payload, authConfig.accessSecret,  { expiresIn: authConfig.accessExpiry,  algorithm: 'HS256' });
    const refreshToken = jwt.sign(payload, authConfig.refreshSecret, { expiresIn: authConfig.refreshExpiry, algorithm: 'HS256' });
    tokensRepo.save(refreshToken);
    return { accessToken, refreshToken };
  };

  const sanitizeUser = ({ password, ...user }) => user;

  const register = async ({ name, email, password, role }) => {
    if (usersRepo.findByEmail(email)) throw new ConflictError(`Email '${email}' is already registered`);
    const hashedPassword = await bcrypt.hash(password, authConfig.bcryptRounds);
    const user = usersRepo.create({ name, email, password: hashedPassword, role });
    return { user: sanitizeUser(user), ...createTokenPair(user) };
  };

  const login = async ({ email, password }) => {
    const user = usersRepo.findByEmail(email);
    const dummy = '$2a$12$invalidhashfortimingattackprevention00000000000000000';
    const valid = await bcrypt.compare(password, user ? user.password : dummy);
    if (!user || !valid) throw new UnauthorizedError('Invalid email or password');
    return { user: sanitizeUser(user), ...createTokenPair(user) };
  };

  const refresh = (refreshToken) => {
    if (!tokensRepo.exists(refreshToken)) throw new UnauthorizedError('Invalid or expired refresh token');
    let payload;
    try {
      payload = jwt.verify(refreshToken, authConfig.refreshSecret, { algorithms: ['HS256'] });
    } catch {
      tokensRepo.revoke(refreshToken);
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    tokensRepo.revoke(refreshToken);
    const user = usersRepo.findById(payload.userId);
    if (!user) throw new UnauthorizedError('User account no longer exists');
    return createTokenPair(user);
  };

  const logout = (refreshToken) => tokensRepo.revoke(refreshToken);

  return { register, login, refresh, logout };
};
