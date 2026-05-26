// =============================================================================
// MODULE 15: Auth Schemas
// =============================================================================

import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    email:    z.string().email('Invalid email format').toLowerCase().trim(),
    password: z.string().min(8, 'Password must be at least 8 characters'),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];

export const loginSchema = z.object({
  body: z.object({
    email:    z.string().email(),
    password: z.string().min(1),
  }),
});

export type LoginInput = z.infer<typeof loginSchema>['body'];

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'refreshToken is required'),
  }),
});

export type RefreshInput = z.infer<typeof refreshSchema>['body'];
