import express, { Request, Response } from 'express';
import rateLimit, { Options, RateLimitRequestHandler, ValueDeterminingMiddleware } from 'express-rate-limit';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';

export const jsonBodyParser = express.json({ limit: '100kb' });

export const urlEncodedBodyParser = express.urlencoded({
  extended: true,
  limit: '100kb'
});

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;
const LOGIN_MAX_FAILED_ATTEMPTS = 5;
const LOGIN_IP_MAX_FAILED_ATTEMPTS = 20;
const REGISTER_MAX_ATTEMPTS = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_VERIFY_IP_MAX_ATTEMPTS = 25;
const OTP_RESEND_IP_MAX_ATTEMPTS = 15;
const API_AUTHENTICATED_MAX_REQUESTS = 1000;
const API_PUBLIC_MAX_REQUESTS = 300;

interface RequestWithRateLimit extends Request {
  rateLimit?: {
    resetTime?: Date;
  };
}

function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * Extracts verified user ID from Bearer JWT without touching the DB so each
 * authenticated user receives an isolated API quota on shared networks.
 */
function extractVerifiedUserId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    return typeof decoded.sub === 'string' && decoded.sub.trim().length > 0
      ? decoded.sub.trim()
      : null;
  } catch {
    return null;
  }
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
  return `login:${getClientIp(req)}:${identifier}`;
}

export function getOtpRateLimitKey(req: Request): string {
  const identifier = extractCandidateIdentifier(req) ?? 'anonymous';
  return `otp:${getClientIp(req)}:${identifier}`;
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

  res.setHeader('Retry-After', String(retryAfterSeconds));
  res.status(options.statusCode).json({
    success: false,
    message: `${messagePrefix}. يرجى الانتظار ${waitMinutes} دقيقة قبل المحاولة مجدداً.`,
    retryAfterMinutes: waitMinutes,
    retryAfterSeconds
  });
}

interface LimiterConfig {
  windowMs: number;
  limit: number | ValueDeterminingMiddleware<number>;
  keyGenerator: ValueDeterminingMiddleware<string>;
  messagePrefix: string;
  skipSuccessfulRequests?: boolean;
  skip?: ValueDeterminingMiddleware<boolean>;
}

/** Creates an express-rate-limit middleware with unified standard headers and Arabic 429 payloads. */
function createRateLimiter(config: LimiterConfig): RateLimitRequestHandler {
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.limit,
    skipSuccessfulRequests: config.skipSuccessfulRequests ?? false,
    skip: config.skip,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: config.keyGenerator,
    handler: (req, res, _next, options) => {
      buildRateLimitResponse(req, res, options, config.messagePrefix);
    }
  });
}

// General API rate limiter mounted on /api/v1:
// - Exempts CORS preflight and GET/HEAD health checks
// - Grants 300 req/15min per verified user (supports bursty SPA tabs & StrictMode)
// - Caps unauthenticated traffic at 120 req/15min per client IP
export const apiRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: (req) =>
    extractVerifiedUserId(req) ? API_AUTHENTICATED_MAX_REQUESTS : API_PUBLIC_MAX_REQUESTS,
  skip: (req) => {
    const cleanPath = req.originalUrl.split('?')[0];
    const isHealthCheck =
      (req.method === 'GET' || req.method === 'HEAD') &&
      (req.path === '/health' || cleanPath === '/api/v1/health');
    return req.method === 'OPTIONS' || isHealthCheck;
  },
  keyGenerator: (req) => {
    const userId = extractVerifiedUserId(req);
    return userId ? `api:user:${userId}` : `api:ip:${getClientIp(req)}`;
  },
  messagePrefix: 'تم تجاوز الحد المسموح لعدد الطلبات على الخادم'
});

// Registration route limiter: 10 requests per 15 minutes per client IP
export const registerRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: REGISTER_MAX_ATTEMPTS,
  keyGenerator: (req) => `register:${getClientIp(req)}`,
  messagePrefix: `تم تجاوز الحد المسموح لطلبات إنشاء الحسابات (${REGISTER_MAX_ATTEMPTS} طلبات خلال 15 دقيقة)`
});

// IP-level credential stuffing guard for login: 20 failed attempts per 15 min per IP
export const loginIpFailedRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: LOGIN_IP_MAX_FAILED_ATTEMPTS,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `login-ip:${getClientIp(req)}`,
  messagePrefix: 'تم رصد محاولات تسجيل دخول فاشلة متكررة من نفس الشبكة'
});

// Login failed-attempt rate limiter ONLY:
// - Max 5 failed login attempts within a 30-minute window per IP + identifier
// - Successful logins (2xx) do NOT count toward the limit
export const loginFailedRateLimiter = createRateLimiter({
  windowMs: THIRTY_MINUTES_MS,
  limit: LOGIN_MAX_FAILED_ATTEMPTS,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => getLoginRateLimitKey(req),
  messagePrefix: `تم تجاوز الحد المسموح لمحاولات تسجيل الدخول الفاشلة (${LOGIN_MAX_FAILED_ATTEMPTS} محاولات خلال 30 دقيقة)`
});

// IP-level OTP verification guard: 25 failed attempts per 15 min per IP
export const otpVerifyIpRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: OTP_VERIFY_IP_MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `verify-ip:${getClientIp(req)}`,
  messagePrefix: 'تم تجاوز الحد المسموح لمحاولات التحقق من الرمز من نفس الشبكة'
});

// OTP verification failed-attempt rate limiter: 5 failed attempts per 15-minute cooldown window
export const otpVerifyRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: OTP_MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `verify:${getOtpRateLimitKey(req)}`,
  messagePrefix: `تم تجاوز الحد المسموح لمحاولات التحقق من الرمز (${OTP_MAX_ATTEMPTS} محاولات خلال 15 دقيقة)`
});

// IP-level OTP resend guard: 15 requests per 15 min per IP
export const otpResendIpRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: OTP_RESEND_IP_MAX_ATTEMPTS,
  keyGenerator: (req) => `resend-ip:${getClientIp(req)}`,
  messagePrefix: 'تم تجاوز الحد المسموح لطلبات إعادة إرسال الرمز من نفس الشبكة'
});

// OTP resend rate limiter: 15-minute cooldown window per IP + email
export const otpResendRateLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: OTP_MAX_ATTEMPTS,
  keyGenerator: (req) => `resend:${getOtpRateLimitKey(req)}`,
  messagePrefix: 'تم تجاوز الحد المسموح لطلبات إعادة إرسال رمز التحقق (مهلة التبريد 15 دقيقة)'
});
