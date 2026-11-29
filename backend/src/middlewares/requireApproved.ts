import { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler';

export function requireApproved(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'يرجى تسجيل الدخول للمتابعة.'));
    return;
  }

  if (!req.user.isVerified) {
    next(new AppError(403, 'يرجى تأكيد البريد الإلكتروني عبر رمز التحقق أولاً.'));
    return;
  }

  if (req.user.status === 'Pending') {
    next(new AppError(403, 'حسابك قيد المراجعة وبانتظار موافقة الإدارة.'));
    return;
  }

  if (req.user.status === 'Rejected') {
    next(new AppError(403, 'تم رفض هذا الحساب من قبل الإدارة.'));
    return;
  }

  if (req.user.status !== 'Approved') {
    next(new AppError(403, 'حالة الحساب غير مصرح لها بالدخول.'));
    return;
  }

  next();
}
