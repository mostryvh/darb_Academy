import { getClient, query } from '../../config/db';
import { sendAdminAlertEmail } from '../../config/mailer';
import { AuthenticatedUser } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import { dispatchBulkNotifications, dispatchNotification } from '../notifications/notifications.service';
import {
  CreateRequestInput,
  ListRequestsQuery,
  ReviewRequestInput
} from './requests.validation';

export type RequestType = 'Add_Student' | 'Remove_Student' | 'Change_Circle';
export type RequestStatus = 'Pending' | 'Approved' | 'Rejected';

export interface RequestViewRow {
  id: number;
  teacher_id: string;
  teacher_name: string;
  student_id: string;
  student_name: string;
  request_type: RequestType;
  current_circle_system_id: number | null;
  current_circle_system_name: string | null;
  current_circle_session_mode: 'Individual' | 'Group' | null;
  current_circle_sessions_per_month: number | null;
  requested_circle_system_id: number | null;
  requested_circle_system_name: string | null;
  requested_circle_session_mode: 'Individual' | 'Group' | null;
  requested_circle_sessions_per_month: number | null;
  reason: string | null;
  status: RequestStatus;
  reviewed_by: string | null;
  reviewer_name: string | null;
  admin_notes: string | null;
  created_at: Date;
  reviewed_at: Date | null;
}

const REQUEST_RETENTION_DAYS = 30;

const REQUEST_SELECT = `
  SELECT r.id,
         r.teacher_id,
         t.full_name AS teacher_name,
         r.student_id,
         s.full_name AS student_name,
         r.request_type,
         sp.circle_system_id AS current_circle_system_id,
         cur_cs.name AS current_circle_system_name,
         cur_cs.session_mode AS current_circle_session_mode,
         cur_cs.sessions_per_month AS current_circle_sessions_per_month,
         r.requested_circle_system_id,
         req_cs.name AS requested_circle_system_name,
         req_cs.session_mode AS requested_circle_session_mode,
         req_cs.sessions_per_month AS requested_circle_sessions_per_month,
         r.reason,
         r.status,
         r.reviewed_by,
         rev.full_name AS reviewer_name,
         r.admin_notes,
         r.created_at,
         r.reviewed_at
  FROM requests r
  INNER JOIN users t ON t.id = r.teacher_id
  INNER JOIN users s ON s.id = r.student_id
  LEFT JOIN student_profiles sp ON sp.user_id = r.student_id
  LEFT JOIN circle_systems cur_cs ON cur_cs.id = sp.circle_system_id
  LEFT JOIN circle_systems req_cs ON req_cs.id = r.requested_circle_system_id
  LEFT JOIN users rev ON rev.id = r.reviewed_by
`;

export async function cleanupExpiredProcessedRequests(): Promise<number> {
  const result = await query<{ id: number }>(
    `DELETE FROM requests
     WHERE status IN ('Approved', 'Rejected')
       AND COALESCE(reviewed_at, created_at) < NOW() - ($1::int * INTERVAL '1 day')
     RETURNING id`,
    [REQUEST_RETENTION_DAYS]
  );
  return result.rowCount ?? result.rows.length;
}

export async function listStudentsDirectory(actor: AuthenticatedUser): Promise<
  Array<{
    id: string;
    full_name: string;
    circle_system_id: number | null;
    circle_system_name: string | null;
    session_mode: 'Individual' | 'Group' | null;
    sessions_per_month: number | null;
    is_assigned_to_me: boolean;
  }>
> {
  const result = await query<{
    id: string;
    full_name: string;
    circle_system_id: number | null;
    circle_system_name: string | null;
    session_mode: 'Individual' | 'Group' | null;
    sessions_per_month: number | null;
    teacher_id: string | null;
  }>(
    `SELECT u.id,
            u.full_name,
            sp.circle_system_id,
            cs.name AS circle_system_name,
            cs.session_mode,
            cs.sessions_per_month,
            sp.teacher_id
     FROM users u
     INNER JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
     WHERE u.role = 'Student' AND u.status = 'Approved'
     ORDER BY u.full_name ASC`
  );

  return result.rows.map((row) => ({
    id: row.id,
    full_name: row.full_name,
    circle_system_id: row.circle_system_id,
    circle_system_name: row.circle_system_name,
    session_mode: row.session_mode,
    sessions_per_month: row.sessions_per_month,
    is_assigned_to_me: row.teacher_id === actor.id
  }));
}

export async function listRequests(
  actor: AuthenticatedUser,
  filters: ListRequestsQuery
): Promise<RequestViewRow[]> {
  await cleanupExpiredProcessedRequests();

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Teacher') {
    params.push(actor.id);
    conditions.push(`r.teacher_id = $${params.length}`);
  } else if (actor.role === 'Student') {
    params.push(actor.id);
    conditions.push(`r.student_id = $${params.length}`);
  } else if (actor.role === 'Supervisor') {
    params.push(actor.id);
    conditions.push(
      `r.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${params.length})`
    );
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`r.status = $${params.length}`);
  }

  if (filters.request_type) {
    params.push(filters.request_type);
    conditions.push(`r.request_type = $${params.length}`);
  }

  if (filters.teacher_id && actor.role !== 'Teacher') {
    params.push(filters.teacher_id);
    conditions.push(`r.teacher_id = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query<RequestViewRow>(
    `${REQUEST_SELECT}
     ${whereClause}
     ORDER BY r.created_at DESC`,
    params
  );

  return result.rows;
}

export async function createRequest(
  actor: AuthenticatedUser,
  input: CreateRequestInput
): Promise<RequestViewRow> {
  const teacherId = actor.role === 'Teacher' ? actor.id : input.teacher_id;
  if (!teacherId) {
    throw new AppError(400, 'يرجى تحديد معرف المعلمة.');
  }

  const [teacherRes, studentRes] = await Promise.all([
    query<{ id: string; full_name: string; role: string; status: string }>(
      `SELECT id, full_name, role, status FROM users WHERE id = $1 LIMIT 1`,
      [teacherId]
    ),
    query<{
      id: string;
      full_name: string;
      role: string;
      status: string;
      teacher_id: string | null;
      circle_system_id: number | null;
    }>(
      `SELECT u.id, u.full_name, u.role, u.status, sp.teacher_id, sp.circle_system_id
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1
       LIMIT 1`,
      [input.student_id]
    )
  ]);

  if (
    teacherRes.rows.length === 0 ||
    teacherRes.rows[0].role !== 'Teacher' ||
    teacherRes.rows[0].status !== 'Approved'
  ) {
    throw new AppError(400, 'المعلمة غير موجودة أو غير معتمدة.');
  }

  if (
    studentRes.rows.length === 0 ||
    studentRes.rows[0].role !== 'Student' ||
    studentRes.rows[0].status !== 'Approved'
  ) {
    throw new AppError(400, 'الطالب غير موجود أو غير معتمد.');
  }

  const student = studentRes.rows[0];
  const teacher = teacherRes.rows[0];

  if (input.request_type === 'Remove_Student' && student.teacher_id !== teacherId) {
    throw new AppError(400, 'الطالب غير مسند حالياً إلى هذه المعلمة.');
  }

  if (input.request_type === 'Add_Student' && student.teacher_id === teacherId) {
    throw new AppError(400, 'الطالب مسند بالفعل إلى هذه المعلمة.');
  }

  let requestedCircleName: string | null = null;
  if (input.request_type === 'Change_Circle') {
    if (actor.role !== 'SuperAdmin' && student.teacher_id !== teacherId) {
      throw new AppError(403, 'لا يمكنك طلب تغيير نظام حلقة لطالب غير مسند إليك.');
    }
    const targetCircleRes = await query<{
      id: number;
      name: string;
      sessions_per_month: number;
      session_mode: string;
    }>(
      `SELECT id, name, sessions_per_month, session_mode
       FROM circle_systems
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [input.requested_circle_system_id]
    );
    if (targetCircleRes.rows.length === 0) {
      throw new AppError(400, 'نظام الحلقة الجديد غير موجود أو معطل.');
    }
    if (student.circle_system_id === input.requested_circle_system_id) {
      throw new AppError(400, 'الطالب مسجل بالفعل على نفس نظام الحلقة المحدد.');
    }
    requestedCircleName = targetCircleRes.rows[0].name;
  }

  const duplicatePending = await query<{ id: number }>(
    `SELECT id FROM requests
     WHERE teacher_id = $1 AND student_id = $2 AND request_type = $3 AND status = 'Pending'
     LIMIT 1`,
    [teacherId, input.student_id, input.request_type]
  );

  if (duplicatePending.rows.length > 0) {
    throw new AppError(409, 'يوجد طلب معلق مسبقاً بنفس التفاصيل.');
  }

  const inserted = await query<{ id: number }>(
    `INSERT INTO requests (teacher_id, student_id, request_type, requested_circle_system_id, reason)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      teacherId,
      input.student_id,
      input.request_type,
      input.request_type === 'Change_Circle' ? input.requested_circle_system_id ?? null : null,
      input.reason
    ]
  );

  const requestId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'TEACHER_REQUEST_CREATED',
    targetTable: 'requests',
    targetId: String(requestId),
    details: {
      teacher_id: teacherId,
      student_id: input.student_id,
      request_type: input.request_type,
      ...(input.requested_circle_system_id
        ? { requested_circle_system_id: input.requested_circle_system_id }
        : {})
    }
  });

  const actionLabel =
    input.request_type === 'Add_Student'
      ? 'طلب إضافة طالب'
      : input.request_type === 'Remove_Student'
        ? 'طلب إزالة طالب'
        : `طلب تغيير نظام حلقة إلى (${requestedCircleName ?? ''})`;

  const adminsRes = await query<{ id: string }>(
    `SELECT id FROM users WHERE role = 'SuperAdmin' AND status = 'Approved' AND id <> $1`,
    [actor.id]
  );
  await dispatchBulkNotifications(
    adminsRes.rows.map((a) => a.id),
    {
      title: `${actionLabel} - ${teacher.full_name}`,
      body: `قدمت المعلمة ${teacher.full_name} ${actionLabel} للطالب ${student.full_name}.`,
      type: 'Request',
      referenceId: requestId
    }
  );

  await sendAdminAlertEmail(
    `${actionLabel} - ${teacher.full_name}`,
    `<p>قدمت المعلمة <strong>${teacher.full_name}</strong> ${actionLabel}: <strong>${student.full_name}</strong></p><p>السبب: ${input.reason}</p>`,
    `قدمت المعلمة ${teacher.full_name} ${actionLabel}: ${student.full_name}. السبب: ${input.reason}`
  );

  const fullRow = await query<RequestViewRow>(
    `${REQUEST_SELECT} WHERE r.id = $1 LIMIT 1`,
    [requestId]
  );

  return fullRow.rows[0];
}

export async function reviewRequest(
  actor: AuthenticatedUser,
  requestId: number,
  input: ReviewRequestInput
): Promise<RequestViewRow> {
  const client = await getClient();
  let reqRow: {
    id: number;
    teacher_id: string;
    student_id: string;
    request_type: RequestType;
    requested_circle_system_id: number | null;
    status: RequestStatus;
  };

  try {
    await client.query('BEGIN');

    const existing = await client.query<typeof reqRow>(
      `SELECT id, teacher_id, student_id, request_type, requested_circle_system_id, status
       FROM requests
       WHERE id = $1
       FOR UPDATE`,
      [requestId]
    );

    if (existing.rows.length === 0) {
      throw new AppError(404, 'الطلب غير موجود.');
    }

    reqRow = existing.rows[0];

    if (reqRow.status !== 'Pending') {
      throw new AppError(400, 'تمت مراجعة هذا الطلب مسبقاً.');
    }

    if (input.status === 'Approved') {
      if (reqRow.request_type === 'Add_Student') {
        await client.query(
          `UPDATE student_profiles
           SET teacher_id = $1, updated_at = NOW()
           WHERE user_id = $2`,
          [reqRow.teacher_id, reqRow.student_id]
        );
      } else if (reqRow.request_type === 'Remove_Student') {
        await client.query(
          `UPDATE student_profiles
           SET teacher_id = NULL, updated_at = NOW()
           WHERE user_id = $1 AND teacher_id = $2`,
          [reqRow.student_id, reqRow.teacher_id]
        );
      } else if (reqRow.request_type === 'Change_Circle') {
        if (!reqRow.requested_circle_system_id) {
          throw new AppError(400, 'معرف نظام الحلقة المطلوب غير موجود بالطلب.');
        }
        await client.query(
          `UPDATE student_profiles
           SET circle_system_id = $1, updated_at = NOW()
           WHERE user_id = $2`,
          [reqRow.requested_circle_system_id, reqRow.student_id]
        );
      }
    }

    await client.query(
      `UPDATE requests
       SET status = $1,
           reviewed_by = $2,
           admin_notes = COALESCE($3, admin_notes),
           reviewed_at = NOW()
       WHERE id = $4`,
      [input.status, actor.id, input.admin_notes ?? null, requestId]
    );

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'TEACHER_REQUEST_REVIEWED',
        targetTable: 'requests',
        targetId: String(requestId),
        details: {
          request_type: reqRow.request_type,
          teacher_id: reqRow.teacher_id,
          student_id: reqRow.student_id,
          requested_circle_system_id: reqRow.requested_circle_system_id,
          decision: input.status,
          ...(input.admin_notes ? { admin_notes: input.admin_notes } : {})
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

  const typeMsg =
    reqRow.request_type === 'Change_Circle'
      ? 'تغيير نظام الحلقة'
      : 'تعديل قائمة طلابك';

  await dispatchNotification({
    userId: reqRow.teacher_id,
    title: input.status === 'Approved' ? 'تمت الموافقة على طلبك' : 'تم رفض طلبك',
    body:
      input.status === 'Approved'
        ? `تم اعتماد طلب ${typeMsg} من قبل الإدارة.`
        : `تم رفض طلب ${typeMsg} من قبل الإدارة.`,
    type: 'Request',
    referenceId: requestId
  });

  if (input.status === 'Approved' && reqRow.request_type === 'Change_Circle') {
    await dispatchNotification({
      userId: reqRow.student_id,
      title: 'تم تحديث نظام الحلقة',
      body: 'تمت الموافقة على تغيير نظام الحلقة الخاص بك بناءً على طلب المعلمة.',
      type: 'Request',
      referenceId: requestId
    });
  }

  const fullRow = await query<RequestViewRow>(
    `${REQUEST_SELECT} WHERE r.id = $1 LIMIT 1`,
    [requestId]
  );

  return fullRow.rows[0];
}

export async function deleteRequest(actor: AuthenticatedUser, requestId: number): Promise<void> {
  const deleted = await query<{
    id: number;
    teacher_id: string;
    student_id: string;
    request_type: RequestType;
    status: RequestStatus;
  }>(
    `DELETE FROM requests
     WHERE id = $1
     RETURNING id, teacher_id, student_id, request_type, status`,
    [requestId]
  );

  if (deleted.rows.length === 0) {
    throw new AppError(404, 'الطلب غير موجود.');
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'TEACHER_REQUEST_DELETED',
    targetTable: 'requests',
    targetId: String(requestId),
    details: deleted.rows[0]
  });
}
