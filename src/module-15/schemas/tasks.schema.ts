// =============================================================================
// MODULE 15: Task Schemas with Type Inference
// =============================================================================
// TS PATTERN: z.infer<typeof schema> — derive TypeScript types from Zod schemas.
//
// The old way (before Zod):
//   interface CreateTaskBody { title: string; priority?: 'low'|'medium'|'high'; ... }
//   then validate req.body manually and cast it
//
// The Zod way:
//   Define the schema once → Zod validates at runtime → z.infer gives the type
//   No duplication. Schema IS the type.
//
// IMPORTANT: z.infer gives you the OUTPUT type (after transforms like .trim(),
// .default(), .coerce.number()). If you infer the INPUT type (before transforms),
// use z.input<typeof schema>. For middleware, we want the OUTPUT.
// =============================================================================

import { z } from 'zod';

// TS NOTE: Zod v4 uses `error` (not `errorMap`) for custom error messages.
const taskStatus = z.enum(['todo', 'in-progress', 'done'], {
  error: "must be 'todo', 'in-progress', or 'done'",
});

const taskPriority = z.enum(['low', 'medium', 'high'], {
  error: "must be 'low', 'medium', or 'high'",
});

// ─── List Tasks ───────────────────────────────────────────────────────────────

// TS NOTE: Zod v4 `.default({})` requires the full default object shape because
// it no longer applies inner field defaults to the provided default value.
// Solution: provide the full default or use `.optional()` and handle in service.
export const listTasksSchema = z.object({
  query: z.object({
    status:   taskStatus.optional(),
    priority: taskPriority.optional(),
    page:     z.coerce.number().int().positive().default(1),
    limit:    z.coerce.number().int().positive().max(100).default(20),
  }).default({ page: 1, limit: 20 }),
});

// TS PATTERN: Export inferred types alongside schemas.
// Controllers use these — no manual interface needed.
export type ListTasksQuery = z.infer<typeof listTasksSchema>['query'];

// ─── Create Task ──────────────────────────────────────────────────────────────

export const createTaskSchema = z.object({
  body: z.object({
    // TS NOTE: Zod v4 uses `error` (not `required_error`) for missing field messages.
    title:       z.string({ error: 'title is required' }).min(1).max(200).trim(),
    description: z.string().max(1000).trim().optional(),
    priority:    taskPriority.default('medium'),
    status:      taskStatus.default('todo'),
    assignedTo:  z.string().uuid('assignedTo must be a valid UUID').optional(),
  }),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>['body'];

// ─── Task ID Param ────────────────────────────────────────────────────────────

export const taskIdSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
});

export type TaskIdParams = z.infer<typeof taskIdSchema>['params'];

// ─── Update Task ──────────────────────────────────────────────────────────────

export const updateTaskSchema = z.object({
  params: z.object({ taskId: z.string().min(1) }),
  body: z.object({
    title:       z.string().min(1).max(200).trim().optional(),
    description: z.string().max(1000).trim().nullable().optional(),
    priority:    taskPriority.optional(),
    status:      taskStatus.optional(),
    assignedTo:  z.string().uuid().nullable().optional(),
  }).refine((d) => Object.keys(d).length > 0, {
    message: 'PATCH body must contain at least one field',
  }),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>['body'];
