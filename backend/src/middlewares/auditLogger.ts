import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Pool, PoolClient } from 'pg';
import { pool } from '../config/db';

export interface AuditLogInput {
  actorId: string;
  action: string;
  targetTable: string;
  targetId: string;
  details?: Record<string, unknown> | null;
}

export async function writeAuditLog(
  entry: AuditLogInput,
  dbClient: Pool | PoolClient = pool
): Promise<void> {
  await dbClient.query(
    `INSERT INTO audit_logs (actor_id, action, target_table, target_id, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      entry.actorId,
      entry.action,
      entry.targetTable,
      entry.targetId,
      entry.details ? JSON.stringify(entry.details) : null
    ]
  );
}

function extractParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export function auditLogger(
  action: string,
  targetTable: string,
  resolveTargetId?: (req: Request) => string
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 300 || !req.user?.id) {
        return;
      }

      const targetId =
        resolveTargetId?.(req) ||
        extractParam(req.params.userId) ||
        extractParam(req.params.studentId) ||
        extractParam(req.params.requestId) ||
        extractParam(req.params.id) ||
        'unknown';

      void writeAuditLog({
        actorId: req.user.id,
        action,
        targetTable,
        targetId,
        details: {
          method: req.method,
          path: req.originalUrl
        }
      }).catch((error: unknown) => {
        console.error('❌ Failed to write audit log:', error);
      });
    });

    next();
  };
}
