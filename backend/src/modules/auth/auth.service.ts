import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { getClient, query } from '../../config/db';
import { env } from '../../config/env';
import { isProtectedOwnerEmail } from '../../config/owner';
import { sendOtpEmail } from '../../config/mailer';
import { AccountStatus, UserRole } from '../../middlewares/authenticateJWT';
import { AppError } from '../../middlewares/errorHandler';
import {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyOtpInput
} from './auth.validation';

const BCRYPT_ROUNDS = 12;
const OTP_EXPIRY_MINUTES = 15;
const MAX_OTP_ATTEMPTS = 5;

export interface SafeUser {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  gender: 'Male' | 'Female';
  age: number | null;
  status: AccountStatus;
  is_verified: boolean;
  can_delete_users?: boolean;
  is_primary_owner?: boolean;
  created_at: Date;
}

interface UserAuthRow extends SafeUser {
  password_hash: string;
  otp_code: string | null;
  otp_expires_at: Date | null;
  otp_attempts: number;
  can_delete_users?: boolean;
}

interface StudentProfileDetailsRow {
  guardian_phone: string;
  circle_system_id: number | null;
  circle_system_name: string | null;
  sessions_per_month: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  current_level: string | null;
}

function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function safeCompareOtp(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function toSafeUser(row: UserAuthRow): SafeUser {
  const isPrimaryOwner = isProtectedOwnerEmail(row.email);
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    gender: row.gender,
    age: row.age,
    status: row.status,
    is_verified: row.is_verified,
    can_delete_users:
      isPrimaryOwner || (row.role === 'SuperAdmin' && Boolean(row.can_delete_users)),
    is_primary_owner: isPrimaryOwner,
    created_at: row.created_at
  };
}

export async function register(input: RegisterInput): Promise<{ user: SafeUser }> {
  const existingUser = await query<{ id: string }>(
    `SELECT id FROM users WHERE LOWER(email) = LOWER($1) OR phone = $2 LIMIT 1`,
    [input.email, input.phone]
  );

  if (existingUser.rows.length > 0) {
    throw new AppError(409, 'البريد الإلكتروني أو رقم الهاتف مسجل مسبقاً.');
  }

  if (input.role === 'Student' && input.circle_system_id) {
    const systemResult = await query<{ id: number }>(
      `SELECT id FROM circle_systems WHERE id = $1 AND is_active = TRUE LIMIT 1`,
      [input.circle_system_id]
    );
    if (systemResult.rows.length === 0) {
      throw new AppError(400, 'نظام الحلقة المختار غير متاح.');
    }
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const otpCode = generateSixDigitOtp();
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  const client = await getClient();
  let createdUser: SafeUser;

  try {
    await client.query('BEGIN');

    const insertedUser = await client.query<SafeUser>(
      `INSERT INTO users (
         full_name, email, phone, password_hash, role, gender, age,
         status, otp_code, otp_expires_at, otp_attempts, is_verified
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', $8, $9, 0, FALSE)
       RETURNING id, full_name, email, phone, role, gender, age, status, is_verified, created_at`,
      [
        input.full_name,
        input.email,
        input.phone,
        passwordHash,
        input.role,
        input.gender,
        input.age ?? null,
        otpCode,
        otpExpiresAt
      ]
    );

    createdUser = insertedUser.rows[0];

    if (input.role === 'Student') {
      await client.query(
        `INSERT INTO student_profiles (user_id, guardian_phone, circle_system_id)
         VALUES ($1, $2, $3)`,
        [createdUser.id, input.guardian_phone, input.circle_system_id]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  await sendOtpEmail(createdUser.email, createdUser.full_name, otpCode);

  return { user: createdUser };
}

export async function verifyOtp(input: VerifyOtpInput): Promise<{ user: SafeUser }> {
  const result = await query<UserAuthRow>(
    `SELECT id, full_name, email, phone, password_hash, role, gender, age, status,
            otp_code, otp_expires_at, otp_attempts, is_verified, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [input.email]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'لا يوجد حساب مسجل بهذا البريد الإلكتروني.');
  }

  const user = result.rows[0];

  if (user.is_verified) {
    throw new AppError(400, 'تم تأكيد البريد الإلكتروني مسبقاً.');
  }

  if (user.otp_attempts >= MAX_OTP_ATTEMPTS) {
    throw new AppError(429, 'تم تجاوز الحد الأقصى لمحاولات التحقق (5 محاولات). يرجى طلب رمز جديد.');
  }

  if (!user.otp_code || !user.otp_expires_at || user.otp_expires_at.getTime() <= Date.now()) {
    throw new AppError(400, 'انتهت صلاحية رمز التحقق (15 دقيقة). يرجى طلب رمز جديد.');
  }

  if (!safeCompareOtp(input.otp_code, user.otp_code)) {
    await query(`UPDATE users SET otp_attempts = otp_attempts + 1, updated_at = NOW() WHERE id = $1`, [
      user.id
    ]);
    throw new AppError(400, 'رمز التحقق غير صحيح.');
  }

  const updated = await query<SafeUser>(
    `UPDATE users
     SET is_verified = TRUE,
         otp_code = NULL,
         otp_expires_at = NULL,
         otp_attempts = 0,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, full_name, email, phone, role, gender, age, status, is_verified, created_at`,
    [user.id]
  );

  return { user: updated.rows[0] };
}

export async function resendOtp(input: ResendOtpInput): Promise<void> {
  const result = await query<Pick<UserAuthRow, 'id' | 'full_name' | 'email' | 'is_verified'>>(
    `SELECT id, full_name, email, is_verified
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [input.email]
  );

  if (result.rows.length === 0) {
    throw new AppError(404, 'لا يوجد حساب مسجل بهذا البريد الإلكتروني.');
  }

  const user = result.rows[0];

  if (user.is_verified) {
    throw new AppError(400, 'تم تأكيد البريد الإلكتروني مسبقاً.');
  }

  const otpCode = generateSixDigitOtp();
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await query(
    `UPDATE users
     SET otp_code = $1,
         otp_expires_at = $2,
         otp_attempts = 0,
         updated_at = NOW()
     WHERE id = $3`,
    [otpCode, otpExpiresAt, user.id]
  );

  await sendOtpEmail(user.email, user.full_name, otpCode);
}

export async function login(input: LoginInput): Promise<{ token: string; user: SafeUser }> {
  const result = await query<UserAuthRow>(
    `SELECT id, full_name, email, phone, password_hash, role, gender, age, status,
            otp_code, otp_expires_at, otp_attempts, is_verified, can_delete_users, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1) OR phone = $1
     LIMIT 1`,
    [input.identifier]
  );

  if (result.rows.length === 0) {
    throw new AppError(401, 'بيانات الدخول غير صحيحة.');
  }

  const user = result.rows[0];
  const isPasswordValid = await bcrypt.compare(input.password, user.password_hash);

  if (!isPasswordValid) {
    throw new AppError(401, 'بيانات الدخول غير صحيحة.');
  }

  if (!user.is_verified) {
    throw new AppError(403, 'يرجى تأكيد البريد الإلكتروني عبر رمز التحقق أولاً.');
  }

  if (user.status === 'Pending') {
    throw new AppError(403, 'حسابك قيد المراجعة وبانتظار موافقة السوبر أدمن.');
  }

  if (user.status === 'Rejected') {
    throw new AppError(403, 'تم رفض طلب انضمامك من قبل الإدارة.');
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );

  return {
    token,
    user: toSafeUser(user)
  };
}

export async function updateFcmToken(userId: string, fcmToken: string): Promise<void> {
  const result = await query(
    `UPDATE users SET fcm_token = $1, updated_at = NOW() WHERE id = $2`,
    [fcmToken, userId]
  );

  if (result.rowCount === 0) {
    throw new AppError(404, 'المستخدم غير موجود.');
  }
}

export async function getMe(
  userId: string
): Promise<SafeUser & { student_profile?: StudentProfileDetailsRow | null }> {
  const userResult = await query<SafeUser>(
    `SELECT id, full_name, email, phone, role, gender, age, status, is_verified, can_delete_users, created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );

  if (userResult.rows.length === 0) {
    throw new AppError(404, 'المستخدم غير موجود.');
  }

  const rawUser = userResult.rows[0];
  const isPrimaryOwner = isProtectedOwnerEmail(rawUser.email);
  const user: SafeUser = {
    ...rawUser,
    can_delete_users:
      isPrimaryOwner || (rawUser.role === 'SuperAdmin' && Boolean(rawUser.can_delete_users)),
    is_primary_owner: isPrimaryOwner
  };

  if (user.role !== 'Student') {
    return user;
  }

  const profileResult = await query<StudentProfileDetailsRow>(
    `SELECT sp.guardian_phone,
            sp.circle_system_id,
            cs.name AS circle_system_name,
            cs.sessions_per_month,
            sp.teacher_id,
            t.full_name AS teacher_name,
            sp.current_level
     FROM student_profiles sp
     LEFT JOIN circle_systems cs ON cs.id = sp.circle_system_id
     LEFT JOIN users t ON t.id = sp.teacher_id
     WHERE sp.user_id = $1
     LIMIT 1`,
    [userId]
  );

  return {
    ...user,
    student_profile: profileResult.rows[0] ?? null
  };
}


export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  const result = await query<Pick<UserAuthRow, 'id' | 'full_name' | 'email'>>(
    `SELECT id, full_name, email
    FROM users
    WHERE LOWER(email) = LOWER($1)
    LIMIT 1`,
    [input.email]
  );

  if (result.rows.length === 0) {
    return;
  }

  const user = result.rows[0];
  const otpCode = generateSixDigitOtp();
  const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await query(
    `UPDATE users
    SET otp_code = $1,
    otp_expires_at = $2,
    otp_attempts = 0,
    updated_at = NOW()
    WHERE id = $3`,
    [otpCode, otpExpiresAt, user.id]
  );

  await sendOtpEmail(user.email, user.full_name, otpCode);
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const result = await query<
  Pick<UserAuthRow, 'id' | 'otp_code' | 'otp_expires_at' | 'otp_attempts'>
  >(
    `SELECT id, otp_code, otp_expires_at, otp_attempts
    FROM users
    WHERE LOWER(email) = LOWER($1)
    LIMIT 1`,
    [input.email]
  );

  if (result.rows.length === 0) {
    throw new AppError(400, 'رمز التحقق غير صحيح أو منتهي الصلاحية.');
  }

  const user = result.rows[0];

  if (user.otp_attempts >= MAX_OTP_ATTEMPTS) {
    throw new AppError(
      429,
      'تم تجاوز الحد الأقصى لمحاولات التحقق (5 محاولات). يرجى طلب رمز جديد.'
    );
  }

  if (
    !user.otp_code ||
    !user.otp_expires_at ||
    user.otp_expires_at.getTime() <= Date.now()
  ) {
    throw new AppError(
      400,
      'انتهت صلاحية رمز التحقق (15 دقيقة). يرجى طلب رمز جديد.'
    );
  }

  if (!safeCompareOtp(input.otp_code, user.otp_code)) {
    await query(
      `UPDATE users SET otp_attempts = otp_attempts + 1, updated_at = NOW() WHERE id = $1`,
                [user.id]
    );
    throw new AppError(400, 'رمز التحقق غير صحيح.');
  }

  const passwordHash = await bcrypt.hash(input.new_password, BCRYPT_ROUNDS);

  await query(
    `UPDATE users
    SET password_hash = $1,
    otp_code = NULL,
    otp_expires_at = NULL,
    otp_attempts = 0,
    updated_at = NOW()
    WHERE id = $2`,
    [passwordHash, user.id]
  );
}
