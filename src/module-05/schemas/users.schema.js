import { z } from 'zod';

export const createUserSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: 'name is required' })
      .min(1, 'name cannot be empty')
      .max(100)
      .trim(),
    email: z
      .string({ required_error: 'email is required' })
      .email('must be a valid email address')
      .toLowerCase(), // transform: normalize email to lowercase
    role: z.enum(['admin', 'member']).default('member'),
  }),
});

export const userIdSchema = z.object({
  params: z.object({
    userId: z.string().min(1, 'userId is required'),
  }),
});
