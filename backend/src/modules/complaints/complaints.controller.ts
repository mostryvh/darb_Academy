import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as complaintsService from './complaints.service';
import {
  complaintIdParamSchema,
  createComplaintSchema,
  forwardComplaintSchema,
  listComplaintsQuerySchema,
  replyComplaintSchema
} from './complaints.validation';

export async function listComplaintTargets(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const targets = await complaintsService.listComplaintTargets(req.user);
    res.status(200).json({
      success: true,
      data: { targets }
    });
  } catch (error) {
    next(error);
  }
}

export async function listComplaints(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listComplaintsQuerySchema.parse(req.query);
    const complaints = await complaintsService.listComplaints(req.user, filters);

    res.status(200).json({
      success: true,
      data: { complaints }
    });
  } catch (error) {
    next(error);
  }
}

export async function createComplaint(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createComplaintSchema.parse(req.body);
    const complaint = await complaintsService.createComplaint(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم إرسال الشكوى للإدارة بنجاح.',
      data: { complaint }
    });
  } catch (error) {
    next(error);
  }
}

export async function forwardComplaint(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = complaintIdParamSchema.parse(req.params);
    const body = forwardComplaintSchema.parse(req.body ?? {});
    const complaint = await complaintsService.forwardComplaint(req.user, id, body);

    res.status(200).json({
      success: true,
      message: 'تم اعتماد وتوجيه الشكوى للطرف المعني بنجاح.',
      data: { complaint }
    });
  } catch (error) {
    next(error);
  }
}

export async function replyComplaint(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = complaintIdParamSchema.parse(req.params);
    const body = replyComplaintSchema.parse(req.body);
    const complaint = await complaintsService.replyComplaint(req.user, id, body);

    res.status(200).json({
      success: true,
      message: 'تم إرسال رد الإدارة بنجاح.',
      data: { complaint }
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteComplaint(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = complaintIdParamSchema.parse(req.params);
    await complaintsService.deleteComplaint(req.user, id);

    res.status(200).json({
      success: true,
      message: 'تم حذف الشكوى بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
