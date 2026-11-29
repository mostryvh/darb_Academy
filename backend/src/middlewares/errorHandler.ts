import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { isProduction } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

interface PostgresError extends Error {
  code?: string;
  detail?: string;
  type?: string;
  status?: number;
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'المسار غير موجود.'));
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details !== undefined ? { errors: err.details } : {})
    });
    return;
  }

  if (err instanceof ZodError) {
    const formattedErrors = err.errors.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message
    }));

    res.status(400).json({
      success: false,
      message: 'البيانات المدخلة غير صالحة.',
      errors: formattedErrors
    });
    return;
  }

  const pgOrHttpError = err as PostgresError;

  if (pgOrHttpError.type === 'entity.too.large' || pgOrHttpError.status === 413) {
    res.status(413).json({
      success: false,
      message: 'حجم البيانات المرسلة يتجاوز الحد المسموح (100 كيلوبايت).'
    });
    return;
  }

  if (err instanceof SyntaxError && pgOrHttpError.status === 400) {
    res.status(400).json({
      success: false,
      message: 'صيغة JSON غير صالحة.'
    });
    return;
  }

  if (err.name === 'MulterError') {
    const multerCode = (err as Error & { code?: string }).code;
    res.status(400).json({
      success: false,
      message:
        multerCode === 'LIMIT_FILE_SIZE'
          ? 'حجم الملف المرفق يتجاوز الحد المسموح (5 ميجابايت).'
          : 'تعذر رفع الملف المرفق، يرجى التحقق من نوع الملف وحجمه.'
    });
    return;
  }

  if (err.message === 'Not allowed by CORS') {
    res.status(403).json({
      success: false,
      message: 'غير مسموح بالوصول من هذا النطاق.'
    });
    return;
  }

  if (pgOrHttpError.code === '23505') {
    res.status(409).json({
      success: false,
      message: 'البيانات مسجلة مسبقاً.'
    });
    return;
  }

  if (pgOrHttpError.code === '23503') {
    res.status(400).json({
      success: false,
      message: 'مرجع البيانات المرتبط غير موجود.'
    });
    return;
  }

  console.error('❌ Unhandled server error:', err);

  res.status(500).json({
    success: false,
    message: 'حدث خطأ داخلي في الخادم.',
    ...(isProduction ? {} : { detail: err.message })
  });
}
