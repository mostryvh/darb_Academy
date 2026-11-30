import express, { Request, Response } from 'express';
import rateLimit, { Options } from 'express-rate-limit';

export const jsonBodyParser = express.json({ limit: '100kb' });

export const urlEncodedBodyParser = express.urlencoded({
  extended: true,
  limit: '100kb'
});

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const LOGIN_MAX_FAILED_ATTEMPTS = 5;
const OTP_MAX_ATTEMPTS = 5;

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
    return raw.trim().toLowerCase();
  }
  return null;
}

export function getLoginRateLimitKey(req: Request): string {
  const identifier = extractCandidateIdentifier(req) ?? 'anonymous';
  return `login:${req.ip ?? 'unknown'}:${identifier}`;
}

export function getOtpRateLimitKey(req: Request): string {
  const identifier = extractCandidateIdentifier(req) ?? 'anonymous';
  return `otp:${req.ip ?? 'unknown'}:${identifier}`;
}

function buildRateLimitResponse(
  req: Request,
  res: Response,
  options: Options,
  messagePrefix: string
): void {
  const rlReq = req as RequestWithRateLimit;
  const resetTime = rlReq.rateLimit?.resetTime;
  const remainingMs = resetTime ? Math.max(0, resetTime.getTime() - Date.now()) : options.windowMs;
  const waitMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1_000));

  res.status(options.statusCode).json({
    success: false,
    message: `${messagePrefix}. يرجى الانتظار ${waitMinutes} دقيقة قبل المحاولة مجدداً.`,
    retryAfterMinutes: waitMinutes,
    retryAfterSeconds
  });
}

// Login failed-attempt rate limiter ONLY:
// - Max 5 failed login attempts within a 30-minute rolling/reset window
// - Successful logins (2xx) do NOT count toward the limit
export const loginFailedRateLimiter = rateLimit({
  windowMs: THIRTY_MINUTES_MS,
  max: LOGIN_MAX_FAILED_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getLoginRateLimitKey(req),
  handler: (req, res, _next, options) => {
    buildRateLimitResponse(
      req,
      res,
      options,
      `تم تجاوز الحد المسموح لمحاولات تسجيل الدخول الفاشلة (${LOGIN_MAX_FAILED_ATTEMPTS} محاولات خلال 30 دقيقة)`
    );
  }
});

// OTP verification failed-attempt rate limiter: 5 failed attempts per 15-minute cooldown window
export const otpVerifyRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: OTP_MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `verify:${getOtpRateLimitKey(req)}`,
  handler: (req, res, _next, options) => {
    buildRateLimitResponse(
      req,
      res,
      options,
      `تم تجاوز الحد المسموح لمحاولات التحقق من الرمز (${OTP_MAX_ATTEMPTS} محاولات خلال 15 دقيقة)`
    );
  }
});

// OTP resend rate limiter: 15-minute cooldown window
export const otpResendRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  max: OTP_MAX_ATTEMPTS,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `resend:${getOtpRateLimitKey(req)}`,
  handler: (req, res, _next, options) => {
    buildRateLimitResponse(
      req,
      res,
      options,
      'تم تجاوز الحد المسموح لطلبات إعادة إرسال رمز التحقق (مهلة التبريد 15 دقيقة)'
    );
  }
});
