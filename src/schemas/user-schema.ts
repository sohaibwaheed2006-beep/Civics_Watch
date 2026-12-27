/** The rules for the form that adds a worker. */
import { z } from 'zod';

export const createWorkerSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Valid email address required'),
  password: z.string().min(8, 'Temporary password must be at least 8 characters').max(128, 'Password is too long'),
  phone: z.string().optional().or(z.literal('')),
  // Empty for hospital staff; the form checks that one of the two is chosen.
  departmentId: z.string(),
});

export type CreateWorkerFormData = z.infer<typeof createWorkerSchema>;
