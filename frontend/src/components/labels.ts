import {
  AccountStatus,
  AudienceType,
  ComplaintStatus,
  PaymentStatus,
  RequestStatus,
  RequestType,
  ScheduleApprovalStatus,
  SessionMode,
  SessionStatus,
  UserRole
} from '../api/types';

export const ROLE_LABELS: Record<UserRole, string> = {
  SuperAdmin: 'السوبر أدمن',
  Supervisor: 'مشرفة',
  Teacher: 'معلمة',
  Student: 'طالب'
};

export const STATUS_LABELS: Record<AccountStatus, string> = {
  Approved: 'معتمد',
  Pending: 'قيد المراجعة',
  Rejected: 'مرفوض / معطل'
};

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  Scheduled: 'مجدولة',
  Completed: 'مكتملة',
  Absent: 'غائب',
  Cancelled: 'ملغاة'
};

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  Add_Student: 'إضافة طالب',
  Remove_Student: 'إزالة طالب',
  Change_Circle: 'تغيير نظام الحلقة'
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  Pending: 'معلق',
  Approved: 'مقبول',
  Rejected: 'مرفوض'
};

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  Open: 'مفتوحة',
  Replied: 'تم الرد',
  Closed: 'مغلقة'
};

export const AUDIENCE_LABELS: Record<AudienceType, string> = {
  All: 'الجميع',
  Students: 'الطلاب',
  Teachers: 'المعلمات',
  Supervisors: 'المشرفات'
};

export const SESSION_MODE_LABELS: Record<SessionMode, string> = {
  Individual: 'فردي',
  Group: 'جماعي'
};

export const APPROVAL_STATUS_LABELS: Record<ScheduleApprovalStatus, string> = {
  Pending: 'بانتظار الاعتماد',
  Approved: 'معتمد',
  Rejected: 'مرفوض'
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  Pending: 'قيد المراجعة',
  Approved: 'معتمد (وصل التحويل)',
  Rejected: 'مرفوض / يحتاج تعديل'
};

export const ARABIC_MONTH_NAMES: Record<number, string> = {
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

export function formatArabicMonth(month: number, year?: number): string {
  const name = ARABIC_MONTH_NAMES[month] ?? String(month);
  return year ? `شهر ${name} ${year}` : `شهر ${name}`;
}
