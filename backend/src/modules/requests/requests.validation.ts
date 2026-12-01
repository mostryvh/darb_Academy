import { z } from 'zod';

export const requestIdParamSchema = z.object({
  requestId: z.coerce.number().int().positive('معرف الطلب غير صالح.')
});

export const listRequestsQuerySchema = z.object({
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  request_type: z.enum(['Add_Student', 'Remove_Student', 'Change_Circle']).optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional()
});

export const createRequestSchema = z
  .object({
    student_id: z.string().uuid('معرف الطالب غير صالح.'),
    teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
    request_type: z.enum(['Add_Student', 'Remove_Student', 'Change_Circle'], {
      required_error: 'نوع الطلب مطلوب.'
    }),
    requested_circle_system_id: z.coerce
      .number()
      .int()
      .positive('معرف نظام الحلقة المطلوب غير صالح.')
      .optional(),
    reason: z.string().trim().min(3, 'يرجى توضيح سبب الطلب.').max(1000)
  })
  .superRefine((data, ctx) => {
    if (data.request_type === 'Change_Circle' && !data.requested_circle_system_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requested_circle_system_id'],
        message: 'يرجى تحديد نظام الحلقة الجديد المطلوب.'
      });
    }
  });

export const reviewRequestSchema = z.object({
  status: z.enum(['Approved', 'Rejected'], {
    required_error: 'قرار المراجعة مطلوب.'
  }),
  admin_notes: z.string().trim().max(1000).optional()
});

export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type ReviewRequestInput = z.infer<typeof reviewRequestSchema>;
