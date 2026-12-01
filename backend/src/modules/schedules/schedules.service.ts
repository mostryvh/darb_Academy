import crypto from 'crypto';
import { getClient, query } from '../../config/db';
import { sendAdminAlertEmail } from '../../config/mailer';
import { AuthenticatedUser } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import {
  dispatchBulkNotifications,
  dispatchNotification
} from '../notifications/notifications.service';
import {
  CreateCircleSystemInput,
  CreateScheduleInput,
  ListSchedulesQuery,
  UpdateCircleSystemInput,
  UpdateScheduleInput
} from './schedules.validation';

export type SessionStatus = 'Scheduled' | 'Completed' | 'Absent' | 'Cancelled';
export type ScheduleApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type SessionMode = 'Individual' | 'Group';

export interface CircleSystemRow {
  id: number;
  name: string;
  session_mode: SessionMode;
  sessions_per_month: number;
  description: string | null;
  is_active: boolean;
  created_at: Date;
}

export interface ScheduleViewRow {
  id: number;
  student_id: string;
  student_name: string;
  teacher_id: string;
  teacher_name: string;
  batch_id: string;
  batch_title: string | null;
  is_overflow: boolean;
  batch_created_at: Date;
  circle_system_name: string | null;
  session_mode: SessionMode | null;
  sessions_per_month: number | null;
  session_date: string;
  start_time: string;
  status: SessionStatus;
  approval_status: ScheduleApprovalStatus;
  approved_by: string | null;
  approved_at: Date | null;
  student_confirmed: boolean;
  student_confirmed_at: Date | null;
  notes: string | null;
  created_at: Date;
}

const MONTH_NAMES_AR: Record<number, string> = {
  1: 'يناير',
  2: 'فبراير',
  3: 'مارس',
  4: 'أبريل',
  5: 'مايو',
  6: 'يونيو',
  7: 'يوليو',
  8: 'أغسطس',
  9: 'سبتمبر',
  10: 'أكتوبر',
  11: 'نوفمبر',
  12: 'ديسمبر'
};

function formatArabicMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES_AR[month] ?? month} ${year}`;
}

const SCHEDULE_SELECT = `
  SELECT s.id,
         s.student_id,
         st.full_name AS student_name,
         s.teacher_id,
         t.full_name AS teacher_name,
         s.batch_id::text AS batch_id,
         s.batch_title,
         s.is_overflow,
         s.batch_created_at,
         cs.name AS circle_system_name,
         cs.session_mode,
         cs.sessions_per_month,
         TO_CHAR(s.session_date, 'YYYY-MM-DD') AS session_date,
         s.start_time::text AS start_time,
         s.status,
         s.approval_status,
         s.approved_by,
         s.approved_at,
         s.student_confirmed,
         s.student_confirmed_at,
         s.notes,
         s.created_at
  FROM schedules s
  INNER JOIN users st ON st.id = s.student_id
  INNER JOIN users t ON t.id = s.teacher_id
  LEFT JOIN student_profiles sp ON sp.user_id = s.student_id
  LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
`;

function generateSessionDates(
  startDateStr: string,
  totalSessions: number,
  weekdays?: number[],
  intervalDays = 7
): string[] {
  const [y, m, d] = startDateStr.split('-').map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  const dates: string[] = [];
  const uniqueWeekdays = weekdays && weekdays.length > 0 ? new Set(weekdays) : null;

  if (uniqueWeekdays) {
    let guard = 0;
    while (dates.length < totalSessions && guard < 730) {
      if (uniqueWeekdays.has(cursor.getUTCDay())) {
        dates.push(cursor.toISOString().slice(0, 10));
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
  } else {
    for (let i = 0; i < totalSessions; i += 1) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + intervalDays);
    }
  }

  return dates;
}

export async function listCircleSystems(includeInactive: boolean): Promise<CircleSystemRow[]> {
  const whereClause = includeInactive ? '' : 'WHERE is_active = TRUE';
  const result = await query<CircleSystemRow>(
    `SELECT id, name, session_mode, sessions_per_month, description, is_active, created_at
     FROM circle_systems
     ${whereClause}
     ORDER BY sessions_per_month ASC, id ASC`
  );
  return result.rows;
}

export async function createCircleSystem(
  actor: AuthenticatedUser,
  input: CreateCircleSystemInput
): Promise<CircleSystemRow> {
  const result = await query<CircleSystemRow>(
    `INSERT INTO circle_systems (name, session_mode, sessions_per_month, description, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, session_mode, sessions_per_month, description, is_active, created_at`,
    [
      input.name,
      input.session_mode,
      input.sessions_per_month,
      input.description ?? null,
      input.is_active ?? true
    ]
  );

  const created = result.rows[0];

  await writeAuditLog({
    actorId: actor.id,
    action: 'CIRCLE_SYSTEM_CREATED',
    targetTable: 'circle_systems',
    targetId: String(created.id),
    details: {
      name: created.name,
      session_mode: created.session_mode,
      sessions_per_month: created.sessions_per_month
    }
  });

  return created;
}

export async function updateCircleSystem(
  actor: AuthenticatedUser,
  id: number,
  input: UpdateCircleSystemInput
): Promise<CircleSystemRow> {
  const result = await query<CircleSystemRow>(
    `UPDATE circle_systems
     SET name = COALESCE($1, name),
         session_mode = COALESCE($2, session_mode),
         sessions_per_month = COALESCE($3, sessions_per_month),
         description = CASE WHEN $4::boolean THEN $5 ELSE description END,
         is_active = COALESCE($6, is_active)
     WHERE id = $7
     RETURNING id, name, session_mode, sessions_per_month, description, is_active, created_at`,
    [
      input.name ?? null,
      input.session_mode ?? null,
      input.sessions_per_month ?? null,
      input.description !== undefined,
      input.description ?? null,
      input.is_active ?? null,
      id
    ]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'نظام الحلقة غير موجود.');
  }

  const updated = result.rows[0];

  await writeAuditLog({
    actorId: actor.id,
    action: 'CIRCLE_SYSTEM_UPDATED',
    targetTable: 'circle_systems',
    targetId: String(id),
    details: input
  });

  return updated;
}

export async function deleteCircleSystem(actor: AuthenticatedUser, id: number): Promise<void> {
  const existing = await query<{
    id: number;
    name: string;
    session_mode: SessionMode;
    sessions_per_month: number;
  }>(
    `SELECT id, name, session_mode, sessions_per_month
     FROM circle_systems
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  if (existing.rows.length === 0) {
    throw new AppError(404, 'نظام الحلقة غير موجود.');
  }

  const system = existing.rows[0];

  const depsRes = await query<{
    student_count: number;
    schedule_count: number;
    pending_request_count: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM student_profiles WHERE circle_system_id = $1) AS student_count,
       (SELECT COUNT(*)::int
        FROM schedules s
        INNER JOIN student_profiles sp ON sp.user_id = s.student_id
        WHERE sp.circle_system_id = $1) AS schedule_count,
       (SELECT COUNT(*)::int
        FROM requests
        WHERE requested_circle_system_id = $1 AND status = 'Pending') AS pending_request_count`,
    [id]
  );

  const deps = depsRes.rows[0];
  if ((deps?.student_count ?? 0) > 0 || (deps?.schedule_count ?? 0) > 0) {
    throw new AppError(
      409,
      `لا يمكن حذف نظام الحلقة "${system.name}" لوجود ${deps.student_count} طالب/طلاب وجداول مرتبطة به؛ يمكنك إيقاف تفعيله أو نقل الطلاب لنظام آخر أولاً.`
    );
  }

  if ((deps?.pending_request_count ?? 0) > 0) {
    throw new AppError(
      409,
      `لا يمكن حذف نظام الحلقة "${system.name}" لوجود طلبات معلمات معلقة مرتبطة به حالياً.`
    );
  }

  await query(`DELETE FROM circle_systems WHERE id = $1`, [id]);

  await writeAuditLog({
    actorId: actor.id,
    action: 'CIRCLE_SYSTEM_DELETED',
    targetTable: 'circle_systems',
    targetId: String(id),
    details: {
      name: system.name,
      session_mode: system.session_mode,
      sessions_per_month: system.sessions_per_month
    }
  });
}

export async function listSchedules(
  actor: AuthenticatedUser,
  filters: ListSchedulesQuery
): Promise<ScheduleViewRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Student') {
    params.push(actor.id);
    conditions.push(`s.student_id = $${params.length}`);
    conditions.push(`s.approval_status = 'Approved'`);
  } else if (actor.role === 'Teacher') {
    params.push(actor.id);
    conditions.push(`s.teacher_id = $${params.length}`);
  } else if (actor.role === 'Supervisor') {
    if (filters.teacher_id) {
      const assigned = await query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM supervisor_teachers
           WHERE supervisor_id = $1 AND teacher_id = $2
         ) AS exists`,
        [actor.id, filters.teacher_id]
      );
      if (!assigned.rows[0]?.exists) {
        throw new AppError(403, 'ليس لديك صلاحية لعرض جدول هذه المعلمة.');
      }
    }
    params.push(actor.id);
    conditions.push(
      `s.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${params.length})`
    );
  }

  if (filters.student_id && actor.role !== 'Student') {
    params.push(filters.student_id);
    conditions.push(`s.student_id = $${params.length}`);
  }

  if (filters.teacher_id && actor.role !== 'Teacher') {
    params.push(filters.teacher_id);
    conditions.push(`s.teacher_id = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`s.status = $${params.length}`);
  }

  if (filters.approval_status && actor.role !== 'Student') {
    params.push(filters.approval_status);
    conditions.push(`s.approval_status = $${params.length}`);
  }

  if (filters.month) {
    params.push(filters.month);
    conditions.push(`EXTRACT(MONTH FROM s.session_date) = $${params.length}`);
  }

  if (filters.year) {
    params.push(filters.year);
    conditions.push(`EXTRACT(YEAR FROM s.session_date) = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query<ScheduleViewRow>(
    `${SCHEDULE_SELECT}
     ${whereClause}
     ORDER BY s.batch_created_at DESC, s.session_date ASC, s.start_time ASC, s.id ASC`,
    params
  );

  return result.rows;
}

export async function getScheduleById(
  actor: AuthenticatedUser,
  scheduleId: number
): Promise<ScheduleViewRow> {
  const result = await query<ScheduleViewRow>(
    `${SCHEDULE_SELECT} WHERE s.id = $1 LIMIT 1`,
    [scheduleId]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'الموعد غير موجود.');
  }

  const schedule = result.rows[0];

  if (actor.role === 'Student') {
    if (schedule.student_id !== actor.id || schedule.approval_status !== 'Approved') {
      throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا الموعد.');
    }
  }

  if (actor.role === 'Teacher' && schedule.teacher_id !== actor.id) {
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا الموعد.');
  }

  if (actor.role === 'Supervisor') {
    const assigned = await query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM supervisor_teachers
         WHERE supervisor_id = $1 AND teacher_id = $2
       ) AS exists`,
      [actor.id, schedule.teacher_id]
    );
    if (!assigned.rows[0]?.exists) {
      throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا الموعد.');
    }
  }

  return schedule;
}

export async function createSchedule(
  actor: AuthenticatedUser,
  input: CreateScheduleInput
): Promise<{
  schedule: ScheduleViewRow;
  schedules: ScheduleViewRow[];
  created_count: number;
  overflow_count: number;
}> {
  const rawIds = [
    ...(input.student_id ? [input.student_id] : []),
    ...(input.student_ids ?? [])
  ];
  const targetStudentIds = Array.from(new Set(rawIds));

  const studentsResult = await query<{
    id: string;
    full_name: string;
    role: string;
    status: string;
    assigned_teacher_id: string | null;
    sessions_per_month: number | null;
  }>(
    `SELECT u.id, u.full_name, u.role, u.status,
            sp.teacher_id AS assigned_teacher_id,
            cs.sessions_per_month
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
     WHERE u.id = ANY($1::uuid[])`,
    [targetStudentIds]
  );

  if (studentsResult.rows.length !== targetStudentIds.length) {
    throw new AppError(404, 'أحد الطلاب المحددين غير موجود.');
  }

  if (input.teacher_id) {
    const teacherCheck = await query<{ id: string }>(
      `SELECT id FROM users WHERE id = $1 AND role = 'Teacher' AND status = 'Approved' LIMIT 1`,
      [input.teacher_id]
    );
    if (teacherCheck.rows.length === 0) {
      throw new AppError(400, 'المعلمة المحددة غير موجودة أو غير معتمدة.');
    }
  }

  const studentTeacherPairs: Array<{
    studentId: string;
    teacherId: string;
    monthlyQuota: number | null;
  }> = [];

  for (const stu of studentsResult.rows) {
    if (stu.role !== 'Student' || stu.status !== 'Approved') {
      throw new AppError(400, `الطالب (${stu.full_name}) غير معتمد أو غير صالح للجدولة.`);
    }

    if (actor.role === 'Teacher') {
      if (stu.assigned_teacher_id !== actor.id) {
        throw new AppError(403, `الطالب (${stu.full_name}) غير مسند إليك.`);
      }
      studentTeacherPairs.push({
        studentId: stu.id,
        teacherId: actor.id,
        monthlyQuota: stu.sessions_per_month
      });
    } else {
      const effectiveTeacherId = input.teacher_id ?? stu.assigned_teacher_id;
      if (!effectiveTeacherId) {
        throw new AppError(
          400,
          `يرجى تحديد المعلمة أو إسناد معلمة للطالب (${stu.full_name}) أولاً.`
        );
      }
      studentTeacherPairs.push({
        studentId: stu.id,
        teacherId: effectiveTeacherId,
        monthlyQuota: stu.sessions_per_month
      });
    }
  }

  const baseDate =
    input.mode === 'batch'
      ? (input.start_date ?? input.session_date)!
      : (input.session_date ?? input.start_date)!;

  const sessionDates =
    input.mode === 'batch'
      ? generateSessionDates(
          baseDate,
          input.total_sessions ?? 1,
          input.weekdays,
          input.interval_days
        )
      : [baseDate];

  const isMultiBatch = input.mode === 'batch' || sessionDates.length > 1;
  const isTeacherRequest = actor.role === 'Teacher';
  const initialApprovalStatus: ScheduleApprovalStatus = isTeacherRequest ? 'Pending' : 'Approved';
  const approvedBy = isTeacherRequest ? null : actor.id;
  const approvedAt = isTeacherRequest ? null : new Date();

  const client = await getClient();
  const insertedIds: number[] = [];
  let overflowCount = 0;

  try {
    await client.query('BEGIN');

    for (let pairIdx = 0; pairIdx < studentTeacherPairs.length; pairIdx += 1) {
      const pair = studentTeacherPairs[pairIdx];
      const quota = pair.monthlyQuota && pair.monthlyQuota > 0 ? pair.monthlyQuota : null;

      // Load active (non-Cancelled, non-Rejected, non-overflow) session counts per calendar month
      const activeCountsRes = await client.query<{ y: number; m: number; cnt: number }>(
        `SELECT EXTRACT(YEAR FROM session_date)::int AS y,
                EXTRACT(MONTH FROM session_date)::int AS m,
                COUNT(*)::int AS cnt
         FROM schedules
         WHERE student_id = $1
           AND status <> 'Cancelled'
           AND approval_status <> 'Rejected'
           AND is_overflow = FALSE
         GROUP BY y, m`,
        [pair.studentId]
      );

      const monthActiveMap = new Map<string, number>();
      for (const row of activeCountsRes.rows) {
        monthActiveMap.set(`${row.y}-${row.m}`, row.cnt);
      }

      const baseNow = new Date(Date.now() + pairIdx * 20);
      const [firstY, firstM] = sessionDates[0].split('-').map(Number);

      if (isMultiBatch) {
        const primaryBatchId = crypto.randomUUID();
        const primaryBatchTitle =
          sessionDates.length > 1
            ? `دفعة حصص (${formatArabicMonthYear(firstY, firstM)})`
            : `جدول شهر ${formatArabicMonthYear(firstY, firstM)}`;
        const overflowBatchId = crypto.randomUUID();
        const overflowBatchCreatedAt = new Date(baseNow.getTime() + 5);

        for (const dateStr of sessionDates) {
          const [y, m] = dateStr.split('-').map(Number);
          const ym = `${y}-${m}`;
          const activeInMonth = monthActiveMap.get(ym) ?? 0;

          const goesToOverflow = quota !== null && activeInMonth >= quota;
          if (!goesToOverflow) {
            monthActiveMap.set(ym, activeInMonth + 1);
          } else {
            overflowCount += 1;
          }

          const inserted = await client.query<{ id: number }>(
            `INSERT INTO schedules (
               student_id, teacher_id, batch_id, batch_title, is_overflow, batch_created_at,
               session_date, start_time, approval_status, approved_by, approved_at, notes
             )
             VALUES ($1, $2, $3::uuid, $4, $5, $6, $7::date, $8::time, $9, $10, $11, $12)
             RETURNING id`,
            [
              pair.studentId,
              pair.teacherId,
              goesToOverflow ? overflowBatchId : primaryBatchId,
              goesToOverflow
                ? `جدول حصص إضافية (${formatArabicMonthYear(y, m)})`
                : primaryBatchTitle,
              goesToOverflow,
              goesToOverflow ? overflowBatchCreatedAt : baseNow,
              dateStr,
              input.start_time,
              initialApprovalStatus,
              approvedBy,
              approvedAt,
              input.notes ?? null
            ]
          );
          insertedIds.push(inserted.rows[0].id);
        }
      } else {
        // Single session creation:
        // Fits in primary monthly quota (including freed slots from Cancelled sessions),
        // otherwise placed into a separate overflow schedule table for that month.
        const dateStr = sessionDates[0];
        const [y, m] = dateStr.split('-').map(Number);
        const ym = `${y}-${m}`;
        const activeInMonth = monthActiveMap.get(ym) ?? 0;
        const goesToOverflow = quota !== null && activeInMonth >= quota;

        let targetBatchId: string;
        let targetBatchTitle: string;
        let targetBatchCreatedAt: Date;

        if (!goesToOverflow) {
          // Join the student's active non-overflow table for this month if one has room
          const existingBatchRes = await client.query<{
            batch_id: string;
            batch_title: string | null;
            batch_created_at: Date;
          }>(
            `SELECT s.batch_id::text AS batch_id,
                    s.batch_title,
                    s.batch_created_at
             FROM schedules s
             WHERE s.student_id = $1
               AND s.is_overflow = FALSE
               AND EXTRACT(YEAR FROM s.session_date)::int = $2
               AND EXTRACT(MONTH FROM s.session_date)::int = $3
             GROUP BY s.batch_id, s.batch_title, s.batch_created_at
             ORDER BY s.batch_created_at DESC
             LIMIT 1`,
            [pair.studentId, y, m]
          );

          if (existingBatchRes.rows.length > 0) {
            targetBatchId = existingBatchRes.rows[0].batch_id;
            targetBatchTitle =
              existingBatchRes.rows[0].batch_title ?? `جدول شهر ${formatArabicMonthYear(y, m)}`;
            targetBatchCreatedAt = existingBatchRes.rows[0].batch_created_at;
          } else {
            targetBatchId = crypto.randomUUID();
            targetBatchTitle = `جدول شهر ${formatArabicMonthYear(y, m)}`;
            targetBatchCreatedAt = baseNow;
          }
        } else {
          overflowCount += 1;
          // Separate overflow schedule table for sessions exceeding the monthly quota
          const existingOverflowRes = await client.query<{
            batch_id: string;
            batch_title: string | null;
            batch_created_at: Date;
          }>(
            `SELECT s.batch_id::text AS batch_id,
                    s.batch_title,
                    s.batch_created_at
             FROM schedules s
             WHERE s.student_id = $1
               AND s.is_overflow = TRUE
               AND EXTRACT(YEAR FROM s.session_date)::int = $2
               AND EXTRACT(MONTH FROM s.session_date)::int = $3
             GROUP BY s.batch_id, s.batch_title, s.batch_created_at
             ORDER BY s.batch_created_at DESC
             LIMIT 1`,
            [pair.studentId, y, m]
          );

          if (existingOverflowRes.rows.length > 0) {
            targetBatchId = existingOverflowRes.rows[0].batch_id;
            targetBatchTitle =
              existingOverflowRes.rows[0].batch_title ??
              `جدول حصص إضافية (${formatArabicMonthYear(y, m)})`;
            targetBatchCreatedAt = existingOverflowRes.rows[0].batch_created_at;
          } else {
            targetBatchId = crypto.randomUUID();
            targetBatchTitle = `جدول حصص إضافية (${formatArabicMonthYear(y, m)})`;
            targetBatchCreatedAt = new Date(baseNow.getTime() + 5);
          }
        }

        const inserted = await client.query<{ id: number }>(
          `INSERT INTO schedules (
             student_id, teacher_id, batch_id, batch_title, is_overflow, batch_created_at,
             session_date, start_time, approval_status, approved_by, approved_at, notes
           )
           VALUES ($1, $2, $3::uuid, $4, $5, $6, $7::date, $8::time, $9, $10, $11, $12)
           RETURNING id`,
          [
            pair.studentId,
            pair.teacherId,
            targetBatchId,
            targetBatchTitle,
            goesToOverflow,
            targetBatchCreatedAt,
            dateStr,
            input.start_time,
            initialApprovalStatus,
            approvedBy,
            approvedAt,
            input.notes ?? null
          ]
        );
        insertedIds.push(inserted.rows[0].id);
      }
    }

    await writeAuditLog(
      {
        actorId: actor.id,
        action: insertedIds.length > 1 ? 'SCHEDULE_BATCH_CREATED' : 'SCHEDULE_CREATED',
        targetTable: 'schedules',
        targetId: String(insertedIds[0]),
        details: {
          mode: input.mode,
          approval_status: initialApprovalStatus,
          created_count: insertedIds.length,
          overflow_count: overflowCount,
          student_ids: targetStudentIds,
          dates: sessionDates,
          start_time: input.start_time
        }
      },
      client
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  if (isTeacherRequest) {
    const reviewersRes = await query<{ id: string }>(
      `SELECT DISTINCT id FROM users
       WHERE status = 'Approved'
         AND (
           role = 'SuperAdmin'
           OR id IN (SELECT supervisor_id FROM supervisor_teachers WHERE teacher_id = $1)
         )`,
      [actor.id]
    );
    await dispatchBulkNotifications(
      reviewersRes.rows.map((r) => r.id),
      {
        title: 'طلب اعتماد جدول حصص جديد',
        body: `أضافت المعلمة ${actor.fullName} عدد (${insertedIds.length}) موعداً بانتظار موافقة الإدارة.`,
        type: 'Schedule_Pending',
        referenceId: insertedIds[0]
      }
    );
    await sendAdminAlertEmail(
      `مواعيد جديدة بانتظار الاعتماد - ${actor.fullName}`,
      `<p>أضافت المعلمة <strong>${actor.fullName}</strong> عدد <strong>${insertedIds.length}</strong> موعداً جديداً وبانتظار مراجعة واعتماد الإدارة.</p>`,
      `أضافت المعلمة ${actor.fullName} عدد ${insertedIds.length} موعداً جديداً وبانتظار اعتماد الإدارة.`
    );
  } else {
    await dispatchBulkNotifications(targetStudentIds, {
      title: 'تمت إضافة جدول حصص جديد',
      body: `تمت إضافة (${sessionDates.length}) موعداً معتمداً إلى جدولك بدءاً من ${sessionDates[0]}.`,
      type: 'Schedule_Approved',
      referenceId: insertedIds[0]
    });
  }

  const createdRows = await query<ScheduleViewRow>(
    `${SCHEDULE_SELECT}
     WHERE s.id = ANY($1::int[])
     ORDER BY s.batch_created_at DESC, s.session_date ASC, s.start_time ASC, s.id ASC`,
    [insertedIds]
  );

  return {
    schedule: createdRows.rows[0],
    schedules: createdRows.rows,
    created_count: createdRows.rows.length,
    overflow_count: overflowCount
  };
}

export async function reviewScheduleApproval(
  actor: AuthenticatedUser,
  scheduleIds: number[],
  approvalStatus: 'Approved' | 'Rejected'
): Promise<ScheduleViewRow[]> {
  const uniqueIds = Array.from(new Set(scheduleIds));

  const existingRes = await query<{
    id: number;
    student_id: string;
    teacher_id: string;
    session_date: string;
  }>(
    `SELECT id, student_id, teacher_id, TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date
     FROM schedules
     WHERE id = ANY($1::int[])`,
    [uniqueIds]
  );

  if (existingRes.rows.length !== uniqueIds.length) {
    throw new AppError(404, 'أحد المواعيد المحددة غير موجود.');
  }

  if (actor.role === 'Supervisor') {
    const teacherIds = Array.from(new Set(existingRes.rows.map((r) => r.teacher_id)));
    const allowedRes = await query<{ teacher_id: string }>(
      `SELECT teacher_id FROM supervisor_teachers
       WHERE supervisor_id = $1 AND teacher_id = ANY($2::uuid[])`,
      [actor.id, teacherIds]
    );
    if (allowedRes.rows.length !== teacherIds.length) {
      throw new AppError(403, 'لا يمكنك اعتماد مواعيد معلمة غير مسندة إليك.');
    }
  }

  await query(
    `UPDATE schedules
     SET approval_status = $1,
         approved_by = $2,
         approved_at = NOW()
     WHERE id = ANY($3::int[])`,
    [approvalStatus, actor.id, uniqueIds]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'SCHEDULE_APPROVAL_UPDATED',
    targetTable: 'schedules',
    targetId: String(uniqueIds[0]),
    details: {
      schedule_ids: uniqueIds,
      approval_status: approvalStatus
    }
  });

  const teacherIds = Array.from(new Set(existingRes.rows.map((r) => r.teacher_id)));
  const studentIds = Array.from(new Set(existingRes.rows.map((r) => r.student_id)));

  await dispatchBulkNotifications(teacherIds, {
    title: approvalStatus === 'Approved' ? 'تم اعتماد المواعيد' : 'تم رفض المواعيد',
    body:
      approvalStatus === 'Approved'
        ? `تم اعتماد (${uniqueIds.length}) موعداً من جدولك وإتاحته للطلاب.`
        : `تم رفض (${uniqueIds.length}) موعداً مقترحاً من قبل الإدارة.`,
    type: 'Schedule_Approval',
    referenceId: uniqueIds[0]
  });

  if (approvalStatus === 'Approved') {
    await dispatchBulkNotifications(studentIds, {
      title: 'تم اعتماد جدول حصصك',
      body: `تم اعتماد (${uniqueIds.length}) موعداً جديداً في جدولك الشهري.`,
      type: 'Schedule_Approved',
      referenceId: uniqueIds[0]
    });
  }

  const updatedRows = await query<ScheduleViewRow>(
    `${SCHEDULE_SELECT} WHERE s.id = ANY($1::int[]) ORDER BY s.session_date ASC, s.start_time ASC`,
    [uniqueIds]
  );

  return updatedRows.rows;
}

export async function confirmStudentSchedule(
  actor: AuthenticatedUser,
  scheduleId: number
): Promise<ScheduleViewRow> {
  const existing = await query<{
    id: number;
    student_id: string;
    teacher_id: string;
    approval_status: ScheduleApprovalStatus;
    status: SessionStatus;
    session_date: string;
    start_time: string;
  }>(
    `SELECT id, student_id, teacher_id, approval_status, status,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
            start_time::text AS start_time
     FROM schedules
     WHERE id = $1
     LIMIT 1`,
    [scheduleId]
  );

  if (existing.rows.length === 0) {
    throw new AppError(404, 'الموعد غير موجود.');
  }

  const row = existing.rows[0];
  if (actor.role !== 'SuperAdmin' && row.student_id !== actor.id) {
    throw new AppError(403, 'لا يمكنك تأكيد موعد طالب آخر.');
  }

  if (row.approval_status !== 'Approved') {
    throw new AppError(400, 'هذا الموعد غير معتمد بعد.');
  }

  if (row.status !== 'Scheduled') {
    throw new AppError(400, 'يمكن تأكيد الجاهزية للجلسات المجدولة فقط.');
  }

  await query(
    `UPDATE schedules
     SET student_confirmed = TRUE,
         student_confirmed_at = NOW()
     WHERE id = $1`,
    [scheduleId]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'SCHEDULE_STUDENT_CONFIRMED',
    targetTable: 'schedules',
    targetId: String(scheduleId),
    details: { session_date: row.session_date, start_time: row.start_time }
  });

  await dispatchNotification({
    userId: row.teacher_id,
    title: 'تأكيد حضور من الطالب',
    body: `أكد الطالب ${actor.fullName} جاهزيته لحصة يوم ${row.session_date} الساعة ${row.start_time.slice(0, 5)}.`,
    type: 'Schedule_Confirmed',
    referenceId: scheduleId
  });

  return getScheduleById(actor, scheduleId);
}

export async function updateSchedule(
  actor: AuthenticatedUser,
  scheduleId: number,
  input: UpdateScheduleInput
): Promise<ScheduleViewRow> {
  const existing = await query<{ id: number; teacher_id: string; status: SessionStatus }>(
    `SELECT id, teacher_id, status FROM schedules WHERE id = $1 LIMIT 1`,
    [scheduleId]
  );

  if (existing.rows.length === 0) {
    throw new AppError(404, 'الموعد غير موجود.');
  }

  const current = existing.rows[0];

  if (actor.role === 'Teacher' && current.teacher_id !== actor.id) {
    throw new AppError(403, 'لا يمكنك تعديل مواعيد معلمة أخرى.');
  }

  await query(
    `UPDATE schedules
     SET status = COALESCE($1, status),
         session_date = COALESCE($2::date, session_date),
         start_time = COALESCE($3::time, start_time),
         notes = CASE WHEN $4::boolean THEN $5 ELSE notes END
     WHERE id = $6`,
    [
      input.status ?? null,
      input.session_date ?? null,
      input.start_time ?? null,
      input.notes !== undefined,
      input.notes ?? null,
      scheduleId
    ]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'SCHEDULE_UPDATED',
    targetTable: 'schedules',
    targetId: String(scheduleId),
    details: {
      previous_status: current.status,
      changes: input
    }
  });

  return getScheduleById(actor, scheduleId);
}

export async function deleteSchedule(
  actor: AuthenticatedUser,
  scheduleId: number
): Promise<void> {
  const deleted = await query<{ id: number; student_id: string; teacher_id: string }>(
    `DELETE FROM schedules WHERE id = $1 RETURNING id, student_id, teacher_id`,
    [scheduleId]
  );

  if (deleted.rows.length === 0) {
    throw new AppError(404, 'الموعد غير موجود.');
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'SCHEDULE_DELETED',
    targetTable: 'schedules',
    targetId: String(scheduleId),
    details: deleted.rows[0]
  });
}
