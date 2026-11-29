import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as announcementsService from './announcements.service';
import {
  announcementIdParamSchema,
  createAnnouncementSchema,
  listAnnouncementsQuerySchema
} from './announcements.validation';

export async function listAnnouncements(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listAnnouncementsQuerySchema.parse(req.query);
    const announcements = await announcementsService.listAnnouncements(req.user, filters);

    res.status(200).json({
      success: true,
      data: { announcements }
    });
  } catch (error) {
    next(error);
  }
}

export async function createAnnouncement(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createAnnouncementSchema.parse(req.body);

    const attachment = req.file
      ? {
          url: `/uploads/announcements/${req.file.filename}`,
          name: Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 255),
          mime: req.file.mimetype,
          size: req.file.size
        }
      : null;

    const result = await announcementsService.createAnnouncement(req.user, body, attachment);

    res.status(201).json({
      success: true,
      message: 'تم نشر الإعلان بنجاح.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteAnnouncement(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = announcementIdParamSchema.parse(req.params);
    await announcementsService.deleteAnnouncement(req.user, id);

    res.status(200).json({
      success: true,
      message: 'تم حذف الإعلان بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
