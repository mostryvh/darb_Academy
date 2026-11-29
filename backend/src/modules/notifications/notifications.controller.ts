import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as notificationsService from './notifications.service';
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema
} from './notifications.validation';

export async function listNotifications(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listNotificationsQuerySchema.parse(req.query);
    const data = await notificationsService.listUserNotifications(req.user.id, filters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function getUnreadCount(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const unreadCount = await notificationsService.getUnreadCount(req.user.id);

    res.status(200).json({
      success: true,
      data: { unread_count: unreadCount }
    });
  } catch (error) {
    next(error);
  }
}

export async function markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = notificationIdParamSchema.parse(req.params);
    const notification = await notificationsService.markAsRead(req.user.id, id);

    res.status(200).json({
      success: true,
      message: 'تم تحديد الإشعار كمقروء.',
      data: { notification }
    });
  } catch (error) {
    next(error);
  }
}

export async function markAllAsRead(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const updatedCount = await notificationsService.markAllAsRead(req.user.id);

    res.status(200).json({
      success: true,
      message: 'تم تحديد جميع الإشعارات كمقروءة.',
      data: { updated_count: updatedCount }
    });
  } catch (error) {
    next(error);
  }
}
