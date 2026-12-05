import { apiClient } from './client';
import {
  AccountStatus,
  AnnouncementItem,
  ApiResponse,
  AudienceType,
  CircleSystem,
  ComplaintItem,
  ComplaintStatus,
  ComplaintTargetOption,
  GenderType,
  NotificationItem,
  PaymentItem,
  PaymentsOverviewResponse,
  PaymentStatus,
  ReportItem,
  ReportType,
  RequestStatus,
  RequestType,
  ScheduleApprovalStatus,
  ScheduleItem,
  SessionMode,
  SessionStatus,
  StudentCircleGroup,
  StudentDashboardSummary,
  StudentDirectoryEntry,
  StudentRecord,
  SupervisorsTeachersOverviewResponse,
  TeacherAttendanceLog,
  TeacherAttendanceStatus,
  TeacherRequestItem,
  UserDetails,
  UserRole,
  UserSummary
} from './types';

export const authApi = {
  register: async (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: 'Student' | 'Teacher' | 'Supervisor';
    gender: GenderType;
    age?: number;
    guardian_phone?: string;
    circle_system_id?: number;
  }) => {
    const res = await apiClient.post<ApiResponse<{ user: UserSummary }>>('/auth/register', payload);
    return res.data;
  },

  verifyOtp: async (payload: { email: string; otp_code: string }) => {
    const res = await apiClient.post<ApiResponse<{ user: UserSummary }>>('/auth/verify-otp', payload);
    return res.data;
  },

  resendOtp: async (payload: { email: string }) => {
    const res = await apiClient.post<ApiResponse<unknown>>('/auth/resend-otp', payload);
    return res.data;
  },


  forgotPassword: async (payload: { email: string }) => {
    const res = await apiClient.post<ApiResponse<unknown>>('/auth/forgot-password', payload);
    return res.data;
  },

  resetPassword: async (payload: {
    email: string;
    otp_code: string;
    new_password: string;
  }) => {
    const res = await apiClient.post<ApiResponse<unknown>>('/auth/reset-password', payload);
    return res.data;
  },

  login: async (payload: { identifier: string; password: string }) => {
    const res = await apiClient.post<ApiResponse<{ token: string; user: UserSummary }>>(
      '/auth/login',
      payload
    );
    return res.data;
  },

  me: async () => {
    const res = await apiClient.get<ApiResponse<{ user: UserSummary }>>('/auth/me');
    return res.data;
  }
};

export const usersApi = {
  list: async (params?: {
    role?: UserRole;
    status?: AccountStatus;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const res = await apiClient.get<
      ApiResponse<{
        users: UserSummary[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>
    >('/users', { params });
    return res.data;
  },

  listPending: async () => {
    const res = await apiClient.get<
      ApiResponse<{
        users: UserSummary[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>
    >('/users/pending', { params: { limit: 100 } });
    return res.data;
  },

  getById: async (userId: string) => {
    const res = await apiClient.get<ApiResponse<{ user: UserDetails }>>(`/users/${userId}`);
    return res.data;
  },

  getSupervisorsOverview: async () => {
    const res = await apiClient.get<ApiResponse<SupervisorsTeachersOverviewResponse>>(
      '/users/supervisors-overview'
    );
    return res.data;
  },

  create: async (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    gender: GenderType;
    age?: number;
    guardian_phone?: string;
    circle_system_id?: number;
    teacher_id?: string | null;
    current_level?: string;
    can_delete_users?: boolean;
  }) => {
    const res = await apiClient.post<ApiResponse<{ user: UserSummary }>>('/users', payload);
    return res.data;
  },

  approve: async (
    userId: string,
    payload: { circle_system_id?: number; teacher_id?: string | null; supervisor_id?: string }
  ) => {
    const res = await apiClient.patch<ApiResponse<{ user: UserDetails }>>(
      `/users/${userId}/approve`,
      payload
    );
    return res.data;
  },

  reject: async (userId: string, reason?: string) => {
    const res = await apiClient.patch<ApiResponse<{ user: UserSummary }>>(
      `/users/${userId}/reject`,
      { reason }
    );
    return res.data;
  },

  update: async (
    userId: string,
    payload: Partial<{
      full_name: string;
      email: string;
      phone: string;
      password: string;
      role: UserRole;
      gender: GenderType;
      age: number | null;
      status: AccountStatus;
      guardian_phone: string;
      circle_system_id: number | null;
      teacher_id: string | null;
      current_level: string;
      can_delete_users: boolean;
    }>
  ) => {
    const res = await apiClient.patch<ApiResponse<{ user: UserDetails }>>(
      `/users/${userId}`,
      payload
    );
    return res.data;
  },

  remove: async (userId: string) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/users/${userId}`);
    return res.data;
  },

  deactivate: async (userId: string, reason?: string) => {
    const res = await apiClient.patch<ApiResponse<{ user: UserSummary }>>(
      `/users/${userId}/deactivate`,
      { reason }
    );
    return res.data;
  },

  assignTeacherToSupervisor: async (supervisorId: string, teacherId: string) => {
    const res = await apiClient.post<ApiResponse<unknown>>(
      `/users/${supervisorId}/teachers`,
      { teacher_id: teacherId }
    );
    return res.data;
  },

  unassignTeacherFromSupervisor: async (supervisorId: string, teacherId: string) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(
      `/users/${supervisorId}/teachers/${teacherId}`
    );
    return res.data;
  }
};

export const schedulesApi = {
  listCircleSystems: async (includeInactive = false) => {
    const res = await apiClient.get<ApiResponse<{ circle_systems: CircleSystem[] }>>(
      '/schedules/circle-systems',
      { params: includeInactive ? { includeInactive: 'true' } : undefined }
    );
    return res.data;
  },

  createCircleSystem: async (payload: {
    name: string;
    session_mode: SessionMode;
    sessions_per_month: number;
    description?: string;
  }) => {
    const res = await apiClient.post<ApiResponse<{ circle_system: CircleSystem }>>(
      '/schedules/circle-systems',
      payload
    );
    return res.data;
  },

  updateCircleSystem: async (
    id: number,
    payload: Partial<{
      name: string;
      session_mode: SessionMode;
      sessions_per_month: number;
      description: string | null;
      is_active: boolean;
    }>
  ) => {
    const res = await apiClient.put<ApiResponse<{ circle_system: CircleSystem }>>(
      `/schedules/circle-systems/${id}`,
      payload
    );
    return res.data;
  },

  deleteCircleSystem: async (id: number) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(
      `/schedules/circle-systems/${id}`
    );
    return res.data;
  },

  listSchedules: async (params?: {
    student_id?: string;
    teacher_id?: string;
    month?: number;
    year?: number;
    status?: SessionStatus;
    approval_status?: ScheduleApprovalStatus;
  }) => {
    const res = await apiClient.get<ApiResponse<{ schedules: ScheduleItem[] }>>('/schedules', {
      params
    });
    return res.data;
  },

  approveSchedule: async (scheduleId: number, approval_status: 'Approved' | 'Rejected') => {
    const res = await apiClient.patch<ApiResponse<{ schedule: ScheduleItem }>>(
      `/schedules/${scheduleId}/approval`,
      { approval_status }
    );
    return res.data;
  },

  approveBatchSchedules: async (
    schedule_ids: number[],
    approval_status: 'Approved' | 'Rejected'
  ) => {
    const res = await apiClient.patch<ApiResponse<{ schedules: ScheduleItem[] }>>(
      '/schedules/approval-batch',
      { schedule_ids, approval_status }
    );
    return res.data;
  },

  confirmByStudent: async (scheduleId: number) => {
    const res = await apiClient.patch<ApiResponse<{ schedule: ScheduleItem }>>(
      `/schedules/${scheduleId}/confirm`
    );
    return res.data;
  },

  createSchedule: async (payload: {
    mode?: 'single' | 'batch';
    student_id?: string;
    student_ids?: string[];
    teacher_id?: string;
    session_date?: string;
    start_date?: string;
    start_time: string;
    total_sessions?: number;
    weekdays?: number[];
    interval_days?: number;
    notes?: string;
  }) => {
    const res = await apiClient.post<
      ApiResponse<{
        schedule: ScheduleItem;
        schedules: ScheduleItem[];
        created_count: number;
        overflow_count?: number;
      }>
    >('/schedules', payload);
    return res.data;
  },

  updateScheduleStatus: async (
    scheduleId: number,
    payload: { status?: SessionStatus; session_date?: string; start_time?: string; notes?: string | null }
  ) => {
    const res = await apiClient.patch<ApiResponse<{ schedule: ScheduleItem }>>(
      `/schedules/${scheduleId}/status`,
      payload
    );
    return res.data;
  },

  deleteSchedule: async (scheduleId: number) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/schedules/${scheduleId}`);
    return res.data;
  }
};

export const studentsApi = {
  list: async (params?: {
    groupBy?: 'circle_system';
    teacher_id?: string;
    circle_system_id?: number;
    search?: string;
  }) => {
    const res = await apiClient.get<
      ApiResponse<{ students: StudentRecord[]; grouped?: StudentCircleGroup[] }>
    >('/students', { params });
    return res.data;
  },

  getDashboard: async (params?: { student_id?: string; month?: number; year?: number }) => {
    const res = await apiClient.get<ApiResponse<StudentDashboardSummary>>('/students/dashboard', {
      params
    });
    return res.data;
  },

  getById: async (studentId: string) => {
    const res = await apiClient.get<ApiResponse<StudentDashboardSummary>>(
      `/students/${studentId}`
    );
    return res.data;
  },

  updateFull: async (
    studentId: string,
    payload: Partial<{
      full_name: string;
      email: string;
      phone: string;
      password: string;
      gender: GenderType;
      age: number | null;
      status: AccountStatus;
      guardian_phone: string;
      circle_system_id: number | null;
      teacher_id: string | null;
      current_level: string;
    }>
  ) => {
    const res = await apiClient.put<ApiResponse<{ student: StudentRecord }>>(
      `/students/${studentId}`,
      payload
    );
    return res.data;
  }
};

export const reportsApi = {
  list: async (params?: {
    type?: ReportType;
    target_user_id?: string;
    author_id?: string;
    circle_system_id?: number;
    search?: string;
  }) => {
    const res = await apiClient.get<ApiResponse<{ reports: ReportItem[] }>>('/reports', {
      params
    });
    return res.data;
  },

  create: async (payload: {
    type?: ReportType;
    target_user_id: string;
    attendance_count?: number;
    absence_count?: number;
    makeup_count?: number;
    absences_covered?: boolean | null;
    performance_level?: string | null;
    memorized_amount?: string;
    recited_amount?: string;
    notes?: string;
  }) => {
    const res = await apiClient.post<ApiResponse<{ report: ReportItem }>>('/reports', payload);
    return res.data;
  },

  update: async (
    id: number,
    payload: {
      attendance_count?: number;
      absence_count?: number;
      makeup_count?: number;
      absences_covered?: boolean | null;
      performance_level?: string | null;
      memorized_amount?: string | null;
      recited_amount?: string | null;
      notes?: string | null;
    }
  ) => {
    const res = await apiClient.put<ApiResponse<{ report: ReportItem }>>(`/reports/${id}`, payload);
    return res.data;
  },

  review: async (id: number) => {
    const res = await apiClient.patch<ApiResponse<{ report: ReportItem }>>(`/reports/${id}/review`);
    return res.data;
  },

  listTeacherAttendance: async (params?: {
    teacher_id?: string;
    status?: TeacherAttendanceStatus;
  }) => {
    const res = await apiClient.get<ApiResponse<{ logs: TeacherAttendanceLog[] }>>(
      '/reports/teacher-attendance',
      { params }
    );
    return res.data;
  },

  createTeacherAttendance: async (payload: {
    teacher_id: string;
    session_date: string;
    status: TeacherAttendanceStatus;
    makeup_provided?: boolean;
    makeup_date?: string | null;
    makeup_notes?: string | null;
    notes?: string | null;
  }) => {
    const res = await apiClient.post<ApiResponse<{ log: TeacherAttendanceLog }>>(
      '/reports/teacher-attendance',
      payload
    );
    return res.data;
  },

  updateTeacherAttendance: async (
    logId: number,
    payload: {
      session_date?: string;
      status?: TeacherAttendanceStatus;
      makeup_provided?: boolean;
      makeup_date?: string | null;
      makeup_notes?: string | null;
      notes?: string | null;
    }
  ) => {
    const res = await apiClient.patch<ApiResponse<{ log: TeacherAttendanceLog }>>(
      `/reports/teacher-attendance/${logId}`,
      payload
    );
    return res.data;
  },

  deleteTeacherAttendance: async (logId: number) => {
    const res = await apiClient.delete<ApiResponse<Record<string, never>>>(
      `/reports/teacher-attendance/${logId}`
    );
    return res.data;
  }
};

export const requestsApi = {
  listStudentsDirectory: async () => {
    const res = await apiClient.get<ApiResponse<{ students: StudentDirectoryEntry[] }>>(
      '/requests/students-directory'
    );
    return res.data;
  },

  list: async (params?: { status?: RequestStatus; request_type?: RequestType }) => {
    const res = await apiClient.get<ApiResponse<{ requests: TeacherRequestItem[] }>>('/requests', {
      params
    });
    return res.data;
  },

  create: async (payload: {
    student_id: string;
    request_type: RequestType;
    requested_circle_system_id?: number;
    reason: string;
  }) => {
    const res = await apiClient.post<ApiResponse<{ request: TeacherRequestItem }>>(
      '/requests',
      payload
    );
    return res.data;
  },

  review: async (requestId: number, status: 'Approved' | 'Rejected', admin_notes?: string) => {
    const res = await apiClient.patch<ApiResponse<{ request: TeacherRequestItem }>>(
      `/requests/${requestId}`,
      { status, ...(admin_notes?.trim() ? { admin_notes: admin_notes.trim() } : {}) }
    );
    return res.data;
  },

  remove: async (requestId: number) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/requests/${requestId}`);
    return res.data;
  }
};

export const complaintsApi = {
  listTargets: async () => {
    const res = await apiClient.get<ApiResponse<{ targets: ComplaintTargetOption[] }>>(
      '/complaints/targets'
    );
    return res.data;
  },

  list: async (params?: {
    target_role?: UserRole;
    status?: ComplaintStatus;
  }) => {
    const res = await apiClient.get<ApiResponse<{ complaints: ComplaintItem[] }>>('/complaints', {
      params
    });
    return res.data;
  },

  create: async (payload: { target_user_id?: string; message: string }) => {
    const res = await apiClient.post<ApiResponse<{ complaint: ComplaintItem }>>(
      '/complaints',
      payload
    );
    return res.data;
  },

  forward: async (id: number, edited_message?: string) => {
    const res = await apiClient.patch<ApiResponse<{ complaint: ComplaintItem }>>(
      `/complaints/${id}/forward`,
      edited_message ? { edited_message } : {}
    );
    return res.data;
  },

  reply: async (id: number, payload: { admin_reply: string; status?: 'Replied' | 'Closed' }) => {
    const res = await apiClient.patch<ApiResponse<{ complaint: ComplaintItem }>>(
      `/complaints/${id}/reply`,
      payload
    );
    return res.data;
  },

  remove: async (id: number) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/complaints/${id}`);
    return res.data;
  }
};

export const announcementsApi = {
  list: async (target_audience?: AudienceType) => {
    const res = await apiClient.get<ApiResponse<{ announcements: AnnouncementItem[] }>>(
      '/announcements',
      { params: target_audience ? { target_audience } : undefined }
    );
    return res.data;
  },

  create: async (payload: {
    title: string;
    content: string;
    target_audience: AudienceType;
    attachment?: File | null;
  }) => {
    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('content', payload.content);
    formData.append('target_audience', payload.target_audience);
    if (payload.attachment) {
      formData.append('attachment', payload.attachment);
    }

    const res = await apiClient.post<
      ApiResponse<{ announcement: AnnouncementItem; notified_users_count: number }>
    >('/announcements', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return res.data;
  },

  remove: async (id: number) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/announcements/${id}`);
    return res.data;
  }
};

export const notificationsApi = {
  list: async (unreadOnly = false) => {
    const res = await apiClient.get<
      ApiResponse<{ notifications: NotificationItem[]; unread_count: number }>
    >('/notifications', { params: { unreadOnly: String(unreadOnly), limit: 40 } });
    return res.data;
  },

  unreadCount: async () => {
    const res = await apiClient.get<ApiResponse<{ unread_count: number }>>(
      '/notifications/unread-count'
    );
    return res.data;
  },

  markAsRead: async (id: string) => {
    const res = await apiClient.patch<ApiResponse<{ notification: NotificationItem }>>(
      `/notifications/${id}/read`
    );
    return res.data;
  },

  markAllAsRead: async () => {
    const res = await apiClient.patch<ApiResponse<{ updated_count: number }>>(
      '/notifications/read-all'
    );
    return res.data;
  },

  removeOne: async (id: string) => {
    const res = await apiClient.delete<ApiResponse<unknown>>(`/notifications/${id}`);
    return res.data;
  },

  clearAll: async () => {
    const res = await apiClient.delete<ApiResponse<{ deleted_count: number }>>('/notifications');
    return res.data;
  }
};

export const paymentsApi = {
  list: async (params?: {
    month?: number;
    year?: number;
    status?: PaymentStatus;
    teacher_id?: string;
  }) => {
    const res = await apiClient.get<ApiResponse<PaymentsOverviewResponse>>('/payments', {
      params
    });
    return res.data;
  },

  submit: async (payload: {
    billing_month: number;
    billing_year: number;
    amount?: string;
    transfer_reference?: string;
    student_notes?: string;
    receipt: File;
  }) => {
    const formData = new FormData();
    formData.append('billing_month', String(payload.billing_month));
    formData.append('billing_year', String(payload.billing_year));
    if (payload.amount) formData.append('amount', payload.amount);
    if (payload.transfer_reference) {
      formData.append('transfer_reference', payload.transfer_reference);
    }
    if (payload.student_notes) formData.append('student_notes', payload.student_notes);
    formData.append('receipt', payload.receipt);

    const res = await apiClient.post<ApiResponse<{ payment: PaymentItem }>>(
      '/payments',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return res.data;
  },

  updateRejected: async (
    id: number,
    payload: {
      amount?: string;
      transfer_reference?: string;
      student_notes?: string;
      receipt?: File | null;
    }
  ) => {
    const formData = new FormData();
    if (payload.amount !== undefined) formData.append('amount', payload.amount);
    if (payload.transfer_reference !== undefined) {
      formData.append('transfer_reference', payload.transfer_reference);
    }
    if (payload.student_notes !== undefined) {
      formData.append('student_notes', payload.student_notes);
    }
    if (payload.receipt) formData.append('receipt', payload.receipt);

    const res = await apiClient.put<ApiResponse<{ payment: PaymentItem }>>(
      `/payments/${id}`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return res.data;
  },

  review: async (
    id: number,
    payload: { status: 'Approved' | 'Rejected'; reviewer_reply?: string }
  ) => {
    const res = await apiClient.patch<ApiResponse<{ payment: PaymentItem }>>(
      `/payments/${id}/review`,
      payload
    );
    return res.data;
  },

  remind: async (payload: {
    student_id: string;
    billing_month: number;
    billing_year: number;
    message?: string;
  }) => {
    const res = await apiClient.post<
      ApiResponse<{ student_id: string; student_name: string }>
    >('/payments/remind', payload);
    return res.data;
  },

  remindAll: async (payload: {
    billing_month: number;
    billing_year: number;
    teacher_id?: string;
    message?: string;
  }) => {
    const res = await apiClient.post<
      ApiResponse<{ reminded_count: number; student_ids: string[] }>
    >('/payments/remind-all', payload);
    return res.data;
  }
};
