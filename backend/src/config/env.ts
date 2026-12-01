import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  ADMIN_ALERT_EMAIL: z.string().default(''),
  FIREBASE_PROJECT_ID: z.string().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().default(''),
  FIREBASE_PRIVATE_KEY: z.string().default('')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === 'production';

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '').toLowerCase();
}

export const allowedOrigins = env.FRONTEND_URL.split(',')
  .map((origin) => normalizeOrigin(origin))
  .filter(Boolean);

const LOCAL_OR_LOOPBACK_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
  'host.docker.internal'
]);

function isPrivateOrContainerHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (LOCAL_OR_LOOPBACK_HOSTS.has(host)) return true;
  if (host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host)) return true;
  if (/^[a-z0-9_-]+$/.test(host)) return true;
  return false;
}

export function isOriginAllowed(origin: string | undefined, requestHost?: string): boolean {
  if (!origin) {
    return true;
  }

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const normalized = `${parsed.protocol}//${parsed.host}`.toLowerCase();
  if (allowedOrigins.includes(normalized)) {
    return true;
  }

  if (requestHost) {
    const reqHostname = requestHost.split(',')[0].trim().replace(/:\d+$/, '').toLowerCase();
    if (reqHostname && parsed.hostname.toLowerCase() === reqHostname) {
      return true;
    }
  }

  const hostname = parsed.hostname.toLowerCase();
  if (LOCAL_OR_LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost')) {
    return true;
  }

  if (!isProduction && isPrivateOrContainerHostname(hostname)) {
    return true;
  }

  return false;
}

export const isSmtpConfigured = (): boolean =>
  Boolean(env.SMTP_USER.trim() && env.SMTP_PASS.trim());

export const isFirebaseConfigured = (): boolean =>
  Boolean(
    env.FIREBASE_PROJECT_ID.trim() &&
      env.FIREBASE_CLIENT_EMAIL.trim() &&
      env.FIREBASE_PRIVATE_KEY.trim()
  );
