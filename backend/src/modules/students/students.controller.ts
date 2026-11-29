import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as studentsService from './students.service';
import {
  listStudentsQuerySchema,
  studentDashboardQuerySchema,
  studentIdParamSchema,
  updateStudentFullSchema
} from './students.validation';

export async function listStudents(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = listStudentsQuerySchema.parse(req.query);
    const data = await studentsService.listStudents(req.user, filters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function getStudentDashboard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const filters = studentDashboardQuerySchema.parse(req.query);
    const dashboard = await studentsService.getStudentDashboard(req.user, filters);

    res.status(200).json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    next(error);
  }
}

export async function getStudentById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { studentId } = studentIdParamSchema.parse(req.params);
    const data = await studentsService.getStudentById(req.user, studentId);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function updateStudentFull(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { studentId } = studentIdParamSchema.parse(req.params);
    const body = updateStudentFullSchema.parse(req.body);
    const student = await studentsService.updateStudentFull(req.user, studentId, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات الطالب بنجاح.',
      data: { student }
    });
  } catch (error) {
    next(error);
  }
}
