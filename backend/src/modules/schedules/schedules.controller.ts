import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as schedulesService from './schedules.service';
import {
  circleSystemIdParamSchema,
  createCircleSystemSchema,
  createScheduleSchema,
  listSchedulesQuerySchema,
  scheduleIdParamSchema,
  updateCircleSystemSchema,
  updateScheduleSchema
} from './schedules.validation';

export async function listCircleSystems(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const includeInactive =
      req.query.includeInactive === 'true' && req.user?.role === 'SuperAdmin';
    const circleSystems = await schedulesService.listCircleSystems(includeInactive);

    res.status(200).json({
      success: true,
      data: { circle_systems: circleSystems }
    });
  } catch (error) {
    next(error);
  }
}

export async function createCircleSystem(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createCircleSystemSchema.parse(req.body);
    const circleSystem = await schedulesService.createCircleSystem(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء نظام الحلقة بنجاح.',
      data: { circle_system: circleSystem }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCircleSystem(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = circleSystemIdParamSchema.parse(req.params);
    const body = updateCircleSystemSchema.parse(req.body);
    const circleSystem = await schedulesService.updateCircleSystem(req.user, id, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث نظام الحلقة بنجاح.',
      data: { circle_system: circleSystem }
    });
  } catch (error) {
    next(error);
  }
}

export async function listSchedules(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listSchedulesQuerySchema.parse(req.query);
    const schedules = await schedulesService.listSchedules(req.user, filters);

    res.status(200).json({
      success: true,
      data: { schedules }
    });
  } catch (error) {
    next(error);
  }
}

export async function getScheduleById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { scheduleId } = scheduleIdParamSchema.parse(req.params);
    const schedule = await schedulesService.getScheduleById(req.user, scheduleId);

    res.status(200).json({
      success: true,
      data: { schedule }
    });
  } catch (error) {
    next(error);
  }
}

export async function createSchedule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createScheduleSchema.parse(req.body);
    const result = await schedulesService.createSchedule(req.user, body);

    res.status(201).json({
      success: true,
      message:
        result.created_count > 1
          ? `تم إضافة ${result.created_count} موعداً في الجدول بنجاح.`
          : 'تم إضافة الموعد بنجاح.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSchedule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { scheduleId } = scheduleIdParamSchema.parse(req.params);
    const body = updateScheduleSchema.parse(req.body);
    const schedule = await schedulesService.updateSchedule(req.user, scheduleId, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث الموعد بنجاح.',
      data: { schedule }
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSchedule(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { scheduleId } = scheduleIdParamSchema.parse(req.params);
    await schedulesService.deleteSchedule(req.user, scheduleId);

    res.status(200).json({
      success: true,
      message: 'تم حذف الموعد بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
