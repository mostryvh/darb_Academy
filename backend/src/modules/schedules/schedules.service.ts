import { getClient, query } from '../../config/db';
import { AuthenticatedUser } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import {
  CreateCircleSystemInput,
  CreateScheduleInput,
  ListSchedulesQuery,
  UpdateCircleSystemInput,
  UpdateScheduleInput
} from './schedules.validation';

export type SessionStatus = 'Scheduled' | 'Completed' | 'Absent' | 'Cancelled';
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
  circle_system_name: string | null;
  sessions_per_month: number | null;
  session_date: string;
  start_time: string;
  status: SessionStatus;
  notes: string | null;
  created_at: Date;
}

const SCHEDULE_SELECT = `
  SELECT s.id,
         s.student_id,
         st.full_name AS student_name,
         s.teacher_id,
         t.full_name AS teacher_name,
         cs.name AS circle_system_name,
         cs.sessions_per_month,
         TO_CHAR(s.session_date, 'YYYY-MM-DD') AS session_date,
         s.start_time::text AS start_time,
         s.status,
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

export async function listSchedules(
  actor: AuthenticatedUser,
  filters: ListSchedulesQuery
): Promise<ScheduleViewRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Student') {
    params.push(actor.id);
    conditions.push(`s.student_id = $${params.length}`);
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
     ORDER BY s.session_date ASC, s.start_time ASC`,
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

  if (actor.role === 'Student' && schedule.student_id !== actor.id) {
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا الموعد.');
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
  }>(
    `SELECT u.id, u.full_name, u.role, u.status, sp.teacher_id AS assigned_teacher_id
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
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

  const studentTeacherPairs: Array<{ studentId: string; teacherId: string }> = [];

  for (const stu of studentsResult.rows) {
    if (stu.role !== 'Student' || stu.status !== 'Approved') {
      throw new AppError(400, `الطالب (${stu.full_name}) غير معتمد أو غير صالح للجدولة.`);
    }

    if (actor.role === 'Teacher') {
      if (stu.assigned_teacher_id !== actor.id) {
        throw new AppError(403, `الطالب (${stu.full_name}) غير مسند إليك.`);
      }
      studentTeacherPairs.push({ studentId: stu.id, teacherId: actor.id });
    } else {
      const effectiveTeacherId = input.teacher_id ?? stu.assigned_teacher_id;
      if (!effectiveTeacherId) {
        throw new AppError(
          400,
          `يرجى تحديد المعلمة أو إسناد معلمة للطالب (${stu.full_name}) أولاً.`
        );
      }
      studentTeacherPairs.push({ studentId: stu.id, teacherId: effectiveTeacherId });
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

  const client = await getClient();
  const insertedIds: number[] = [];

  try {
    await client.query('BEGIN');

    for (const pair of studentTeacherPairs) {
      for (const dateStr of sessionDates) {
        const inserted = await client.query<{ id: number }>(
          `INSERT INTO schedules (student_id, teacher_id, session_date, start_time, notes)
           VALUES ($1, $2, $3::date, $4::time, $5)
           RETURNING id`,
          [pair.studentId, pair.teacherId, dateStr, input.start_time, input.notes ?? null]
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
          created_count: insertedIds.length,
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

  const createdRows = await query<ScheduleViewRow>(
    `${SCHEDULE_SELECT}
     WHERE s.id = ANY($1::int[])
     ORDER BY s.session_date ASC, s.start_time ASC, s.id ASC`,
    [insertedIds]
  );

  return {
    schedule: createdRows.rows[0],
    schedules: createdRows.rows,
    created_count: createdRows.rows.length
  };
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
