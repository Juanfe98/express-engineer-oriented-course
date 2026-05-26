// Zod schemas for the Tasks resource.
// Each schema validates a specific endpoint's input shape.
//
// Convention: schema validates { body, params, query } together.
// The validate middleware passes exactly this shape.
//
// Key Zod patterns here:
//   z.enum()           → strict string union
//   z.string().trim()  → transform: strip whitespace during parse
//   z.coerce.number()  → transform: convert string '10' → number 10
//   .default()         → provide default if field is absent
//   .optional()        → field can be omitted (undefined)
//   .nullable()        → field can be present with value null

import { z } from 'zod';

// Shared sub-schemas — reuse to avoid duplication
const taskStatus = z.enum(['todo', 'in-progress', 'done'], {
  errorMap: () => ({ message: "must be 'todo', 'in-progress', or 'done'" }),
});

const taskPriority = z.enum(['low', 'medium', 'high'], {
  errorMap: () => ({ message: "must be 'low', 'medium', or 'high'" }),
});

// -------------------------------------------------------------------
// GET /tasks?status=...&priority=...&page=...&limit=...
// -------------------------------------------------------------------
export const listTasksSchema = z.object({
  query: z
    .object({
      status: taskStatus.optional(),
      priority: taskPriority.optional(),

      // CRITICAL: query strings are always strings — coerce to number
      // Without z.coerce, z.number() would reject '2' (a string)
      page: z.coerce.number().int().positive('page must be a positive integer').default(1),
      limit: z.coerce.number().int().positive().max(100, 'limit cannot exceed 100').default(20),
    })
    .default({}), // allow completely empty query string
});

// -------------------------------------------------------------------
// POST /tasks
// -------------------------------------------------------------------
export const createTaskSchema = z.object({
  body: z.object({
    title: z
      .string({ required_error: 'title is required' })
      .min(1, 'title cannot be empty')
      .max(200, 'title cannot exceed 200 characters')
      .trim(), // transforms: "  Learn Express  " → "Learn Express"

    description: z.string().max(1000).trim().optional(),

    priority: taskPriority.default('medium'),
    status: taskStatus.default('todo'),

    // UUID validation — Zod enforces the format before the service checks existence
    assignedTo: z.string().uuid('assignedTo must be a valid UUID').optional(),
  }),
});

// -------------------------------------------------------------------
// GET/DELETE /tasks/:taskId
// -------------------------------------------------------------------
export const taskIdSchema = z.object({
  params: z.object({
    taskId: z.string().min(1, 'taskId is required'),
  }),
});

// -------------------------------------------------------------------
// PATCH /tasks/:taskId
// -------------------------------------------------------------------
export const updateTaskSchema = z.object({
  params: z.object({
    taskId: z.string().min(1),
  }),
  body: z
    .object({
      title: z.string().min(1, 'title cannot be empty').max(200).trim().optional(),
      description: z.string().max(1000).trim().nullable().optional(),
      priority: taskPriority.optional(),
      status: taskStatus.optional(),
      assignedTo: z.string().uuid('assignedTo must be a valid UUID').nullable().optional(),
    })
    .refine(
      // At least one field must be present — a PATCH with empty body is pointless
      (data) => Object.keys(data).length > 0,
      { message: 'PATCH body must contain at least one field to update' }
    ),
});
