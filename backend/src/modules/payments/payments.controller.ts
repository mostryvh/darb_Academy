import fs from 'fs';
import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as paymentsService from './payments.service';
import {
  listPaymentsQuerySchema,
  paymentIdParamSchema,
  remindAllPaymentsSchema,
  remindPaymentSchema,
  reviewPaymentSchema,
  submitPaymentSchema,
  updateRejectedPaymentSchema
} from './payments.validation';

function cleanupUploadedFile(file?: Express.Multer.File): void {
  if (file?.path) {
    fs.promises.unlink(file.path).catch(() => undefined);
  }
}

function buildReceiptAttachment(
  file?: Express.Multer.File
): paymentsService.ReceiptAttachment | null {
  if (!file) return null;
  return {
    url: `/uploads/payments/${file.filename}`,
    name: Buffer.from(file.originalname, 'latin1').toString('utf8').slice(0, 255),
    mime: file.mimetype,
    size: file.size
  };
}

export async function listPayments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listPaymentsQuerySchema.parse(req.query);
    const data = await paymentsService.listPaymentsOverview(req.user, filters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function submitPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = submitPaymentSchema.parse(req.body);
    const receipt = buildReceiptAttachment(req.file);
    const payment = await paymentsService.submitPayment(req.user, body, receipt);

    res.status(201).json({
      success: true,
      message: 'تم رفع إيصال الدفع وإرساله للمراجعة بنجاح.',
      data: { payment }
    });
  } catch (error) {
    cleanupUploadedFile(req.file);
    next(error);
  }
}

export async function updateRejectedPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = paymentIdParamSchema.parse(req.params);
    const body = updateRejectedPaymentSchema.parse(req.body);
    const receipt = buildReceiptAttachment(req.file);
    const payment = await paymentsService.updateRejectedPayment(req.user, id, body, receipt);

    res.status(200).json({
      success: true,
      message: 'تم تعديل وإعادة رفع إيصال الدفع بنجاح.',
      data: { payment }
    });
  } catch (error) {
    cleanupUploadedFile(req.file);
    next(error);
  }
}

export async function reviewPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = paymentIdParamSchema.parse(req.params);
    const body = reviewPaymentSchema.parse(req.body);
    const payment = await paymentsService.reviewPayment(req.user, id, body);

    res.status(200).json({
      success: true,
      message:
        body.status === 'Approved'
          ? 'تم اعتماد عملية الدفع بنجاح.'
          : 'تم رفض الإيصال وإشعار الطالب بالسبب.',
      data: { payment }
    });
  } catch (error) {
    next(error);
  }
}

export async function remindPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = remindPaymentSchema.parse(req.body);
    const result = await paymentsService.sendPaymentReminder(req.user, body);

    res.status(200).json({
      success: true,
      message: `تم إرسال تذكير بموعد الدفع إلى ${result.student_name} بنجاح.`,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function remindAllPayments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = remindAllPaymentsSchema.parse(req.body);
    const result = await paymentsService.sendBulkPaymentReminders(req.user, body);

    res.status(200).json({
      success: true,
      message:
        result.reminded_count > 0
          ? `تم إرسال تذكير بموعد الدفع إلى (${result.reminded_count}) طالب غير مسدد بنجاح.`
          : 'لا يوجد طلاب غير مسددين لإرسال تذكير إليهم في النطاق المحدد.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function downloadReceipt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = paymentIdParamSchema.parse(req.params);
    const file = await paymentsService.getAuthorizedReceiptFile(req.user, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(file.filePath);
  } catch (error) {
    next(error);
  }
}
