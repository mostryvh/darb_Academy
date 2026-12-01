import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as reportsService from './reports.service';
import {
  createReportSchema,
  createTeacherAttendanceSchema,
  listReportsQuerySchema,
  listTeacherAttendanceQuerySchema,
  reportIdParamSchema,
  teacherAttendanceLogIdParamSchema,
  updateReportSchema,
  updateTeacherAttendanceSchema
} from './reports.validation';

export async function listReports(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listReportsQuerySchema.parse(req.query);
    const reports = await reportsService.listReports(req.user, filters);

    res.status(200).json({
      success: true,
      data: { reports }
    });
  } catch (error) {
    next(error);
  }
}

export async function getReportById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = reportIdParamSchema.parse(req.params);
    const report = await reportsService.getReportById(req.user, id);

    res.status(200).json({
      success: true,
      data: { report }
    });
  } catch (error) {
    next(error);
  }
}

export async function createReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createReportSchema.parse(req.body);
    const report = await reportsService.createReport(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء التقرير بنجاح.',
      data: { report }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = reportIdParamSchema.parse(req.params);
    const body = updateReportSchema.parse(req.body);
    const report = await reportsService.updateReport(req.user, id, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث التقرير بنجاح.',
      data: { report }
    });
  } catch (error) {
    next(error);
  }
}

export async function reviewReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { id } = reportIdParamSchema.parse(req.params);
    const report = await reportsService.reviewReport(req.user, id);

    res.status(200).json({
      success: true,
      message: 'تم تأكيد الاطلاع على التقرير بنجاح.',
      data: { report }
    });
  } catch (error) {
    next(error);
  }
}

export async function listTeacherAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listTeacherAttendanceQuerySchema.parse(req.query);
    const logs = await reportsService.listTeacherAttendanceLogs(req.user, filters);

    res.status(200).json({
      success: true,
      data: { logs }
    });
  } catch (error) {
    next(error);
  }
}

export async function createTeacherAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createTeacherAttendanceSchema.parse(req.body);
    const log = await reportsService.createTeacherAttendanceLog(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم تسجيل حضور المعلمة بنجاح.',
      data: { log }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateTeacherAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { logId } = teacherAttendanceLogIdParamSchema.parse(req.params);
    const body = updateTeacherAttendanceSchema.parse(req.body);
    const log = await reportsService.updateTeacherAttendanceLog(req.user, logId, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث سجل حضور المعلمة بنجاح.',
      data: { log }
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteTeacherAttendance(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { logId } = teacherAttendanceLogIdParamSchema.parse(req.params);
    await reportsService.deleteTeacherAttendanceLog(req.user, logId);

    res.status(200).json({
      success: true,
      message: 'تم حذف سجل حضور المعلمة بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
