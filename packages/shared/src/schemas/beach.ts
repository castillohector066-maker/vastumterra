import { z } from 'zod';

export const CoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const BeachSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, 'El nombre de la playa es obligatorio'),
  province: z.string(),
  district: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  radius_meters: z.number().min(10).default(250),
  geojson: z.string().optional(),
  created_at: z.string().optional(),
});

export type Coordinates = z.infer<typeof CoordinatesSchema>;
export type Beach = z.infer<typeof BeachSchema>;
