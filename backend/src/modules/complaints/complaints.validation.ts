import { z } from 'zod';

export const complaintIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف الشكوى غير صالح.')
});

export const listComplaintsQuerySchema = z.object({
  target_role: z.enum(['SuperAdmin', 'Student', 'Teacher', 'Supervisor']).optional(),
  status: z.enum(['Open', 'Replied', 'Closed']).optional()
});

export const createComplaintSchema = z.object({
  target_user_id: z.string().uuid('معرف الطرف المستهدف غير صالح.').optional(),
  message: z
    .string({ required_error: 'نص الشكوى مطلوب.' })
    .trim()
    .min(5, 'نص الشكوى يجب أن يكون 5 أحرف على الأقل.')
    .max(3000, 'نص الشكوى طويل جداً.')
});

export const forwardComplaintSchema = z.object({
  edited_message: z.string().trim().min(5).max(3000).optional()
});

export const replyComplaintSchema = z.object({
  admin_reply: z
    .string({ required_error: 'رد الإدارة مطلوب.' })
    .trim()
    .min(3, 'رد الإدارة يجب أن يكون 3 أحرف على الأقل.')
    .max(3000),
  status: z.enum(['Replied', 'Closed']).default('Replied')
});

export type ListComplaintsQuery = z.infer<typeof listComplaintsQuerySchema>;
export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;
export type ForwardComplaintInput = z.infer<typeof forwardComplaintSchema>;
export type ReplyComplaintInput = z.infer<typeof replyComplaintSchema>;
