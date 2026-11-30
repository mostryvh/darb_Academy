import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

export const circleSystemIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف نظام الحلقة غير صالح.')
});

export const scheduleIdParamSchema = z.object({
  scheduleId: z.coerce.number().int().positive('معرف الموعد غير صالح.')
});

export const createCircleSystemSchema = z.object({
  name: z.string().trim().min(3, 'اسم نظام الحلقة مطلوب.').max(100),
  session_mode: z.enum(['Individual', 'Group']).default('Individual'),
  sessions_per_month: z.coerce.number().int().min(1).max(60),
  description: z.string().trim().max(500).optional(),
  is_active: z.boolean().optional()
});

export const updateCircleSystemSchema = z.object({
  name: z.string().trim().min(3).max(100).optional(),
  session_mode: z.enum(['Individual', 'Group']).optional(),
  sessions_per_month: z.coerce.number().int().min(1).max(60).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional()
});

export const listSchedulesQuerySchema = z.object({
  student_id: z.string().uuid('معرف الطالب غير صالح.').optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  status: z.enum(['Scheduled', 'Completed', 'Absent', 'Cancelled']).optional(),
  approval_status: z.enum(['Pending', 'Approved', 'Rejected']).optional()
});

export const approveScheduleSchema = z.object({
  approval_status: z.enum(['Approved', 'Rejected'], {
    required_error: 'قرار الاعتماد مطلوب.'
  })
});

export const approveBatchSchedulesSchema = z.object({
  schedule_ids: z
    .array(z.coerce.number().int().positive())
    .min(1, 'يرجى تحديد موعد واحد على الأقل.'),
  approval_status: z.enum(['Approved', 'Rejected'], {
    required_error: 'قرار الاعتماد مطلوب.'
  })
});

export const createScheduleSchema = z
  .object({
    mode: z.enum(['single', 'batch']).default('single'),
    student_id: z.string().uuid('معرف الطالب غير صالح.').optional(),
    student_ids: z.array(z.string().uuid('أحد معرفات الطلاب غير صالح.')).optional(),
    teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
    session_date: z
      .string()
      .regex(dateRegex, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD.')
      .optional(),
    start_date: z
      .string()
      .regex(dateRegex, 'صيغة تاريخ البداية يجب أن تكون YYYY-MM-DD.')
      .optional(),
    start_time: z
      .string({ required_error: 'وقت الجلسة مطلوب.' })
      .regex(timeRegex, 'صيغة الوقت يجب أن تكون HH:MM أو HH:MM:SS.'),
    total_sessions: z.coerce.number().int().min(1).max(60).optional(),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    interval_days: z.coerce.number().int().min(1).max(30).default(7),
    notes: z.string().trim().max(1000).optional()
  })
  .superRefine((data, ctx) => {
    const hasSingleStudent = Boolean(data.student_id);
    const hasMultiStudents = Boolean(data.student_ids && data.student_ids.length > 0);
    if (!hasSingleStudent && !hasMultiStudents) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['student_ids'],
        message: 'يرجى اختيار طالب واحد على الأقل.'
      });
    }

    if (data.mode === 'single' && !data.session_date && !data.start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['session_date'],
        message: 'تاريخ الجلسة مطلوب.'
      });
    }

    if (data.mode === 'batch') {
      if (!data.start_date && !data.session_date) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['start_date'],
          message: 'تاريخ بداية الجدول مطلوب.'
        });
      }
      if (!data.total_sessions || data.total_sessions < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['total_sessions'],
          message: 'يرجى تحديد عدد الحصص للجدول (1 إلى 60).'
        });
      }
    }
  });

export const updateScheduleSchema = z.object({
  status: z.enum(['Scheduled', 'Completed', 'Absent', 'Cancelled']).optional(),
  session_date: z.string().regex(dateRegex, 'صيغة التاريخ يجب أن تكون YYYY-MM-DD.').optional(),
  start_time: z.string().regex(timeRegex, 'صيغة الوقت يجب أن تكون HH:MM أو HH:MM:SS.').optional(),
  notes: z.string().trim().max(1000).nullable().optional()
});

export type CreateCircleSystemInput = z.infer<typeof createCircleSystemSchema>;
export type UpdateCircleSystemInput = z.infer<typeof updateCircleSystemSchema>;
export type ListSchedulesQuery = z.infer<typeof listSchedulesQuerySchema>;
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;
