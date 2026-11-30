import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Check,
  CheckCheck,
  ClipboardCheck,
  CreditCard,
  FileText,
  Megaphone,
  MessageSquareWarning,
  Users,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  announcementsApi,
  complaintsApi,
  paymentsApi,
  reportsApi,
  schedulesApi,
  studentsApi,
  usersApi
} from '../../api/endpoints';
import {
  AnnouncementItem,
  ComplaintItem,
  ComplaintTargetOption,
  ReportItem,
  ScheduleItem,
  StudentRecord,
  UserSummary
} from '../../api/types';
import {
  AttachmentPreviewLink,
  AttachmentPreviewModal,
  PreviewAttachmentData
} from '../../components/AttachmentPreviewModal';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  AUDIENCE_LABELS,
  COMPLAINT_STATUS_LABELS,
  ROLE_LABELS,
  SESSION_MODE_LABELS,
  SESSION_STATUS_LABELS
} from '../../components/labels';
import { groupSchedulesByStudent } from '../../components/scheduleUtils';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { PaymentsTab } from '../payments/PaymentsTab';

type SupervisorTab =
  | 'teachers'
  | 'schedules'
  | 'reports'
  | 'payments'
  | 'complaints'
  | 'announcements';

const VALID_SUPERVISOR_TABS = new Set<SupervisorTab>([
  'teachers',
  'schedules',
  'reports',
  'payments',
  'complaints',
  'announcements'
]);

export function SupervisorDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as SupervisorTab | null;
  const highlightId = searchParams.get('ref');

  const [activeTab, setActiveTab] = useState<SupervisorTab>(
    urlTab && VALID_SUPERVISOR_TABS.has(urlTab) ? urlTab : 'teachers'
  );

  useEffect(() => {
    if (urlTab && VALID_SUPERVISOR_TABS.has(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (id: string) => {
    const next = id as SupervisorTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    nextParams.delete('ref');
    setSearchParams(nextParams, { replace: true });
  };

  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintTargets, setComplaintTargets] = useState<ComplaintTargetOption[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewAttachmentData | null>(null);

  // Teacher Eval Modal
  const [evalTeacher, setEvalTeacher] = useState<UserSummary | null>(null);
  const [evalAttendance, setEvalAttendance] = useState(0);
  const [evalAbsence, setEvalAbsence] = useState(0);
  const [evalNotes, setEvalNotes] = useState('');

  // Teacher Inspection Modal
  const [inspectTeacher, setInspectTeacher] = useState<UserSummary | null>(null);

  // New Complaint
  const [compTargetId, setCompTargetId] = useState('');
  const [compMessage, setCompMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [teaRes, stuRes, schRes, repRes, compRes, targetsRes, annRes, payRes] =
        await Promise.all([
          usersApi.list({ role: 'Teacher', limit: 100 }),
          studentsApi.list(),
          schedulesApi.listSchedules(),
          reportsApi.list(),
          complaintsApi.list(),
          complaintsApi.listTargets(),
          announcementsApi.list(),
          paymentsApi.list()
        ]);
      setTeachers(teaRes.data.users);
      setStudents(stuRes.data.students);
      setSchedules(schRes.data.schedules);
      setReports(repRes.data.reports);
      setComplaints(compRes.data.complaints);
      setComplaintTargets(targetsRes.data.targets);
      setAnnouncements(annRes.data.announcements);
      setPendingPaymentsCount(payRes.data.counts.pending_count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleEvalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!evalTeacher) return;
    setError(null);
    try {
      await reportsApi.create({
        type: 'Teacher_Eval',
        target_user_id: evalTeacher.id,
        attendance_count: evalAttendance,
        absence_count: evalAbsence,
        notes: evalNotes.trim() || undefined
      });
      setEvalTeacher(null);
      setEvalNotes('');
      setFeedback(`تم حفظ تقييم المعلمة (${evalTeacher.full_name}) بنجاح.`);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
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

  const handleSubmitComplaint = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await complaintsApi.create({
        target_user_id: compTargetId,
        message: compMessage.trim()
      });
      setCompMessage('');
      setFeedback('تم رفع الشكوى للإدارة بنجاح.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleApprovePending = async (ids: number[]) => {
    if (ids.length === 0) return;
    setError(null);
    try {
      await schedulesApi.approveBatchSchedules(ids, 'Approved');
      setFeedback(`تم اعتماد ${ids.length} موعداً بنجاح.`);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const studentScheduleSummaries = groupSchedulesByStudent(schedules);
  const pendingCount = schedules.filter((s) => s.approval_status === 'Pending').length;
  const studentProgressReports = reports.filter((r) => r.type === 'Student_Progress');
  const reviewedReportsCount = reports.filter((r) => r.is_reviewed).length;
  const unreviewedStudentReportsCount = studentProgressReports.filter((r) => !r.is_reviewed).length;

  const navItems: SidebarNavItem[] = [
    { id: 'teachers', label: 'المعلمات المسندات', icon: <Users className="w-4 h-4" /> },
    { id: 'schedules', label: 'متابعة الجداول', icon: <Calendar className="w-4 h-4" />, badgeCount: pendingCount },
    {
      id: 'reports',
      label: 'التقارير والتقييمات',
      icon: <FileText className="w-4 h-4" />,
      badgeCount: unreviewedStudentReportsCount > 0 ? unreviewedStudentReportsCount : undefined
    },
    {
      id: 'payments',
      label: 'المدفوعات الشهرية',
      icon: <CreditCard className="w-4 h-4" />,
      badgeCount: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined
    },
    { id: 'complaints', label: 'الشكاوى', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'announcements', label: 'الإعلانات', icon: <Megaphone className="w-4 h-4" /> }
  ];

  const inspectSchedules = inspectTeacher
    ? schedules.filter((s) => s.teacher_id === inspectTeacher.id)
    : [];
  const inspectStudents = inspectTeacher
    ? students.filter((st) => st.teacher_id === inspectTeacher.id)
    : [];

  return (
    <DashboardLayout
      title="لوحة المشرفة"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      <div className="space-y-5">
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

        {activeTab === 'teachers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {loading ? (
              <p className="text-sm text-light-secondary dark:text-dark-secondary">جارٍ التحميل...</p>
            ) : teachers.length === 0 ? (
              <div className="col-span-full p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد معلمات مسندات إليك حالياً.
              </div>
            ) : (
              teachers.map((t) => {
                const tStudents = students.filter((s) => s.teacher_id === t.id);
                const tSchedules = schedules.filter((s) => s.teacher_id === t.id);
                const completedCount = tSchedules.filter((s) => s.status === 'Completed').length;
                const rate =
                  tSchedules.length > 0
                    ? Math.round((completedCount / tSchedules.length) * 100)
                    : 0;

                return (
                  <div
                    key={t.id}
                    className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold">{t.full_name}</h3>
                        <p className="text-xs text-light-secondary dark:text-dark-secondary">
                          {t.email} — {t.phone}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle">
                        {tStudents.length} طلاب
                      </span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span>إنجاز الجلسات ({completedCount} / {tSchedules.length})</span>
                        <span className="font-bold">{rate}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-light-subtle dark:bg-dark-subtle overflow-hidden">
                        <div
                          className="h-full bg-brand-emerald transition-all duration-500"
                          style={{ width: `${rate}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setInspectTeacher(t)}
                        className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                      >
                        فحص الجدول والطلاب
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEvalTeacher(t);
                          setEvalAttendance(completedCount);
                          setEvalAbsence(0);
                          setEvalNotes('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>تقرير تقييم معلمة</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'schedules' && (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-x-auto overflow-y-auto max-h-[270px]">
            <table className="w-full min-w-[640px] text-right text-sm">
              <thead className="sticky top-0 z-10 bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs">
                <tr>
                  <th className="py-3 px-4">الطالب</th>
                  <th className="py-3 px-4">المعلمة</th>
                  <th className="py-3 px-4">الملخص</th>
                  <th className="py-3 px-4">أقرب موعد</th>
                  <th className="py-3 px-4">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {studentScheduleSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                      لا توجد جداول متاحة حالياً.
                    </td>
                  </tr>
                ) : (
                  studentScheduleSummaries.map((item) => (
                    <tr key={item.student_id}>
                      <td className="py-3 px-4 font-extrabold">
                        <button
                          type="button"
                          onClick={() => navigate(`/supervisor/students/${item.student_id}`)}
                          className="text-brand-emerald dark:text-brand-gold hover:underline"
                        >
                          {item.student_name}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs">{item.teacher_name}</td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-light-secondary dark:text-dark-secondary">
                          مكتمل {item.completed_count} من {item.total_count}
                        </span>
                        {item.pending_approval_count > 0 && (
                          <span className="inline-flex items-center gap-1 mr-2 text-status-pending-text dark:text-status-pending-text-dark font-bold">
                            <span className="w-2 h-2 rounded-full bg-yellow-400" />
                            <span>معلق: {item.pending_approval_count}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {item.next_session_date
                          ? `${item.next_session_date} — ${item.next_session_time}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/supervisor/students/${item.student_id}`)}
                            className="px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold"
                          >
                            عرض الجدول
                          </button>
                          {item.pending_approval_count > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleApprovePending(item.pending_ids)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald text-white text-xs font-bold"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                              <span>اعتماد</span>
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
        )}

        {activeTab === 'reports' && (
          <div className="space-y-4">
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold">التقارير والتقييمات</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                <span>إجمالي التقارير: {reports.length}</span>
                <span className="text-status-approved-text dark:text-status-approved-text-dark">
                  تم الاطلاع / معتمد: {reviewedReportsCount}
                </span>
                <span className="inline-flex items-center gap-1.5 text-status-pending-text dark:text-status-pending-text-dark">
                  {unreviewedStudentReportsCount > 0 && (
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />
                  )}
                  <span>بانتظار الاطلاع: {unreviewedStudentReportsCount}</span>
                </span>
              </div>
            </div>

            {reports.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد تقارير متاحة حالياً.
              </div>
            ) : (
              reports.map((r) => {
                const canReview = r.type === 'Student_Progress' && !r.is_reviewed;
                const isUnreviewed = !r.is_reviewed;
                return (
                  <div
                    key={r.id}
                    className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-2 ${
                      isUnreviewed
                        ? 'border-brand-gold'
                        : 'border-light-border dark:border-dark-border'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isUnreviewed && (
                          <span
                            className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0"
                            title="بانتظار الاطلاع"
                          />
                        )}
                        <span className="text-sm font-extrabold">
                          {r.type === 'Teacher_Eval' ? 'تقييم معلمة' : 'تقدم طالب'}: {r.target_user_name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-light-secondary dark:text-dark-secondary">
                          بواسطة: {r.author_name}
                        </span>
                        {canReview && (
                          <button
                            type="button"
                            onClick={() => void handleMarkReportReviewed(r.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>تم الاطلاع / اعتماد</span>
                          </button>
                        )}
                        {r.is_reviewed && (
                          <span className="text-[11px] font-bold text-status-approved-text dark:text-status-approved-text-dark">
                            تم الاطلاع ✓
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      حضور: {r.attendance_count} | غياب: {r.absence_count}
                      {r.memorized_amount ? ` | الحفظ: ${r.memorized_amount}` : ''}
                      {r.recited_amount ? ` | المراجعة: ${r.recited_amount}` : ''}
                    </p>
                    {r.notes && <p className="text-xs">{r.notes}</p>}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'complaints' && (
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
                  <option value="">اختر الطرف المعني...</option>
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
                className="w-full py-2.5 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-sm font-bold"
              >
                إرسال الشكوى
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {complaints.length === 0 ? (
                <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لا توجد شكاوى مرسلة أو معتمدة للعرض حالياً.
                </div>
              ) : (
                complaints.map((c) => (
                  <div
                    key={c.id}
                    className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-2 ${
                      highlightId && String(c.id) === highlightId
                        ? 'border-brand-gold ring-2 ring-brand-gold/40'
                        : 'border-light-border dark:border-dark-border'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">إلى/بشأن: {c.target_user_name}</span>
                      <StatusBadge label={COMPLAINT_STATUS_LABELS[c.status]} statusKey={c.status} />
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
        )}

        {activeTab === 'payments' && <PaymentsTab onChanged={() => void loadData()} />}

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
                  className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-1.5 ${
                    highlightId && String(a.id) === highlightId
                      ? 'border-brand-gold ring-2 ring-brand-gold/40'
                      : 'border-light-border dark:border-dark-border'
                  }`}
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
                      <AttachmentPreviewLink
                        attachment={{
                          url: a.attachment_url,
                          name: a.attachment_name,
                          mime: a.attachment_mime,
                          size: a.attachment_size
                        }}
                        onPreview={setPreviewAttachment}
                      />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Teacher Eval Modal */}
      <Modal
        isOpen={Boolean(evalTeacher)}
        onClose={() => setEvalTeacher(null)}
        title={`تقييم المعلمة: ${evalTeacher?.full_name ?? ''}`}
      >
        <form onSubmit={(e) => void handleEvalSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">الحلقات المنجزة</label>
              <input
                type="number"
                min={0}
                value={evalAttendance}
                onChange={(e) => setEvalAttendance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">حالات الغياب / التأخير</label>
              <input
                type="number"
                min={0}
                value={evalAbsence}
                onChange={(e) => setEvalAbsence(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات التقييم</label>
            <textarea
              rows={3}
              required
              value={evalNotes}
              onChange={(e) => setEvalNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEvalTeacher(null)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold">
              حفظ التقييم
            </button>
          </div>
        </form>
      </Modal>

      {/* Inspect Teacher Modal */}
      <Modal
        isOpen={Boolean(inspectTeacher)}
        onClose={() => setInspectTeacher(null)}
        title={`متابعة المعلمة: ${inspectTeacher?.full_name ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-bold mb-2">الطلاب المسندون ({inspectStudents.length})</h4>
            <div className="flex flex-wrap gap-2">
              {inspectStudents.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setInspectTeacher(null);
                    navigate(`/supervisor/students/${st.id}`);
                  }}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-light-subtle dark:bg-dark-subtle hover:border hover:border-brand-gold"
                >
                  {st.full_name} ({st.circle_system_name ?? 'غير محدد'}
                  {st.session_mode ? ` - ${SESSION_MODE_LABELS[st.session_mode]}` : ''})
                </button>
              ))}
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold mb-2">أحدث الجلسات ({inspectSchedules.length})</h4>
            <div className="max-h-[210px] overflow-y-auto space-y-1.5 pr-1">
              {inspectSchedules.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle text-xs"
                >
                  <span>
                    {s.student_name} — {s.session_date} ({s.start_time.slice(0, 5)})
                  </span>
                  <StatusBadge label={SESSION_STATUS_LABELS[s.status]} statusKey={s.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </DashboardLayout>
  );
}
