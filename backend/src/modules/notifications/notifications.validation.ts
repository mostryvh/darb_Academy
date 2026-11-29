import { z } from 'zod';

export const notificationIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف الإشعار غير صالح.')
});

export const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).default(30)
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
