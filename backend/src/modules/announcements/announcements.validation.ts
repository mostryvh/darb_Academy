import { z } from 'zod';

export const announcementIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف الإعلان غير صالح.')
});

export const listAnnouncementsQuerySchema = z.object({
  target_audience: z.enum(['All', 'Students', 'Teachers', 'Supervisors']).optional()
});

export const createAnnouncementSchema = z.object({
  title: z
    .string({ required_error: 'عنوان الإعلان مطلوب.' })
    .trim()
    .min(3, 'عنوان الإعلان يجب أن يكون 3 أحرف على الأقل.')
    .max(200, 'عنوان الإعلان يجب ألا يتجاوز 200 حرف.'),
  content: z
    .string({ required_error: 'محتوى الإعلان مطلوب.' })
    .trim()
    .min(5, 'محتوى الإعلان يجب أن يكون 5 أحرف على الأقل.')
    .max(5000, 'محتوى الإعلان طويل جداً.'),
  target_audience: z.enum(['All', 'Students', 'Teachers', 'Supervisors']).default('All')
});

export type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
