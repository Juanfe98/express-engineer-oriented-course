// =============================================================================
// MODULE 16: Tasks Controller — @Service class, methods bound as handlers
// =============================================================================
// CONTROLLERS = HTTP ADAPTERS. They translate Express req/res into service
// calls and back. They contain *no* business rules and *no* persistence —
// just shape mapping and status codes.
//
// `this` binding inside Express handlers:
//   Express calls handlers without preserving `this`. We solve that by
//   declaring each handler as an *arrow function property* — `getAll = (req, res) => {…}`
//   instead of `getAll(req, res) {…}`. Arrow properties capture `this`
//   lexically, so the router can pass `controller.getAll` directly with
//   no `.bind(controller)` boilerplate at the call site.
// =============================================================================

import type { RequestHandler } from 'express';
import { Inject, Service } from 'typedi';
import { TasksService } from '../services/tasks.service.js';
import type {
  CreateTaskInput,
  ListTasksQuery,
  TaskIdParams,
  UpdateTaskInput,
} from '../schemas/tasks.schema.js';

@Service()
export class TasksController {
  // We use the forward-reference form `@Inject(() => TasksService)`. Two
  // reasons it's preferable over relying on emitDecoratorMetadata:
  //   1. tsx (esbuild) intentionally does NOT emit decorator metadata, so
  //      the reflection-based "guess my param type" path is unavailable.
  //   2. Explicit is better than implicit — every collaborator is *named*
  //      in the constructor. No magic; the dependency graph reads top-to-
  //      bottom in this file. Easier to grep, easier to refactor.
  constructor(
    @Inject(() => TasksService) private readonly tasksService: TasksService,
  ) {}

  getAll: RequestHandler = (req, res) => {
    const { query } = req.validated as { query: ListTasksQuery };
    res.json(this.tasksService.getAll(query));
  };

  getById: RequestHandler = (req, res) => {
    const { params } = req.validated as { params: TaskIdParams };
    res.json(this.tasksService.getById(params.taskId));
  };

  create: RequestHandler = (req, res) => {
    const { body } = req.validated as { body: CreateTaskInput };
    res.status(201).json(this.tasksService.create(body));
  };

  update: RequestHandler = (req, res) => {
    const { params, body } = req.validated as {
      params: TaskIdParams;
      body: UpdateTaskInput;
    };
    res.json(this.tasksService.update(params.taskId, body));
  };

  remove: RequestHandler = (req, res) => {
    const { params } = req.validated as { params: TaskIdParams };
    this.tasksService.remove(params.taskId);
    res.status(204).send();
  };
}
