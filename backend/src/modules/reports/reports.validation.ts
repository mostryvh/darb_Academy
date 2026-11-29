import { z } from 'zod';

export const reportIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف التقرير غير صالح.')
});

export const listReportsQuerySchema = z.object({
  type: z.enum(['Student_Progress', 'Teacher_Eval']).optional(),
  target_user_id: z.string().uuid('معرف المستهدف غير صالح.').optional(),
  author_id: z.string().uuid('معرف الكاتب غير صالح.').optional()
});

export const createReportSchema = z.object({
  type: z.enum(['Student_Progress', 'Teacher_Eval']).optional(),
  target_user_id: z.string().uuid('معرف المستهدف غير صالح.'),
  schedule_id: z.coerce.number().int().positive().optional(),
  attendance_count: z.coerce.number().int().min(0).max(100).default(0),
  absence_count: z.coerce.number().int().min(0).max(100).default(0),
  memorized_amount: z.string().trim().max(500).optional(),
  recited_amount: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional()
});

export const updateReportSchema = z.object({
  attendance_count: z.coerce.number().int().min(0).max(100).optional(),
  absence_count: z.coerce.number().int().min(0).max(100).optional(),
  memorized_amount: z.string().trim().max(500).nullable().optional(),
  recited_amount: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional()
});

export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type UpdateReportInput = z.infer<typeof updateReportSchema>;
