import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Megaphone,
  MessageSquareWarning
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import {
  announcementsApi,
  complaintsApi,
  reportsApi,
  schedulesApi,
  studentsApi
} from '../../api/endpoints';
import {
  AnnouncementItem,
  ComplaintItem,
  ComplaintTargetOption,
  ReportItem,
  ScheduleItem,
  StudentDashboardSummary
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  AUDIENCE_LABELS,
  COMPLAINT_STATUS_LABELS,
  ROLE_LABELS,
  SESSION_STATUS_LABELS
} from '../../components/labels';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';

type StudentTab = 'overview' | 'schedules' | 'reports' | 'complaints' | 'announcements';

export function StudentDashboard() {
  const now = new Date();
  const [activeTab, setActiveTab] = useState<StudentTab>('overview');
  const [scheduleScope, setScheduleScope] = useState<'all' | 'month'>('all');
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());

  const [dashboard, setDashboard] = useState<StudentDashboardSummary | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintTargets, setComplaintTargets] = useState<ComplaintTargetOption[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Complaint Form
  const [compTargetId, setCompTargetId] = useState('');
  const [compMessage, setCompMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, schRes, repRes, compRes, targetsRes, annRes] = await Promise.all([
        studentsApi.getDashboard(
          scheduleScope === 'month' ? { month, year } : undefined
        ),
        schedulesApi.listSchedules(
          scheduleScope === 'month' ? { month, year } : undefined
        ),
        reportsApi.list(),
        complaintsApi.list(),
        complaintsApi.listTargets(),
        announcementsApi.list()
      ]);

      setDashboard(dashRes.data);
      if (scheduleScope === 'all' && dashRes.data.period) {
        setMonth(dashRes.data.period.month);
        setYear(dashRes.data.period.year);
      }
      setSchedules(schRes.data.schedules);
      setReports(repRes.data.reports);
      setComplaints(compRes.data.complaints);
      setComplaintTargets(targetsRes.data.targets);
      if (targetsRes.data.targets.length > 0 && !compTargetId) {
        setCompTargetId(targetsRes.data.targets[0].id);
      }
      setAnnouncements(annRes.data.announcements);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [scheduleScope, month, year]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleConfirmSchedule = async (scheduleId: number) => {
    setError(null);
    try {
      const res = await schedulesApi.confirmByStudent(scheduleId);
      setSchedules((prev) =>
        prev.map((s) => (s.id === scheduleId ? res.data.schedule : s))
      );
      if (selectedSchedule?.id === scheduleId) {
        setSelectedSchedule(res.data.schedule);
      }
      setFeedback('تم تأكيد جاهزيتك للحصة بنجاح.');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleSubmitComplaint = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await complaintsApi.create({
        ...(compTargetId ? { target_user_id: compTargetId } : {}),
        message: compMessage.trim()
      });
      setCompMessage('');
      setFeedback('تم إرسال شكواك/ملاحظتك للإدارة بنجاح.');
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'لوحتي وتقدمي', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'schedules', label: 'جدولي المعتمد', icon: <Calendar className="w-4 h-4" />, badgeCount: schedules.length },
    { id: 'reports', label: 'تقارير المتابعة', icon: <FileText className="w-4 h-4" />, badgeCount: reports.length },
    { id: 'complaints', label: 'الشكاوى والردود', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'announcements', label: 'الإعلانات', icon: <Megaphone className="w-4 h-4" />, badgeCount: announcements.length }
  ];

  // Progress Ring geometry
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const percentage = dashboard?.schedule_stats.completion_percentage ?? 0;
  const ringOffset = ringCircumference - (percentage / 100) * ringCircumference;

  return (
    <DashboardLayout
      title="بوابة الطالب"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as StudentTab)}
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

        {/* Period & Scope Filter (shown on Overview and Schedules) */}
        {(activeTab === 'overview' || activeTab === 'schedules') && (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-[10px] bg-light-subtle dark:bg-dark-subtle p-1 border border-light-border dark:border-dark-border text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setScheduleScope('all')}
                  className={`px-3 py-1.5 rounded-[8px] transition-colors ${
                    scheduleScope === 'all' ? 'bg-brand-emerald text-white' : ''
                  }`}
                >
                  جميع المواعيد المعتمدة
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleScope('month')}
                  className={`px-3 py-1.5 rounded-[8px] transition-colors ${
                    scheduleScope === 'month' ? 'bg-brand-emerald text-white' : ''
                  }`}
                >
                  تصفية بالشهر
                </button>
              </div>

              {scheduleScope === 'month' && (
                <div className="flex items-center gap-2">
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                      <option key={m} value={m}>
                        شهر {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-24 px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
                  />
                </div>
              )}
            </div>

            {dashboard?.active_periods && dashboard.active_periods.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-light-secondary dark:text-dark-secondary font-semibold">
                  أشهر تحتوي على حصص معتمدة:
                </span>
                {dashboard.active_periods.map((p) => (
                  <button
                    key={`${p.year}-${p.month}`}
                    type="button"
                    onClick={() => {
                      setMonth(p.month);
                      setYear(p.year);
                      setScheduleScope('month');
                    }}
                    className={`px-2.5 py-0.5 rounded-full font-bold border transition-colors ${
                      scheduleScope === 'month' && month === p.month && year === p.year
                        ? 'bg-brand-gold text-brand-emerald border-brand-gold'
                        : 'bg-light-subtle dark:bg-dark-subtle border-light-border dark:border-dark-border hover:border-brand-gold'
                    }`}
                  >
                    {p.month}/{p.year} ({p.count})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 1. Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {loading || !dashboard ? (
              <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
                جارٍ تحميل بيانات لوحة الطالب...
              </div>
            ) : (
              <>
                {/* Hero Card with Circular SVG Progress Ring */}
                <section className="p-5 sm:p-6 rounded-[16px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="space-y-3 text-center md:text-right w-full">
                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                      <StatusBadge label="حساب معتمد" variant="approved" />
                      {dashboard.student.circle_system_name && (
                        <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                          {dashboard.student.circle_system_name}
                        </span>
                      )}
                    </div>

                    <h2 className="text-xl sm:text-2xl font-extrabold text-brand-emerald dark:text-dark-text">
                      أهلاً بك يا {dashboard.student.full_name}
                    </h2>

                    <div className="flex flex-wrap justify-center md:justify-start gap-x-5 gap-y-1.5 text-xs text-light-secondary dark:text-dark-secondary">
                      <span>
                        <strong>المعلمة:</strong>{' '}
                        {dashboard.student.teacher_name ?? 'لم يتم التعيين بعد'}
                      </span>
                      <span>
                        <strong>المستوى:</strong> {dashboard.student.current_level ?? 'مبتدئ'}
                      </span>
                      <span>
                        <strong>هاتف ولي الأمر:</strong> {dashboard.student.guardian_phone}
                      </span>
                    </div>

                    <div className="pt-1 flex flex-wrap justify-center md:justify-start gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('schedules')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold transition-colors"
                      >
                        <Calendar className="w-4 h-4" />
                        <span>جدولي ({schedules.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('complaints')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold transition-colors"
                      >
                        <MessageSquareWarning className="w-4 h-4" />
                        <span>رفع شكوى للإدارة</span>
                      </button>
                    </div>
                  </div>

                  {/* SVG Progress Ring */}
                  <div className="shrink-0 flex flex-col items-center gap-1.5">
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="8"
                          className="text-light-subtle dark:text-dark-subtle"
                        />
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="#C4A04C"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          className="transition-all duration-500 ease-out"
                        />
                      </svg>
                      <span className="absolute text-lg font-extrabold text-brand-emerald dark:text-dark-text">
                        {percentage}%
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
                      إنجاز شهر {dashboard.period.month}/{dashboard.period.year} (
                      {dashboard.schedule_stats.completed} /{' '}
                      {dashboard.schedule_stats.target_sessions_per_month})
                    </span>
                  </div>
                </section>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      الحصص المكتملة / المجدولة
                    </p>
                    <p className="text-xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
                      {dashboard.schedule_stats.completed} / {dashboard.schedule_stats.scheduled}
                    </p>
                  </div>
                  <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      سجل الحضور والغياب
                    </p>
                    <p className="text-xl font-extrabold mt-1">
                      <span className="text-status-approved-text dark:text-status-approved-text-dark">
                        {dashboard.progress_stats.total_attendance} حضور
                      </span>
                      {' / '}
                      <span className="text-status-alert-text dark:text-status-alert-text-dark text-sm">
                        {dashboard.progress_stats.total_absence} غياب
                      </span>
                    </p>
                  </div>
                  <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      آخر ما تم حفظه
                    </p>
                    <p className="text-sm font-bold mt-1.5 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-brand-gold shrink-0" />
                      <span>{dashboard.progress_stats.latest_memorized_amount ?? 'لم يُسجّل بعد'}</span>
                    </p>
                  </div>
                  <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      آخر ما تم مراجعته
                    </p>
                    <p className="text-sm font-bold mt-1.5">
                      {dashboard.progress_stats.latest_recited_amount ?? 'لم يُسجّل بعد'}
                    </p>
                  </div>
                </div>

                {/* Recent Reports */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold">أحدث تقارير المتابعة</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="text-xs font-bold text-brand-emerald dark:text-brand-gold hover:underline"
                    >
                      عرض جميع التقارير
                    </button>
                  </div>

                  {dashboard.recent_reports.length === 0 ? (
                    <div className="p-6 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                      لم يتم رفع تقارير متابعة حتى الآن.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {dashboard.recent_reports.slice(0, 4).map((rep) => (
                        <div
                          key={rep.id}
                          className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold">المعلمة: {rep.author_name}</span>
                            <span className="text-light-secondary dark:text-dark-secondary">
                              {new Date(rep.created_at).toLocaleDateString('ar-EG')}
                            </span>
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
        )}

        {/* 2. Schedules Tab */}
        {activeTab === 'schedules' && (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-sm">
                <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs">
                  <tr>
                    <th className="py-3 px-4">التاريخ والوقت</th>
                    <th className="py-3 px-4">المعلمة</th>
                    <th className="py-3 px-4">الحالة</th>
                    <th className="py-3 px-4">تأكيد الجاهزية</th>
                    <th className="py-3 px-4">التفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-border dark:divide-dark-border">
                  {schedules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                        لا توجد حصص معتمدة في الفترة المحددة.
                      </td>
                    </tr>
                  ) : (
                    schedules.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4 font-bold text-xs">
                          {s.session_date} — {s.start_time.slice(0, 5)}
                        </td>
                        <td className="py-3 px-4 text-xs">{s.teacher_name}</td>
                        <td className="py-3 px-4">
                          <StatusBadge label={SESSION_STATUS_LABELS[s.status]} statusKey={s.status} />
                        </td>
                        <td className="py-3 px-4">
                          {s.student_confirmed ? (
                            <StatusBadge label="تم التأكيد ✓" variant="approved" />
                          ) : s.status === 'Scheduled' ? (
                            <button
                              type="button"
                              onClick={() => void handleConfirmSchedule(s.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>تأكيد الحضور</span>
                            </button>
                          ) : (
                            <span className="text-xs text-light-secondary dark:text-dark-secondary">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedSchedule(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>عرض</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. Full Reports History */}
        {activeTab === 'reports' && (
          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد تقارير متابعة مسجلة بعد.
              </div>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-sm">تقرير المعلمة: {rep.author_name}</span>
                    <span className="text-light-secondary dark:text-dark-secondary">
                      {new Date(rep.created_at).toLocaleString('ar-EG')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <StatusBadge label={`حضور: ${rep.attendance_count}`} variant="approved" />
                    {rep.absence_count > 0 && (
                      <StatusBadge label={`غياب: ${rep.absence_count}`} variant="alert" />
                    )}
                  </div>
                  {rep.memorized_amount && (
                    <p className="text-sm">
                      <strong>الحفظ:</strong> {rep.memorized_amount}
                    </p>
                  )}
                  {rep.recited_amount && (
                    <p className="text-sm">
                      <strong>المراجعة:</strong> {rep.recited_amount}
                    </p>
                  )}
                  {rep.notes && (
                    <p className="text-xs text-light-secondary dark:text-dark-secondary bg-light-subtle dark:bg-dark-subtle p-3 rounded-[10px]">
                      {rep.notes}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 4. Complaints (Always Available) */}
        {activeTab === 'complaints' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={(e) => void handleSubmitComplaint(e)}
              className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3 h-fit"
            >
              <h3 className="text-base font-extrabold">رفع شكوى أو ملاحظة للإدارة</h3>
              <div>
                <label className="block text-xs font-bold mb-1">الجهة الموجهة إليها الشكوى</label>
                <select
                  value={compTargetId}
                  onChange={(e) => setCompTargetId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                >
                  {complaintTargets.length === 0 ? (
                    <option value="">الإدارة العامة</option>
                  ) : (
                    complaintTargets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.role === 'SuperAdmin'
                          ? 'الإدارة العامة (السوبر أدمن)'
                          : `${t.full_name} (${ROLE_LABELS[t.role]})`}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">نص الشكوى أو الملاحظة</label>
                <textarea
                  rows={4}
                  required
                  minLength={5}
                  value={compMessage}
                  onChange={(e) => setCompMessage(e.target.value)}
                  placeholder="اكتب ملاحظتك أو شكواك للإدارة في أي وقت..."
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-sm font-bold disabled:opacity-60"
              >
                {submitting ? 'جارٍ الإرسال...' : 'إرسال الشكوى للإدارة'}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {complaints.length === 0 ? (
                <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لم تقم برفع أي شكاوى حتى الآن.
                </div>
              ) : (
                complaints.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold">
                        {c.target_role === 'SuperAdmin'
                          ? 'موجهة إلى: الإدارة العامة'
                          : `بشأن: ${c.target_user_name}`}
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
        )}

        {/* 5. Announcements */}
        {activeTab === 'announcements' && (
          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد إعلانات متاحة حالياً.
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

      {/* Session Details Modal */}
      <Modal
        isOpen={Boolean(selectedSchedule)}
        onClose={() => setSelectedSchedule(null)}
        title="تفاصيل الحصة"
      >
        {selectedSchedule && (
          <div className="space-y-3 text-sm">
            <div className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle space-y-1.5 text-xs">
              <p>
                <strong>التاريخ:</strong> {selectedSchedule.session_date}
              </p>
              <p>
                <strong>الوقت:</strong> {selectedSchedule.start_time.slice(0, 5)}
              </p>
              <p>
                <strong>المعلمة:</strong> {selectedSchedule.teacher_name}
              </p>
              <p>
                <strong>نظام الحلقات:</strong> {selectedSchedule.circle_system_name ?? 'غير محدد'}
              </p>
              <p>
                <strong>ملاحظات:</strong> {selectedSchedule.notes ?? 'لا توجد ملاحظات'}
              </p>
            </div>
            <div className="flex items-center justify-between">
              <StatusBadge
                label={SESSION_STATUS_LABELS[selectedSchedule.status]}
                statusKey={selectedSchedule.status}
              />
              {!selectedSchedule.student_confirmed && selectedSchedule.status === 'Scheduled' && (
                <button
                  type="button"
                  onClick={() => void handleConfirmSchedule(selectedSchedule.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تأكيد الجاهزية للحصة</span>
                </button>
              )}
              {selectedSchedule.student_confirmed && (
                <StatusBadge label="تم تأكيد الجاهزية ✓" variant="approved" />
              )}
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
