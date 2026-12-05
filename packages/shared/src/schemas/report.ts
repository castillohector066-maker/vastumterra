import { z } from 'zod';
import { CoordinatesSchema } from './beach';

export const ProcessingStatus = z.enum(['pending', 'processing', 'completed', 'failed']);

export const ReportSchema = z.object({
  id: z.string().uuid().optional(),
  user_id: z.string().uuid(),
  beach_id: z.string().uuid(),
  report_date: z.string(),
  notes: z.string().optional(),
  image_before_url: z.string().url(),
  image_after_url: z.string().url().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  trash_count: z.number().optional(),
  trash_detected: z.string().optional(), // Could be JSON string array later
  confidence_score: z.number().min(0).max(1).optional(),
  processing_status: ProcessingStatus.default('pending'),
  processing_error: z.string().optional(),
  source_type: z.string().default('mobile'),
  created_at: z.string().optional(),
});

export type Report = z.infer<typeof ReportSchema>;
export type ProcessingStatusType = z.infer<typeof ProcessingStatus>;
