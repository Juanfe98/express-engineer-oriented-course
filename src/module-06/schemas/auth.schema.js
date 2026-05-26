import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'name is required').max(100).trim(),
    email: z.string().email('must be a valid email').toLowerCase(),
    password: z
      .string()
      .min(8, 'password must be at least 8 characters')
      .max(128, 'password cannot exceed 128 characters'),
    role: z.enum(['admin', 'member']).default('member'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('must be a valid email').toLowerCase(),
    password: z.string().min(1, 'password is required'),
  }),
});

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'refreshToken is required'),
  }),
});

export const logoutSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'refreshToken is required'),
  }),
});
