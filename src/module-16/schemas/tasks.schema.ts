// =============================================================================
// MODULE 16: Task Zod schemas
// =============================================================================
// SYSTEM DESIGN NOTE — schemas as the source of truth:
// `z.infer<typeof schema>` derives the TypeScript type from the runtime
// validator. There is no duplication between "the runtime shape" and
// "the compile-time shape" — they cannot drift, because they are the
// same artifact. This is one of the highest-leverage decisions in any
// TS API project.
//
// SOLID NOTE — Single Responsibility & Interface Segregation:
//   • SRP: schemas describe shape only. They do not enforce business
//     rules — that lives in services. (E.g., "you can't move a 'done'
//     task back to 'todo'" is a service-level check, not a schema check.)
//   • ISP: each schema is small and focused — list/create/update/idParam.
//     Consumers depend only on the schema relevant to their route.
//
// Schemas are pure values; no need for DI.
// =============================================================================

import { z } from 'zod';

const taskStatus = z.enum(['todo', 'in-progress', 'done'], {
  error: "must be 'todo', 'in-progress', or 'done'",
});

const taskPriority = z.enum(['low', 'medium', 'high'], {
  error: "must be 'low', 'medium', or 'high'",
});

export const listTasksSchema = z.object({
  query: z
    .object({
      status: taskStatus.optional(),
      priority: taskPriority.optional(),
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
    })
    .default({ page: 1, limit: 20 }),
});
export type ListTasksQuery = z.infer<typeof listTasksSchema>['query'];

export const createTaskSchema = z.object({
  body: z.object({
    title:       z.string({ error: 'title is required' }).min(1).max(200).trim(),
    description: z.string().max(1000).trim().optional(),
    priority:    taskPriority.default('medium'),
    status:      taskStatus.default('todo'),
    assignedTo:  z.string().uuid('assignedTo must be a valid UUID').optional(),
  }),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>['body'];

export const taskIdSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
});
export type TaskIdParams = z.infer<typeof taskIdSchema>['params'];

export const updateTaskSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
  body: z
    .object({
      title:       z.string().min(1).max(200).trim().optional(),
      description: z.string().max(1000).trim().nullable().optional(),
      priority:    taskPriority.optional(),
      status:      taskStatus.optional(),
      assignedTo:  z.string().uuid().nullable().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: 'PATCH body must contain at least one field',
    }),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>['body'];
