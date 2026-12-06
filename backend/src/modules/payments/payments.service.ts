import fs from 'fs';
import path from 'path';
import { query } from '../../config/db';
import { sendAdminAlertEmail, sendEmail } from '../../config/mailer';
import { AuthenticatedUser } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import {
  dispatchBulkNotifications,
  dispatchNotification
} from '../notifications/notifications.service';
import {
  ListPaymentsQuery,
  RemindAllPaymentsInput,
  RemindPaymentInput,
  ReviewPaymentInput,
  SubmitPaymentInput,
  UpdateRejectedPaymentInput
} from './payments.validation';

export type PaymentStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ReceiptAttachment {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface PaymentViewRow {
  id: number;
  student_id: string;
  student_name: string;
  student_phone: string;
  guardian_phone: string;
  circle_system_name: string | null;
  sessions_per_month: number | null;
  session_mode: 'Individual' | 'Group' | null;
  teacher_id: string | null;
  teacher_name: string | null;
  billing_month: number;
  billing_year: number;
  amount: string | null;
  transfer_reference: string | null;
  student_notes: string | null;
  receipt_url: string;
  receipt_name: string;
  receipt_mime: string | null;
  receipt_size: number | null;
  status: PaymentStatus;
  reviewer_id: string | null;
  reviewer_name: string | null;
  reviewer_reply: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface StudentPaymentStatusEntry {
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  guardian_phone: string;
  circle_system_name: string | null;
  sessions_per_month: number | null;
  session_mode: 'Individual' | 'Group' | null;
  teacher_id: string | null;
  teacher_name: string | null;
  payment_status: 'Not_Submitted' | PaymentStatus;
  payment_id: number | null;
  amount: string | null;
  receipt_url: string | null;
  reviewer_reply: string | null;
  reviewed_at: Date | null;
}

export interface PaymentsOverviewResponse {
  period: { month: number; year: number };
  payments: PaymentViewRow[];
  current_month_payment?: PaymentViewRow | null;
  paid_students: StudentPaymentStatusEntry[];
  pending_students: StudentPaymentStatusEntry[];
  unpaid_students: StudentPaymentStatusEntry[];
  counts: {
    total_students: number;
    approved_count: number;
    pending_count: number;
    rejected_count: number;
    not_submitted_count: number;
    unpaid_count: number;
  };
}

const PAYMENT_SELECT = `
  SELECT p.id,
         p.student_id,
         st.full_name AS student_name,
         st.phone AS student_phone,
         COALESCE(sp.guardian_phone, '') AS guardian_phone,
         cs.name AS circle_system_name,
         cs.sessions_per_month,
         cs.session_mode,
         sp.teacher_id,
         t.full_name AS teacher_name,
         p.billing_month,
         p.billing_year,
         p.amount::text AS amount,
         p.transfer_reference,
         p.student_notes,
         p.receipt_url,
         p.receipt_name,
         p.receipt_mime,
         p.receipt_size,
         p.status,
         p.reviewer_id,
         rev.full_name AS reviewer_name,
         p.reviewer_reply,
         p.reviewed_at,
         p.created_at,
         p.updated_at
  FROM payments p
  INNER JOIN users st ON st.id = p.student_id
  LEFT JOIN student_profiles sp ON sp.user_id = p.student_id
  LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
  LEFT JOIN users t ON t.id = sp.teacher_id
  LEFT JOIN users rev ON rev.id = p.reviewer_id
`;

function removePaymentFileIfLocal(receiptUrl: string | null | undefined): void {
  if (!receiptUrl || !receiptUrl.startsWith('/uploads/payments/')) return;
  const resolved = path.resolve(
    process.cwd(),
    'uploads/payments',
    path.basename(receiptUrl)
  );
  fs.promises.unlink(resolved).catch(() => undefined);
}

async function assertSupervisorOwnsTeacher(
  supervisorId: string,
  teacherId: string | null | undefined
): Promise<void> {
  if (!teacherId) {
    throw new AppError(403, 'هذا الطالب غير مسند إلى معلمة تحت إشرافك.');
  }
  const check = await query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM supervisor_teachers
       WHERE supervisor_id = $1 AND teacher_id = $2
     ) AS allowed`,
    [supervisorId, teacherId]
  );
  if (!check.rows[0]?.allowed) {
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى مدفوعات طلاب هذه المعلمة.');
  }
}

export async function listPaymentsOverview(
  actor: AuthenticatedUser,
  filters: ListPaymentsQuery
): Promise<PaymentsOverviewResponse> {
  const now = new Date();
  const month = filters.month ?? now.getUTCMonth() + 1;
  const year = filters.year ?? now.getUTCFullYear();

  if (actor.role === 'Student') {
    const res = await query<PaymentViewRow>(
      `${PAYMENT_SELECT}
       WHERE p.student_id = $1
       ORDER BY p.billing_year DESC, p.billing_month DESC, p.updated_at DESC`,
      [actor.id]
    );
    const currentMonthPayment =
      res.rows.find((r) => r.billing_month === month && r.billing_year === year) ?? null;

    return {
      period: { month, year },
      payments: res.rows,
      current_month_payment: currentMonthPayment,
      paid_students: [],
      pending_students: [],
      unpaid_students: [],
      counts: {
        total_students: 1,
        approved_count: currentMonthPayment?.status === 'Approved' ? 1 : 0,
        pending_count: currentMonthPayment?.status === 'Pending' ? 1 : 0,
        rejected_count: currentMonthPayment?.status === 'Rejected' ? 1 : 0,
        not_submitted_count: currentMonthPayment ? 0 : 1,
        unpaid_count: currentMonthPayment?.status === 'Approved' ? 0 : 1
      }
    };
  }

  // Supervisor / SuperAdmin overview for (month, year)
  const paymentConditions: string[] = ['p.billing_month = $1', 'p.billing_year = $2'];
  const paymentParams: unknown[] = [month, year];

  const studentConditions: string[] = [`u.role = 'Student'`, `u.status = 'Approved'`];
  const studentParams: unknown[] = [];

  if (actor.role === 'Supervisor') {
    if (filters.teacher_id) {
      await assertSupervisorOwnsTeacher(actor.id, filters.teacher_id);
    }
    paymentParams.push(actor.id);
    paymentConditions.push(
      `sp.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${paymentParams.length})`
    );
    studentParams.push(actor.id);
    studentConditions.push(
      `sp.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${studentParams.length})`
    );
  }

  if (filters.teacher_id) {
    paymentParams.push(filters.teacher_id);
    paymentConditions.push(`sp.teacher_id = $${paymentParams.length}`);
    studentParams.push(filters.teacher_id);
    studentConditions.push(`sp.teacher_id = $${studentParams.length}`);
  }

  if (filters.status) {
    paymentParams.push(filters.status);
    paymentConditions.push(`p.status = $${paymentParams.length}`);
  }

  const [paymentsRes, allStudentsRes] = await Promise.all([
    query<PaymentViewRow>(
      `${PAYMENT_SELECT}
       WHERE ${paymentConditions.join(' AND ')}
       ORDER BY CASE p.status
                  WHEN 'Pending' THEN 1
                  WHEN 'Rejected' THEN 2
                  ELSE 3
                END ASC,
                p.updated_at DESC`,
      paymentParams
    ),
    query<StudentPaymentStatusEntry>(
      `SELECT u.id AS student_id,
              u.full_name,
              u.email,
              u.phone,
              COALESCE(sp.guardian_phone, '') AS guardian_phone,
              cs.name AS circle_system_name,
              cs.sessions_per_month,
              cs.session_mode,
              sp.teacher_id,
              t.full_name AS teacher_name,
              COALESCE(p.status, 'Not_Submitted') AS payment_status,
              p.id AS payment_id,
              p.amount::text AS amount,
              p.receipt_url,
              p.reviewer_reply,
              p.reviewed_at
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
       LEFT JOIN users t ON t.id = sp.teacher_id
       LEFT JOIN payments p
         ON p.student_id = u.id
        AND p.billing_month = $${studentParams.length + 1}
        AND p.billing_year = $${studentParams.length + 2}
       WHERE ${studentConditions.join(' AND ')}
       ORDER BY u.full_name ASC`,
      [...studentParams, month, year]
    )
  ]);

  const paidStudents = allStudentsRes.rows.filter((s) => s.payment_status === 'Approved');
  const pendingStudents = allStudentsRes.rows.filter((s) => s.payment_status === 'Pending');
  const rejectedStudents = allStudentsRes.rows.filter((s) => s.payment_status === 'Rejected');
  const notSubmittedStudents = allStudentsRes.rows.filter(
    (s) => s.payment_status === 'Not_Submitted'
  );
  const unpaidStudents = allStudentsRes.rows.filter(
    (s) => s.payment_status === 'Not_Submitted' || s.payment_status === 'Rejected'
  );

  return {
    period: { month, year },
    payments: paymentsRes.rows,
    paid_students: paidStudents,
    pending_students: pendingStudents,
    unpaid_students: unpaidStudents,
    counts: {
      total_students: allStudentsRes.rows.length,
      approved_count: paidStudents.length,
      pending_count: pendingStudents.length,
      rejected_count: rejectedStudents.length,
      not_submitted_count: notSubmittedStudents.length,
      unpaid_count: unpaidStudents.length
    }
  };
}


export async function getAuthorizedReceiptFile(
  actor: AuthenticatedUser,
  paymentId: number
): Promise<{ filePath: string; mimeType: string; fileName: string }> {
  const res = await query<{
    id: number;
    student_id: string;
    receipt_url: string;
    receipt_name: string;
    receipt_mime: string | null;
  }>(
    `SELECT p.id, p.student_id, p.receipt_url, p.receipt_name, p.receipt_mime
     FROM payments p
     WHERE p.id = $1
     LIMIT 1`,
    [paymentId]
  );

  if (res.rows.length === 0) {
    throw new AppError(404, 'إيصال الدفع غير موجود.');
}

const row = res.rows[0];
let isAllowed = false;

if (actor.role === 'SuperAdmin') {
isAllowed = true;
} else if (actor.role === 'Student') {
isAllowed = row.student_id === actor.id;
} else if (actor.role === 'Supervisor') {
const supCheck = await query<{ allowed: boolean }>(
`SELECT EXISTS (
SELECT 1
FROM student_profiles sp
INNER JOIN supervisor_teachers st ON st.teacher_id = sp.teacher_id
WHERE sp.user_id = $1 AND st.supervisor_id = $2
) AS allowed`,
[row.student_id, actor.id]
);
isAllowed = Boolean(supCheck.rows[0]?.allowed);
}

if (!isAllowed) {
throw new AppError(403, 'غير مصرح لك بالاطلاع على إيصال الدفع هذا.');
}

const baseName = path.basename(row.receipt_url || '');
if (!baseName) {
throw new AppError(404, 'ملف الإيصال غير متوفر.');
}

const paymentsRoot = path.resolve(process.cwd(), 'uploads/payments');
const resolvedPath = path.resolve(paymentsRoot, baseName);
if (!resolvedPath.startsWith(paymentsRoot + path.sep) || !fs.existsSync(resolvedPath)) {
throw new AppError(404, 'ملف الإيصال غير موجود على الخادم.');
}

return {
filePath: resolvedPath,
mimeType: row.receipt_mime || 'application/octet-stream',
fileName: row.receipt_name || baseName
};
}

async function getPaymentViewById(paymentId: number): Promise<PaymentViewRow> {
  const res = await query<PaymentViewRow>(
    `${PAYMENT_SELECT} WHERE p.id = $1 LIMIT 1`,
    [paymentId]
  );
  if (res.rows.length === 0) {
    throw new AppError(404, 'سجل الدفع غير موجود.');
  }
  return res.rows[0];
}

// Route uploaded payment receipts ONLY to SuperAdmin and the supervising Supervisor (not Teacher)
async function notifySupervisorsAndAdminsOnPayment(
  studentId: string,
  studentName: string,
  month: number,
  year: number,
  paymentId: number,
  isResubmission: boolean
): Promise<void> {
  const recipientsRes = await query<{ id: string }>(
    `SELECT DISTINCT u.id
     FROM users u
     WHERE u.status = 'Approved'
       AND (
         u.role = 'SuperAdmin'
         OR u.id IN (
           SELECT st.supervisor_id
           FROM supervisor_teachers st
           INNER JOIN student_profiles sp ON sp.teacher_id = st.teacher_id
           WHERE sp.user_id = $1
         )
       )`,
    [studentId]
  );

  const recipientIds = recipientsRes.rows.map((r) => r.id);
  const title = isResubmission
    ? `إعادة رفع إيصال دفع من ${studentName}`
    : `إيصال دفع شهري جديد من ${studentName}`;
  const body = `رفع الطالب ${studentName} صورة إيصال الدفع لشهر ${month}/${year} وبانتظار مراجعة المشرفة أو الإدارة.`;

  await dispatchBulkNotifications(recipientIds, {
    title,
    body,
    type: 'Payment_Submitted',
    referenceId: paymentId
  });

  await sendAdminAlertEmail(title, `<p>${body}</p>`, body).catch(() => undefined);
}

export async function submitPayment(
  actor: AuthenticatedUser,
  input: SubmitPaymentInput,
  receipt: ReceiptAttachment | null
): Promise<PaymentViewRow> {
  if (!receipt) {
    throw new AppError(400, 'يرجى إرفاق صورة إيصال التحويل.');
  }

  const now = new Date();
  const billingMonth = input.billing_month ?? now.getUTCMonth() + 1;
  const billingYear = input.billing_year ?? now.getUTCFullYear();

  const existingRes = await query<{
    id: number;
    status: PaymentStatus;
    receipt_url: string;
    reviewer_reply: string | null;
  }>(
    `SELECT id, status, receipt_url, reviewer_reply
     FROM payments
     WHERE student_id = $1 AND billing_month = $2 AND billing_year = $3
     LIMIT 1`,
    [actor.id, billingMonth, billingYear]
  );

  if (existingRes.rows.length > 0) {
    const existing = existingRes.rows[0];
    if (existing.status === 'Approved') {
      throw new AppError(409, 'تم اعتماد دفع الاشتراك لهذا الشهر بالفعل ولا يمكن تعديله.');
    }
    if (existing.status === 'Pending') {
      throw new AppError(
        409,
        'تم رفع إيصال الدفع لهذا الشهر بالفعل وهو قيد المراجعة ولا يمكن تعديله إلا في حال الرفض أو وجود خطأ.'
      );
    }

    await query(
      `UPDATE payments
       SET amount = COALESCE($1, amount),
           transfer_reference = COALESCE($2, transfer_reference),
           student_notes = COALESCE($3, student_notes),
           receipt_url = $4,
           receipt_name = $5,
           receipt_mime = $6,
           receipt_size = $7,
           status = 'Pending',
           reviewer_id = NULL,
           reviewer_reply = NULL,
           reviewed_at = NULL,
           updated_at = NOW()
       WHERE id = $8`,
      [
        input.amount ?? null,
        input.transfer_reference ?? null,
        input.student_notes ?? null,
        receipt.url,
        receipt.name,
        receipt.mime,
        receipt.size,
        existing.id
      ]
    );

    if (existing.receipt_url !== receipt.url) {
      removePaymentFileIfLocal(existing.receipt_url);
    }

    await writeAuditLog({
      actorId: actor.id,
      action: 'PAYMENT_RESUBMITTED',
      targetTable: 'payments',
      targetId: String(existing.id),
      details: {
        billing_month: billingMonth,
        billing_year: billingYear,
        previous_reply: existing.reviewer_reply
      }
    });

    await notifySupervisorsAndAdminsOnPayment(
      actor.id,
      actor.fullName,
      billingMonth,
      billingYear,
      existing.id,
      true
    );

    return getPaymentViewById(existing.id);
  }

  const inserted = await query<{ id: number }>(
    `INSERT INTO payments (
       student_id, billing_month, billing_year, amount, transfer_reference, student_notes,
       receipt_url, receipt_name, receipt_mime, receipt_size
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      actor.id,
      billingMonth,
      billingYear,
      input.amount ?? null,
      input.transfer_reference ?? null,
      input.student_notes ?? null,
      receipt.url,
      receipt.name,
      receipt.mime,
      receipt.size
    ]
  );

  const paymentId = inserted.rows[0].id;

  await writeAuditLog({
    actorId: actor.id,
    action: 'PAYMENT_SUBMITTED',
    targetTable: 'payments',
    targetId: String(paymentId),
    details: {
      billing_month: billingMonth,
      billing_year: billingYear,
      amount: input.amount ?? null
    }
  });

  await notifySupervisorsAndAdminsOnPayment(
    actor.id,
    actor.fullName,
    billingMonth,
    billingYear,
    paymentId,
    false
  );

  return getPaymentViewById(paymentId);
}

export async function updateRejectedPayment(
  actor: AuthenticatedUser,
  paymentId: number,
  input: UpdateRejectedPaymentInput,
  receipt: ReceiptAttachment | null
): Promise<PaymentViewRow> {
  const existingRes = await query<{
    id: number;
    student_id: string;
    billing_month: number;
    billing_year: number;
    status: PaymentStatus;
    receipt_url: string;
    reviewer_reply: string | null;
  }>(
    `SELECT id, student_id, billing_month, billing_year, status, receipt_url, reviewer_reply
     FROM payments
     WHERE id = $1
     LIMIT 1`,
    [paymentId]
  );

  if (existingRes.rows.length === 0) {
    throw new AppError(404, 'سجل الدفع غير موجود.');
  }

  const existing = existingRes.rows[0];
  if (actor.role !== 'SuperAdmin' && existing.student_id !== actor.id) {
    throw new AppError(403, 'ليس لديك صلاحية لتعديل هذا الدفع.');
  }

  if (existing.status !== 'Rejected') {
    throw new AppError(
      409,
      'لا يمكن تعديل إيصال الدفع إلا إذا قامت الإدارة أو المشرفة برفضه أو الإبلاغ عن خطأ.'
    );
  }

  await query(
    `UPDATE payments
     SET amount = COALESCE($1, amount),
         transfer_reference = CASE WHEN $2::boolean THEN $3 ELSE transfer_reference END,
         student_notes = CASE WHEN $4::boolean THEN $5 ELSE student_notes END,
         receipt_url = COALESCE($6, receipt_url),
         receipt_name = COALESCE($7, receipt_name),
         receipt_mime = COALESCE($8, receipt_mime),
         receipt_size = COALESCE($9, receipt_size),
         status = 'Pending',
         reviewer_id = NULL,
         reviewer_reply = NULL,
         reviewed_at = NULL,
         updated_at = NOW()
     WHERE id = $10`,
    [
      input.amount ?? null,
      input.transfer_reference !== undefined,
      input.transfer_reference ?? null,
      input.student_notes !== undefined,
      input.student_notes ?? null,
      receipt?.url ?? null,
      receipt?.name ?? null,
      receipt?.mime ?? null,
      receipt?.size ?? null,
      paymentId
    ]
  );

  if (receipt && receipt.url !== existing.receipt_url) {
    removePaymentFileIfLocal(existing.receipt_url);
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'PAYMENT_RESUBMITTED',
    targetTable: 'payments',
    targetId: String(paymentId),
    details: {
      billing_month: existing.billing_month,
      billing_year: existing.billing_year,
      previous_reply: existing.reviewer_reply
    }
  });

  await notifySupervisorsAndAdminsOnPayment(
    actor.id,
    actor.fullName,
    existing.billing_month,
    existing.billing_year,
    paymentId,
    true
  );

  return getPaymentViewById(paymentId);
}

export async function reviewPayment(
  actor: AuthenticatedUser,
  paymentId: number,
  input: ReviewPaymentInput
): Promise<PaymentViewRow> {
  const existingRes = await query<{
    id: number;
    student_id: string;
    billing_month: number;
    billing_year: number;
    teacher_id: string | null;
  }>(
    `SELECT p.id, p.student_id, p.billing_month, p.billing_year, sp.teacher_id
     FROM payments p
     LEFT JOIN student_profiles sp ON sp.user_id = p.student_id
     WHERE p.id = $1
     LIMIT 1`,
    [paymentId]
  );

  if (existingRes.rows.length === 0) {
    throw new AppError(404, 'سجل الدفع غير موجود.');
  }

  const row = existingRes.rows[0];

  if (actor.role === 'Supervisor') {
    await assertSupervisorOwnsTeacher(actor.id, row.teacher_id);
  }

  await query(
    `UPDATE payments
     SET status = $1,
         reviewer_id = $2,
         reviewer_reply = $3,
         reviewed_at = NOW(),
         updated_at = NOW()
     WHERE id = $4`,
    [input.status, actor.id, input.reviewer_reply?.trim() || null, paymentId]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'PAYMENT_REVIEWED',
    targetTable: 'payments',
    targetId: String(paymentId),
    details: {
      status: input.status,
      reviewer_reply: input.reviewer_reply ?? null,
      student_id: row.student_id
    }
  });

  const periodStr = `${row.billing_month}/${row.billing_year}`;
  if (input.status === 'Approved') {
    await dispatchNotification({
      userId: row.student_id,
      title: 'تم اعتماد الدفع الشهري',
      body: `تمت مراجعة واعتماد إيصال الدفع لشهر ${periodStr} بنجاح.${input.reviewer_reply ? ` (${input.reviewer_reply})` : ''}`,
      type: 'Payment_Approved',
      referenceId: paymentId
    });
  } else {
    await dispatchNotification({
      userId: row.student_id,
      title: 'تنبيه بشأن إيصال الدفع الشهري',
      body: `تم رفض إيصال شهر ${periodStr}: ${input.reviewer_reply}. يمكنك إعادة رفع الإيصال من صفحة المدفوعات.`,
      type: 'Payment_Rejected',
      referenceId: paymentId
    });
  }

  return getPaymentViewById(paymentId);
}

export async function sendPaymentReminder(
  actor: AuthenticatedUser,
  input: RemindPaymentInput
): Promise<{ student_id: string; student_name: string }> {
  const studentRes = await query<{
    id: string;
    full_name: string;
    email: string;
    role: string;
    status: string;
    teacher_id: string | null;
  }>(
    `SELECT u.id, u.full_name, u.email, u.role, u.status, sp.teacher_id
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [input.student_id]
  );

  if (
    studentRes.rows.length === 0 ||
    studentRes.rows[0].role !== 'Student' ||
    studentRes.rows[0].status !== 'Approved'
  ) {
    throw new AppError(404, 'الطالب غير موجود أو غير معتمد.');
  }

  const student = studentRes.rows[0];
  if (actor.role === 'Supervisor') {
    await assertSupervisorOwnsTeacher(actor.id, student.teacher_id);
  }

  const bodyMessage =
    input.message?.trim() ||
    `تذكير بموعد الدفع لاشتراك شهر ${input.billing_month}/${input.billing_year}، يرجى إتمام التحويل ورفع صورة الإيصال عبر تبويب المدفوعات.`;

  await dispatchNotification({
    userId: student.id,
    title: `تذكير بموعد الدفع — ${input.billing_month}/${input.billing_year}`,
    body: bodyMessage,
    type: 'Payment_Reminder',
    referenceId: `${input.billing_year}-${input.billing_month}`
  });

  await sendEmail({
    to: student.email,
    subject: `تذكير بموعد دفع اشتراك شهر ${input.billing_month}/${input.billing_year} - أكاديمية درب القرآن`,
    text: bodyMessage,
    html: `<div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; padding: 16px;"><h3>تذكير بموعد الدفع</h3><p>مرحباً <strong>${student.full_name}</strong>،</p><p>${bodyMessage}</p><p>مع تحيات: ${actor.fullName}</p></div>`
  }).catch(() => undefined);

  await writeAuditLog({
    actorId: actor.id,
    action: 'PAYMENT_REMINDER_SENT',
    targetTable: 'payments',
    targetId: student.id,
    details: {
      billing_month: input.billing_month,
      billing_year: input.billing_year,
      message: bodyMessage
    }
  });

  return { student_id: student.id, student_name: student.full_name };
}

export async function sendBulkPaymentReminders(
  actor: AuthenticatedUser,
  input: RemindAllPaymentsInput
): Promise<{ reminded_count: number; student_ids: string[] }> {
  const conditions: string[] = [
    `u.role = 'Student'`,
    `u.status = 'Approved'`,
    `(p.id IS NULL OR p.status = 'Rejected')`
  ];
  const params: unknown[] = [input.billing_month, input.billing_year];

  if (actor.role === 'Supervisor') {
    if (input.teacher_id) {
      await assertSupervisorOwnsTeacher(actor.id, input.teacher_id);
    }
    params.push(actor.id);
    conditions.push(
      `sp.teacher_id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = $${params.length})`
    );
  }

  if (input.teacher_id) {
    params.push(input.teacher_id);
    conditions.push(`sp.teacher_id = $${params.length}`);
  }

  const unpaidRes = await query<{
    id: string;
    full_name: string;
    email: string;
  }>(
    `SELECT u.id, u.full_name, u.email
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     LEFT JOIN payments p
       ON p.student_id = u.id
      AND p.billing_month = $1
      AND p.billing_year = $2
     WHERE ${conditions.join(' AND ')}
     ORDER BY u.full_name ASC`,
    params
  );

  if (unpaidRes.rows.length === 0) {
    return { reminded_count: 0, student_ids: [] };
  }

  const studentIds = unpaidRes.rows.map((s) => s.id);
  const bodyMessage =
    input.message?.trim() ||
    `تذكير بموعد الدفع لاشتراك شهر ${input.billing_month}/${input.billing_year}، يرجى إتمام التحويل ورفع صورة الإيصال عبر تبويب المدفوعات.`;

  await dispatchBulkNotifications(studentIds, {
    title: `تذكير بموعد الدفع — ${input.billing_month}/${input.billing_year}`,
    body: bodyMessage,
    type: 'Payment_Reminder',
    referenceId: `${input.billing_year}-${input.billing_month}`
  });

  await Promise.allSettled(
    unpaidRes.rows.map((st) =>
      sendEmail({
        to: st.email,
        subject: `تذكير بموعد دفع اشتراك شهر ${input.billing_month}/${input.billing_year} - أكاديمية درب القرآن`,
        text: bodyMessage,
        html: `<div dir="rtl" style="font-family: Tahoma, Arial, sans-serif; padding: 16px;"><h3>تذكير بموعد الدفع</h3><p>مرحباً <strong>${st.full_name}</strong>،</p><p>${bodyMessage}</p><p>مع تحيات: ${actor.fullName}</p></div>`
      })
    )
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'PAYMENT_BULK_REMINDER_SENT',
    targetTable: 'payments',
    targetId: `${input.billing_year}-${input.billing_month}`,
    details: {
      billing_month: input.billing_month,
      billing_year: input.billing_year,
      teacher_id: input.teacher_id ?? null,
      reminded_count: studentIds.length,
      student_ids: studentIds,
      message: bodyMessage
    }
  });

  return {
    reminded_count: studentIds.length,
    student_ids: studentIds
  };
}
