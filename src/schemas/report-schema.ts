/** The rules for a new report. */
import { z } from 'zod';

export const reportCategories = [
  'road_damage',
  'streetlight',
  'garbage_waste',
  'water_leak',
  'drainage',
  'public_property',
  'other',
] as const;

export const createReportSchema = z.object({
  // Title and description are optional: they are suggested from the photo, and
  // left blank they get plain defaults on submit. Only an upper bound is
  // enforced so a typed entry stays within the backend's limits.
  title: z
    .string()
    .max(100, 'Title cannot exceed 100 characters')
    .optional(),
  description: z
    .string()
    .max(2000, 'Description cannot exceed 2000 characters')
    .optional(),
  category: z.enum(reportCategories, {
    errorMap: () => ({ message: 'Please select a valid problem category' }),
  }),
  latitude: z
    .number({ invalid_type_error: 'Latitude is required. Click on the map or use GPS.' })
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90'),
  longitude: z
    .number({ invalid_type_error: 'Longitude is required. Click on the map or use GPS.' })
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180'),
  address: z.string().max(255, 'Address is too long').optional(),
});

export type CreateReportFormData = z.infer<typeof createReportSchema>;
