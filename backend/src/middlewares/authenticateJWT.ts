import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { query } from '../config/db';
import { env } from '../config/env';
import { isProtectedOwnerEmail } from '../config/owner';
import { AppError } from './errorHandler';

export type UserRole = 'SuperAdmin' | 'Supervisor' | 'Teacher' | 'Student';
export type AccountStatus = 'Pending' | 'Approved' | 'Rejected';

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  isVerified: boolean;
  canDeleteUsers: boolean;
  isPrimaryOwner: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface TokenPayload extends JwtPayload {
  sub: string;
  role: UserRole;
}

interface DbAuthUserRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  is_verified: boolean;
  can_delete_users: boolean;
}

async function loadAuthenticatedUser(token: string): Promise<AuthenticatedUser> {
  let decoded: TokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
  } catch {
    throw new AppError(401, 'رمز المصادقة غير صالح أو منتهي الصلاحية.');
  }

  if (!decoded.sub) {
    throw new AppError(401, 'رمز المصادقة غير مكتمل.');
  }

  const result = await query<DbAuthUserRow>(
    `SELECT id, full_name, email, role, status, is_verified, can_delete_users
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [decoded.sub]
  );

  if (result.rows.length === 0) {
    throw new AppError(401, 'المستخدم غير موجود أو تم حذف الحساب.');
  }

  const userRow = result.rows[0];
  const isPrimaryOwner = isProtectedOwnerEmail(userRow.email);
  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role: userRow.role,
    status: userRow.status,
    isVerified: userRow.is_verified,
    canDeleteUsers: isPrimaryOwner || (userRow.role === 'SuperAdmin' && Boolean(userRow.can_delete_users)),
    isPrimaryOwner
  };
}

export async function authenticateJWT(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'يرجى تسجيل الدخول للمتابعة.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'رمز المصادقة مفقود.');
    }

    req.user = await loadAuthenticatedUser(token);
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuthenticateJWT(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        req.user = await loadAuthenticatedUser(token);
      }
    }
  } catch {
    // Public fallback: ignore invalid/expired tokens for public endpoints
  }
  next();
}
