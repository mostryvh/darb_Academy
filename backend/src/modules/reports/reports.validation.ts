import { z } from 'zod';

export const reportIdParamSchema = z.object({
  id: z.coerce.number().int().positive('معرف التقرير غير صالح.')
});

export const teacherAttendanceLogIdParamSchema = z.object({
  logId: z.coerce.number().int().positive('معرف سجل الحضور غير صالح.')
});

export const listReportsQuerySchema = z.object({
  type: z.enum(['Student_Progress', 'Teacher_Eval']).optional(),
  target_user_id: z.string().uuid('معرف المستهدف غير صالح.').optional(),
  author_id: z.string().uuid('معرف الكاتب غير صالح.').optional(),
  circle_system_id: z.coerce.number().int().positive('معرف نظام الحلقة غير صالح.').optional(),
  search: z.string().trim().max(100).optional()
});

export const createReportSchema = z.object({
  type: z.enum(['Student_Progress', 'Teacher_Eval']).optional(),
  target_user_id: z.string().uuid('معرف المستهدف غير صالح.'),
  schedule_id: z.coerce.number().int().positive().optional(),
  attendance_count: z.coerce.number().int().min(0).max(500).default(0),
  absence_count: z.coerce.number().int().min(0).max(500).default(0),
  makeup_count: z.coerce.number().int().min(0).max(500).default(0),
  absences_covered: z.boolean().nullable().optional(),
  performance_level: z.string().trim().max(50).nullable().optional(),
  memorized_amount: z.string().trim().max(500).optional(),
  recited_amount: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional()
});

export const updateReportSchema = z.object({
  attendance_count: z.coerce.number().int().min(0).max(500).optional(),
  absence_count: z.coerce.number().int().min(0).max(500).optional(),
  makeup_count: z.coerce.number().int().min(0).max(500).optional(),
  absences_covered: z.boolean().nullable().optional(),
  performance_level: z.string().trim().max(50).nullable().optional(),
  memorized_amount: z.string().trim().max(500).nullable().optional(),
  recited_amount: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional()
});

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const listTeacherAttendanceQuerySchema = z.object({
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
  status: z.enum(['Present', 'Absent']).optional()
});

export const createTeacherAttendanceSchema = z.object({
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.'),
  session_date: z.string().regex(dateRegex, 'صيغة التاريخ غير صالحة (YYYY-MM-DD).'),
  status: z.enum(['Present', 'Absent']),
  makeup_provided: z.boolean().default(false),
  makeup_date: z.string().regex(dateRegex, 'صيغة تاريخ التعويض غير صالحة.').nullable().optional(),
  makeup_notes: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional()
});

export const updateTeacherAttendanceSchema = z.object({
  session_date: z.string().regex(dateRegex, 'صيغة التاريخ غير صالحة (YYYY-MM-DD).').optional(),
  status: z.enum(['Present', 'Absent']).optional(),
  makeup_provided: z.boolean().optional(),
  makeup_date: z.string().regex(dateRegex, 'صيغة تاريخ التعويض غير صالحة.').nullable().optional(),
  makeup_notes: z.string().trim().max(500).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional()
});

export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type UpdateReportInput = z.infer<typeof updateReportSchema>;
export type ListTeacherAttendanceQuery = z.infer<typeof listTeacherAttendanceQuerySchema>;
export type CreateTeacherAttendanceInput = z.infer<typeof createTeacherAttendanceSchema>;
export type UpdateTeacherAttendanceInput = z.infer<typeof updateTeacherAttendanceSchema>;
