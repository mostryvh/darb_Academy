import { NextFunction, Request, RequestHandler, Response } from 'express';
import { UserRole } from './authenticateJWT';
import { AppError } from './errorHandler';

export function authorizeRoles(allowedRoles: readonly UserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'يرجى تسجيل الدخول للمتابعة.'));
      return;
    }

    if (req.user.role === 'SuperAdmin' || allowedRoles.includes(req.user.role)) {
      next();
      return;
    }

    next(new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا المورد.'));
  };
}
