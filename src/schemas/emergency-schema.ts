import { z } from 'zod';
import { KINDS } from '@/lib/emergency';
import { EmergencyKind } from '@/types/emergency';

// Same rules as the server (app/schemas/emergency.py).
const phone = z
  .string()
  .trim()
  .min(5, 'Type a phone number the hospital can call')
  .max(32, 'This number is too long')
  .regex(/^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]*$/, 'Use only digits, spaces and +');

export const sosSchema = z.object({
  need: z.enum(['injured', 'ill', 'trapped', 'other'], { message: 'Choose what happened' }),
  peopleCount: z.number().int().min(1, 'At least 1').max(500, 'At most 500'),
  phone,
  note: z.string().max(1000, 'At most 1000 letters'),
  place: z.object({ lat: z.number(), lng: z.number() }, { message: 'Show where you are' }),
});

export type SosField = keyof z.infer<typeof sosSchema>;

export const alertSchema = z.object({
  kind: z.enum(KINDS as [EmergencyKind, ...EmergencyKind[]]),
  area: z.string().trim().min(2, 'Name the area').max(100, 'At most 100 letters'),
  message: z
    .string()
    .trim()
    .max(700, 'At most 700 letters')
    .refine((text) => text === '' || text.length >= 20, 'Write at least 20 letters, or leave it empty'),
  hours: z.number({ message: 'Type a number' }).int('Whole hours only').min(1, 'At least 1 hour').max(168, 'At most 168 hours (7 days)'),
});

export type AlertFormData = z.infer<typeof alertSchema>;

export const hospitalSchema = z.object({
  name: z.string().trim().min(3, 'At least 3 letters').max(200, 'At most 200 letters'),
  city: z.string().trim().max(100, 'At most 100 letters'),
  address: z.string().trim().max(300, 'At most 300 letters'),
  phone: phone.or(z.literal('')),
  latitude: z.number({ message: 'Place the pin on the map' }),
  longitude: z.number(),
});

export type HospitalFormData = z.infer<typeof hospitalSchema>;
