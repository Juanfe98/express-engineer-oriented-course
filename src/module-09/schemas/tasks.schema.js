import { z } from 'zod';

const taskStatus = z.enum(['todo', 'in-progress', 'done'], {
  errorMap: () => ({ message: "must be 'todo', 'in-progress', or 'done'" }),
});
const taskPriority = z.enum(['low', 'medium', 'high'], {
  errorMap: () => ({ message: "must be 'low', 'medium', or 'high'" }),
});

export const listTasksSchema = z.object({
  query: z.object({
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  }).default({}),
});

export const createTaskSchema = z.object({
  body: z.object({
    title: z.string({ required_error: 'title is required' }).min(1).max(200).trim(),
    description: z.string().max(1000).trim().optional(),
    priority: taskPriority.default('medium'),
    status: taskStatus.default('todo'),
    assignedTo: z.string().uuid('assignedTo must be a valid UUID').optional(),
  }),
});

export const taskIdSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
});

export const updateTaskSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
  body: z.object({
    title: z.string().min(1).max(200).trim().optional(),
    description: z.string().max(1000).trim().nullable().optional(),
    priority: taskPriority.optional(),
    status: taskStatus.optional(),
    assignedTo: z.string().uuid().nullable().optional(),
  }).refine((d) => Object.keys(d).length > 0, {
    message: 'PATCH body must contain at least one field',
  }),
});
