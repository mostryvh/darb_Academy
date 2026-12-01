import { query } from '../../config/db';
import { AuthenticatedUser, UserRole } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import { dispatchBulkNotifications, dispatchNotification } from '../notifications/notifications.service';
import {
  CreateReportInput,
  CreateTeacherAttendanceInput,
  ListReportsQuery,
  ListTeacherAttendanceQuery,
  UpdateReportInput,
  UpdateTeacherAttendanceInput
} from './reports.validation';

export type ReportType = 'Student_Progress' | 'Teacher_Eval';
export type TeacherAttendanceStatus = 'Present' | 'Absent';

export interface ReportViewRow {
  id: number;
  type: ReportType;
  author_id: string;
  author_name: string;
  author_phone: string | null;
  author_email: string | null;
  target_user_id: string;
  target_user_name: string;
  target_user_role: UserRole;
  target_user_phone: string | null;
  target_user_email: string | null;
  target_circle_system_id: number | null;
  target_circle_system_name: string | null;
  attendance_count: number;
  absence_count: number;
  makeup_count: number;
  absences_covered: boolean | null;
  performance_level: string | null;
  student_count_snapshot: number | null;
  circle_systems_summary: string | null;
  memorized_amount: string | null;
  recited_amount: string | null;
  notes: string | null;
  is_reviewed: boolean;
  reviewed_by: string | null;
  reviewer_name: string | null;
  reviewed_at: Date | null;
  student_seen_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface TeacherAttendanceLogRow {
  id: number;
  teacher_id: string;
  teacher_name: string;
  supervisor_id: string;
  supervisor_name: string;
  session_date: string;
  status: TeacherAttendanceStatus;
  makeup_provided: boolean;
  makeup_date: string | null;
  makeup_notes: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

const REPORT_SELECT = `
  SELECT r.id,
         r.type,
         r.author_id,
         a.full_name AS author_name,
         a.phone AS author_phone,
         a.email AS author_email,
         r.target_user_id,
         t.full_name AS target_user_name,
         t.role AS target_user_role,
         t.phone AS target_user_phone,
         t.email AS target_user_email,
         sp.circle_system_id AS target_circle_system_id,
         cs.name AS target_circle_system_name,
         r.attendance_count,
         r.absence_count,
         r.makeup_count,
         r.absences_covered,
         r.performance_level,
         r.student_count_snapshot,
         r.circle_systems_summary,
         r.memorized_amount,
         r.recited_amount,
         r.notes,
         r.is_reviewed,
         r.reviewed_by,
         rev.full_name AS reviewer_name,
         r.reviewed_at,
         r.student_seen_at,
         r.created_at,
         r.updated_at
  FROM reports r
  INNER JOIN users a ON a.id = r.author_id
  INNER JOIN users t ON t.id = r.target_user_id
  LEFT JOIN student_profiles sp ON sp.user_id = r.target_user_id
  LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
  LEFT JOIN users rev ON rev.id = r.reviewed_by
`;

const TEACHER_ATTENDANCE_SELECT = `
  SELECT tal.id,
         tal.teacher_id,
         t.full_name AS teacher_name,
         tal.supervisor_id,
         s.full_name AS supervisor_name,
         TO_CHAR(tal.session_date, 'YYYY-MM-DD') AS session_date,
         tal.status,
         tal.makeup_provided,
         CASE
           WHEN tal.makeup_date IS NOT NULL THEN TO_CHAR(tal.makeup_date, 'YYYY-MM-DD')
           ELSE NULL
         END AS makeup_date,
         tal.makeup_notes,
         tal.notes,
         tal.created_at,
         tal.updated_at
  FROM teacher_attendance_logs tal
  INNER JOIN users t ON t.id = tal.teacher_id
  INNER JOIN users s ON s.id = tal.supervisor_id
`;

async function assertCanAccessReport(
  actor: AuthenticatedUser,
  report: ReportViewRow
): Promise<void> {
  if (actor.role === 'SuperAdmin') {
    return;
  }

  if (actor.role === 'Student') {
    if (report.type !== 'Student_Progress' || report.target_user_id !== actor.id) {
      throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا التقرير.');
    }
    return;
  }

  if (actor.role === 'Teacher') {
    if (report.author_id === actor.id || report.target_user_id === actor.id) {
      return;
    }
    if (report.type === 'Student_Progress') {
      const ownStudent = await query<{ allowed: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM student_profiles
           WHERE user_id = $1 AND teacher_id = $2
         ) AS allowed`,
        [report.target_user_id, actor.id]
      );
      if (ownStudent.rows[0]?.allowed) {
        return;
      }
    }
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا التقرير.');
  }

  if (actor.role === 'Supervisor') {
    if (report.author_id === actor.id) {
      return;
    }
    const supCheck = await query<{ allowed: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM supervisor_teachers
         WHERE supervisor_id = $1 AND teacher_id = $2
         UNION ALL
         SELECT 1 FROM student_profiles sp
         INNER JOIN supervisor_teachers st ON st.teacher_id = sp.teacher_id
         WHERE st.supervisor_id = $1 AND sp.user_id = $2
       ) AS allowed`,
      [actor.id, report.target_user_id]
    );
    if (!supCheck.rows[0]?.allowed) {
      throw new AppError(403, 'ليس لديك صلاحية للوصول إلى هذا التقرير.');
    }
  }
}

export async function listReports(
  actor: AuthenticatedUser,
  filters: ListReportsQuery
): Promise<ReportViewRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Student') {
    params.push(actor.id);
    conditions.push(`r.type = 'Student_Progress' AND r.target_user_id = $${params.length}`);
  } else if (actor.role === 'Teacher') {
    params.push(actor.id);
    const p = `$${params.length}`;
    conditions.push(`(
      r.author_id = ${p}
      OR (r.type = 'Teacher_Eval' AND r.target_user_id = ${p})
      OR (r.type = 'Student_Progress' AND sp.teacher_id = ${p})
    )`);
  } else if (actor.role === 'Supervisor') {
    params.push(actor.id);
    const p = `$${params.length}`;
    conditions.push(`(
      r.author_id = ${p}
      OR r.target_user_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = ${p})
      OR sp.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = ${p})
    )`);
  }

  if (filters.type) {
    params.push(filters.type);
    conditions.push(`r.type = $${params.length}`);
  }

  if (filters.target_user_id) {
    params.push(filters.target_user_id);
    conditions.push(`r.target_user_id = $${params.length}`);
  }

  if (filters.author_id) {
    params.push(filters.author_id);
    conditions.push(`r.author_id = $${params.length}`);
  }

  if (filters.circle_system_id) {
    params.push(filters.circle_system_id);
    conditions.push(`sp.circle_system_id = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const s = `$${params.length}`;
    conditions.push(`(
      a.full_name ILIKE ${s}
      OR a.phone ILIKE ${s}
      OR a.email ILIKE ${s}
      OR t.full_name ILIKE ${s}
      OR t.phone ILIKE ${s}
      OR t.email ILIKE ${s}
    )`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query<ReportViewRow>(
    `${REPORT_SELECT}
     ${whereClause}
     ORDER BY r.created_at DESC`,
    params
  );

  if (actor.role === 'Student') {
    return result.rows.map((row) => ({
      ...row,
      author_phone: null,
      author_email: null
    }));
  }

  return result.rows;
}

export async function getReportById(
  actor: AuthenticatedUser,
  reportId: number
): Promise<ReportViewRow> {
  const result = await query<ReportViewRow>(
    `${REPORT_SELECT} WHERE r.id = $1 LIMIT 1`,
    [reportId]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'التقرير غير موجود.');
  }

  const report = result.rows[0];
  await assertCanAccessReport(actor, report);
  if (actor.role === 'Student') {
    return {
      ...report,
      author_phone: null,
      author_email: null
    };
  }
  return report;
}

export async function createReport(
  actor: AuthenticatedUser,
  input: CreateReportInput
): Promise<ReportViewRow> {
  const resolvedType: ReportType =
    input.type ?? (actor.role === 'Supervisor' ? 'Teacher_Eval' : 'Student_Progress');

  if (actor.role === 'Teacher' && resolvedType !== 'Student_Progress') {
    throw new AppError(403, 'يمكن للمعلمة إنشاء تقارير تقدم الطلاب فقط.');
  }
  if (actor.role === 'Supervisor' && resolvedType !== 'Teacher_Eval') {
    throw new AppError(403, 'يمكن للمشرفة إنشاء تقارير تقييم المعلمات فقط.');
  }

  const targetRes = await query<{
    id: string;
    full_name: string;
    role: UserRole;
    status: string;
    teacher_id: string | null;
  }>(
    `SELECT u.id, u.full_name, u.role, u.status, sp.teacher_id
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [input.target_user_id]
  );

  if (targetRes.rows.length === 0) {
    throw new AppError(404, 'المستخدم المستهدف غير موجود.');
  }

  const target = targetRes.rows[0];

  if (resolvedType === 'Student_Progress') {
    if (target.role !== 'Student' || target.status !== 'Approved') {
      throw new AppError(400, 'المستهدف يجب أن يكون طالباً معتمداً.');
    }
    if (actor.role === 'Teacher' && target.teacher_id !== actor.id) {
      throw new AppError(403, 'لا يمكنك رفع تقرير لطالب غير مسند إليك.');
    }
  } else {
    if (target.role !== 'Teacher' || target.status !== 'Approved') {
      throw new AppError(400, 'المستهدف يجب أن يكون معلمة معتمدة.');
    }
    if (actor.role === 'Supervisor') {
      const assigned = await query<{ allowed: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM supervisor_teachers
           WHERE supervisor_id = $1 AND teacher_id = $2
         ) AS allowed`,
        [actor.id, target.id]
      );
      if (!assigned.rows[0]?.allowed) {
        throw new AppError(403, 'لا يمكنك تقييم معلمة غير مسندة إليك.');
      }
    }
  }

  if (input.schedule_id !== undefined) {
    const schRes = await query<{ id: number; student_id: string; teacher_id: string }>(
      `SELECT id, student_id, teacher_id FROM schedules WHERE id = $1 LIMIT 1`,
      [input.schedule_id]
    );
    if (schRes.rows.length === 0) {
      throw new AppError(400, 'الموعد المرتبط غير موجود.');
    }
    if (
      resolvedType === 'Student_Progress' &&
      schRes.rows[0].student_id !== input.target_user_id
    ) {
      throw new AppError(400, 'الموعد المحدد لا يخص هذا الطالب.');
    }
  }

  let studentCountSnapshot: number | null = null;
  let circleSystemsSummary: string | null = null;
  let resolvedAbsencesCovered: boolean | null = input.absences_covered ?? null;
  const resolvedMakeupCount = input.makeup_count ?? 0;

  if (resolvedType === 'Teacher_Eval') {
    const teacherStats = await query<{
      student_count: number;
      circle_systems_summary: string | null;
    }>(
      `SELECT COUNT(sp.user_id)::int AS student_count,
              STRING_AGG(DISTINCT cs.name, '، ' ORDER BY cs.name) AS circle_systems_summary
       FROM student_profiles sp
       INNER JOIN users su ON su.id = sp.user_id AND su.status = 'Approved'
       LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
       WHERE sp.teacher_id = $1`,
      [target.id]
    );

    studentCountSnapshot = teacherStats.rows[0]?.student_count ?? 0;
    circleSystemsSummary = teacherStats.rows[0]?.circle_systems_summary ?? null;
    if (resolvedAbsencesCovered === null) {
      resolvedAbsencesCovered = resolvedMakeupCount >= input.absence_count;
    }
  }

  const inserted = await query<{ id: number }>(
    `INSERT INTO reports (
       type, author_id, target_user_id, attendance_count, absence_count,
       makeup_count, absences_covered, performance_level,
       student_count_snapshot, circle_systems_summary,
       memorized_amount, recited_amount, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    [
      resolvedType,
      actor.id,
      input.target_user_id,
      input.attendance_count,
      input.absence_count,
      resolvedMakeupCount,
      resolvedAbsencesCovered,
      input.performance_level ?? null,
      studentCountSnapshot,
      circleSystemsSummary,
      input.memorized_amount ?? null,
      input.recited_amount ?? null,
      input.notes ?? null
    ]
  );

  const reportId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'REPORT_CREATED',
    targetTable: 'reports',
    targetId: String(reportId),
    details: {
      type: resolvedType,
      target_user_id: input.target_user_id,
      makeup_count: resolvedMakeupCount,
      ...(input.performance_level ? { performance_level: input.performance_level } : {}),
      ...(input.schedule_id ? { schedule_id: input.schedule_id } : {})
    }
  });

  await dispatchNotification({
    userId: input.target_user_id,
    title: resolvedType === 'Student_Progress' ? 'تقرير متابعة جديد' : 'تقرير تقييم جديد',
    body:
      resolvedType === 'Student_Progress'
        ? `تم إضافة تقرير متابعة جديد لك بواسطة ${actor.fullName}.`
        : `تم إضافة تقرير تقييم جديد بواسطة ${actor.fullName}.`,
    type: 'Report',
    referenceId: reportId
  });

  if (resolvedType === 'Teacher_Eval') {
    const adminsRes = await query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'SuperAdmin' AND status = 'Approved' AND id <> $1`,
      [actor.id]
    );
    const adminIds = adminsRes.rows.map((row) => row.id);
    if (adminIds.length > 0) {
      await dispatchBulkNotifications(adminIds, {
        title: 'تقرير حضور وأداء معلمة جديد',
        body: `رفعت المشرفة ${actor.fullName} تقرير أداء وحضور للمعلمة ${target.full_name} (الحضور: ${input.attendance_count}، الغياب: ${input.absence_count}، التعويض: ${resolvedMakeupCount}).`,
        type: 'Report',
        referenceId: reportId
      });
    }
  }

  return getReportById(actor, reportId);
}

export async function updateReport(
  actor: AuthenticatedUser,
  reportId: number,
  input: UpdateReportInput
): Promise<ReportViewRow> {
  const existing = await query<{ id: number; author_id: string; type: ReportType }>(
    `SELECT id, author_id, type FROM reports WHERE id = $1 LIMIT 1`,
    [reportId]
  );

  if (existing.rows.length === 0) {
    throw new AppError(404, 'التقرير غير موجود.');
  }

  const current = existing.rows[0];
  if (actor.role !== 'SuperAdmin' && current.author_id !== actor.id) {
    throw new AppError(403, 'لا يمكنك تعديل تقرير لم تقم بإنشائه.');
  }

  await query(
    `UPDATE reports
     SET attendance_count = COALESCE($1, attendance_count),
         absence_count = COALESCE($2, absence_count),
         makeup_count = COALESCE($3, makeup_count),
         absences_covered = CASE WHEN $4::boolean THEN $5 ELSE absences_covered END,
         performance_level = CASE WHEN $6::boolean THEN $7 ELSE performance_level END,
         memorized_amount = CASE WHEN $8::boolean THEN $9 ELSE memorized_amount END,
         recited_amount = CASE WHEN $10::boolean THEN $11 ELSE recited_amount END,
         notes = CASE WHEN $12::boolean THEN $13 ELSE notes END,
         updated_at = NOW()
     WHERE id = $14`,
    [
      input.attendance_count ?? null,
      input.absence_count ?? null,
      input.makeup_count ?? null,
      input.absences_covered !== undefined,
      input.absences_covered ?? null,
      input.performance_level !== undefined,
      input.performance_level ?? null,
      input.memorized_amount !== undefined,
      input.memorized_amount ?? null,
      input.recited_amount !== undefined,
      input.recited_amount ?? null,
      input.notes !== undefined,
      input.notes ?? null,
      reportId
    ]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'REPORT_UPDATED',
    targetTable: 'reports',
    targetId: String(reportId),
    details: input
  });

  return getReportById(actor, reportId);
}

export async function reviewReport(
  actor: AuthenticatedUser,
  reportId: number
): Promise<ReportViewRow> {
  const report = await getReportById(actor, reportId);

  if (actor.role === 'Student') {
    await query(
      `UPDATE reports
       SET student_seen_at = COALESCE(student_seen_at, NOW()),
           updated_at = NOW()
       WHERE id = $1`,
      [reportId]
    );
  } else if (actor.role === 'Teacher') {
    if (report.type !== 'Teacher_Eval' || report.target_user_id !== actor.id) {
      throw new AppError(403, 'لا يمكن للمعلمة اعتماد تقارير الطلاب التي ترفعها بنفسها.');
    }
    await query(
      `UPDATE reports
       SET is_reviewed = TRUE,
           reviewed_by = COALESCE(reviewed_by, $1),
           reviewed_at = COALESCE(reviewed_at, NOW()),
           updated_at = NOW()
       WHERE id = $2`,
      [actor.id, reportId]
    );
  } else {
    if (actor.role === 'Supervisor' && report.author_id === actor.id) {
      throw new AppError(403, 'لا يمكن اعتماد تقييم قمت بكتابته بنفسك.');
    }
    await query(
      `UPDATE reports
       SET is_reviewed = TRUE,
           reviewed_by = $1,
           reviewed_at = COALESCE(reviewed_at, NOW()),
           updated_at = NOW()
       WHERE id = $2`,
      [actor.id, reportId]
    );
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'REPORT_REVIEWED',
    targetTable: 'reports',
    targetId: String(reportId),
    details: { role: actor.role }
  });

  return getReportById(actor, reportId);
}

async function assertCanAccessTeacherAttendance(
  actor: AuthenticatedUser,
  teacherId: string
): Promise<void> {
  const teacherRes = await query<{ role: UserRole; status: string }>(
    `SELECT role, status FROM users WHERE id = $1 LIMIT 1`,
    [teacherId]
  );

  if (teacherRes.rows.length === 0 || teacherRes.rows[0].role !== 'Teacher') {
    throw new AppError(404, 'المعلمة غير موجودة.');
  }

  if (actor.role === 'SuperAdmin') {
    return;
  }

  if (actor.role !== 'Supervisor') {
    throw new AppError(403, 'ليس لديك صلاحية لإدارة حضور المعلمات.');
  }

  const assigned = await query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM supervisor_teachers
       WHERE supervisor_id = $1 AND teacher_id = $2
     ) AS allowed`,
    [actor.id, teacherId]
  );

  if (!assigned.rows[0]?.allowed) {
    throw new AppError(403, 'لا يمكنك إدارة حضور معلمة غير مسندة إليك.');
  }
}

async function getTeacherAttendanceLogById(
  actor: AuthenticatedUser,
  logId: number
): Promise<TeacherAttendanceLogRow> {
  const result = await query<TeacherAttendanceLogRow>(
    `${TEACHER_ATTENDANCE_SELECT} WHERE tal.id = $1 LIMIT 1`,
    [logId]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'سجل حضور المعلمة غير موجود.');
  }

  const log = result.rows[0];
  await assertCanAccessTeacherAttendance(actor, log.teacher_id);
  return log;
}

export async function listTeacherAttendanceLogs(
  actor: AuthenticatedUser,
  filters: ListTeacherAttendanceQuery
): Promise<TeacherAttendanceLogRow[]> {
  if (filters.teacher_id) {
    await assertCanAccessTeacherAttendance(actor, filters.teacher_id);
  }

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Supervisor') {
    params.push(actor.id);
    conditions.push(
      `tal.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${params.length})`
    );
  } else if (actor.role !== 'SuperAdmin') {
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى سجلات حضور المعلمات.');
  }

  if (filters.teacher_id) {
    params.push(filters.teacher_id);
    conditions.push(`tal.teacher_id = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`tal.status = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await query<TeacherAttendanceLogRow>(
    `${TEACHER_ATTENDANCE_SELECT}
     ${whereClause}
     ORDER BY tal.session_date DESC, tal.id DESC`,
    params
  );

  return result.rows;
}

export async function createTeacherAttendanceLog(
  actor: AuthenticatedUser,
  input: CreateTeacherAttendanceInput
): Promise<TeacherAttendanceLogRow> {
  await assertCanAccessTeacherAttendance(actor, input.teacher_id);

  const teacherStatusRes = await query<{ status: string }>(
    `SELECT status FROM users WHERE id = $1 LIMIT 1`,
    [input.teacher_id]
  );
  if (teacherStatusRes.rows[0]?.status !== 'Approved') {
    throw new AppError(400, 'يجب أن تكون المعلمة معتمدة لتسجيل حضورها.');
  }

  const makeupProvided = input.status === 'Absent' ? input.makeup_provided : false;
  const makeupDate = makeupProvided ? (input.makeup_date ?? null) : null;
  const makeupNotes = makeupProvided ? (input.makeup_notes ?? null) : null;

  const inserted = await query<{ id: number }>(
    `INSERT INTO teacher_attendance_logs (
       teacher_id, supervisor_id, session_date, status,
       makeup_provided, makeup_date, makeup_notes, notes
     )
     VALUES ($1, $2, $3::date, $4, $5, $6::date, $7, $8)
     RETURNING id`,
    [
      input.teacher_id,
      actor.id,
      input.session_date,
      input.status,
      makeupProvided,
      makeupDate,
      makeupNotes,
      input.notes ?? null
    ]
  );

  const logId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'TEACHER_ATTENDANCE_CREATED',
    targetTable: 'teacher_attendance_logs',
    targetId: String(logId),
    details: {
      teacher_id: input.teacher_id,
      session_date: input.session_date,
      status: input.status,
      makeup_provided: makeupProvided
    }
  });

  return getTeacherAttendanceLogById(actor, logId);
}

export async function updateTeacherAttendanceLog(
  actor: AuthenticatedUser,
  logId: number,
  input: UpdateTeacherAttendanceInput
): Promise<TeacherAttendanceLogRow> {
  const existing = await getTeacherAttendanceLogById(actor, logId);

  const nextStatus = input.status ?? existing.status;
  const nextMakeupProvided =
    nextStatus === 'Absent'
      ? (input.makeup_provided ?? existing.makeup_provided)
      : false;
  const nextMakeupDate = nextMakeupProvided
    ? (input.makeup_date !== undefined ? input.makeup_date : existing.makeup_date)
    : null;
  const nextMakeupNotes = nextMakeupProvided
    ? (input.makeup_notes !== undefined ? input.makeup_notes : existing.makeup_notes)
    : null;
  const nextNotes = input.notes !== undefined ? input.notes : existing.notes;
  const nextSessionDate = input.session_date ?? existing.session_date;

  await query(
    `UPDATE teacher_attendance_logs
     SET session_date = $1::date,
         status = $2,
         makeup_provided = $3,
         makeup_date = $4::date,
         makeup_notes = $5,
         notes = $6,
         updated_at = NOW()
     WHERE id = $7`,
    [
      nextSessionDate,
      nextStatus,
      nextMakeupProvided,
      nextMakeupDate,
      nextMakeupNotes,
      nextNotes,
      logId
    ]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'TEACHER_ATTENDANCE_UPDATED',
    targetTable: 'teacher_attendance_logs',
    targetId: String(logId),
    details: input
  });

  return getTeacherAttendanceLogById(actor, logId);
}

export async function deleteTeacherAttendanceLog(
  actor: AuthenticatedUser,
  logId: number
): Promise<void> {
  const existing = await getTeacherAttendanceLogById(actor, logId);

  await query(`DELETE FROM teacher_attendance_logs WHERE id = $1`, [logId]);

  await writeAuditLog({
    actorId: actor.id,
    action: 'TEACHER_ATTENDANCE_DELETED',
    targetTable: 'teacher_attendance_logs',
    targetId: String(logId),
    details: {
      teacher_id: existing.teacher_id,
      session_date: existing.session_date,
      status: existing.status
    }
  });
}
