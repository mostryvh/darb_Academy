import { z } from 'zod';

export const paymentIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف عملية الدفع غير صالح.')
});

export const listPaymentsQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional()
});

const optionalPositiveDecimal = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر.').max(100000).optional()
);

const optionalTrimmedString = (max: number) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(max).optional()
  );

export const submitPaymentSchema = z.object({
  billing_month: z.coerce.number().int().min(1).max(12).optional(),
  billing_year: z.coerce.number().int().min(2020).max(2100).optional(),
  amount: optionalPositiveDecimal,
  transfer_reference: optionalTrimmedString(120),
  student_notes: optionalTrimmedString(1000)
});

export const updateRejectedPaymentSchema = z.object({
  amount: optionalPositiveDecimal,
  transfer_reference: optionalTrimmedString(120),
  student_notes: optionalTrimmedString(1000)
});

export const reviewPaymentSchema = z
  .object({
    status: z.enum(['Approved', 'Rejected'], {
      required_error: 'قرار مراجعة الدفع مطلوب.'
    }),
    reviewer_reply: z.string().trim().max(1000).optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.status === 'Rejected' &&
      (!data.reviewer_reply || data.reviewer_reply.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reviewer_reply'],
        message: 'يرجى كتابة سبب الرفض أو توضيح الخطأ ليتمكن الطالب من التعديل.'
      });
    }
  });

export const remindPaymentSchema = z.object({
  student_id: z.string().uuid('معرف الطالب غير صالح.'),
  billing_month: z.coerce.number().int().min(1).max(12),
  billing_year: z.coerce.number().int().min(2020).max(2100),
  message: z.string().trim().max(1000).optional()
});

export const remindAllPaymentsSchema = z.object({
  billing_month: z.coerce.number().int().min(1).max(12),
  billing_year: z.coerce.number().int().min(2020).max(2100),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
  message: z.string().trim().max(1000).optional()
});

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type SubmitPaymentInput = z.infer<typeof submitPaymentSchema>;
export type UpdateRejectedPaymentInput = z.infer<typeof updateRejectedPaymentSchema>;
export type ReviewPaymentInput = z.infer<typeof reviewPaymentSchema>;
export type RemindPaymentInput = z.infer<typeof remindPaymentSchema>;
export type RemindAllPaymentsInput = z.infer<typeof remindAllPaymentsSchema>;
