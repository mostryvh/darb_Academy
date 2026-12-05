import { z } from 'zod';

const phoneRegex = /^[0-9+\-\s]{8,25}$/;

export const registerSchema = z
  .object({
    full_name: z
      .string({ required_error: 'الاسم الكامل مطلوب.' })
      .trim()
      .min(3, 'الاسم الكامل يجب أن يكون 3 أحرف على الأقل.')
      .max(150, 'الاسم الكامل يجب ألا يتجاوز 150 حرفاً.'),
    email: z
      .string({ required_error: 'البريد الإلكتروني مطلوب.' })
      .trim()
      .toLowerCase()
      .email('صيغة البريد الإلكتروني غير صحيحة.')
      .max(150, 'البريد الإلكتروني طويل جداً.'),
    phone: z
      .string({ required_error: 'رقم الهاتف مطلوب.' })
      .trim()
      .regex(phoneRegex, 'رقم الهاتف غير صالح.'),
    password: z
      .string({ required_error: 'كلمة المرور مطلوبة.' })
      .min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.')
      .max(100, 'كلمة المرور طويلة جداً.'),
    role: z.enum(['Student', 'Teacher', 'Supervisor'], {
      required_error: 'الدور مطلوب.',
      invalid_type_error: 'الدور غير مسموح به للتسجيل.'
    }),
    gender: z.enum(['Male', 'Female'], {
      required_error: 'النوع مطلوب.',
      invalid_type_error: 'النوع يجب أن يكون Male أو Female.'
    }),
    age: z.coerce
      .number()
      .int('العمر يجب أن يكون رقماً صحيحاً.')
      .min(4, 'العمر يجب أن يكون أكبر من 3 سنوات.')
      .max(119, 'العمر يجب أن يكون أقل من 120 سنة.')
      .optional(),
    guardian_phone: z
      .string()
      .trim()
      .regex(phoneRegex, 'رقم هاتف ولي الأمر غير صالح.')
      .optional(),
    circle_system_id: z.coerce
      .number()
      .int('معرف نظام الحلقة يجب أن يكون رقماً صحيحاً.')
      .positive('معرف نظام الحلقة غير صالح.')
      .optional()
  })
  .superRefine((data, ctx) => {
    if (data.role === 'Student') {
      if (!data.guardian_phone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['guardian_phone'],
          message: 'رقم هاتف ولي الأمر مطلوب لتسجيل الطالب.'
        });
      }
      if (!data.circle_system_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['circle_system_id'],
          message: 'اختيار نظام الحلقة مطلوب لتسجيل الطالب.'
        });
      }
    }
  });

export const verifyOtpSchema = z.object({
  email: z
    .string({ required_error: 'البريد الإلكتروني مطلوب.' })
    .trim()
    .toLowerCase()
    .email('صيغة البريد الإلكتروني غير صحيحة.'),
  otp_code: z
    .string({ required_error: 'رمز التحقق مطلوب.' })
    .trim()
    .regex(/^\d{6}$/, 'رمز التحقق يجب أن يتكون من 6 أرقام.')
});

export const resendOtpSchema = z.object({
  email: z
    .string({ required_error: 'البريد الإلكتروني مطلوب.' })
    .trim()
    .toLowerCase()
    .email('صيغة البريد الإلكتروني غير صحيحة.')
});

export const loginSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      return {
        identifier: obj.identifier ?? obj.email ?? obj.phone,
        password: obj.password
      };
    }
    return raw;
  },
  z.object({
    identifier: z
      .string({ required_error: 'البريد الإلكتروني أو رقم الهاتف مطلوب.' })
      .trim()
      .min(3, 'البريد الإلكتروني أو رقم الهاتف غير صالح.'),
    password: z
      .string({ required_error: 'كلمة المرور مطلوبة.' })
      .min(1, 'كلمة المرور مطلوبة.')
  })
);

export const fcmTokenSchema = z.object({
  fcm_token: z
    .string({ required_error: 'رمز الإشعارات مطلوب.' })
    .trim()
    .min(10, 'رمز الإشعارات غير صالح.')
    .max(4096, 'رمز الإشعارات طويل جداً.')
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type FcmTokenInput = z.infer<typeof fcmTokenSchema>;







export const forgotPasswordSchema = z.object({
  email: z
  .string({ required_error: 'البريد الإلكتروني مطلوب.' })
  .trim()
  .toLowerCase()
  .email('صيغة البريد الإلكتروني غير صحيحة.')
});

export const resetPasswordSchema = z.object({
  email: z
  .string({ required_error: 'البريد الإلكتروني مطلوب.' })
  .trim()
  .toLowerCase()
  .email('صيغة البريد الإلكتروني غير صحيحة.'),
                                            otp_code: z
                                            .string({ required_error: 'رمز التحقق مطلوب.' })
                                            .trim()
                                            .regex(/^\d{6}$/, 'رمز التحقق يجب أن يتكون من 6 أرقام.'),
                                            new_password: z
                                            .string({ required_error: 'كلمة المرور الجديدة مطلوبة.' })
                                            .min(8, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.')
                                            .max(100, 'كلمة المرور طويلة جداً.')
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
