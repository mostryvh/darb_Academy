import { z } from 'zod';

export const requestIdParamSchema = z.object({
  requestId: z.coerce.number().int().positive('معرف الطلب غير صالح.')
});

export const listRequestsQuerySchema = z.object({
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  request_type: z.enum(['Add_Student', 'Remove_Student']).optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional()
});

export const createRequestSchema = z.object({
  student_id: z.string().uuid('معرف الطالب غير صالح.'),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
  request_type: z.enum(['Add_Student', 'Remove_Student'], {
    required_error: 'نوع الطلب مطلوب.'
  }),
  reason: z.string().trim().min(3, 'يرجى توضيح سبب الطلب.').max(1000)
});

export const reviewRequestSchema = z.object({
  status: z.enum(['Approved', 'Rejected'], {
    required_error: 'قرار المراجعة مطلوب.'
  })
});

export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type ReviewRequestInput = z.infer<typeof reviewRequestSchema>;
