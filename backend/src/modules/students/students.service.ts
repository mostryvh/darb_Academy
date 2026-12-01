import bcrypt from 'bcrypt';
import { getClient, query } from '../../config/db';
import { isProtectedOwnerEmail } from '../../config/owner';
import { AccountStatus, AuthenticatedUser } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import {
  ListStudentsQuery,
  StudentDashboardQuery,
  UpdateStudentFullInput
} from './students.validation';

export interface StudentRecordRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  gender: 'Male' | 'Female';
  age: number | null;
  status: AccountStatus;
  is_verified: boolean;
  guardian_phone: string;
  circle_system_id: number | null;
  circle_system_name: string | null;
  session_mode: 'Individual' | 'Group' | null;
  sessions_per_month: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  current_level: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface StudentDashboardSummary {
  student: StudentRecordRow;
  period: { month: number; year: number };
  active_periods: Array<{ month: number; year: number; count: number }>;
  schedule_stats: {
    scheduled: number;
    completed: number;
    absent: number;
    cancelled: number;
    target_sessions_per_month: number;
    completion_percentage: number;
  };
  progress_stats: {
    total_attendance: number;
    total_absence: number;
    latest_memorized_amount: string | null;
    latest_recited_amount: string | null;
    reports_count: number;
  };
  recent_reports: Array<{
    id: number;
    author_name: string;
    attendance_count: number;
    absence_count: number;
    memorized_amount: string | null;
    recited_amount: string | null;
    notes: string | null;
    is_reviewed: boolean;
    student_seen_at: Date | null;
    created_at: Date;
  }>;
}

const STUDENT_SELECT = `
  SELECT u.id,
         u.full_name,
         u.email,
         u.phone,
         u.gender,
         u.age,
         u.status,
         u.is_verified,
         sp.guardian_phone,
         sp.circle_system_id,
         cs.name AS circle_system_name,
         cs.session_mode,
         cs.sessions_per_month,
         sp.teacher_id,
         t.full_name AS teacher_name,
         sp.current_level,
         u.created_at,
         sp.updated_at
  FROM users u
  INNER JOIN student_profiles sp ON sp.user_id = u.id
  LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
  LEFT JOIN users t ON t.id = sp.teacher_id
`;

async function assertCanAccessStudent(
  actor: AuthenticatedUser,
  studentId: string
): Promise<StudentRecordRow> {
  const result = await query<StudentRecordRow>(
    `${STUDENT_SELECT} WHERE u.id = $1 AND u.role = 'Student' LIMIT 1`,
    [studentId]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'الطالب غير موجود.');
  }

  const student = result.rows[0];

  if (actor.role === 'Student' && actor.id !== studentId) {
    throw new AppError(403, 'لا يمكنك عرض بيانات طالب آخر.');
  }

  if (actor.role === 'Teacher' && student.teacher_id !== actor.id) {
    throw new AppError(403, 'هذا الطالب غير مسند إليك.');
  }

  if (actor.role === 'Supervisor') {
    if (!student.teacher_id) {
      throw new AppError(403, 'هذا الطالب غير مسند إلى معلمة تحت إشرافك.');
    }
    const supCheck = await query<{ allowed: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM supervisor_teachers
         WHERE supervisor_id = $1 AND teacher_id = $2
       ) AS allowed`,
      [actor.id, student.teacher_id]
    );
    if (!supCheck.rows[0]?.allowed) {
      throw new AppError(403, 'ليس لديك صلاحية للوصول إلى ملف هذا الطالب.');
    }
  }

  return student;
}

export async function listStudents(
  actor: AuthenticatedUser,
  filters: ListStudentsQuery
): Promise<{
  students: StudentRecordRow[];
  grouped?: Array<{
    circle_system_id: number | null;
    circle_system_name: string;
    session_mode: 'Individual' | 'Group' | null;
    sessions_per_month: number;
    students: StudentRecordRow[];
  }>;
}> {
  const conditions: string[] = [`u.role = 'Student'`];
  const params: unknown[] = [];

  if (actor.role === 'Teacher') {
    params.push(actor.id);
    conditions.push(`sp.teacher_id = $${params.length}`);
  } else if (actor.role === 'Supervisor') {
    if (filters.teacher_id) {
      const check = await query<{ allowed: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM supervisor_teachers
           WHERE supervisor_id = $1 AND teacher_id = $2
         ) AS allowed`,
        [actor.id, filters.teacher_id]
      );
      if (!check.rows[0]?.allowed) {
        throw new AppError(403, 'هذه المعلمة ليست ضمن نطاق إشرافك.');
      }
    }
    params.push(actor.id);
    conditions.push(
      `sp.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${params.length})`
    );
  }

  if (filters.teacher_id && actor.role !== 'Teacher') {
    params.push(filters.teacher_id);
    conditions.push(`sp.teacher_id = $${params.length}`);
  }

  if (filters.circle_system_id) {
    params.push(filters.circle_system_id);
    conditions.push(`sp.circle_system_id = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(u.full_name ILIKE ${p} OR u.email ILIKE ${p} OR u.phone ILIKE ${p} OR sp.guardian_phone ILIKE ${p})`
    );
  }

  const result = await query<StudentRecordRow>(
    `${STUDENT_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY cs.sessions_per_month ASC NULLS LAST, u.full_name ASC`,
    params
  );

  const students = result.rows;

  if (filters.groupBy !== 'circle_system') {
    return { students };
  }

  const groupsMap = new Map<
    string,
    {
      circle_system_id: number | null;
      circle_system_name: string;
      session_mode: 'Individual' | 'Group' | null;
      sessions_per_month: number;
      students: StudentRecordRow[];
    }
  >();

  for (const s of students) {
    const key = String(s.circle_system_id ?? 'unassigned');
    let group = groupsMap.get(key);
    if (!group) {
      group = {
        circle_system_id: s.circle_system_id,
        circle_system_name: s.circle_system_name ?? 'غير محدد',
        session_mode: s.session_mode ?? null,
        sessions_per_month: s.sessions_per_month ?? 0,
        students: []
      };
      groupsMap.set(key, group);
    }
    group.students.push(s);
  }

  return {
    students,
    grouped: Array.from(groupsMap.values())
  };
}

export async function getStudentDashboard(
  actor: AuthenticatedUser,
  filters: StudentDashboardQuery
): Promise<StudentDashboardSummary> {
  const targetStudentId =
    actor.role === 'Student' ? actor.id : filters.student_id;

  if (!targetStudentId) {
    throw new AppError(400, 'يرجى تحديد معرف الطالب.');
  }

  const student = await assertCanAccessStudent(actor, targetStudentId);

  const now = new Date();
  let month = filters.month ?? now.getUTCMonth() + 1;
  let year = filters.year ?? now.getUTCFullYear();

  const activePeriodsRes = await query<{ month: number; year: number; count: number }>(
    `SELECT EXTRACT(MONTH FROM session_date)::int AS month,
            EXTRACT(YEAR FROM session_date)::int AS year,
            COUNT(*)::int AS count
     FROM schedules
     WHERE student_id = $1 AND approval_status = 'Approved'
     GROUP BY year, month
     ORDER BY year ASC, month ASC`,
    [targetStudentId]
  );

  // If caller did not specify a month/year and the current month has 0 approved sessions,
  // auto-select the earliest active period that has approved schedules so the student sees them immediately.
  if (!filters.month && !filters.year && activePeriodsRes.rows.length > 0) {
    const hasCurrent = activePeriodsRes.rows.some((p) => p.month === month && p.year === year);
    if (!hasCurrent) {
      const upcoming =
        activePeriodsRes.rows.find(
          (p) => p.year > year || (p.year === year && p.month >= month)
        ) ?? activePeriodsRes.rows[0];
      month = upcoming.month;
      year = upcoming.year;
    }
  }

  const [scheduleStatsRes, reportStatsRes, recentReportsRes] = await Promise.all([
    query<{
      scheduled: string;
      completed: string;
      absent: string;
      cancelled: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'Scheduled')::text AS scheduled,
         COUNT(*) FILTER (WHERE status = 'Completed')::text AS completed,
         COUNT(*) FILTER (WHERE status = 'Absent')::text AS absent,
         COUNT(*) FILTER (WHERE status = 'Cancelled')::text AS cancelled
       FROM schedules
       WHERE student_id = $1
         AND approval_status = 'Approved'
         AND EXTRACT(MONTH FROM session_date) = $2
         AND EXTRACT(YEAR FROM session_date) = $3`,
      [targetStudentId, month, year]
    ),
    query<{
      total_attendance: string;
      total_absence: string;
      reports_count: string;
    }>(
      `SELECT
         COALESCE(SUM(attendance_count), 0)::text AS total_attendance,
         COALESCE(SUM(absence_count), 0)::text AS total_absence,
         COUNT(*)::text AS reports_count
       FROM reports
       WHERE target_user_id = $1 AND type = 'Student_Progress'`,
      [targetStudentId]
    ),
    query<{
      id: number;
      author_name: string;
      attendance_count: number;
      absence_count: number;
      memorized_amount: string | null;
      recited_amount: string | null;
      notes: string | null;
      is_reviewed: boolean;
      student_seen_at: Date | null;
      created_at: Date;
    }>(
      `SELECT r.id,
              a.full_name AS author_name,
              r.attendance_count,
              r.absence_count,
              r.memorized_amount,
              r.recited_amount,
              r.notes,
              r.is_reviewed,
              r.student_seen_at,
              r.created_at
       FROM reports r
       INNER JOIN users a ON a.id = r.author_id
       WHERE r.target_user_id = $1 AND r.type = 'Student_Progress'
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [targetStudentId]
    )
  ]);

  const sRow = scheduleStatsRes.rows[0];
  const completed = Number(sRow?.completed ?? '0');
  const targetSessions = student.sessions_per_month ?? 0;
  const completionPercentage =
    targetSessions > 0 ? Math.min(100, Math.round((completed / targetSessions) * 100)) : 0;

  const rRow = reportStatsRes.rows[0];
  const latestReport = recentReportsRes.rows[0];

  return {
    student,
    period: { month, year },
    active_periods: activePeriodsRes.rows,
    schedule_stats: {
      scheduled: Number(sRow?.scheduled ?? '0'),
      completed,
      absent: Number(sRow?.absent ?? '0'),
      cancelled: Number(sRow?.cancelled ?? '0'),
      target_sessions_per_month: targetSessions,
      completion_percentage: completionPercentage
    },
    progress_stats: {
      total_attendance: Number(rRow?.total_attendance ?? '0'),
      total_absence: Number(rRow?.total_absence ?? '0'),
      latest_memorized_amount: latestReport?.memorized_amount ?? null,
      latest_recited_amount: latestReport?.recited_amount ?? null,
      reports_count: Number(rRow?.reports_count ?? '0')
    },
    recent_reports: recentReportsRes.rows
  };
}

export async function getStudentById(
  actor: AuthenticatedUser,
  studentId: string
): Promise<StudentDashboardSummary> {
  return getStudentDashboard(actor, { student_id: studentId });
}

export async function updateStudentFull(
  actor: AuthenticatedUser,
  studentId: string,
  input: UpdateStudentFullInput
): Promise<StudentRecordRow> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const currentRes = await client.query<{
      id: string;
      full_name: string;
      email: string;
      phone: string;
      status: AccountStatus;
      circle_system_id: number | null;
      teacher_id: string | null;
    }>(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status,
              sp.circle_system_id, sp.teacher_id
       FROM users u
       INNER JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1 AND u.role = 'Student'
       LIMIT 1`,
      [studentId]
    );

    if (currentRes.rows.length === 0) {
      throw new AppError(404, 'الطالب غير موجود.');
    }

    const current = currentRes.rows[0];

    if (input.email && isProtectedOwnerEmail(input.email)) {
      throw new AppError(403, 'لا يمكن استخدام البريد الإلكتروني للمالك الرئيسي.');
    }

    if (input.email || input.phone) {
      const conflict = await client.query<{ id: string }>(
        `SELECT id FROM users
         WHERE id <> $1 AND (
           ($2::text IS NOT NULL AND LOWER(email) = LOWER($2))
           OR ($3::text IS NOT NULL AND phone = $3)
         )
         LIMIT 1`,
        [studentId, input.email ?? null, input.phone ?? null]
      );
      if (conflict.rows.length > 0) {
        throw new AppError(409, 'البريد الإلكتروني أو رقم الهاتف مستخدم لحساب آخر.');
      }
    }

    if (input.circle_system_id) {
      const cs = await client.query<{ id: number }>(
        `SELECT id FROM circle_systems WHERE id = $1 LIMIT 1`,
        [input.circle_system_id]
      );
      if (cs.rows.length === 0) {
        throw new AppError(400, 'نظام الحلقة غير موجود.');
      }
    }

    if (input.teacher_id) {
      const teacher = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE id = $1 AND role = 'Teacher' AND status = 'Approved' LIMIT 1`,
        [input.teacher_id]
      );
      if (teacher.rows.length === 0) {
        throw new AppError(400, 'المعلمة المحددة غير موجودة أو غير معتمدة.');
      }
    }

    const newPasswordHash = input.password
      ? await bcrypt.hash(input.password, 12)
      : null;

    await client.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           password_hash = COALESCE($4, password_hash),
           gender = COALESCE($5, gender),
           age = CASE WHEN $6::boolean THEN $7 ELSE age END,
           status = COALESCE($8, status),
           updated_at = NOW()
       WHERE id = $9`,
      [
        input.full_name ?? null,
        input.email ?? null,
        input.phone ?? null,
        newPasswordHash,
        input.gender ?? null,
        input.age !== undefined,
        input.age ?? null,
        input.status ?? null,
        studentId
      ]
    );

    await client.query(
      `UPDATE student_profiles
       SET guardian_phone = COALESCE($1, guardian_phone),
           circle_system_id = CASE WHEN $2::boolean THEN $3 ELSE circle_system_id END,
           teacher_id = CASE WHEN $4::boolean THEN $5 ELSE teacher_id END,
           current_level = COALESCE($6, current_level),
           updated_at = NOW()
       WHERE user_id = $7`,
      [
        input.guardian_phone ?? null,
        input.circle_system_id !== undefined,
        input.circle_system_id ?? null,
        input.teacher_id !== undefined,
        input.teacher_id ?? null,
        input.current_level ?? null,
        studentId
      ]
    );

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'STUDENT_PROFILE_UPDATED',
        targetTable: 'student_profiles',
        targetId: studentId,
        details: {
          before: {
            circle_system_id: current.circle_system_id,
            teacher_id: current.teacher_id,
            status: current.status
          },
          password_changed: Boolean(input.password),
          changes: { ...input, password: input.password ? '[REDACTED]' : undefined }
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

  return assertCanAccessStudent(actor, studentId);
}
