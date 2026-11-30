import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckCheck,
  Edit3,
  FilePlus2,
  FileText,
  GraduationCap,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  reportsApi,
  requestsApi,
  schedulesApi,
  studentsApi,
  usersApi
} from '../../api/endpoints';
import {
  AccountStatus,
  CircleSystem,
  ReportItem,
  ScheduleItem,
  SessionStatus,
  StudentDashboardSummary,
  UserSummary
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  APPROVAL_STATUS_LABELS,
  formatArabicMonth,
  SESSION_MODE_LABELS,
  SESSION_STATUS_LABELS,
  STATUS_LABELS
} from '../../components/labels';
import {
  getStudentScheduleHeaderSummary,
  groupSchedulesByBatch
} from '../../components/scheduleUtils';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { useAuth } from '../auth/AuthContext';

type StudentDetailSection = 'schedules' | 'reports';

const WEEKDAY_OPTIONS = [
  { value: 6, label: 'السبت' },
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' }
] as const;

export function StudentDetailPage({
  initialSection = 'schedules'
}: {
  initialSection?: StudentDetailSection;
}) {
  const { studentId } = useParams<{ studentId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const viewParam = searchParams.get('view');
  const [activeSection, setActiveSection] = useState<StudentDetailSection>(
    viewParam === 'reports' ? 'reports' : initialSection
  );

  useEffect(() => {
    if (viewParam === 'reports') {
      setActiveSection('reports');
    } else if (viewParam === 'schedules') {
      setActiveSection('schedules');
    }
  }, [viewParam]);

  const switchSection = (sec: StudentDetailSection) => {
    setActiveSection(sec);
    const nextParams = new URLSearchParams(searchParams);
    if (sec === 'reports') {
      nextParams.set('view', 'reports');
    } else {
      nextParams.delete('view');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const [summary, setSummary] = useState<StudentDashboardSummary | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [teachers, setTeachers] = useState<UserSummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Schedule Modal
  const [schModalOpen, setSchModalOpen] = useState(false);
  const [schMode, setSchMode] = useState<'single' | 'batch'>('single');
  const [schDate, setSchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [schTime, setSchTime] = useState('16:00');
  const [schTotalSessions, setSchTotalSessions] = useState(8);
  const [schWeekdays, setSchWeekdays] = useState<number[]>([]);
  const [schIntervalDays, setSchIntervalDays] = useState(7);
  const [schNotes, setSchNotes] = useState('');

  // Report Modal
  const [repModalOpen, setRepModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<ReportItem | null>(null);
  const [repAttendance, setRepAttendance] = useState(1);
  const [repAbsence, setRepAbsence] = useState(0);
  const [repMemorized, setRepMemorized] = useState('');
  const [repRecited, setRepRecited] = useState('');
  const [repNotes, setRepNotes] = useState('');

  // Teacher Circle Change Request Modal
  const [circleReqOpen, setCircleReqOpen] = useState(false);
  const [targetCircleId, setTargetCircleId] = useState<number | ''>('');
  const [circleReqReason, setCircleReqReason] = useState('');

  // SuperAdmin Edit Student Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editGuardianPhone, setEditGuardianPhone] = useState('');
  const [editCircleId, setEditCircleId] = useState<number | ''>('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editCurrentLevel, setEditCurrentLevel] = useState('');
  const [editStatus, setEditStatus] = useState<AccountStatus>('Approved');

  const isAdmin = user?.role === 'SuperAdmin';
  const isTeacher = user?.role === 'Teacher';
  const isSupervisor = user?.role === 'Supervisor';

  const backPath = isAdmin ? '/admin' : isTeacher ? '/teacher' : '/supervisor';

  const loadData = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError(null);
    try {
      const [studentRes, schedulesRes, reportsRes] = await Promise.all([
        studentsApi.getById(studentId),
        schedulesApi.listSchedules({ student_id: studentId }),
        reportsApi.list({ target_user_id: studentId })
      ]);
      setSummary(studentRes.data);
      setSchedules(schedulesRes.data.schedules);
      setReports(reportsRes.data.reports);

      if (isAdmin || isTeacher) {
        const csRes = await schedulesApi.listCircleSystems(isAdmin);
        setCircleSystems(csRes.data.circle_systems);
      }

      if (isAdmin) {
        const teaRes = await usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 });
        setTeachers(teaRes.data.users);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [studentId, isAdmin, isTeacher]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Silent status update (no slow feedback toast!)
  const handleScheduleStatus = async (id: number, status: SessionStatus) => {
    setError(null);
    try {
      await schedulesApi.updateScheduleStatus(id, { status });
      setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleApproval = async (id: number, decision: 'Approved' | 'Rejected') => {
    try {
      await schedulesApi.approveSchedule(id, decision);
      setFeedback(decision === 'Approved' ? 'تم اعتماد الموعد.' : 'تم رفض الموعد.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleApprovePendingList = async (ids: number[]) => {
    if (ids.length === 0) return;
    try {
      await schedulesApi.approveBatchSchedules(ids, 'Approved');
      setFeedback(`تم اعتماد ${ids.length} موعداً للطالب بنجاح.`);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleDeleteSchedule = async (id: number) => {
    try {
      await schedulesApi.deleteSchedule(id);
      setFeedback('تم حذف الموعد.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleCreateSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await schedulesApi.createSchedule({
        mode: schMode,
        student_id: studentId,
        ...(schMode === 'single'
          ? { session_date: schDate }
          : {
              start_date: schDate,
              total_sessions: Number(schTotalSessions),
              weekdays: schWeekdays.length > 0 ? schWeekdays : undefined,
              interval_days: schWeekdays.length === 0 ? Number(schIntervalDays) : undefined
            }),
        start_time: schTime,
        notes: schNotes.trim() || undefined
      });
      setSchModalOpen(false);
      setSchNotes('');
      setFeedback(
        isTeacher
          ? res.data.overflow_count && res.data.overflow_count > 0
            ? `تم إرسال ${res.data.created_count} موعداً للاعتماد (تم فصل ${res.data.overflow_count} موعداً إضافياً في جدول مستقل لعدم تجاوز الحصة الشهرية).`
            : 'تم إرسال المواعيد بانتظار موافقة الإدارة.'
          : res.message ?? 'تمت إضافة المواعيد بنجاح.'
      );
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openEditStudent = () => {
    if (!summary) return;
    const st = summary.student;
    setEditFullName(st.full_name);
    setEditEmail(st.email);
    setEditPhone(st.phone);
    setEditGuardianPhone(st.guardian_phone);
    setEditCircleId(st.circle_system_id ?? '');
    setEditTeacherId(st.teacher_id ?? '');
    setEditCurrentLevel(st.current_level ?? 'مبتدئ');
    setEditStatus(st.status);
    setEditModalOpen(true);
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSubmitting(true);
    setError(null);
    try {
      await studentsApi.updateFull(studentId, {
        full_name: editFullName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        guardian_phone: editGuardianPhone.trim(),
        circle_system_id: editCircleId ? Number(editCircleId) : null,
        teacher_id: editTeacherId || null,
        current_level: editCurrentLevel.trim() || 'مبتدئ',
        status: editStatus
      });
      setEditModalOpen(false);
      setFeedback('تم تحديث ملف الطالب بنجاح.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openReportModal = (existing?: ReportItem) => {
    if (existing) {
      setEditingReport(existing);
      setRepAttendance(existing.attendance_count);
      setRepAbsence(existing.absence_count);
      setRepMemorized(existing.memorized_amount ?? '');
      setRepRecited(existing.recited_amount ?? '');
      setRepNotes(existing.notes ?? '');
    } else {
      setEditingReport(null);
      setRepAttendance(1);
      setRepAbsence(0);
      setRepMemorized('');
      setRepRecited('');
      setRepNotes('');
    }
    setRepModalOpen(true);
  };

  const handleSaveReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSubmitting(true);
    setError(null);
    try {
      if (editingReport) {
        await reportsApi.update(editingReport.id, {
          attendance_count: Number(repAttendance),
          absence_count: Number(repAbsence),
          memorized_amount: repMemorized.trim() || null,
          recited_amount: repRecited.trim() || null,
          notes: repNotes.trim() || null
        });
      } else {
        await reportsApi.create({
          type: 'Student_Progress',
          target_user_id: studentId,
          attendance_count: Number(repAttendance),
          absence_count: Number(repAbsence),
          memorized_amount: repMemorized.trim() || undefined,
          recited_amount: repRecited.trim() || undefined,
          notes: repNotes.trim() || undefined
        });
      }
      setRepModalOpen(false);
      setFeedback(editingReport ? 'تم تحديث التقرير.' : 'تم رفع التقرير بنجاح.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkReportReviewed = async (reportId: number) => {
    setError(null);
    try {
      const res = await reportsApi.review(reportId);
      setReports((prev) => prev.map((r) => (r.id === reportId ? res.data.report : r)));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleSubmitCircleChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentId || !targetCircleId) return;
    setSubmitting(true);
    setError(null);
    try {
      await requestsApi.create({
        student_id: studentId,
        request_type: 'Change_Circle',
        requested_circle_system_id: Number(targetCircleId),
        reason: circleReqReason.trim()
      });
      setCircleReqOpen(false);
      setCircleReqReason('');
      setFeedback('تم إرسال طلب تغيير نظام الحلقة إلى الإدارة للاعتماد.');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const st = summary?.student;
  const scheduleBatches = groupSchedulesByBatch(schedules);
  const scheduleHeader = getStudentScheduleHeaderSummary(
    schedules,
    scheduleBatches,
    summary?.period
  );
  const reviewedReportsCount = reports.filter((r) => r.is_reviewed).length;
  const unreviewedReportsCount = reports.length - reviewedReportsCount;

  // Live quota check for Add Schedule modal
  const [selYear, selMonth] = schDate.split('-').map(Number);
  const studentQuota = st?.sessions_per_month ?? null;
  const monthPrimaryRows = schedules.filter((s) => {
    const [sy, sm] = s.session_date.split('-').map(Number);
    return (
      sy === selYear &&
      sm === selMonth &&
      !s.is_overflow &&
      s.approval_status !== 'Rejected'
    );
  });
  const monthActiveCount = monthPrimaryRows.filter((s) => s.status !== 'Cancelled').length;
  const monthCancelledCount = monthPrimaryRows.filter((s) => s.status === 'Cancelled').length;

  const navItems: SidebarNavItem[] = [
    { id: 'schedules', label: 'ملف الطالب والجداول', icon: <GraduationCap className="w-4 h-4" /> },
    {
      id: 'reports',
      label: 'التقارير',
      icon: <FileText className="w-4 h-4" />,
      badgeCount: unreviewedReportsCount > 0 ? unreviewedReportsCount : undefined
    }
  ];

  return (
    <DashboardLayout
      title={st ? `ملف الطالب: ${st.full_name}` : 'ملف الطالب'}
      navItems={navItems}
      activeTab={activeSection}
      onTabChange={(id) => switchSection(id as StudentDetailSection)}
    >
      <div className="space-y-5">
        {/* Sticky Student Identity & Summary Header */}
        <div className="sticky top-[64px] lg:top-0 z-10 -mx-3 sm:-mx-4 lg:-mx-6 px-3 sm:px-4 lg:px-6 py-3 bg-light-bg dark:bg-dark-bg border-b border-light-border dark:border-dark-border space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate(backPath)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>العودة</span>
              </button>

              {st && (
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-brand-emerald dark:text-dark-text truncate">
                    {st.full_name}
                  </h2>
                  <StatusBadge label={STATUS_LABELS[st.status]} statusKey={st.status} />
                  {st.circle_system_name && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                      {st.circle_system_name}
                      {st.session_mode ? ` • ${SESSION_MODE_LABELS[st.session_mode]}` : ''}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {activeSection === 'schedules' ? (
                <button
                  type="button"
                  onClick={() => switchSection('reports')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] border border-brand-gold bg-light-surface dark:bg-dark-surface text-xs font-bold hover:bg-light-subtle dark:hover:bg-dark-subtle"
                >
                  {unreviewedReportsCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-yellow-400 shrink-0" />
                  )}
                  <FileText className="w-3.5 h-3.5 text-brand-gold" />
                  <span>التقارير</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchSection('schedules')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] border border-brand-emerald bg-light-surface dark:bg-dark-surface text-xs font-bold text-brand-emerald dark:text-brand-gold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>البيانات والجداول</span>
                </button>
              )}

              {isTeacher && st && (
                <button
                  type="button"
                  onClick={() => {
                    const available = circleSystems.filter((cs) => cs.id !== st.circle_system_id);
                    setTargetCircleId(available[0]?.id ?? '');
                    setCircleReqReason('');
                    setCircleReqOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-brand-gold" />
                  <span>طلب تغيير الحلقة</span>
                </button>
              )}

              {isAdmin && st && (
                <button
                  type="button"
                  onClick={openEditStudent}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>تعديل الطالب</span>
                </button>
              )}

              {(isAdmin || isTeacher) && st && activeSection === 'schedules' && (
                <button
                  type="button"
                  onClick={() => {
                    setSchTotalSessions(st.sessions_per_month ?? 8);
                    setSchModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                >
                  <CalendarPlus className="w-4 h-4" />
                  <span>إضافة موعد / جدول</span>
                </button>
              )}

              {(isAdmin || isTeacher) && st && activeSection === 'reports' && (
                <button
                  type="button"
                  onClick={() => openReportModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>رفع تقرير تقدم</span>
                </button>
              )}
            </div>
          </div>

          {/* Clean Schedules Summary Strip near student name/schedules header */}
          {st && activeSection === 'schedules' && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-light-secondary dark:text-dark-secondary pt-1 border-t border-light-border/60 dark:border-dark-border/60">
              <span>
                <strong className="text-light-text dark:text-dark-text">إجمالي الجداول:</strong>{' '}
                {scheduleHeader.total_tables} ({scheduleHeader.total_sessions} حصة)
              </span>
              <span>
                <strong className="text-light-text dark:text-dark-text">الجدول الحالي:</strong>{' '}
                {scheduleHeader.current_schedule_title}
              </span>
              <span>
                <strong className="text-brand-emerald dark:text-brand-gold">الشهر النشط:</strong>{' '}
                {scheduleHeader.active_month_label}
                {st.sessions_per_month
                  ? ` (${scheduleHeader.active_in_current_month}/${st.sessions_per_month})`
                  : ''}
              </span>
            </div>
          )}
        </div>

        {feedback && (
          <div className="p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading || !st ? (
          <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
            جارٍ تحميل بيانات الطالب...
          </div>
        ) : activeSection === 'schedules' ? (
          <>
            {/* Student Basic Info Card */}
            <section className="p-5 rounded-[16px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-light-secondary dark:text-dark-secondary">
                <span>
                  {st.email} — {st.phone}
                </span>
                {st.sessions_per_month && (
                  <span className="font-bold text-brand-emerald dark:text-brand-gold">
                    الحصة الشهرية: {st.sessions_per_month} حصص •{' '}
                    {st.session_mode ? SESSION_MODE_LABELS[st.session_mode] : 'فردي'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">
                    نظام الحلقات
                  </span>
                  <strong className="text-sm">
                    {st.circle_system_name ?? 'غير محدد'}
                    {st.session_mode ? ` (${SESSION_MODE_LABELS[st.session_mode]})` : ''}
                  </strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">
                    المعلمة المسؤولة
                  </span>
                  <strong className="text-sm">{st.teacher_name ?? 'غير معيّنة'}</strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">
                    هاتف ولي الأمر
                  </span>
                  <strong className="text-sm">{st.guardian_phone}</strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">
                    المستوى الحالي
                  </span>
                  <strong className="text-sm">{st.current_level ?? 'مبتدئ'}</strong>
                </div>
              </div>
            </section>

            {/* Separate Schedule Tables (Newest First, Max 4 Visible Rows + Internal Scroll) */}
            {scheduleBatches.length === 0 ? (
              <section className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد حصص مسجلة لهذا الطالب.
              </section>
            ) : (
              <div className="space-y-4">
                {scheduleBatches.map((batch) => (
                  <section
                    key={batch.batch_id}
                    className={`bg-light-surface dark:bg-dark-surface border rounded-[14px] p-4 sm:p-5 space-y-3 ${
                      batch.is_overflow
                        ? 'border-brand-gold'
                        : 'border-light-border dark:border-dark-border'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold">{batch.title}</h3>
                          {batch.is_overflow && (
                            <span className="text-[11px] font-bold text-brand-gold-hover dark:text-brand-gold">
                              (جدول منفصل إضافي)
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-light-secondary dark:text-dark-secondary mt-0.5">
                          {batch.month_label}
                        </p>
                      </div>

                      {(isAdmin || isSupervisor) && batch.pending_ids.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleApprovePendingList(batch.pending_ids)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
                        >
                          <CheckCheck className="w-4 h-4" />
                          <span>اعتماد المواعيد المعلقة</span>
                        </button>
                      )}
                    </div>

                    {/* 4-row vertical scroll container inside each schedule table */}
                    <div className="overflow-x-auto overflow-y-auto max-h-[246px] rounded-[10px] border border-light-border dark:border-dark-border">
                      <table className="w-full min-w-[660px] text-right text-sm">
                        <thead className="sticky top-0 z-10 bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs">
                          <tr>
                            <th className="py-2.5 px-3">التاريخ والوقت</th>
                            <th className="py-2.5 px-3">المعلمة</th>
                            <th className="py-2.5 px-3">حالة الحصة</th>
                            <th className="py-2.5 px-3">اعتماد الإدارة</th>
                            <th className="py-2.5 px-3">تأكيد الطالب</th>
                            <th className="py-2.5 px-3">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-border dark:divide-dark-border">
                          {batch.schedules.map((s) => (
                            <tr key={s.id}>
                              <td className="py-2.5 px-3 text-xs font-bold whitespace-nowrap">
                                {s.session_date} — {s.start_time.slice(0, 5)}
                              </td>
                              <td className="py-2.5 px-3 text-xs">{s.teacher_name}</td>
                              <td className="py-2.5 px-3">
                                <StatusBadge
                                  label={SESSION_STATUS_LABELS[s.status]}
                                  statusKey={s.status}
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <StatusBadge
                                  label={APPROVAL_STATUS_LABELS[s.approval_status]}
                                  statusKey={s.approval_status}
                                />
                              </td>
                              <td className="py-2.5 px-3 text-xs">
                                {s.student_confirmed ? (
                                  <StatusBadge label="مؤكد من الطالب" variant="approved" />
                                ) : (
                                  <span className="text-light-secondary dark:text-dark-secondary">
                                    —
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(isAdmin || isTeacher) && (
                                    <select
                                      value={s.status}
                                      onChange={(e) =>
                                        void handleScheduleStatus(
                                          s.id,
                                          e.target.value as SessionStatus
                                        )
                                      }
                                      className="px-2 py-1 rounded-[8px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                                    >
                                      <option value="Scheduled">مجدولة</option>
                                      <option value="Completed">مكتملة</option>
                                      <option value="Absent">غائب</option>
                                      <option value="Cancelled">ملغاة</option>
                                    </select>
                                  )}
                                  {(isAdmin || isSupervisor) && s.approval_status === 'Pending' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleApproval(s.id, 'Approved')}
                                        className="p-1.5 rounded-[8px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark"
                                        title="اعتماد"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleApproval(s.id, 'Rejected')}
                                        className="p-1.5 rounded-[8px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark"
                                        title="رفض"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteSchedule(s.id)}
                                      className="p-1.5 rounded-[8px] text-status-alert-text dark:text-status-alert-text-dark hover:bg-status-alert-bg dark:hover:bg-status-alert-bg-dark"
                                      title="حذف"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        ) : (
          /* Dedicated Reports View */
          <section className="space-y-4">
            {/* Clean Reports Summary Bar */}
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-extrabold">تقارير تقدم الطالب</h3>
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                <span>إجمالي التقارير: {reports.length}</span>
                <span className="text-status-approved-text dark:text-status-approved-text-dark">
                  تم الاطلاع / معتمد: {reviewedReportsCount}
                </span>
                <span className="inline-flex items-center gap-1.5 text-status-pending-text dark:text-status-pending-text-dark">
                  {unreviewedReportsCount > 0 && (
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />
                  )}
                  <span>بانتظار الاطلاع: {unreviewedReportsCount}</span>
                </span>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد تقارير تقدم لهذا الطالب بعد.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {reports.map((rep) => {
                  const isUnreviewed = !rep.is_reviewed;
                  return (
                    <div
                      key={rep.id}
                      className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-2.5 ${
                        isUnreviewed
                          ? 'border-brand-gold'
                          : 'border-light-border dark:border-dark-border'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          {isUnreviewed && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0"
                              title="لم يتم الاطلاع بعد"
                            />
                          )}
                          <span className="font-bold">بواسطة: {rep.author_name}</span>
                          <span className="text-light-secondary dark:text-dark-secondary">
                            ({new Date(rep.created_at).toLocaleDateString('ar-EG')})
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {(isAdmin || isSupervisor) && isUnreviewed && (
                            <button
                              type="button"
                              onClick={() => void handleMarkReportReviewed(rep.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white font-bold"
                            >
                              <Check className="w-3 h-3" />
                              <span>تم الاطلاع / اعتماد</span>
                            </button>
                          )}
                          {!isUnreviewed && (
                            <span className="text-[11px] font-bold text-status-approved-text dark:text-status-approved-text-dark">
                              تم الاطلاع ✓
                            </span>
                          )}
                          {(isAdmin || rep.author_id === user?.id) && (
                            <button
                              type="button"
                              onClick={() => openReportModal(rep)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] border border-light-border dark:border-dark-border font-bold"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>تعديل</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs text-light-secondary dark:text-dark-secondary">
                        <span>الحضور: {rep.attendance_count}</span>
                        <span>الغياب: {rep.absence_count}</span>
                      </div>

                      {rep.memorized_amount && (
                        <p className="text-xs">
                          <strong>الحفظ:</strong> {rep.memorized_amount}
                        </p>
                      )}
                      {rep.recited_amount && (
                        <p className="text-xs">
                          <strong>المراجعة:</strong> {rep.recited_amount}
                        </p>
                      )}
                      {rep.notes && (
                        <p className="text-xs text-light-secondary dark:text-dark-secondary bg-light-subtle dark:bg-dark-subtle p-2.5 rounded-[8px]">
                          {rep.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Add Schedule Modal */}
      <Modal
        isOpen={schModalOpen}
        onClose={() => setSchModalOpen(false)}
        title={`إضافة موعد / جدول: ${st?.full_name ?? ''}`}
      >
        <form onSubmit={(e) => void handleCreateSchedule(e)} className="space-y-3.5">
          {studentQuota && selYear && selMonth && (
            <div
              className={`p-2.5 rounded-[10px] text-xs font-semibold ${
                monthActiveCount >= studentQuota
                  ? 'bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark'
                  : 'bg-light-subtle dark:bg-dark-subtle text-light-text dark:text-dark-text'
              }`}
            >
              {monthActiveCount >= studentQuota ? (
                <span>
                  تم استيفاء الحصة الشهرية ({monthActiveCount}/{studentQuota}) في{' '}
                  {formatArabicMonth(selMonth, selYear)}. سيتم وضع الحصص الإضافية في جدول مستقل.
                </span>
              ) : (
                <span>
                  الحصة الشهرية في {formatArabicMonth(selMonth, selYear)}: {monthActiveCount} من{' '}
                  {studentQuota}
                  {monthCancelledCount > 0
                    ? ` (توجد ${monthCancelledCount} حصة ملغاة تتيح التعويض ضمن الباقة)`
                    : ''}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 p-1 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
            <button
              type="button"
              onClick={() => setSchMode('single')}
              className={`py-1.5 rounded-[8px] text-xs font-bold ${
                schMode === 'single' ? 'bg-brand-emerald text-white' : ''
              }`}
            >
              موعد واحد
            </button>
            <button
              type="button"
              onClick={() => setSchMode('batch')}
              className={`py-1.5 rounded-[8px] text-xs font-bold ${
                schMode === 'batch' ? 'bg-brand-emerald text-white' : ''
              }`}
            >
              جدول دفعة (مستقل)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {schMode === 'batch' ? 'تاريخ البداية' : 'التاريخ'}
              </label>
              <input
                type="date"
                required
                value={schDate}
                onChange={(e) => setSchDate(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الوقت</label>
              <input
                type="time"
                required
                value={schTime}
                onChange={(e) => setSchTime(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>

          {schMode === 'batch' && (
            <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">عدد الحصص</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    required
                    value={schTotalSessions}
                    onChange={(e) => setSchTotalSessions(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                  />
                </div>
                {schWeekdays.length === 0 && (
                  <div>
                    <label className="block text-xs font-bold mb-1">كل (أيام)</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={schIntervalDays}
                      onChange={(e) => setSchIntervalDays(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                    />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_OPTIONS.map((d) => {
                  const active = schWeekdays.includes(d.value);
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() =>
                        setSchWeekdays((prev) =>
                          prev.includes(d.value)
                            ? prev.filter((x) => x !== d.value)
                            : [...prev, d.value]
                        )
                      }
                      className={`px-2.5 py-1 rounded-[8px] text-xs font-bold border ${
                        active
                          ? 'bg-brand-emerald text-white border-brand-emerald'
                          : 'bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات</label>
            <input
              type="text"
              value={schNotes}
              onChange={(e) => setSchNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSchModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
            >
              حفظ
            </button>
          </div>
        </form>
      </Modal>

      {/* Teacher Request Circle Change Modal */}
      <Modal
        isOpen={circleReqOpen}
        onClose={() => setCircleReqOpen(false)}
        title={`طلب تغيير نظام الحلقة للطالب: ${st?.full_name ?? ''}`}
      >
        <form onSubmit={(e) => void handleSubmitCircleChange(e)} className="space-y-3.5">
          <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle text-xs">
            <strong>النظام الحالي:</strong> {st?.circle_system_name ?? 'غير محدد'}
            {st?.sessions_per_month ? ` (${st.sessions_per_month} حصص/شهر` : ''}
            {st?.session_mode ? ` — ${SESSION_MODE_LABELS[st.session_mode]})` : st?.sessions_per_month ? ')' : ''}
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">نظام الحلقة الجديد المطلوب</label>
            <select
              required
              value={targetCircleId}
              onChange={(e) => setTargetCircleId(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            >
              <option value="">اختر النظام الجديد...</option>
              {circleSystems
                .filter((cs) => cs.id !== st?.circle_system_id)
                .map((cs) => (
                  <option key={cs.id} value={cs.id}>
                    {cs.name} — {cs.sessions_per_month} حصص/شهر ({SESSION_MODE_LABELS[cs.session_mode]})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">السبب (للموافقة الإدارية)</label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={circleReqReason}
              onChange={(e) => setCircleReqReason(e.target.value)}
              placeholder="وضح سبب طلب تغيير نظام الحلقة..."
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCircleReqOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold disabled:opacity-60"
            >
              إرسال الطلب للإدارة
            </button>
          </div>
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal
        isOpen={repModalOpen}
        onClose={() => setRepModalOpen(false)}
        title={editingReport ? 'تعديل التقرير' : 'رفع تقرير تقدم للطالب'}
      >
        <form onSubmit={(e) => void handleSaveReport(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">الحضور</label>
              <input
                type="number"
                min={0}
                value={repAttendance}
                onChange={(e) => setRepAttendance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الغياب</label>
              <input
                type="number"
                min={0}
                value={repAbsence}
                onChange={(e) => setRepAbsence(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">مقدار الحفظ</label>
            <input
              type="text"
              value={repMemorized}
              onChange={(e) => setRepMemorized(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">مقدار المراجعة</label>
            <input
              type="text"
              value={repRecited}
              onChange={(e) => setRepRecited(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات</label>
            <textarea
              rows={3}
              value={repNotes}
              onChange={(e) => setRepNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRepModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
            >
              حفظ التقرير
            </button>
          </div>
        </form>
      </Modal>

      {/* Admin Edit Student Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="تعديل ملف الطالب الكامل"
      >
        <form onSubmit={(e) => void handleSaveStudent(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
            <input
              type="text"
              required
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
              <input
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">هاتف ولي الأمر</label>
              <input
                type="tel"
                required
                value={editGuardianPhone}
                onChange={(e) => setEditGuardianPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المستوى</label>
              <input
                type="text"
                value={editCurrentLevel}
                onChange={(e) => setEditCurrentLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">نظام الحلقات</label>
              <select
                value={editCircleId}
                onChange={(e) => setEditCircleId(e.target.value ? Number(e.target.value) : '')}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">غير محدد</option>
                {circleSystems.map((cs) => (
                  <option key={cs.id} value={cs.id}>
                    {cs.name} ({cs.sessions_per_month} • {SESSION_MODE_LABELS[cs.session_mode]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المعلمة</label>
              <select
                value={editTeacherId}
                onChange={(e) => setEditTeacherId(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">بدون معلمة</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">حالة الحساب</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            >
              <option value="Approved">معتمد</option>
              <option value="Pending">قيد المراجعة</option>
              <option value="Rejected">مرفوض / معطل</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
            >
              حفظ التعديلات
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
