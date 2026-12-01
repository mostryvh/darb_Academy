import bcrypt from 'bcrypt';
import { getClient, query } from '../../config/db';
import { isProtectedOwnerEmail } from '../../config/owner';
import { AccountStatus, AuthenticatedUser, UserRole } from '../../middlewares/authenticateJWT';
import { writeAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../middlewares/errorHandler';
import {
  ApproveUserInput,
  CreateUserInput,
  ListUsersQuery,
  RejectUserInput,
  UpdateUserInput
} from './users.validation';

export interface UserSummaryRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  gender: 'Male' | 'Female';
  age: number | null;
  status: AccountStatus;
  is_verified: boolean;
  can_delete_users: boolean;
  is_primary_owner?: boolean;
  created_at: Date;
  updated_at: Date;
}

function applyOwnerMetadata<
  T extends { email: string; role: UserRole; can_delete_users: boolean }
>(row: T): T & { is_primary_owner: boolean } {
  const isPrimaryOwner = isProtectedOwnerEmail(row.email);
  return {
    ...row,
    can_delete_users:
      isPrimaryOwner || (row.role === 'SuperAdmin' && Boolean(row.can_delete_users)),
    is_primary_owner: isPrimaryOwner
  };
}

export interface StudentProfileView {
  guardian_phone: string;
  circle_system_id: number | null;
  circle_system_name: string | null;
  session_mode: 'Individual' | 'Group' | null;
  sessions_per_month: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  current_level: string | null;
  updated_at: Date;
}

export interface UserDetailsView extends UserSummaryRow {
  student_profile?: StudentProfileView | null;
  assigned_teachers?: Array<{ id: string; full_name: string; email: string; phone: string }>;
  assigned_supervisors?: Array<{ id: string; full_name: string; email: string }>;
}

const USER_PUBLIC_COLUMNS = `
  u.id, u.full_name, u.email, u.phone, u.role, u.gender,
  u.age, u.status, u.is_verified, u.can_delete_users, u.created_at, u.updated_at
`;

async function assertSupervisorCanAccessUser(
  supervisorId: string,
  targetUserId: string
): Promise<void> {
  if (supervisorId === targetUserId) {
    return;
  }

  const accessCheck = await query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM supervisor_teachers st
       WHERE st.supervisor_id = $1 AND st.teacher_id = $2
       UNION ALL
       SELECT 1 FROM student_profiles sp
       INNER JOIN supervisor_teachers st ON st.teacher_id = sp.teacher_id
       WHERE st.supervisor_id = $1 AND sp.user_id = $2
     ) AS allowed`,
    [supervisorId, targetUserId]
  );

  if (!accessCheck.rows[0]?.allowed) {
    throw new AppError(403, 'ليس لديك صلاحية للوصول إلى بيانات هذا المستخدم.');
  }
}

export async function listUsers(
  actor: AuthenticatedUser,
  filters: ListUsersQuery
): Promise<{
  users: UserSummaryRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (actor.role === 'Supervisor') {
    params.push(actor.id);
    const supParam = `$${params.length}`;
    conditions.push(`(
      u.id IN (SELECT teacher_id FROM supervisor_teachers WHERE supervisor_id = ${supParam})
      OR u.id IN (
        SELECT sp.user_id
        FROM student_profiles sp
        INNER JOIN supervisor_teachers st ON st.teacher_id = sp.teacher_id
        WHERE st.supervisor_id = ${supParam}
      )
    )`);
  }

  if (filters.role) {
    params.push(filters.role);
    conditions.push(`u.role = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`u.status = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const searchParam = `$${params.length}`;
    conditions.push(
      `(u.full_name ILIKE ${searchParam} OR u.email ILIKE ${searchParam} OR u.phone ILIKE ${searchParam})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const countResult = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM users u ${whereClause}`,
    params
  );
  const total = Number(countResult.rows[0]?.total ?? '0');

  const dataParams = [...params, filters.limit, offset];
  const limitParam = `$${params.length + 1}`;
  const offsetParam = `$${params.length + 2}`;

  const usersResult = await query<UserSummaryRow>(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users u
     ${whereClause}
     ORDER BY u.created_at DESC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataParams
  );

  return {
    users: usersResult.rows.map(applyOwnerMetadata),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit))
    }
  };
}

export async function getUserById(
  actor: AuthenticatedUser,
  userId: string
): Promise<UserDetailsView> {
  if (actor.role === 'Supervisor') {
    await assertSupervisorCanAccessUser(actor.id, userId);
  }

  const userResult = await query<UserSummaryRow>(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users u WHERE u.id = $1 LIMIT 1`,
    [userId]
  );

  if (userResult.rows.length === 0) {
    throw new AppError(404, 'المستخدم غير موجود.');
  }

  const user = applyOwnerMetadata(userResult.rows[0]);
  const details: UserDetailsView = { ...user };

  if (user.role === 'Student') {
    const profileResult = await query<StudentProfileView>(
      `SELECT sp.guardian_phone,
              sp.circle_system_id,
              cs.name AS circle_system_name,
              cs.session_mode,
              cs.sessions_per_month,
              sp.teacher_id,
              t.full_name AS teacher_name,
              sp.current_level,
              sp.updated_at
       FROM student_profiles sp
       LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
       LEFT JOIN users t ON t.id = sp.teacher_id
       WHERE sp.user_id = $1
       LIMIT 1`,
      [userId]
    );
    details.student_profile = profileResult.rows[0] ?? null;
  } else if (user.role === 'Supervisor') {
    const teachersResult = await query<{
      id: string;
      full_name: string;
      email: string;
      phone: string;
    }>(
      `SELECT u.id, u.full_name, u.email, u.phone
       FROM supervisor_teachers st
       INNER JOIN users u ON u.id = st.teacher_id
       WHERE st.supervisor_id = $1
       ORDER BY u.full_name ASC`,
      [userId]
    );
    details.assigned_teachers = teachersResult.rows;
  } else if (user.role === 'Teacher') {
    const supervisorsResult = await query<{ id: string; full_name: string; email: string }>(
      `SELECT u.id, u.full_name, u.email
       FROM supervisor_teachers st
       INNER JOIN users u ON u.id = st.supervisor_id
       WHERE st.teacher_id = $1
       ORDER BY u.full_name ASC`,
      [userId]
    );
    details.assigned_supervisors = supervisorsResult.rows;
  }

  return details;
}

export async function createUserByAdmin(
  actor: AuthenticatedUser,
  input: CreateUserInput
): Promise<UserSummaryRow> {
  if (isProtectedOwnerEmail(input.email)) {
    throw new AppError(403, 'لا يمكن إنشاء حساب آخر ببريد المالك الرئيسي المحمي.');
  }

  if (input.role === 'SuperAdmin' && !actor.isPrimaryOwner) {
    throw new AppError(403, 'فقط المالك الرئيسي للموقع يمكنه إنشاء أو منح صلاحيات السوبر أدمن.');
  }

  if (input.can_delete_users !== undefined && !actor.isPrimaryOwner) {
    throw new AppError(403, 'فقط المالك الرئيسي للموقع يمكنه منح صلاحية حذف المستخدمين.');
  }

  const existing = await query<{ id: string }>(
    `SELECT id FROM users WHERE LOWER(email) = LOWER($1) OR phone = $2 LIMIT 1`,
    [input.email, input.phone]
  );

  if (existing.rows.length > 0) {
    throw new AppError(409, 'البريد الإلكتروني أو رقم الهاتف مسجل مسبقاً.');
  }

  if (input.role === 'Student') {
    if (input.circle_system_id) {
      const cs = await query<{ id: number }>(
        `SELECT id FROM circle_systems WHERE id = $1 AND is_active = TRUE LIMIT 1`,
        [input.circle_system_id]
      );
      if (cs.rows.length === 0) {
        throw new AppError(400, 'نظام الحلقة المحدد غير متاح.');
      }
    }
    if (input.teacher_id) {
      const teacher = await query<{ id: string }>(
        `SELECT id FROM users WHERE id = $1 AND role = 'Teacher' AND status = 'Approved' LIMIT 1`,
        [input.teacher_id]
      );
      if (teacher.rows.length === 0) {
        throw new AppError(400, 'المعلمة المحددة غير موجودة أو غير معتمدة.');
      }
    }
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const canDeleteUsers =
    actor.isPrimaryOwner && input.role === 'SuperAdmin' ? Boolean(input.can_delete_users) : false;
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const inserted = await client.query<UserSummaryRow>(
      `INSERT INTO users (
         full_name, email, phone, password_hash, role, gender, age, status, is_verified, can_delete_users
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Approved', TRUE, $8)
       RETURNING id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at, updated_at`,
      [
        input.full_name,
        input.email,
        input.phone,
        passwordHash,
        input.role,
        input.gender,
        input.age ?? null,
        canDeleteUsers
      ]
    );

    const createdUser = applyOwnerMetadata(inserted.rows[0]);

    if (input.role === 'Student') {
      await client.query(
        `INSERT INTO student_profiles (
           user_id, guardian_phone, circle_system_id, teacher_id, current_level
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          createdUser.id,
          input.guardian_phone,
          input.circle_system_id,
          input.teacher_id ?? null,
          input.current_level ?? 'مبتدئ'
        ]
      );
    }

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_CREATED_BY_ADMIN',
        targetTable: 'users',
        targetId: createdUser.id,
        details: {
          role: createdUser.role,
          email: createdUser.email,
          can_delete_users: canDeleteUsers
        }
      },
      client
    );

    await client.query('COMMIT');
    return createdUser;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function approveUser(
  actor: AuthenticatedUser,
  userId: string,
  input: ApproveUserInput
): Promise<{
  user: UserDetailsView;
  approved_by: string;
  approved_at: string;
}> {
  const client = await getClient();
  const approvedAt = new Date().toISOString();

  try {
    await client.query('BEGIN');

    const existingResult = await client.query<UserSummaryRow>(
      `SELECT id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at, updated_at
       FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );

    if (existingResult.rows.length === 0) {
      throw new AppError(404, 'المستخدم غير موجود.');
    }

    const target = existingResult.rows[0];
    if ((isProtectedOwnerEmail(target.email) || target.role === 'SuperAdmin') && !actor.isPrimaryOwner) {
      throw new AppError(403, 'فقط المالك الرئيسي يمكنه اعتماد أو تعديل حسابات السوبر أدمن.');
    }

    if (target.role === 'Student') {
      if (input.circle_system_id !== undefined) {
        const cs = await client.query<{ id: number }>(
          `SELECT id FROM circle_systems WHERE id = $1 AND is_active = TRUE LIMIT 1`,
          [input.circle_system_id]
        );
        if (cs.rows.length === 0) {
          throw new AppError(400, 'نظام الحلقة المختار غير متاح.');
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

      if (input.circle_system_id !== undefined || input.teacher_id !== undefined) {
        await client.query(
          `UPDATE student_profiles
           SET circle_system_id = COALESCE($1, circle_system_id),
               teacher_id = CASE WHEN $2::boolean THEN $3 ELSE teacher_id END,
               updated_at = NOW()
           WHERE user_id = $4`,
          [
            input.circle_system_id ?? null,
            input.teacher_id !== undefined,
            input.teacher_id ?? null,
            userId
          ]
        );
      }
    }

    if (target.role === 'Teacher' && input.supervisor_id) {
      const sup = await client.query<{ id: string }>(
        `SELECT id FROM users WHERE id = $1 AND role = 'Supervisor' AND status = 'Approved' LIMIT 1`,
        [input.supervisor_id]
      );
      if (sup.rows.length === 0) {
        throw new AppError(400, 'المشرفة المحددة غير موجودة أو غير معتمدة.');
      }

      await client.query(
        `INSERT INTO supervisor_teachers (supervisor_id, teacher_id)
         VALUES ($1, $2)
         ON CONFLICT (supervisor_id, teacher_id) DO NOTHING`,
        [input.supervisor_id, userId]
      );
    }

    await client.query(
      `UPDATE users
       SET status = 'Approved',
           is_verified = TRUE,
           updated_at = NOW()
       WHERE id = $1`,
      [userId]
    );

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_APPROVED',
        targetTable: 'users',
        targetId: userId,
        details: {
          previous_status: target.status,
          new_status: 'Approved',
          approved_by: actor.id,
          approved_at: approvedAt,
          assignments: {
            circle_system_id: input.circle_system_id,
            teacher_id: input.teacher_id,
            supervisor_id: input.supervisor_id
          }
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

  const user = await getUserById(actor, userId);
  return {
    user,
    approved_by: actor.id,
    approved_at: approvedAt
  };
}

export async function rejectUser(
  actor: AuthenticatedUser,
  userId: string,
  input: RejectUserInput
): Promise<UserSummaryRow> {
  if (actor.id === userId) {
    throw new AppError(400, 'لا يمكنك رفض أو تعطيل حسابك الخاص.');
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existing = await client.query<{
      id: string;
      email: string;
      role: UserRole;
      status: AccountStatus;
    }>(
      `SELECT id, email, role, status FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );

    if (existing.rows.length === 0) {
      throw new AppError(404, 'المستخدم غير موجود.');
    }

    const target = existing.rows[0];
    if (isProtectedOwnerEmail(target.email)) {
      throw new AppError(403, 'حساب المالك الرئيسي محمي ولا يمكن رفضه أو تعطيله.');
    }
    if (target.role === 'SuperAdmin' && !actor.isPrimaryOwner) {
      throw new AppError(403, 'فقط المالك الرئيسي يمكنه رفض أو تعطيل حسابات السوبر أدمن.');
    }

    const updated = await client.query<UserSummaryRow>(
      `UPDATE users
       SET status = 'Rejected',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at, updated_at`,
      [userId]
    );

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_REJECTED',
        targetTable: 'users',
        targetId: userId,
        details: {
          previous_status: target.status,
          new_status: 'Rejected',
          reason: input.reason ?? 'لم يتم تحديد سبب'
        }
      },
      client
    );

    await client.query('COMMIT');
    return applyOwnerMetadata(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateUser(
  actor: AuthenticatedUser,
  userId: string,
  input: UpdateUserInput
): Promise<UserDetailsView> {
  if (actor.id === userId && (input.role && input.role !== 'SuperAdmin' || input.status === 'Rejected')) {
    throw new AppError(400, 'لا يمكنك تغيير صلاحيتك أو تعطيل حسابك الخاص.');
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existingResult = await client.query<UserSummaryRow>(
      `SELECT id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at, updated_at
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );

    if (existingResult.rows.length === 0) {
      throw new AppError(404, 'المستخدم غير موجود.');
    }

    const current = existingResult.rows[0];
    const targetIsPrimaryOwner = isProtectedOwnerEmail(current.email);

    if (targetIsPrimaryOwner) {
      if (!actor.isPrimaryOwner || actor.id !== current.id) {
        throw new AppError(
          403,
          'حساب المالك الرئيسي محمي ولا يمكن لأي مستخدم آخر تعديله أو تغيير صلاحياته.'
        );
      }
      if (input.email && !isProtectedOwnerEmail(input.email)) {
        throw new AppError(400, 'لا يمكن تغيير البريد الإلكتروني المحمي للمالك الرئيسي.');
      }
      if (input.role && input.role !== 'SuperAdmin') {
        throw new AppError(400, 'لا يمكن خفض أو تغيير دور المالك الرئيسي.');
      }
      if (input.status && input.status !== 'Approved') {
        throw new AppError(400, 'لا يمكن تعطيل أو تغيير حالة اعتماد المالك الرئيسي.');
      }
      if (input.can_delete_users === false) {
        throw new AppError(400, 'لا يمكن إزالة صلاحية الحذف عن المالك الرئيسي.');
      }
    } else if (!actor.isPrimaryOwner) {
      if (current.role === 'SuperAdmin') {
        throw new AppError(403, 'فقط المالك الرئيسي للموقع يمكنه تعديل حسابات السوبر أدمن.');
      }
      if (input.role === 'SuperAdmin') {
        throw new AppError(
          403,
          'فقط المالك الرئيسي للموقع يمكنه ترقية أو منح صلاحيات السوبر أدمن.'
        );
      }
      if (input.email && isProtectedOwnerEmail(input.email)) {
        throw new AppError(403, 'لا يمكن تعيين البريد الإلكتروني للمالك الرئيسي لحساب آخر.');
      }
      if (input.can_delete_users !== undefined) {
        throw new AppError(
          403,
          'فقط المالك الرئيسي للموقع يمكنه منح أو سحب صلاحية حذف المستخدمين.'
        );
      }
    }

    if (input.email || input.phone) {
      const conflict = await client.query<{ id: string }>(
        `SELECT id FROM users
         WHERE id <> $1 AND (
           ($2::text IS NOT NULL AND LOWER(email) = LOWER($2))
           OR ($3::text IS NOT NULL AND phone = $3)
         )
         LIMIT 1`,
        [userId, input.email ?? null, input.phone ?? null]
      );
      if (conflict.rows.length > 0) {
        throw new AppError(409, 'البريد الإلكتروني أو رقم الهاتف مستخدم من قبل حساب آخر.');
      }
    }

    const nextRole = input.role ?? current.role;
    const nextCanDeleteUsers = targetIsPrimaryOwner
      ? true
      : nextRole !== 'SuperAdmin'
        ? false
        : input.can_delete_users !== undefined
          ? Boolean(input.can_delete_users)
          : Boolean(current.can_delete_users);

    const newPasswordHash = input.password
      ? await bcrypt.hash(input.password, 12)
      : null;

    await client.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           password_hash = COALESCE($4, password_hash),
           role = COALESCE($5, role),
           gender = COALESCE($6, gender),
           age = CASE WHEN $7::boolean THEN $8 ELSE age END,
           status = COALESCE($9, status),
           can_delete_users = $10,
           updated_at = NOW()
       WHERE id = $11`,
      [
        input.full_name ?? null,
        input.email ?? null,
        input.phone ?? null,
        newPasswordHash,
        input.role ?? null,
        input.gender ?? null,
        input.age !== undefined,
        input.age ?? null,
        input.status ?? null,
        nextCanDeleteUsers,
        userId
      ]
    );

    const hasStudentUpdates =
      input.guardian_phone !== undefined ||
      input.circle_system_id !== undefined ||
      input.teacher_id !== undefined ||
      input.current_level !== undefined;

    if (nextRole === 'Student' && hasStudentUpdates) {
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

      const spExists = await client.query<{ user_id: string }>(
        `SELECT user_id FROM student_profiles WHERE user_id = $1 LIMIT 1`,
        [userId]
      );

      if (spExists.rows.length === 0) {
        if (!input.guardian_phone) {
          throw new AppError(400, 'رقم هاتف ولي الأمر مطلوب لإنشاء ملف الطالب.');
        }
        await client.query(
          `INSERT INTO student_profiles (
             user_id, guardian_phone, circle_system_id, teacher_id, current_level
           )
           VALUES ($1, $2, $3, $4, $5)`,
          [
            userId,
            input.guardian_phone,
            input.circle_system_id ?? null,
            input.teacher_id ?? null,
            input.current_level ?? 'مبتدئ'
          ]
        );
      } else {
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
            userId
          ]
        );
      }
    }

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_UPDATED',
        targetTable: 'users',
        targetId: userId,
        details: {
          before: {
            full_name: current.full_name,
            role: current.role,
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

  return getUserById(actor, userId);
}

export async function deactivateUser(
  actor: AuthenticatedUser,
  userId: string,
  reason?: string
): Promise<UserSummaryRow> {
  if (actor.id === userId) {
    throw new AppError(400, 'لا يمكنك تعطيل حسابك الخاص.');
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existing = await client.query<{
      id: string;
      email: string;
      role: UserRole;
      status: AccountStatus;
    }>(
      `SELECT id, email, role, status FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );

    if (existing.rows.length === 0) {
      throw new AppError(404, 'المستخدم غير موجود.');
    }

    const target = existing.rows[0];
    if (isProtectedOwnerEmail(target.email)) {
      throw new AppError(403, 'حساب المالك الرئيسي محمي ولا يمكن تعطيله.');
    }
    if (target.role === 'SuperAdmin' && !actor.isPrimaryOwner) {
      throw new AppError(403, 'فقط المالك الرئيسي يمكنه تعطيل حسابات السوبر أدمن.');
    }

    const updated = await client.query<UserSummaryRow>(
      `UPDATE users
       SET status = 'Rejected',
           fcm_token = NULL,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at, updated_at`,
      [userId]
    );

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_DEACTIVATED',
        targetTable: 'users',
        targetId: userId,
        details: {
          previous_status: target.status,
          new_status: 'Rejected',
          reason: reason ?? 'تعطيل الحساب بواسطة الإدارة'
        }
      },
      client
    );

    await client.query('COMMIT');
    return applyOwnerMetadata(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function assignTeacherToSupervisor(
  actor: AuthenticatedUser,
  supervisorId: string,
  teacherId: string
): Promise<void> {
  const usersResult = await query<{ id: string; role: UserRole; status: AccountStatus }>(
    `SELECT id, role, status FROM users WHERE id IN ($1, $2)`,
    [supervisorId, teacherId]
  );

  const supervisor = usersResult.rows.find((u) => u.id === supervisorId);
  const teacher = usersResult.rows.find((u) => u.id === teacherId);

  if (!supervisor || supervisor.role !== 'Supervisor' || supervisor.status !== 'Approved') {
    throw new AppError(400, 'المشرفة المحددة غير صالحة أو غير معتمدة.');
  }

  if (!teacher || teacher.role !== 'Teacher' || teacher.status !== 'Approved') {
    throw new AppError(400, 'المعلمة المحددة غير صالحة أو غير معتمدة.');
  }

  const inserted = await query<{ id: number }>(
    `INSERT INTO supervisor_teachers (supervisor_id, teacher_id)
     VALUES ($1, $2)
     ON CONFLICT (supervisor_id, teacher_id) DO UPDATE SET supervisor_id = EXCLUDED.supervisor_id
     RETURNING id`,
    [supervisorId, teacherId]
  );

  await writeAuditLog({
    actorId: actor.id,
    action: 'SUPERVISOR_TEACHER_ASSIGNED',
    targetTable: 'supervisor_teachers',
    targetId: String(inserted.rows[0].id),
    details: { supervisor_id: supervisorId, teacher_id: teacherId }
  });
}

export async function unassignTeacherFromSupervisor(
  actor: AuthenticatedUser,
  supervisorId: string,
  teacherId: string
): Promise<void> {
  const deleted = await query<{ id: number }>(
    `DELETE FROM supervisor_teachers WHERE supervisor_id = $1 AND teacher_id = $2 RETURNING id`,
    [supervisorId, teacherId]
  );

  if (deleted.rowCount === 0) {
    throw new AppError(404, 'الربط بين المشرفة والمعلمة غير موجود.');
  }

  await writeAuditLog({
    actorId: actor.id,
    action: 'SUPERVISOR_TEACHER_UNASSIGNED',
    targetTable: 'supervisor_teachers',
    targetId: String(deleted.rows[0].id),
    details: { supervisor_id: supervisorId, teacher_id: teacherId }
  });
}

export async function deleteUser(
  actor: AuthenticatedUser,
  userId: string
): Promise<void> {
  if (actor.id === userId) {
    throw new AppError(400, 'لا يمكنك حذف حسابك الشخصي.');
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const targetRes = await client.query<{
      id: string;
      full_name: string;
      email: string;
      role: UserRole;
      status: AccountStatus;
    }>(
      `SELECT id, full_name, email, role, status
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [userId]
    );

    if (targetRes.rows.length === 0) {
      throw new AppError(404, 'المستخدم غير موجود.');
    }

    const target = targetRes.rows[0];

    if (isProtectedOwnerEmail(target.email)) {
      throw new AppError(403, 'حساب المالك الرئيسي محمي ولا يمكن حذفه نهائياً.');
    }

    if (target.role === 'SuperAdmin' && !actor.isPrimaryOwner) {
      throw new AppError(403, 'فقط المالك الرئيسي للموقع يمكنه حذف حسابات السوبر أدمن.');
    }

    if (!actor.isPrimaryOwner && !actor.canDeleteUsers) {
      throw new AppError(
        403,
        'ليس لديك إذن صريح من المالك الرئيسي لحذف الطلاب أو المعلمات أو المشرفات.'
      );
    }

    if (target.role === 'SuperAdmin') {
      const countRes = await client.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM users
         WHERE role = 'SuperAdmin' AND status = 'Approved'`
      );
      if (Number(countRes.rows[0]?.total ?? '0') <= 1) {
        throw new AppError(400, 'لا يمكن حذف آخر حساب سوبر أدمن معتمد في النظام.');
      }
    }

    await client.query(`DELETE FROM users WHERE id = $1`, [userId]);

    await writeAuditLog(
      {
        actorId: actor.id,
        action: 'USER_DELETED',
        targetTable: 'users',
        targetId: userId,
        details: {
          deleted_full_name: target.full_name,
          deleted_email: target.email,
          deleted_role: target.role,
          deleted_status: target.status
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
}

export interface SupervisorHierarchyRow extends UserSummaryRow {
  assigned_teacher_ids: string[];
}

export interface TeacherHierarchyRow extends UserSummaryRow {
  assigned_supervisor_ids: string[];
  student_count: number;
}

export async function getSupervisorsTeachersOverview(): Promise<{
  supervisors: SupervisorHierarchyRow[];
  teachers: TeacherHierarchyRow[];
}> {
  const [supervisorsRes, teachersRes, linksRes, countsRes] = await Promise.all([
    query<UserSummaryRow>(
      `SELECT ${USER_PUBLIC_COLUMNS}
       FROM users u
       WHERE u.role = 'Supervisor'
       ORDER BY u.full_name ASC`
    ),
    query<UserSummaryRow>(
      `SELECT ${USER_PUBLIC_COLUMNS}
       FROM users u
       WHERE u.role = 'Teacher'
       ORDER BY u.full_name ASC`
    ),
    query<{ supervisor_id: string; teacher_id: string }>(
      `SELECT supervisor_id, teacher_id FROM supervisor_teachers`
    ),
    query<{ teacher_id: string; student_count: number }>(
      `SELECT teacher_id, COUNT(*)::int AS student_count
       FROM student_profiles
       WHERE teacher_id IS NOT NULL
       GROUP BY teacher_id`
    )
  ]);

  const supToTeachers = new Map<string, string[]>();
  const teacherToSups = new Map<string, string[]>();

  for (const link of linksRes.rows) {
    const tList = supToTeachers.get(link.supervisor_id) ?? [];
    tList.push(link.teacher_id);
    supToTeachers.set(link.supervisor_id, tList);

    const sList = teacherToSups.get(link.teacher_id) ?? [];
    sList.push(link.supervisor_id);
    teacherToSups.set(link.teacher_id, sList);
  }

  const teacherStudentCounts = new Map<string, number>();
  for (const row of countsRes.rows) {
    teacherStudentCounts.set(row.teacher_id, row.student_count);
  }

  return {
    supervisors: supervisorsRes.rows.map((s) => ({
      ...applyOwnerMetadata(s),
      assigned_teacher_ids: supToTeachers.get(s.id) ?? []
    })),
    teachers: teachersRes.rows.map((t) => ({
      ...applyOwnerMetadata(t),
      assigned_supervisor_ids: teacherToSups.get(t.id) ?? [],
      student_count: teacherStudentCounts.get(t.id) ?? 0
    }))
  };
}
