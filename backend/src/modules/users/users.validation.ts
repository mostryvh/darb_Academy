import { z } from 'zod';

const phoneRegex = /^[0-9+\-\s]{8,25}$/;

export const userIdParamSchema = z.object({
  userId: z.string().uuid('معرف المستخدم غير صالح.')
});

export const supervisorTeacherParamsSchema = z.object({
  supervisorId: z.string().uuid('معرف المشرفة غير صالح.'),
  teacherId: z.string().uuid('معرف المعلمة غير صالح.')
});

export const supervisorIdParamSchema = z.object({
  supervisorId: z.string().uuid('معرف المشرفة غير صالح.')
});

export const listUsersQuerySchema = z.object({
  role: z.enum(['SuperAdmin', 'Supervisor', 'Teacher', 'Student']).optional(),
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const createUserSchema = z
  .object({
    full_name: z.string().trim().min(3).max(150),
    email: z.string().trim().toLowerCase().email().max(150),
    phone: z.string().trim().regex(phoneRegex, 'رقم الهاتف غير صالح.'),
    password: z.string().min(8).max(100),
    role: z.enum(['SuperAdmin', 'Supervisor', 'Teacher', 'Student']),
    gender: z.enum(['Male', 'Female']),
    age: z.coerce.number().int().min(4).max(119).optional(),
    guardian_phone: z.string().trim().regex(phoneRegex).optional(),
    circle_system_id: z.coerce.number().int().positive().optional(),
    teacher_id: z.string().uuid().nullable().optional(),
    current_level: z.string().trim().max(150).optional(),
    can_delete_users: z.boolean().optional()
  })
  .superRefine((data, ctx) => {
    if (data.role === 'Student') {
      if (!data.guardian_phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_phone'],
          message: 'رقم هاتف ولي الأمر مطلوب عند إنشاء حساب طالب.'
        });
      }
      if (!data.circle_system_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['circle_system_id'],
          message: 'نظام الحلقة مطلوب عند إنشاء حساب طالب.'
        });
      }
    }
  });

export const approveUserSchema = z.object({
  circle_system_id: z.coerce.number().int().positive().optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').nullable().optional(),
  supervisor_id: z.string().uuid('معرف المشرفة غير صالح.').optional()
});

export const rejectUserSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'يرجى كتابة سبب الرفض (3 أحرف على الأقل).')
    .max(500)
    .optional()
});

export const updateUserSchema = z.object({
  full_name: z.string().trim().min(3).max(150).optional(),
  email: z.string().trim().toLowerCase().email().max(150).optional(),
  phone: z.string().trim().regex(phoneRegex, 'رقم الهاتف غير صالح.').optional(),
  password: z.string().min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.').max(100).optional(),
  role: z.enum(['SuperAdmin', 'Supervisor', 'Teacher', 'Student']).optional(),
  gender: z.enum(['Male', 'Female']).optional(),
  age: z.coerce.number().int().min(4).max(119).nullable().optional(),
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  guardian_phone: z.string().trim().regex(phoneRegex, 'رقم هاتف ولي الأمر غير صالح.').optional(),
  circle_system_id: z.coerce.number().int().positive().nullable().optional(),
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.').nullable().optional(),
  current_level: z.string().trim().max(150).optional(),
  can_delete_users: z.boolean().optional()
});

export const assignSupervisorTeacherSchema = z.object({
  teacher_id: z.string().uuid('معرف المعلمة غير صالح.')
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ApproveUserInput = z.infer<typeof approveUserSchema>;
export type RejectUserInput = z.infer<typeof rejectUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
