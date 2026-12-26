import { z } from 'zod';

export const createWorkerSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Valid email address required'),
  password: z.string().min(8, 'Temporary password must be at least 8 characters').max(128, 'Password is too long'),
  phone: z.string().optional().or(z.literal('')),
  departmentId: z.string().min(1, 'Choose a department'),
});

export type CreateWorkerFormData = z.infer<typeof createWorkerSchema>;
