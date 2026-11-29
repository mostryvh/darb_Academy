import { z } from 'zod';

const phoneRegex = /^[0-9+\-\s]{8,25}$/;

export const studentIdParamSchema = z.object({
  studentId: z.string().uuid('معرف الطالب غير صالح.')
});

export const listStudentsQuerySchema = z.object({
  groupBy: z.enum(['circle_system']).optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').optional(),
  circle_system_id: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional()
});

export const studentDashboardQuerySchema = z.object({
  student_id: z.string().uuid('معرف الطالب غير صالح.').optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional()
});

export const updateStudentFullSchema = z.object({
  full_name: z.string().trim().min(3).max(150).optional(),
  email: z.string().trim().toLowerCase().email().max(150).optional(),
  phone: z.string().trim().regex(phoneRegex, 'رقم الهاتف غير صالح.').optional(),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.').max(100).optional(),
  gender: z.enum(['Male', 'Female']).optional(),
  age: z.coerce.number().int().min(4).max(119).nullable().optional(),
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  guardian_phone: z.string().trim().regex(phoneRegex, 'رقم هاتف ولي الأمر غير صالح.').optional(),
  circle_system_id: z.coerce.number().int().positive().nullable().optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').nullable().optional(),
  current_level: z.string().trim().min(1).max(150).optional()
});

export type ListStudentsQuery = z.infer<typeof listStudentsQuerySchema>;
export type StudentDashboardQuery = z.infer<typeof studentDashboardQuerySchema>;
export type UpdateStudentFullInput = z.infer<typeof updateStudentFullSchema>;
