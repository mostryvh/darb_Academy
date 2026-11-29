import express, { NextFunction, Request, Response } from 'express';
import rateLimit, { Options } from 'express-rate-limit';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { query } from '../config/db';
import { env } from '../config/env';
import { UserRole } from './authenticateJWT';

export const jsonBodyParser = express.json({ limit: '100kb' });

export const urlEncodedBodyParser = express.urlencoded({
  extended: true,
  limit: '100kb'
});

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 5;

const AUTH_LIMITED_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/verify-otp',
  '/auth/resend-otp'
]);

interface RequestWithRateLimit extends Request {
  rateLimit?: {
    resetTime?: Date;
  };
}

function extractCandidateIdentifier(req: Request): string | null {
  const body = req.body as Record<string, unknown> | undefined;
  const queryObj = req.query as Record<string, unknown> | undefined;

  const raw =
    body?.identifier ??
    body?.email ??
    body?.phone ??
    queryObj?.identifier ??
    queryObj?.email ??
    queryObj?.phone;

  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

async function resolveRequestRole(req: Request): Promise<UserRole | null> {
  if (req.user?.role) {
    return req.user.role;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload & {
          sub?: string;
          role?: UserRole;
        };
        if (decoded.sub) {
          const userRes = await query<{ role: UserRole }>(
            `SELECT role FROM users WHERE id = $1 LIMIT 1`,
            [decoded.sub]
          );
          if (userRes.rows[0]?.role) {
            return userRes.rows[0].role;
          }
        }
      } catch {
        // Invalid or expired token: fall through to identifier lookup
      }
    }
  }

  const identifier = extractCandidateIdentifier(req);
  if (identifier) {
    try {
      const lookupRes = await query<{ role: UserRole }>(
        `SELECT role FROM users WHERE LOWER(email) = LOWER($1) OR phone = $1 LIMIT 1`,
        [identifier]
      );
      if (lookupRes.rows[0]?.role) {
        return lookupRes.rows[0].role;
      }
    } catch {
      // Non-fatal fallback to standard rate limit
    }
  }

  return null;
}

function buildRateLimitResponse(
  req: Request,
  res: Response,
  options: Options,
  scopeLabel: string
): void {
  const rlReq = req as RequestWithRateLimit;
  const resetTime = rlReq.rateLimit?.resetTime;
  const remainingMs = resetTime ? Math.max(0, resetTime.getTime() - Date.now()) : options.windowMs;
  const waitMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1_000));

  res.status(options.statusCode).json({
    success: false,
    message: `تم تجاوز الحد المسموح من المحاولات (${scopeLabel} - ${AUTH_MAX_ATTEMPTS} محاولات كحد أقصى). يرجى الانتظار ${waitMinutes} دقيقة قبل المحاولة مجدداً.`,
    retryAfterMinutes: waitMinutes,
    retryAfterSeconds
  });
}

// SuperAdmin Auth Limiter: max 5 attempts per 15 minutes
export const superAdminAuthLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: AUTH_MAX_ATTEMPTS,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, _next, options) => {
    buildRateLimitResponse(req, res, options, 'حساب السوبر أدمن');
  }
});

// Non-SuperAdmin & New Registrations Auth Limiter: max 5 attempts per 30 minutes
export const standardAuthLimiter = rateLimit({
  windowMs: THIRTY_MINUTES_MS,
  max: AUTH_MAX_ATTEMPTS,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, _next, options) => {
    buildRateLimitResponse(req, res, options, 'المستخدمين والتسجيل');
  }
});

export async function authRateLimiter(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const role = await resolveRequestRole(req);
  if (role === 'SuperAdmin') {
    superAdminAuthLimiter(req, res, next);
    return;
  }
  standardAuthLimiter(req, res, next);
}

// General API Limiter for internal CRUD & read routes:
// - Skips authenticated SuperAdmin requests (unlimited internal management operations)
// - Skips public auth endpoints already governed by authRateLimiter
// - Generous limit (300 req / 15 min) for normal authenticated non-SuperAdmin usage
export const generalApiLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: async (req: Request): Promise<boolean> => {
    if (AUTH_LIMITED_PATHS.has(req.path)) {
      return true;
    }
    const role = await resolveRequestRole(req);
    return role === 'SuperAdmin';
  },
  message: {
    success: false,
    message: 'تم تجاوز الحد المسموح من الطلبات، يرجى الانتظار بضع دقائق والمحاولة مجدداً.'
  }
});
