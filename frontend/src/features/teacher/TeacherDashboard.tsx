import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpenCheck,
  Calendar,
  CalendarPlus,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Megaphone,
  MessageSquareWarning,
  Send,
  UserPlus,
  Users
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  announcementsApi,
  complaintsApi,
  reportsApi,
  requestsApi,
  schedulesApi,
  studentsApi
} from '../../api/endpoints';
import {
  AnnouncementItem,
  ComplaintItem,
  ComplaintTargetOption,
  ReportItem,
  RequestType,
  ScheduleItem,
  SessionStatus,
  StudentCircleGroup,
  StudentDirectoryEntry,
  StudentRecord,
  TeacherRequestItem
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  AUDIENCE_LABELS,
  COMPLAINT_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  ROLE_LABELS
} from '../../components/labels';
import { groupSchedulesByStudent } from '../../components/scheduleUtils';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { useAuth } from '../auth/AuthContext';

type TeacherTab = 'students' | 'schedules' | 'reports' | 'requests' | 'complaints' | 'announcements';

const WEEKDAY_OPTIONS = [
  { value: 6, label: 'السبت' },
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' }
] as const;

export function TeacherDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TeacherTab>('students');

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [groupedStudents, setGroupedStudents] = useState<StudentCircleGroup[]>([]);
  const [studentsDirectory, setStudentsDirectory] = useState<StudentDirectoryEntry[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [requests, setRequests] = useState<TeacherRequestItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintTargets, setComplaintTargets] = useState<ComplaintTargetOption[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Schedule filters & modal
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState<SessionStatus | ''>('');
  const [schModalOpen, setSchModalOpen] = useState(false);
  const [schMode, setSchMode] = useState<'single' | 'batch'>('single');
  const [schMultiMode, setSchMultiMode] = useState<'one' | 'multi'>('one');
  const [schStudentId, setSchStudentId] = useState('');
  const [schStudentIds, setSchStudentIds] = useState<string[]>([]);
  const [schDate, setSchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [schTime, setSchTime] = useState('16:00');
  const [schTotalSessions, setSchTotalSessions] = useState(8);
  const [schWeekdays, setSchWeekdays] = useState<number[]>([]);
  const [schIntervalDays, setSchIntervalDays] = useState(7);
  const [schNotes, setSchNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Report modal (create or edit)
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<ReportItem | null>(null);
  const [repStudentId, setRepStudentId] = useState('');
  const [repAttendance, setRepAttendance] = useState(1);
  const [repAbsence, setRepAbsence] = useState(0);
  const [repMemorized, setRepMemorized] = useState('');
  const [repRecited, setRepRecited] = useState('');
  const [repNotes, setRepNotes] = useState('');

  // Teacher Add/Remove Request form
  const [reqType, setReqType] = useState<RequestType>('Add_Student');
  const [reqStudentId, setReqStudentId] = useState('');
  const [reqReason, setReqReason] = useState('');

  // Complaint form
  const [compTargetId, setCompTargetId] = useState('');
  const [compMessage, setCompMessage] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stuRes, dirRes, schRes, repRes, reqRes, compRes, targetsRes, annRes] =
        await Promise.all([
          studentsApi.list({ groupBy: 'circle_system' }),
          requestsApi.listStudentsDirectory(),
          schedulesApi.listSchedules(),
          reportsApi.list(),
          requestsApi.list(),
          complaintsApi.list(),
          complaintsApi.listTargets(),
          announcementsApi.list()
        ]);

      setStudents(stuRes.data.students);
      setGroupedStudents(stuRes.data.grouped ?? []);
      setStudentsDirectory(dirRes.data.students);
      setSchedules(schRes.data.schedules);
      setReports(repRes.data.reports);
      setRequests(reqRes.data.requests);
      setComplaints(compRes.data.complaints);
      setComplaintTargets(targetsRes.data.targets);
      setAnnouncements(annRes.data.announcements);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openScheduleModalForStudent = (student?: StudentRecord) => {
    setSchMode('single');
    setSchMultiMode('one');
    setSchStudentId(student?.id ?? students[0]?.id ?? '');
    setSchStudentIds([]);
    setSchTotalSessions(student?.sessions_per_month ?? 8);
    setSchWeekdays([]);
    setSchNotes('');
    setSchModalOpen(true);
  };

  const openNewReportModal = (student?: StudentRecord) => {
    setEditingReport(null);
    setRepStudentId(student?.id ?? students[0]?.id ?? '');
    setRepAttendance(1);
    setRepAbsence(0);
    setRepMemorized('');
    setRepRecited('');
    setRepNotes('');
    setReportModalOpen(true);
  };

  const openEditReportModal = (r: ReportItem) => {
    setEditingReport(r);
    setRepStudentId(r.target_user_id);
    setRepAttendance(r.attendance_count);
    setRepAbsence(r.absence_count);
    setRepMemorized(r.memorized_amount ?? '');
    setRepRecited(r.recited_amount ?? '');
    setRepNotes(r.notes ?? '');
    setReportModalOpen(true);
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const targetIds =
        schMultiMode === 'one' ? (schStudentId ? [schStudentId] : []) : schStudentIds;
      if (targetIds.length === 0) {
        setError('يرجى اختيار طالب واحد على الأقل.');
        setSubmitting(false);
        return;
      }

      await schedulesApi.createSchedule({
        mode: schMode,
        student_ids: targetIds,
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
      setFeedback(
        'تم إرسال المواعيد إلى الإدارة للاعتماد. ستظهر للطلاب فور موافقة الإدارة.'
      );
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveReport = async (e: FormEvent) => {
    e.preventDefault();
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
        setFeedback('تم تحديث التقرير بنجاح.');
      } else {
        await reportsApi.create({
          type: 'Student_Progress',
          target_user_id: repStudentId,
          attendance_count: Number(repAttendance),
          absence_count: Number(repAbsence),
          memorized_amount: repMemorized.trim() || undefined,
          recited_amount: repRecited.trim() || undefined,
          notes: repNotes.trim() || undefined
        });
        setFeedback('تم رفع تقرير الطالب وإشعاره بنجاح.');
      }
      setReportModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await requestsApi.create({
        student_id: reqStudentId,
        request_type: reqType,
        reason: reqReason.trim()
      });
      setReqStudentId('');
      setReqReason('');
      setFeedback('تم إرسال الطلب للإدارة بنجاح.');
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitComplaint = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await complaintsApi.create({
        target_user_id: compTargetId,
        message: compMessage.trim()
      });
      setCompTargetId('');
      setCompMessage('');
      setFeedback('تم رفع الشكوى للإدارة للمراجعة.');
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const completedSchedulesCount = schedules.filter((s) => s.status === 'Completed').length;
  const scheduledCount = schedules.filter((s) => s.status === 'Scheduled').length;
  const visibleSchedules = scheduleStatusFilter
    ? schedules.filter((s) => s.status === scheduleStatusFilter)
    : schedules;
  const studentScheduleSummaries = groupSchedulesByStudent(visibleSchedules);

  const requestStudentOptions =
    reqType === 'Add_Student'
      ? studentsDirectory.filter((s) => !s.is_assigned_to_me)
      : studentsDirectory.filter((s) => s.is_assigned_to_me);

  const navItems: SidebarNavItem[] = [
    { id: 'students', label: 'طلابي حسب الحلقات', icon: <Users className="w-4 h-4" />, badgeCount: students.length },
    { id: 'schedules', label: 'جدول الحصص', icon: <Calendar className="w-4 h-4" />, badgeCount: scheduledCount },
    { id: 'reports', label: 'تقارير الطلاب', icon: <FileText className="w-4 h-4" /> },
    { id: 'requests', label: 'طلبات إضافة / إزالة', icon: <UserPlus className="w-4 h-4" /> },
    { id: 'complaints', label: 'الشكاوى المعتمدة', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'announcements', label: 'الإعلانات', icon: <Megaphone className="w-4 h-4" />, badgeCount: announcements.length }
  ];

  return (
    <DashboardLayout
      title={`لوحة المعلمة — ${user?.full_name ?? ''}`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as TeacherTab)}
    >
      <div className="space-y-5">
        {feedback && (
          <div className="p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold">
            {feedback}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold">
            {error}
          </div>
        )}

        {/* KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">طلابي المسندون</p>
            <p className="text-xl sm:text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {students.length}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">أنظمة الحلقات</p>
            <p className="text-xl sm:text-2xl font-extrabold text-brand-gold-hover dark:text-brand-gold mt-1">
              {groupedStudents.length}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">جلسات مجدولة</p>
            <p className="text-xl sm:text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {scheduledCount}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">جلسات مكتملة</p>
            <p className="text-xl sm:text-2xl font-extrabold text-status-approved-text dark:text-status-approved-text-dark mt-1">
              {completedSchedulesCount}
            </p>
          </div>
        </div>

        {/* 1. Students grouped by Circle System */}
        {activeTab === 'students' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-5 h-5 text-brand-gold" />
                <h2 className="text-base font-extrabold">طلابي حسب نظام الحلقات</h2>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>طلب إضافة / إزالة طالب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('complaints')}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold"
                >
                  <MessageSquareWarning className="w-4 h-4" />
                  <span>رفع شكوى</span>
                </button>
              </div>
            </div>

            {loading ? (
              <p className="text-sm text-light-secondary dark:text-dark-secondary">جارٍ التحميل...</p>
            ) : groupedStudents.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا يوجد طلاب مسندون إليكِ حالياً. يمكنك تقديم طلب إضافة طالب من تبويب الطلبات.
              </div>
            ) : (
              groupedStudents.map((group) => (
                <section key={String(group.circle_system_id)} className="space-y-3">
                  <div className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                    <h3 className="text-sm font-extrabold text-brand-emerald dark:text-brand-gold">
                      {group.circle_system_name}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-emerald text-white">
                      {group.students.length} طلاب
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {group.students.map((st) => (
                      <div
                        key={st.id}
                        className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/teacher/students/${st.id}`)}
                              className="text-sm font-extrabold text-brand-emerald dark:text-brand-gold hover:underline text-right"
                            >
                              {st.full_name}
                            </button>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle">
                              {st.current_level ?? 'مبتدئ'}
                            </span>
                          </div>
                          <p className="text-xs text-light-secondary dark:text-dark-secondary">
                            هاتف الطالب: {st.phone}
                          </p>
                          <p className="text-xs text-light-secondary dark:text-dark-secondary">
                            هاتف ولي الأمر: {st.guardian_phone}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-light-border dark:border-dark-border">
                          <button
                            type="button"
                            onClick={() => navigate(`/teacher/students/${st.id}`)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[9px] border border-brand-emerald/40 dark:border-brand-gold/40 text-xs font-bold text-brand-emerald dark:text-brand-gold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>الملف</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openScheduleModalForStudent(st)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[9px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>جدولة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openNewReportModal(st)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[9px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                            <span>تقرير</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {/* 2. Schedules (Deduplicated per Student) */}
        {activeTab === 'schedules' && (
          <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">جداول حصص طلابي</h2>
                <p className="text-xs text-light-secondary dark:text-dark-secondary mt-0.5">
                  المواعيد الجديدة التي تضيفها المعلمة تدخل بحالة «بانتظار اعتماد الإدارة» ولا تظهر للطالب إلا بعد الاعتماد.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  value={scheduleStatusFilter}
                  onChange={(e) => setScheduleStatusFilter(e.target.value as SessionStatus | '')}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
                >
                  <option value="">كل الحالات</option>
                  <option value="Scheduled">مجدولة</option>
                  <option value="Completed">مكتملة</option>
                  <option value="Absent">غائب</option>
                  <option value="Cancelled">ملغاة</option>
                </select>
                <button
                  type="button"
                  onClick={() => openScheduleModalForStudent()}
                  disabled={students.length === 0}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-50"
                >
                  <CalendarPlus className="w-4 h-4" />
                  <span>إضافة موعد / جدول</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-right text-sm">
                <thead className="bg-light-subtle dark:bg-dark-subtle border-y border-light-border dark:border-dark-border text-xs">
                  <tr>
                    <th className="py-2.5 px-3">الطالب</th>
                    <th className="py-2.5 px-3">النظام</th>
                    <th className="py-2.5 px-3">ملخص الحصص</th>
                    <th className="py-2.5 px-3">أقرب موعد</th>
                    <th className="py-2.5 px-3">عرض الجدول</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-border dark:divide-dark-border">
                  {studentScheduleSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                        لا توجد مواعيد مسجلة.
                      </td>
                    </tr>
                  ) : (
                    studentScheduleSummaries.map((item) => (
                      <tr key={item.student_id}>
                        <td className="py-3 px-3 font-extrabold">
                          <button
                            type="button"
                            onClick={() => navigate(`/teacher/students/${item.student_id}`)}
                            className="text-brand-emerald dark:text-brand-gold hover:underline"
                          >
                            {item.student_name}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-xs text-light-secondary dark:text-dark-secondary">
                          {item.circle_system_name ?? 'غير محدد'}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            <StatusBadge label={`الإجمالي: ${item.total_count}`} variant="neutral" />
                            <StatusBadge label={`مكتمل: ${item.completed_count}`} variant="approved" />
                            {item.pending_approval_count > 0 && (
                              <StatusBadge
                                label={`بانتظار الاعتماد: ${item.pending_approval_count}`}
                                variant="pending"
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {item.next_session_date
                            ? `${item.next_session_date} — ${item.next_session_time}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => navigate(`/teacher/students/${item.student_id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>تفاصيل الجدول</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 3. Reports */}
        {activeTab === 'reports' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4">
              <h2 className="text-base font-extrabold">تقارير تقدم الطلاب والتقييمات</h2>
              <button
                type="button"
                onClick={() => openNewReportModal()}
                disabled={students.length === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-50"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>رفع تقرير جديد</span>
              </button>
            </div>

            <div className="space-y-3">
              {reports.length === 0 ? (
                <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لا توجد تقارير مسجلة بعد.
                </div>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle">
                          {r.type === 'Teacher_Eval' ? 'تقييم من المشرفة' : 'تقرير تقدم طالب'}
                        </span>
                        <span className="text-sm font-extrabold">{r.target_user_name}</span>
                      </div>
                      {r.type === 'Student_Progress' && r.author_id === user?.id && (
                        <button
                          type="button"
                          onClick={() => openEditReportModal(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border text-xs font-bold hover:border-brand-gold"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-light-secondary dark:text-dark-secondary">
                      <span>الحضور: {r.attendance_count}</span>
                      <span>الغياب: {r.absence_count}</span>
                      {r.memorized_amount && <span>الحفظ: {r.memorized_amount}</span>}
                      {r.recited_amount && <span>المراجعة: {r.recited_amount}</span>}
                    </div>
                    {r.notes && <p className="text-xs leading-relaxed">{r.notes}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 4. Add / Remove Student Requests */}
        {activeTab === 'requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={(e) => void handleSubmitRequest(e)}
              className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3 h-fit"
            >
              <h3 className="text-base font-extrabold">تقديم طلب إضافة / إزالة طالب</h3>
              <div>
                <label className="block text-xs font-bold mb-1">نوع الطلب</label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                  {(
                    [
                      { value: 'Add_Student', label: 'إضافة طالب' },
                      { value: 'Remove_Student', label: 'إزالة طالب' }
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setReqType(item.value);
                        setReqStudentId('');
                      }}
                      className={`py-1.5 rounded-[8px] text-xs font-bold ${
                        reqType === item.value
                          ? 'bg-brand-emerald text-white'
                          : 'text-light-secondary dark:text-dark-secondary'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">الطالب</label>
                <select
                  required
                  value={reqStudentId}
                  onChange={(e) => setReqStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                >
                  <option value="">اختر الطالب...</option>
                  {requestStudentOptions.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name}
                      {st.circle_system_name ? ` (${st.circle_system_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">السبب</label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="اذكر سبب الطلب للإدارة..."
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>إرسال الطلب للإدارة</span>
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {requests.length === 0 ? (
                <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لم تقومي بتقديم أي طلبات بعد.
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold">
                        {REQUEST_TYPE_LABELS[req.request_type]} — {req.student_name}
                      </span>
                      <StatusBadge
                        label={REQUEST_STATUS_LABELS[req.status]}
                        statusKey={req.status}
                      />
                    </div>
                    {req.reason && (
                      <p className="text-xs text-light-secondary dark:text-dark-secondary">
                        السبب: {req.reason}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. Approved Complaints */}
        {activeTab === 'complaints' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[12px] bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark text-xs font-bold">
              ملاحظة: تظهر لكِ فقط الشكاوى التي قمتِ بتقديمها أو الشكاوى الموجهة إليكِ بعد مراجعتها واعتمادها من الإدارة.
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={(e) => void handleSubmitComplaint(e)}
                className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3 h-fit"
              >
                <h3 className="text-base font-extrabold">رفع شكوى للإدارة</h3>
                <div>
                  <label className="block text-xs font-bold mb-1">الطرف المعني</label>
                  <select
                    required
                    value={compTargetId}
                    onChange={(e) => setCompTargetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  >
                    <option value="">اختر طالباً أو مشرفة...</option>
                    {complaintTargets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.role === 'SuperAdmin'
                          ? 'الإدارة العامة'
                          : `${t.full_name} (${ROLE_LABELS[t.role]})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نص الشكوى</label>
                  <textarea
                    rows={4}
                    required
                    minLength={5}
                    value={compMessage}
                    onChange={(e) => setCompMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-sm font-bold disabled:opacity-60"
                >
                  إرسال الشكوى
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {complaints.length === 0 ? (
                  <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                    لا توجد شكاوى للعرض حالياً.
                  </div>
                ) : (
                  complaints.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold">
                          {c.complainant_id === user?.id
                            ? `مقدمة ضد: ${c.target_user_name}`
                            : 'شكوى معتمدة وموجهة إليكِ'}
                        </span>
                        <StatusBadge
                          label={COMPLAINT_STATUS_LABELS[c.status]}
                          statusKey={c.status}
                        />
                      </div>
                      <p className="text-sm bg-light-subtle dark:bg-dark-subtle p-3 rounded-[10px]">
                        {c.message}
                      </p>
                      {c.admin_reply && (
                        <p className="text-xs font-semibold text-status-approved-text dark:text-status-approved-text-dark">
                          رد الإدارة: {c.admin_reply}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. Announcements */}
        {activeTab === 'announcements' && (
          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد إعلانات حالياً.
              </div>
            ) : (
              announcements.map((a) => (
                <div
                  key={a.id}
                  className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                >
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle">
                    {AUDIENCE_LABELS[a.target_audience]}
                  </span>
                  <h3 className="text-base font-extrabold">{a.title}</h3>
                  <p className="text-sm text-light-secondary dark:text-dark-secondary whitespace-pre-line">
                    {a.content}
                  </p>
                  {a.attachment_url && (
                    <div className="pt-1">
                      {a.attachment_mime?.startsWith('image/') ? (
                        <a
                          href={a.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-[10px] overflow-hidden border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle"
                        >
                          <img
                            src={a.attachment_url}
                            alt={a.attachment_name ?? a.title}
                            className="w-full max-h-72 object-contain"
                          />
                        </a>
                      ) : (
                        <a
                          href={a.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs font-bold hover:border-brand-gold"
                        >
                          <FileText className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
                          <span>{a.attachment_name ?? 'فتح المرفق'}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Create Schedule Modal */}
      <Modal
        isOpen={schModalOpen}
        onClose={() => setSchModalOpen(false)}
        title="إضافة موعد أو جدول حصص"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleSaveSchedule(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
            <button
              type="button"
              onClick={() => setSchMode('single')}
              className={`py-2 rounded-[9px] text-xs font-bold ${
                schMode === 'single'
                  ? 'bg-brand-emerald text-white'
                  : 'text-light-secondary dark:text-dark-secondary'
              }`}
            >
              موعد واحد
            </button>
            <button
              type="button"
              onClick={() => setSchMode('batch')}
              className={`py-2 rounded-[9px] text-xs font-bold ${
                schMode === 'batch'
                  ? 'bg-brand-emerald text-white'
                  : 'text-light-secondary dark:text-dark-secondary'
              }`}
            >
              جدول دفعة (عدة مواعيد)
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold">الطلاب</label>
              <div className="inline-flex rounded-[8px] border border-light-border dark:border-dark-border overflow-hidden text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSchMultiMode('one')}
                  className={`px-2.5 py-1 ${
                    schMultiMode === 'one'
                      ? 'bg-brand-gold text-brand-emerald'
                      : 'bg-light-bg dark:bg-dark-bg'
                  }`}
                >
                  طالب واحد
                </button>
                <button
                  type="button"
                  onClick={() => setSchMultiMode('multi')}
                  className={`px-2.5 py-1 ${
                    schMultiMode === 'multi'
                      ? 'bg-brand-gold text-brand-emerald'
                      : 'bg-light-bg dark:bg-dark-bg'
                  }`}
                >
                  عدة طلاب
                </button>
              </div>
            </div>

            {schMultiMode === 'one' ? (
              <select
                required
                value={schStudentId}
                onChange={(e) => setSchStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">اختر الطالب...</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg max-h-36 overflow-y-auto space-y-1">
                {students.map((st) => (
                  <label
                    key={st.id}
                    className="flex items-center gap-2 px-2 py-1 rounded-[8px] hover:bg-light-subtle dark:hover:bg-dark-subtle text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={schStudentIds.includes(st.id)}
                      onChange={() =>
                        setSchStudentIds((prev) =>
                          prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                        )
                      }
                    />
                    <span className="font-semibold">{st.full_name}</span>
                  </label>
                ))}
              </div>
            )}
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
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold disabled:opacity-60"
            >
              حفظ الجدول
            </button>
          </div>
        </form>
      </Modal>

      {/* Create / Edit Report Modal */}
      <Modal
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title={editingReport ? 'تعديل تقرير الطالب' : 'رفع تقرير تقدم طالب'}
      >
        <form onSubmit={(e) => void handleSaveReport(e)} className="space-y-3">
          {!editingReport && (
            <div>
              <label className="block text-xs font-bold mb-1">الطالب</label>
              <select
                required
                value={repStudentId}
                onChange={(e) => setRepStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">اختر الطالب...</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">عدد الحضور</label>
              <input
                type="number"
                min={0}
                value={repAttendance}
                onChange={(e) => setRepAttendance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عدد الغياب</label>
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
            <label className="block text-xs font-bold mb-1">مقدار الحفظ الجديد</label>
            <input
              type="text"
              value={repMemorized}
              onChange={(e) => setRepMemorized(e.target.value)}
              placeholder="مثال: سورة الملك كاملة / ص 562-564"
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">مقدار المراجعة / التسميع</label>
            <input
              type="text"
              value={repRecited}
              onChange={(e) => setRepRecited(e.target.value)}
              placeholder="مثال: جزء عمّ كاملاً"
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">التقييم والملاحظات</label>
            <textarea
              rows={3}
              value={repNotes}
              onChange={(e) => setRepNotes(e.target.value)}
              placeholder="تقييم التجويد والأداء العام..."
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold disabled:opacity-60"
            >
              {editingReport ? 'حفظ التعديل' : 'رفع التقرير'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
