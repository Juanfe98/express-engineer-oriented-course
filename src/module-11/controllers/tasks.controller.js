// Tasks Controller — factory function receiving the service via DI.

export const createTasksController = ({ tasksService }) => ({
  getAll: (req, res) => {
    const result = tasksService.getAll(req.validated.query);
    res.json({ data: result.tasks, meta: result.meta });
  },
  getById: (req, res) => {
    res.json({ data: tasksService.getById(req.validated.params.taskId) });
  },
  create: (req, res) => {
    res.status(201).json({ data: tasksService.create(req.validated.body) });
  },
  update: (req, res) => {
    const { params, body } = req.validated;
    res.json({ data: tasksService.update(params.taskId, body) });
  },
  remove: (req, res) => {
    tasksService.remove(req.validated.params.taskId);
    res.status(204).end();
  },
});
