import { query } from '../../config/db';
import { AuthenticatedUser, UserRole } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import { dispatchNotification } from '../notifications/notifications.service';
import {
  CreateReportInput,
  ListReportsQuery,
  UpdateReportInput
} from './reports.validation';

export type ReportType = 'Student_Progress' | 'Teacher_Eval';

export interface ReportViewRow {
  id: number;
  type: ReportType;
  author_id: string;
  author_name: string;
  target_user_id: string;
  target_user_name: string;
  target_user_role: UserRole;
  attendance_count: number;
  absence_count: number;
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

const REPORT_SELECT = `
  SELECT r.id,
         r.type,
         r.author_id,
         a.full_name AS author_name,
         r.target_user_id,
         t.full_name AS target_user_name,
         t.role AS target_user_role,
         r.attendance_count,
         r.absence_count,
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
  LEFT JOIN users rev ON rev.id = r.reviewed_by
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

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query<ReportViewRow>(
    `${REPORT_SELECT}
     ${whereClause}
     ORDER BY r.created_at DESC`,
    params
  );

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
    role: UserRole;
    status: string;
    teacher_id: string | null;
  }>(
    `SELECT u.id, u.role, u.status, sp.teacher_id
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

  const inserted = await query<{ id: number }>(
    `INSERT INTO reports (
       type, author_id, target_user_id, attendance_count, absence_count,
       memorized_amount, recited_amount, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      resolvedType,
      actor.id,
      input.target_user_id,
      input.attendance_count,
      input.absence_count,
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
         memorized_amount = CASE WHEN $3::boolean THEN $4 ELSE memorized_amount END,
         recited_amount = CASE WHEN $5::boolean THEN $6 ELSE recited_amount END,
         notes = CASE WHEN $7::boolean THEN $8 ELSE notes END,
         updated_at = NOW()
     WHERE id = $9`,
    [
      input.attendance_count ?? null,
      input.absence_count ?? null,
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
