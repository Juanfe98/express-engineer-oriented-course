// Users Service — business logic for user operations.

import * as usersRepo from '../repositories/users.repository.js';
import { NotFoundError, ConflictError, ValidationError } from '../errors/AppError.js';

export const getAll = () => usersRepo.findAll();

export const getById = (id) => {
  const user = usersRepo.findById(id);
  if (!user) throw new NotFoundError('User', id);
  return user;
};

export const create = ({ name, email, role }) => {
  // Input-level business validation
  if (!name?.trim()) throw new ValidationError('name cannot be empty');
  if (!email?.includes('@')) throw new ValidationError('email must be a valid email address');

  // Business rule: email must be unique across all users
  const existing = usersRepo.findByEmail(email);
  if (existing) throw new ConflictError(`Email '${email}' is already in use`);

  return usersRepo.create({ name: name.trim(), email, role });
};

export const remove = (id) => {
  const user = usersRepo.findById(id);
  if (!user) throw new NotFoundError('User', id);
  usersRepo.remove(id);
};
