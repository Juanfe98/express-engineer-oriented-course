import * as usersRepo from '../repositories/users.repository.js';
import { NotFoundError, ConflictError } from '../errors/AppError.js';

export const getAll = () => usersRepo.findAll();

export const getById = (id) => {
  const user = usersRepo.findById(id);
  if (!user) throw new NotFoundError('User', id);
  return user;
};

export const create = ({ name, email, role }) => {
  // Business rule: email uniqueness (format already validated by Zod)
  const existing = usersRepo.findByEmail(email);
  if (existing) throw new ConflictError(`Email '${email}' is already in use`);
  return usersRepo.create({ name, email, role });
};

export const remove = (id) => {
  const user = usersRepo.findById(id);
  if (!user) throw new NotFoundError('User', id);
  usersRepo.remove(id);
};
