import * as usersService from '../services/users.service.js';

export const getAll = (req, res) => {
  const users = usersService.getAll();
  res.json({ data: users, count: users.length });
};

export const getById = (req, res) => {
  const { params } = req.validated;
  const user = usersService.getById(params.userId);
  res.json({ data: user });
};

export const create = (req, res) => {
  const { body } = req.validated;
  const user = usersService.create(body);
  res.status(201).json({ data: user });
};

export const remove = (req, res) => {
  const { params } = req.validated;
  usersService.remove(params.userId);
  res.status(204).end();
};
