import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import * as usersService from './users.service';
import {
  approveUserSchema,
  assignSupervisorTeacherSchema,
  createUserSchema,
  listUsersQuerySchema,
  rejectUserSchema,
  supervisorIdParamSchema,
  supervisorTeacherParamsSchema,
  updateUserSchema,
  userIdParamSchema
} from './users.validation';

export async function listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const queryFilters = listUsersQuerySchema.parse(req.query);
    const data = await usersService.listUsers(req.user, queryFilters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function listPendingUsers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const queryFilters = listUsersQuerySchema.parse({ ...req.query, status: 'Pending' });
    const data = await usersService.listUsers(req.user, queryFilters);

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function getSupervisorsTeachersOverview(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const data = await usersService.getSupervisorsTeachersOverview();

    res.status(200).json({
      success: true,
      data
    });
  } catch (error) {
    next(error);
  }
}

export async function getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    const user = await usersService.getUserById(req.user, userId);

    res.status(200).json({
      success: true,
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const body = createUserSchema.parse(req.body);
    const user = await usersService.createUserByAdmin(req.user, body);

    res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب واعتماده بنجاح.',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}

export async function approveUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    const body = approveUserSchema.parse(req.body ?? {});
    const result = await usersService.approveUser(req.user, userId, body);

    res.status(200).json({
      success: true,
      message: 'تم اعتماد الحساب بنجاح.',
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function rejectUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    const body = rejectUserSchema.parse(req.body ?? {});
    const user = await usersService.rejectUser(req.user, userId, body);

    res.status(200).json({
      success: true,
      message: 'تم رفض الحساب بنجاح.',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    const body = updateUserSchema.parse(req.body);
    const user = await usersService.updateUser(req.user, userId, body);

    res.status(200).json({
      success: true,
      message: 'تم تحديث بيانات المستخدم بنجاح.',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}

export async function deactivateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    const { reason } = rejectUserSchema.parse(req.body ?? {});
    const user = await usersService.deactivateUser(req.user, userId, reason);

    res.status(200).json({
      success: true,
      message: 'تم تعطيل الحساب بنجاح.',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
}

export async function assignSupervisorTeacher(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { supervisorId } = supervisorIdParamSchema.parse(req.params);
    const { teacher_id } = assignSupervisorTeacherSchema.parse(req.body);
    await usersService.assignTeacherToSupervisor(req.user, supervisorId, teacher_id);

    res.status(201).json({
      success: true,
      message: 'تم ربط المعلمة بالمشرفة بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}

export async function unassignSupervisorTeacher(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { supervisorId, teacherId } = supervisorTeacherParamsSchema.parse(req.params);
    await usersService.unassignTeacherFromSupervisor(req.user, supervisorId, teacherId);

    res.status(200).json({
      success: true,
      message: 'تم إلغاء ربط المعلمة بالمشرفة بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }
    const { userId } = userIdParamSchema.parse(req.params);
    await usersService.deleteUser(req.user, userId);

    res.status(200).json({
      success: true,
      message: 'تم حذف المستخدم بنجاح.'
    });
  } catch (error) {
    next(error);
  }
}
