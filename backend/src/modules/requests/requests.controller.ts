import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as requestsService from './requests.service';
import {
  createRequestSchema,
  listRequestsQuerySchema,
  requestIdParamSchema,
  reviewRequestSchema
} from './requests.validation';

export async function listStudentsDirectory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const students = await requestsService.listStudentsDirectory(req.user);
    res.status(200).json({
      success: true,
      data: { students }
    });
  } catch (error) {
    next(error);
  }
}

export async function listRequests(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listRequestsQuerySchema.parse(req.query);
    const requests = await requestsService.listRequests(req.user, filters);

    res.status(200).json({
      success: true,
      data: { requests }
    });
  } catch (error) {
    next(error);
  }
}

export async function createRequest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createRequestSchema.parse(req.body);
    const requestRow = await requestsService.createRequest(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم إرسال الطلب للإدارة بنجاح.',
      data: { request: requestRow }
    });
  } catch (error) {
    next(error);
  }
}

export async function reviewRequest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { requestId } = requestIdParamSchema.parse(req.params);
    const body = reviewRequestSchema.parse(req.body);
    const requestRow = await requestsService.reviewRequest(req.user, requestId, body);

    res.status(200).json({
      success: true,
      message: 'تمت مراجعة الطلب وتحديث البيانات بنجاح.',
      data: { request: requestRow }
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteRequest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { requestId } = requestIdParamSchema.parse(req.params);
    await requestsService.deleteRequest(req.user, requestId);

    res.status(200).json({
      success: true,
      message: 'تم حذف الطلب بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
