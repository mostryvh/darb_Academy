export type UserRole = 'SuperAdmin' | 'Supervisor' | 'Teacher' | 'Student';
export type AccountStatus = 'Pending' | 'Approved' | 'Rejected';
export type GenderType = 'Male' | 'Female';
export type SessionStatus = 'Scheduled' | 'Completed' | 'Absent' | 'Cancelled';
export type RequestType = 'Add_Student' | 'Remove_Student' | 'Change_Circle';
export type RequestStatus = 'Pending' | 'Approved' | 'Rejected';
export type ComplaintStatus = 'Open' | 'Replied' | 'Closed';
export type AudienceType = 'All' | 'Students' | 'Teachers' | 'Supervisors';
export type ReportType = 'Student_Progress' | 'Teacher_Eval';
export type SessionMode = 'Individual' | 'Group';
export type ScheduleApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type PaymentStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface StudentProfile {
  guardian_phone: string;
  circle_system_id: number | null;
  circle_system_name: string | null;
  session_mode?: SessionMode | null;
  sessions_per_month: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  current_level: string | null;
  updated_at?: string;
}

export interface UserSummary {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  gender: GenderType;
  age: number | null;
  status: AccountStatus;
  is_verified: boolean;
  can_delete_users?: boolean;
  is_primary_owner?: boolean;
  created_at: string;
  updated_at?: string;
  student_profile?: StudentProfile | null;
}

export interface UserDetails extends UserSummary {
  assigned_teachers?: Array<{ id: string; full_name: string; email: string; phone: string }>;
  assigned_supervisors?: Array<{ id: string; full_name: string; email: string }>;
}

export interface SupervisorHierarchyItem extends UserSummary {
  assigned_teacher_ids: string[];
}

export interface TeacherHierarchyItem extends UserSummary {
  assigned_supervisor_ids: string[];
  student_count: number;
}

export interface SupervisorsTeachersOverviewResponse {
  supervisors: SupervisorHierarchyItem[];
  teachers: TeacherHierarchyItem[];
}

export interface CircleSystem {
  id: number;
  name: string;
  session_mode: SessionMode;
  sessions_per_month: number;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ScheduleItem {
  id: number;
  student_id: string;
  student_name: string;
  teacher_id: string;
  teacher_name: string;
  batch_id: string;
  batch_title: string | null;
  is_overflow: boolean;
  batch_created_at: string;
  circle_system_name: string | null;
  session_mode?: SessionMode | null;
  sessions_per_month: number | null;
  session_date: string;
  start_time: string;
  status: SessionStatus;
  approval_status: ScheduleApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  student_confirmed: boolean;
  student_confirmed_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface StudentRecord {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  gender: GenderType;
  age: number | null;
  status: AccountStatus;
  is_verified: boolean;
  guardian_phone: string;
  circle_system_id: number | null;
  circle_system_name: string | null;
  session_mode?: SessionMode | null;
  sessions_per_month: number | null;
  teacher_id: string | null;
  teacher_name: string | null;
  current_level: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentCircleGroup {
  circle_system_id: number | null;
  circle_system_name: string;
  session_mode?: SessionMode | null;
  sessions_per_month: number;
  students: StudentRecord[];
}

export interface StudentDashboardSummary {
  student: StudentRecord;
  period: { month: number; year: number };
  active_periods?: Array<{ month: number; year: number; count: number }>;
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
    student_seen_at: string | null;
    created_at: string;
  }>;
}

export interface StudentDirectoryEntry {
  id: string;
  full_name: string;
  circle_system_id?: number | null;
  circle_system_name: string | null;
  session_mode?: SessionMode | null;
  sessions_per_month?: number | null;
  is_assigned_to_me: boolean;
}

export interface ComplaintTargetOption {
  id: string;
  full_name: string;
  role: UserRole;
}

export type TeacherAttendanceStatus = 'Present' | 'Absent';

export interface TeacherAttendanceLog {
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
  created_at: string;
  updated_at: string;
}

export interface ReportItem {
  id: number;
  type: ReportType;
  author_id: string;
  author_name: string;
  author_phone?: string | null;
  author_email?: string | null;
  target_user_id: string;
  target_user_name: string;
  target_user_role: UserRole;
  target_user_phone?: string | null;
  target_user_email?: string | null;
  target_circle_system_id?: number | null;
  target_circle_system_name?: string | null;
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
  reviewed_at: string | null;
  student_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeacherRequestItem {
  id: number;
  teacher_id: string;
  teacher_name: string;
  student_id: string;
  student_name: string;
  request_type: RequestType;
  current_circle_system_id?: number | null;
  current_circle_system_name?: string | null;
  current_circle_session_mode?: SessionMode | null;
  current_circle_sessions_per_month?: number | null;
  requested_circle_system_id?: number | null;
  requested_circle_system_name?: string | null;
  requested_circle_session_mode?: SessionMode | null;
  requested_circle_sessions_per_month?: number | null;
  reason: string | null;
  status: RequestStatus;
  reviewed_by: string | null;
  reviewer_name: string | null;
  admin_notes?: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface ComplaintItem {
  id: number;
  complainant_id: string;
  complainant_name: string;
  target_user_id: string;
  target_user_name: string;
  target_role: UserRole;
  message: string;
  edited_message?: string | null;
  is_forwarded_to_target: boolean;
  forwarded_by: string | null;
  forwarded_at: string | null;
  status: ComplaintStatus;
  admin_reply: string | null;
  replied_by: string | null;
  created_at: string;
  replied_at: string | null;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  target_audience: AudienceType;
  attachment_url: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  created_by: string;
  author_name: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PaymentItem {
  id: number;
  student_id: string;
  student_name: string;
  student_phone: string;
  guardian_phone: string;
  circle_system_name: string | null;
  sessions_per_month: number | null;
  session_mode: SessionMode | null;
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
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentPaymentStatusEntry {
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  guardian_phone: string;
  circle_system_name: string | null;
  sessions_per_month: number | null;
  session_mode: SessionMode | null;
  teacher_id: string | null;
  teacher_name: string | null;
  payment_status: 'Not_Submitted' | PaymentStatus;
  payment_id: number | null;
  amount: string | null;
  receipt_url: string | null;
  reviewer_reply: string | null;
  reviewed_at: string | null;
}

export interface PaymentsOverviewResponse {
  period: { month: number; year: number };
  payments: PaymentItem[];
  current_month_payment?: PaymentItem | null;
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
