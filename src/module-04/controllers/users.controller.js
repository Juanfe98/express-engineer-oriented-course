// Users Controller — HTTP adapter.

import * as usersService from '../services/users.service.js';

export const getAll = (req, res) => {
  const users = usersService.getAll();
  res.json({ data: users, count: users.length });
};

export const getById = (req, res) => {
  const user = usersService.getById(req.params.userId);
  res.json({ data: user });
};

export const create = (req, res) => {
  const { name, email, role } = req.body;
  const user = usersService.create({ name, email, role });
  res.status(201).json({ data: user });
};

export const remove = (req, res) => {
  usersService.remove(req.params.userId);
  res.status(204).end();
};
