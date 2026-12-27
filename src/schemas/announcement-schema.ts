import { z } from 'zod';

// Same rules as the server (app/schemas/announcement.py).
export const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Write at least 3 letters').max(100, 'At most 100 letters'),
  message: z.string().trim().min(10, 'Write at least 10 letters').max(1000, 'At most 1000 letters'),
  audience: z.enum(['everyone', 'citizens', 'workers']),
  byEmail: z.boolean(),
});

export type AnnouncementFormData = z.infer<typeof announcementSchema>;
