import { query } from '../../config/db';
import { sendAdminAlertEmail } from '../../config/mailer';
import { AuthenticatedUser, UserRole } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import { dispatchBulkNotifications, dispatchNotification } from '../notifications/notifications.service';
import {
  CreateComplaintInput,
  ForwardComplaintInput,
  ListComplaintsQuery,
  ReplyComplaintInput
} from './complaints.validation';

export type ComplaintTargetRole = 'SuperAdmin' | 'Student' | 'Teacher' | 'Supervisor';
export type ComplaintStatus = 'Open' | 'Replied' | 'Closed';

export interface ComplaintViewRow {
  id: number;
  complainant_id: string;
  complainant_name: string;
  target_user_id: string;
  target_user_name: string;
  target_role: ComplaintTargetRole;
  message: string;
  edited_message?: string | null;
  is_forwarded_to_target: boolean;
  forwarded_by: string | null;
  forwarded_at: Date | null;
  status: ComplaintStatus;
  admin_reply: string | null;
  replied_by: string | null;
  created_at: Date;
  replied_at: Date | null;
}

const COMPLAINT_ADMIN_SELECT = `
  SELECT c.id,
         c.complainant_id,
         comp.full_name AS complainant_name,
         c.target_user_id,
         targ.full_name AS target_user_name,
         c.target_role,
         c.message,
         c.edited_message,
         c.is_forwarded_to_target,
         c.forwarded_by,
         c.forwarded_at,
         c.status,
         c.admin_reply,
         c.replied_by,
         c.created_at,
         c.replied_at
  FROM complaints c
  INNER JOIN users comp ON comp.id = c.complainant_id
  INNER JOIN users targ ON targ.id = c.target_user_id
`;

const COMPLAINT_NON_ADMIN_SELECT = `
  SELECT c.id,
         c.complainant_id,
         comp.full_name AS complainant_name,
         c.target_user_id,
         targ.full_name AS target_user_name,
         c.target_role,
         CASE
           WHEN c.complainant_id = $1 THEN c.message
           ELSE COALESCE(c.edited_message, c.message)
         END AS message,
         c.is_forwarded_to_target,
         c.forwarded_by,
         c.forwarded_at,
         c.status,
         c.admin_reply,
         c.replied_by,
         c.created_at,
         c.replied_at
  FROM complaints c
  INNER JOIN users comp ON comp.id = c.complainant_id
  INNER JOIN users targ ON targ.id = c.target_user_id
`;

export async function listComplaintTargets(
  actor: AuthenticatedUser
): Promise<Array<{ id: string; full_name: string; role: ComplaintTargetRole }>> {
  if (actor.role === 'SuperAdmin') {
    const res = await query<{ id: string; full_name: string; role: ComplaintTargetRole }>(
      `SELECT id, full_name, role
       FROM users
       WHERE status = 'Approved' AND role IN ('Student', 'Teacher', 'Supervisor')
       ORDER BY role ASC, full_name ASC`
    );
    return res.rows;
  }

  if (actor.role === 'Student') {
    const res = await query<{ id: string; full_name: string; role: ComplaintTargetRole }>(
      `SELECT DISTINCT u.id, u.full_name, u.role
       FROM users u
       WHERE u.status = 'Approved'
         AND (
           u.role = 'SuperAdmin'
           OR u.id IN (SELECT teacher_id FROM student_profiles WHERE user_id = $1 AND teacher_id IS NOT NULL)
           OR u.id IN (
             SELECT st.supervisor_id
             FROM supervisor_teachers st
             INNER JOIN student_profiles sp ON sp.teacher_id = st.teacher_id
             WHERE sp.user_id = $1
           )
         )
       ORDER BY u.role ASC, u.full_name ASC`,
      [actor.id]
    );
    return res.rows;
  }

  if (actor.role === 'Teacher') {
    const res = await query<{ id: string; full_name: string; role: ComplaintTargetRole }>(
      `SELECT DISTINCT u.id, u.full_name, u.role
       FROM users u
       WHERE u.status = 'Approved'
         AND (
           u.role = 'SuperAdmin'
           OR u.id IN (SELECT user_id FROM student_profiles WHERE teacher_id = $1)
           OR u.id IN (SELECT supervisor_id FROM supervisor_teachers WHERE teacher_id = $1)
         )
       ORDER BY u.role ASC, u.full_name ASC`,
      [actor.id]
    );
    return res.rows;
  }

  // Supervisor
  const res = await query<{ id: string; full_name: string; role: ComplaintTargetRole }>(
    `SELECT DISTINCT u.id, u.full_name, u.role
     FROM users u
     WHERE u.status = 'Approved'
       AND (
         u.role = 'SuperAdmin'
         OR u.id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $1)
         OR u.id IN (
           SELECT sp.user_id
           FROM student_profiles sp
           INNER JOIN supervisor_teachers st ON st.teacher_id = sp.teacher_id
           WHERE st.supervisor_id = $1
         )
       )
     ORDER BY u.role ASC, u.full_name ASC`,
    [actor.id]
  );
  return res.rows;
}

export async function listComplaints(
  actor: AuthenticatedUser,
  filters: ListComplaintsQuery
): Promise<ComplaintViewRow[]> {
  if (actor.role === 'SuperAdmin') {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.target_role) {
      params.push(filters.target_role);
      conditions.push(`c.target_role = $${params.length}`);
    }

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`c.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query<ComplaintViewRow>(
      `${COMPLAINT_ADMIN_SELECT}
       ${whereClause}
       ORDER BY c.created_at DESC`,
      params
    );
    return result.rows;
  }

  // Non-admin moderation gate:
  // Complainant sees own submitted complaints; target sees ONLY complaints with is_forwarded_to_target = TRUE
  const conditions: string[] = [
    `(c.complainant_id = $1 OR (c.target_user_id = $1 AND c.is_forwarded_to_target = TRUE))`
  ];
  const params: unknown[] = [actor.id];

  if (filters.target_role) {
    params.push(filters.target_role);
    conditions.push(`c.target_role = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`c.status = $${params.length}`);
  }

  const result = await query<ComplaintViewRow>(
    `${COMPLAINT_NON_ADMIN_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY c.created_at DESC`,
    params
  );

  return result.rows;
}

export async function createComplaint(
  actor: AuthenticatedUser,
  input: CreateComplaintInput
): Promise<ComplaintViewRow> {
  let target: { id: string; full_name: string; role: UserRole };

  if (!input.target_user_id) {
    const adminRes = await query<{ id: string; full_name: string; role: UserRole }>(
      `SELECT id, full_name, role
       FROM users
       WHERE role = 'SuperAdmin' AND status = 'Approved'
       ORDER BY created_at ASC
       LIMIT 1`
    );
    if (adminRes.rows.length === 0) {
      throw new AppError(404, 'لا يوجد حساب إدارة متاح لاستلام الشكوى حالياً.');
    }
    target = adminRes.rows[0];
  } else {
    if (input.target_user_id === actor.id) {
      throw new AppError(400, 'لا يمكنك تقديم شكوى ضد نفسك.');
    }

    const targetRes = await query<{ id: string; full_name: string; role: UserRole }>(
      `SELECT id, full_name, role FROM users WHERE id = $1 LIMIT 1`,
      [input.target_user_id]
    );

    if (targetRes.rows.length === 0) {
      throw new AppError(404, 'المستخدم المستهدف غير موجود.');
    }
    target = targetRes.rows[0];
  }

  const isToAdmin = target.role === 'SuperAdmin';

  const inserted = await query<{ id: number }>(
    `INSERT INTO complaints (complainant_id, target_user_id, target_role, message, is_forwarded_to_target)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [actor.id, target.id, target.role, input.message, isToAdmin]
  );

  const complaintId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'COMPLAINT_CREATED',
    targetTable: 'complaints',
    targetId: String(complaintId),
    details: {
      target_user_id: target.id,
      target_role: target.role
    }
  });

  const adminsRes = await query<{ id: string }>(
    `SELECT id FROM users WHERE role = 'SuperAdmin' AND status = 'Approved' AND id <> $1`,
    [actor.id]
  );
  await dispatchBulkNotifications(
    adminsRes.rows.map((a) => a.id),
    {
      title: `شكوى جديدة من ${actor.fullName}`,
      body: input.message.slice(0, 140),
      type: 'Complaint_New',
      referenceId: complaintId
    }
  );

  await sendAdminAlertEmail(
    `شكوى جديدة (${target.role}) - ${target.full_name}`,
    `<p>قدم <strong>${actor.fullName}</strong> شكوى جديدة موجهة إلى <strong>${target.full_name}</strong> (${target.role}).</p><p>${input.message}</p>`,
    `شكوى جديدة من ${actor.fullName} ضد ${target.full_name} (${target.role}): ${input.message}`
  );

  const fullRow = await query<ComplaintViewRow>(
    `${COMPLAINT_NON_ADMIN_SELECT} WHERE c.id = $2 LIMIT 1`,
    [actor.id, complaintId]
  );

  return fullRow.rows[0];
}

export async function forwardComplaint(
  actor: AuthenticatedUser,
  complaintId: number,
  input: ForwardComplaintInput
): Promise<ComplaintViewRow> {
  const existing = await query<{
    id: number;
    target_user_id: string;
    is_forwarded_to_target: boolean;
  }>(`SELECT id, target_user_id, is_forwarded_to_target FROM complaints WHERE id = $1 LIMIT 1`, [
    complaintId
  ]);

  if (existing.rows.length === 0) {
    throw new AppError(404, 'الشكوى غير موجودة.');
  }

  await query(
    `UPDATE complaints
     SET edited_message = COALESCE($1, edited_message),
         is_forwarded_to_target = TRUE,
         forwarded_by = $2,
         forwarded_at = NOW()
     WHERE id = $3`,
    [input.edited_message ?? null, actor.id, complaintId]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'COMPLAINT_FORWARDED',
    targetTable: 'complaints',
    targetId: String(complaintId),
    details: {
      edited: Boolean(input.edited_message),
      target_user_id: existing.rows[0].target_user_id
    }
  });

  await dispatchNotification({
    userId: existing.rows[0].target_user_id,
    title: 'تنبيه إداري معتمد',
    body: 'قامت الإدارة بتوجيه ملاحظة/شكوى معتمدة لمراجعتها.',
    type: 'Complaint_Forwarded',
    referenceId: complaintId
  });

  const updated = await query<ComplaintViewRow>(
    `${COMPLAINT_ADMIN_SELECT} WHERE c.id = $1 LIMIT 1`,
    [complaintId]
  );

  return updated.rows[0];
}

export async function replyComplaint(
  actor: AuthenticatedUser,
  complaintId: number,
  input: ReplyComplaintInput
): Promise<ComplaintViewRow> {
  const existing = await query<{
    id: number;
    complainant_id: string;
    admin_reply: string | null;
    status: ComplaintStatus;
  }>(`SELECT id, complainant_id, admin_reply, status FROM complaints WHERE id = $1 LIMIT 1`, [
    complaintId
  ]);

  if (existing.rows.length === 0) {
    throw new AppError(404, 'الشكوى غير موجودة.');
  }

  const current = existing.rows[0];
  const isEditingExistingReply =
    Boolean(current.admin_reply && current.admin_reply.trim().length > 0) ||
    current.status === 'Replied' ||
    current.status === 'Closed';

  await query(
    `UPDATE complaints
     SET admin_reply = $1,
         status = $2,
         replied_by = $3,
         replied_at = NOW()
     WHERE id = $4`,
    [input.admin_reply, input.status, actor.id, complaintId]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: isEditingExistingReply ? 'COMPLAINT_REPLY_UPDATED' : 'COMPLAINT_REPLIED',
    targetTable: 'complaints',
    targetId: String(complaintId),
    details: { status: input.status, edited_in_place: isEditingExistingReply }
  });

  if (!isEditingExistingReply) {
    await dispatchNotification({
      userId: current.complainant_id,
      title: 'رد الإدارة على شكواك',
      body: input.admin_reply.slice(0, 140),
      type: 'Complaint_Reply',
      referenceId: complaintId
    });
  }

  const updated = await query<ComplaintViewRow>(
    `${COMPLAINT_ADMIN_SELECT} WHERE c.id = $1 LIMIT 1`,
    [complaintId]
  );

  return updated.rows[0];
}

export async function deleteComplaint(
  actor: AuthenticatedUser,
  complaintId: number
): Promise<void> {
  const deleted = await query<{ id: number }>(
    `DELETE FROM complaints WHERE id = $1 RETURNING id`,
    [complaintId]
  );

  if (deleted.rows.length === 0) {
    throw new AppError(404, 'الشكوى غير موجودة.');
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'COMPLAINT_DELETED',
    targetTable: 'complaints',
    targetId: String(complaintId),
    details: null
  });
}
