import fs from 'fs';
import path from 'path';
import express, { Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { isOriginAllowed, isProduction } from './config/env';
import { checkDatabaseConnection } from './config/db';
import {
  apiRateLimiter,
  jsonBodyParser,
  urlEncodedBodyParser
} from './middlewares/rateLimiter';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import schedulesRoutes from './modules/schedules/schedules.routes';
import studentsRoutes from './modules/students/students.routes';
import reportsRoutes from './modules/reports/reports.routes';
import requestsRoutes from './modules/requests/requests.routes';
import complaintsRoutes from './modules/complaints/complaints.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import announcementsRoutes from './modules/announcements/announcements.routes';
import paymentsRoutes from './modules/payments/payments.routes';

export const app = express();

app.set('trust proxy', 1);

app.use(helmet());

app.use(
  cors((req, callback) => {
    const originHeader = req.headers.origin;
    const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    const requestHost = forwardedHost ?? req.headers.host;

    if (isOriginAllowed(originHeader, requestHost)) {
      callback(null, { origin: true, credentials: true });
      return;
    }

    callback(new Error('Not allowed by CORS'));
  })
);

app.use(jsonBodyParser);
app.use(urlEncodedBodyParser);

const uploadsRoot = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(path.join(uploadsRoot, 'announcements'), { recursive: true });
fs.mkdirSync(path.join(uploadsRoot, 'payments'), { recursive: true });
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  },
  express.static(uploadsRoot)
);

app.get('/api/v1/health', async (_req: Request, res: Response) => {
  const dbHealth = await checkDatabaseConnection();

  if (!dbHealth.ok) {
    res.status(503).json({
      success: false,
      status: 'error',
      service: 'darb-academy-api',
      database: 'disconnected',
      latencyMs: dbHealth.latencyMs,
      error: isProduction ? undefined : dbHealth.error
    });
    return;
  }

  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'darb-academy-api',
    database: 'connected',
    latencyMs: dbHealth.latencyMs,
    timestamp: dbHealth.serverTime
  });
});

app.use('/api/v1', apiRateLimiter);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/schedules', schedulesRoutes);
app.use('/api/v1/students', studentsRoutes);
app.use('/api/v1/reports', reportsRoutes);
app.use('/api/v1/requests', requestsRoutes);
app.use('/api/v1/complaints', complaintsRoutes);
app.use('/api/v1/notifications', notificationsRoutes);
app.use('/api/v1/announcements', announcementsRoutes);
app.use('/api/v1/payments', paymentsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
