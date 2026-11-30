import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
  Trash2,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  reportsApi,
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
  SESSION_STATUS_LABELS,
  STATUS_LABELS
} from '../../components/labels';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { useAuth } from '../auth/AuthContext';

const WEEKDAY_OPTIONS = [
  { value: 6, label: 'السبت' },
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' }
] as const;

export function StudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeSection, setActiveSection] = useState('profile');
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

      if (isAdmin) {
        const [csRes, teaRes] = await Promise.all([
          schedulesApi.listCircleSystems(true),
          usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 })
        ]);
        setCircleSystems(csRes.data.circle_systems);
        setTeachers(teaRes.data.users);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [studentId, isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleScheduleStatus = async (id: number, status: SessionStatus) => {
    try {
      await schedulesApi.updateScheduleStatus(id, { status });
      setSchedules((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
      setFeedback('تم تحديث حالة الحصة.');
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

  const handleApproveAllPending = async () => {
    const pendingIds = schedules
      .filter((s) => s.approval_status === 'Pending')
      .map((s) => s.id);
    if (pendingIds.length === 0) return;

    try {
      await schedulesApi.approveBatchSchedules(pendingIds, 'Approved');
      setFeedback(`تم اعتماد ${pendingIds.length} موعداً للطالب بنجاح.`);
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
          ? 'تم إرسال المواعيد بانتظار موافقة الإدارة.'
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

  const pendingCount = schedules.filter((s) => s.approval_status === 'Pending').length;

  const navItems: SidebarNavItem[] = [
    { id: 'profile', label: 'ملف الطالب والبيانات', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'schedules', label: 'جدول المواعيد', icon: <Calendar className="w-4 h-4" />, badgeCount: schedules.length },
    { id: 'reports', label: 'تقارير التقدم', icon: <FileText className="w-4 h-4" />, badgeCount: reports.length }
  ];

  const st = summary?.student;

  return (
    <DashboardLayout
      title={st ? `ملف الطالب: ${st.full_name}` : 'ملف الطالب'}
      navItems={navItems}
      activeTab={activeSection}
      onTabChange={setActiveSection}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(backPath)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى لوحة التحكم</span>
          </button>

          <div className="flex flex-wrap gap-2">
            {isAdmin && st && (
              <button
                type="button"
                onClick={openEditStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-brand-gold text-xs font-bold bg-light-surface dark:bg-dark-surface"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>تعديل بيانات الطالب</span>
              </button>
            )}
            {(isAdmin || isTeacher) && st && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSchTotalSessions(st.sessions_per_month ?? 8);
                    setSchModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                >
                  <CalendarPlus className="w-4 h-4" />
                  <span>إضافة موعد / جدول</span>
                </button>
                <button
                  type="button"
                  onClick={() => openReportModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>رفع تقرير تقدم</span>
                </button>
              </>
            )}
          </div>
        </div>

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

        {loading || !st ? (
          <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
            جارٍ تحميل بيانات الطالب...
          </div>
        ) : (
          <>
            {/* Profile Details Card */}
            <section className="p-5 rounded-[16px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
                    {st.full_name}
                  </h2>
                  <p className="text-xs text-light-secondary dark:text-dark-secondary mt-0.5">
                    {st.email} — {st.phone}
                  </p>
                </div>
                <StatusBadge label={STATUS_LABELS[st.status]} statusKey={st.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">نظام الحلقات</span>
                  <strong className="text-sm">{st.circle_system_name ?? 'غير محدد'}</strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">المعلمة المسؤولة</span>
                  <strong className="text-sm">{st.teacher_name ?? 'غير معيّنة'}</strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">هاتف ولي الأمر</span>
                  <strong className="text-sm">{st.guardian_phone}</strong>
                </div>
                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
                  <span className="text-light-secondary dark:text-dark-secondary block">المستوى الحالي</span>
                  <strong className="text-sm">{st.current_level ?? 'مبتدئ'}</strong>
                </div>
              </div>
            </section>

            {/* Student Schedules Table */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold">
                  جدول حصص الطالب ({schedules.length})
                </h3>
                {(isAdmin || isSupervisor) && pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleApproveAllPending()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>اعتماد جميع المواعيد المعلقة ({pendingCount})</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[660px] text-right text-sm">
                  <thead className="bg-light-subtle dark:bg-dark-subtle border-y border-light-border dark:border-dark-border text-xs">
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
                    {schedules.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-light-secondary dark:text-dark-secondary">
                          لا توجد حصص مسجلة لهذا الطالب.
                        </td>
                      </tr>
                    ) : (
                      schedules.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3 text-xs font-bold">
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
                              <span className="text-light-secondary dark:text-dark-secondary">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(isAdmin || isTeacher) && (
                                <select
                                  value={s.status}
                                  onChange={(e) =>
                                    void handleScheduleStatus(s.id, e.target.value as SessionStatus)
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Student Progress Reports */}
            <section className="space-y-3">
              <h3 className="text-base font-extrabold">تقارير تقدم الطالب ({reports.length})</h3>
              {reports.length === 0 ? (
                <div className="p-6 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لا توجد تقارير تقدم لهذا الطالب بعد.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">بواسطة: {rep.author_name}</span>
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
                      <div className="flex flex-wrap gap-2 text-xs">
                        <StatusBadge label={`حضور: ${rep.attendance_count}`} variant="approved" />
                        {rep.absence_count > 0 && (
                          <StatusBadge label={`غياب: ${rep.absence_count}`} variant="alert" />
                        )}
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
                        <p className="text-xs text-light-secondary dark:text-dark-secondary">
                          {rep.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Add Schedule Modal */}
      <Modal
        isOpen={schModalOpen}
        onClose={() => setSchModalOpen(false)}
        title={`إضافة موعد / جدول: ${st?.full_name ?? ''}`}
      >
        <form onSubmit={(e) => void handleCreateSchedule(e)} className="space-y-3.5">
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
              جدول دفعة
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
                    {cs.name}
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
