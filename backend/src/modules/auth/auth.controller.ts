import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { getLoginRateLimitKey, loginFailedRateLimiter } from '../../middlewares/rateLimiter';
import * as authService from './auth.service';
import {
  fcmTokenSchema,
  forgotPasswordSchema,
    loginSchema,
    registerSchema,
    resendOtpSchema,
    resetPasswordSchema,
    verifyOtpSchema
} from './auth.validation';

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = registerSchema.parse(req.body);
    const result = await authService.register(validated);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب بنجاح. يرجى التحقق من بريدك الإلكتروني لإدخال رمز التفعيل.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = verifyOtpSchema.parse(req.body);
    const result = await authService.verifyOtp(validated);

    res.status(200).json({
      success: true,
      message: 'تم تأكيد البريد الإلكتروني بنجاح. حسابك الآن بانتظار موافقة الإدارة.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function resendOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = resendOtpSchema.parse(req.body);
    await authService.resendOtp(validated);

    res.status(200).json({
      success: true,
      message: 'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.'
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = loginSchema.parse(req.body);
    const result = await authService.login(validated);
    loginFailedRateLimiter.resetKey(getLoginRateLimitKey(req));

    res.status(200).json({
      success: true,
      message: 'تم تسجيل الدخول بنجاح.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function updateFcmToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const validated = fcmTokenSchema.parse(req.body);
    await authService.updateFcmToken(req.user.id, validated.fcm_token);

    res.status(200).json({
      success: true,
      message: 'تم تحديث رمز الإشعارات بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const user = await authService.getMe(req.user.id);

    res.status(200).json({
      success: true,
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}



export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = forgotPasswordSchema.parse(req.body);
    await authService.forgotPassword(validated);

    res.status(200).json({
      success: true,
      message:
      'إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال رمز التحقق لإعادة تعيين كلمة المرور.'
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = resetPasswordSchema.parse(req.body);
    await authService.resetPassword(validated);

    res.status(200).json({
      success: true,
      message: 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.'
    });
  } catch (error) {
    next(error);
  }
}
