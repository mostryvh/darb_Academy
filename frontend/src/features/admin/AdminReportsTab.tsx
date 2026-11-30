import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Users
} from 'lucide-react';
import { reportsApi, usersApi } from '../../api/endpoints';
import { ReportItem, UserSummary } from '../../api/types';

type SubTab = 'teachers' | 'supervisors';

interface TeacherReportsView {
  teacher: UserSummary;
  reports: ReportItem[];
}

interface SupervisorReportsView {
  supervisor: UserSummary;
  teacherRows: Array<{ teacher: UserSummary; reports: ReportItem[] }>;
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

function ReportsSummaryBar({ reports }: { reports: ReportItem[] }) {
  const reviewedCount = reports.filter((r) => r.is_reviewed).length;
  const unreviewedCount = reports.length - reviewedCount;

  return (
    <div className="p-3.5 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
      <span>إجمالي التقارير: {reports.length}</span>
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-status-approved-text dark:text-status-approved-text-dark">
          تم الاطلاع / معتمد: {reviewedCount}
        </span>
        <span className="inline-flex items-center gap-1.5 text-status-pending-text dark:text-status-pending-text-dark">
          {unreviewedCount > 0 && (
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />
          )}
          <span>بانتظار الاطلاع: {unreviewedCount}</span>
        </span>
      </div>
    </div>
  );
}

/** ─── Teacher Detail Panel ───────────────────────────────────────────────── */
function TeacherDetail({
  view,
  onBack,
  onMarkReviewed
}: {
  view: TeacherReportsView;
  onBack: () => void;
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const { teacher, reports } = view;

  const byStudent = reports.reduce<Record<string, ReportItem[]>>((acc, r) => {
    const key = r.target_user_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 text-sm font-bold text-brand-emerald dark:text-brand-gold hover:underline"
      >
        <ArrowRight className="w-4 h-4" />
        العودة إلى قائمة المعلمات
      </button>

      {/* Teacher Profile Card */}
      <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-lg font-bold text-light-text dark:text-dark-text">{teacher.full_name}</p>
          <p className="text-xs text-light-secondary dark:text-dark-secondary">
            {teacher.email} — {teacher.phone}
          </p>
        </div>
        <div className="text-xs font-bold text-light-secondary dark:text-dark-secondary">
          عدد الطلاب: {Object.keys(byStudent).length}
        </div>
      </div>

      <ReportsSummaryBar reports={reports} />

      {Object.keys(byStudent).length === 0 ? (
        <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
          لا توجد تقارير مقدمة من هذه المعلمة بعد.
        </p>
      ) : (
        Object.entries(byStudent).map(([, studentReports]) => {
          const student = studentReports[0];
          return (
            <StudentReportGroup
              key={student.target_user_id}
              studentName={student.target_user_name}
              reports={studentReports}
              onMarkReviewed={onMarkReviewed}
            />
          );
        })
      )}
    </div>
  );
}

/** ─── Supervisor Detail Panel ───────────────────────────────────────────── */
function SupervisorDetail({
  view,
  onBack,
  onMarkReviewed
}: {
  view: SupervisorReportsView;
  onBack: () => void;
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const { supervisor, teacherRows } = view;
  const allReports = teacherRows.flatMap((t) => t.reports);

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-1 text-sm font-bold text-brand-emerald dark:text-brand-gold hover:underline"
      >
        <ArrowRight className="w-4 h-4" />
        العودة إلى قائمة المشرفات
      </button>

      <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-lg font-bold text-light-text dark:text-dark-text">{supervisor.full_name}</p>
          <p className="text-xs text-light-secondary dark:text-dark-secondary">
            {supervisor.email} — {supervisor.phone}
          </p>
        </div>
        <div className="text-xs font-bold text-light-secondary dark:text-dark-secondary">
          المعلمات المسندات: {teacherRows.length}
        </div>
      </div>

      <ReportsSummaryBar reports={allReports} />

      {teacherRows.length === 0 ? (
        <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
          لا توجد معلمات مسندة لهذه المشرفة.
        </p>
      ) : (
        teacherRows.map(({ teacher, reports }) => (
          <TeacherAccordion
            key={teacher.id}
            teacher={teacher}
            reports={reports}
            onMarkReviewed={onMarkReviewed}
          />
        ))
      )}
    </div>
  );
}

/** ─── Collapsible teacher section inside Supervisor detail ──────────────── */
function TeacherAccordion({
  teacher,
  reports,
  onMarkReviewed
}: {
  teacher: UserSummary;
  reports: ReportItem[];
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const byStudent = reports.reduce<Record<string, ReportItem[]>>((acc, r) => {
    const key = r.target_user_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});
  const hasUnreviewed = reports.some((r) => !r.is_reviewed);

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between p-4 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2.5">
          {hasUnreviewed && <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />}
          <BookOpen className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
          <span className="font-semibold text-light-text dark:text-dark-text">{teacher.full_name}</span>
          <span className="text-xs text-light-secondary dark:text-dark-secondary">({teacher.phone})</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-light-secondary dark:text-dark-secondary">
          <span>{Object.keys(byStudent).length} طلاب</span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {open && (
        <div className="p-4 space-y-3 border-t border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg">
          {Object.keys(byStudent).length === 0 ? (
            <p className="text-sm text-light-secondary dark:text-dark-secondary">لا توجد تقارير.</p>
          ) : (
            Object.entries(byStudent).map(([, studentReports]) => (
              <StudentReportGroup
                key={studentReports[0].target_user_id}
                studentName={studentReports[0].target_user_name}
                reports={studentReports}
                onMarkReviewed={onMarkReviewed}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** ─── Student report group (shared by teacher + supervisor views) ───────── */
function StudentReportGroup({
  studentName,
  reports,
  onMarkReviewed
}: {
  studentName: string;
  reports: ReportItem[];
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const hasUnreviewed = reports.some((r) => !r.is_reviewed);

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[12px] overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2">
          {hasUnreviewed && <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />}
          <span className="font-bold text-light-text dark:text-dark-text">{studentName}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-light-secondary dark:text-dark-secondary">
          <span>عرض التقارير</span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="divide-y divide-light-border dark:divide-dark-border">
          {reports.map((r) => {
            const isUnreviewed = !r.is_reviewed;
            return (
              <div
                key={r.id}
                className={`px-4 py-3 text-sm space-y-1.5 ${
                  isUnreviewed ? 'bg-light-subtle/40 dark:bg-dark-subtle/40' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    {isUnreviewed && (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0"
                        title="بانتظار الاطلاع"
                      />
                    )}
                    <span className="text-light-secondary dark:text-dark-secondary">
                      {formatDate(r.created_at)}
                    </span>
                    <span className="font-semibold text-brand-emerald dark:text-brand-gold">
                      حضور: {r.attendance_count} | غياب: {r.absence_count}
                    </span>
                  </div>

                  {isUnreviewed ? (
                    <button
                      type="button"
                      onClick={() => void onMarkReviewed(r.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                    >
                      <Check className="w-3 h-3" />
                      <span>تم الاطلاع / اعتماد</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-status-approved-text dark:text-status-approved-text-dark">
                      تم الاطلاع ✓
                    </span>
                  )}
                </div>
                {r.memorized_amount && (
                  <p className="text-xs text-light-text dark:text-dark-text">
                    <span className="text-light-secondary dark:text-dark-secondary">حفظ: </span>
                    {r.memorized_amount}
                  </p>
                )}
                {r.recited_amount && (
                  <p className="text-xs text-light-text dark:text-dark-text">
                    <span className="text-light-secondary dark:text-dark-secondary">مراجعة: </span>
                    {r.recited_amount}
                  </p>
                )}
                {r.notes && (
                  <p className="text-xs text-light-text dark:text-dark-text">
                    <span className="text-light-secondary dark:text-dark-secondary">ملاحظات: </span>
                    {r.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** ─── Teachers Sub-Tab ───────────────────────────────────────────────────── */
function TeachersSubTab() {
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [detail, setDetail] = useState<TeacherReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const [teaRes, repRes] = await Promise.all([
        usersApi.list({ role: 'Teacher', status: 'Approved', limit: 200 }),
        reportsApi.list({ type: 'Student_Progress' })
      ]);
      setTeachers(teaRes.data.users);
      setAllReports(repRes.data.reports);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeachers();
  }, [loadTeachers]);

  async function openTeacherDetail(teacher: UserSummary) {
    setLoadingDetail(true);
    try {
      const res = await reportsApi.list({ author_id: teacher.id });
      setDetail({ teacher, reports: res.data.reports });
    } catch {
      /* noop */
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleMarkReviewed(reportId: number) {
    const res = await reportsApi.review(reportId);
    const updated = res.data.report;
    setAllReports((prev) => prev.map((r) => (r.id === reportId ? updated : r)));
    setDetail((prev) =>
      prev
        ? { ...prev, reports: prev.reports.map((r) => (r.id === reportId ? updated : r)) }
        : prev
    );
  }

  if (detail) {
    return (
      <TeacherDetail
        view={detail}
        onBack={() => setDetail(null)}
        onMarkReviewed={handleMarkReviewed}
      />
    );
  }

  if (loading) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
        جاري التحميل…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <ReportsSummaryBar reports={allReports} />

      {teachers.length === 0 ? (
        <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
          لا توجد معلمات معتمدات.
        </p>
      ) : (
        <>
          {loadingDetail && (
            <p className="text-xs text-light-secondary dark:text-dark-secondary text-center">
              جاري تحميل بيانات المعلمة…
            </p>
          )}
          <div className="overflow-x-auto rounded-[14px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
            <table className="min-w-[560px] w-full text-sm">
              <thead className="bg-light-subtle dark:bg-dark-subtle">
                <tr>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    الاسم
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    الجوال
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    تاريخ التسجيل
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    إجراء
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {teachers.map((t) => {
                  const hasUnreviewed = allReports.some(
                    (r) => r.author_id === t.id && !r.is_reviewed
                  );
                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-light-text dark:text-dark-text">
                        <span className="inline-flex items-center gap-2">
                          {hasUnreviewed && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0"
                              title="توجد تقارير غير مقروءة"
                            />
                          )}
                          <span>{t.full_name}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">
                        {t.phone}
                      </td>
                      <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">
                        {formatDate(t.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void openTeacherDetail(t)}
                          className="text-xs font-semibold text-brand-emerald dark:text-brand-gold hover:underline border border-brand-emerald dark:border-brand-gold rounded-lg px-3 py-1 transition-colors"
                        >
                          عرض التقارير
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/** ─── Supervisors Sub-Tab ───────────────────────────────────────────────── */
function SupervisorsSubTab() {
  const [loading, setLoading] = useState(true);
  const [supervisors, setSupervisors] = useState<UserSummary[]>([]);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [detail, setDetail] = useState<SupervisorReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadSupervisors = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, repRes] = await Promise.all([
        usersApi.list({ role: 'Supervisor', status: 'Approved', limit: 200 }),
        reportsApi.list()
      ]);
      setSupervisors(supRes.data.users);
      setAllReports(repRes.data.reports);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSupervisors();
  }, [loadSupervisors]);

  async function openSupervisorDetail(supervisor: UserSummary) {
    setLoadingDetail(true);
    try {
      const userRes = await usersApi.getById(supervisor.id);
      const assignedTeachers = userRes.data.user.assigned_teachers ?? [];

      const teacherRows = await Promise.all(
        assignedTeachers.map(async (t) => {
          const rRes = await reportsApi.list({ author_id: t.id });
          const teacher: UserSummary = {
            id: t.id,
            full_name: t.full_name,
            email: t.email,
            phone: t.phone,
            role: 'Teacher',
            gender: 'Female',
            age: null,
            status: 'Approved',
            is_verified: true,
            created_at: ''
          };
          return { teacher, reports: rRes.data.reports };
        })
      );

      setDetail({ supervisor, teacherRows });
    } catch {
      /* noop */
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleMarkReviewed(reportId: number) {
    const res = await reportsApi.review(reportId);
    const updated = res.data.report;
    setAllReports((prev) => prev.map((r) => (r.id === reportId ? updated : r)));
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            teacherRows: prev.teacherRows.map((row) => ({
              ...row,
              reports: row.reports.map((r) => (r.id === reportId ? updated : r))
            }))
          }
        : prev
    );
  }

  if (detail) {
    return (
      <SupervisorDetail
        view={detail}
        onBack={() => setDetail(null)}
        onMarkReviewed={handleMarkReviewed}
      />
    );
  }

  if (loading) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
        جاري التحميل…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <ReportsSummaryBar reports={allReports} />

      {supervisors.length === 0 ? (
        <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
          لا توجد مشرفات معتمدات.
        </p>
      ) : (
        <>
          {loadingDetail && (
            <p className="text-xs text-light-secondary dark:text-dark-secondary text-center">
              جاري تحميل بيانات المشرفة…
            </p>
          )}
          <div className="overflow-x-auto rounded-[14px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
            <table className="min-w-[560px] w-full text-sm">
              <thead className="bg-light-subtle dark:bg-dark-subtle">
                <tr>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    الاسم
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    الجوال
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    تاريخ التسجيل
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    إجراء
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {supervisors.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-light-text dark:text-dark-text">
                      {s.full_name}
                    </td>
                    <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">
                      {s.phone}
                    </td>
                    <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">
                      {formatDate(s.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void openSupervisorDetail(s)}
                        className="text-xs font-semibold text-brand-emerald dark:text-brand-gold hover:underline border border-brand-emerald dark:border-brand-gold rounded-lg px-3 py-1 transition-colors"
                      >
                        عرض التفاصيل
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

/** ─── Main AdminReportsTab ──────────────────────────────────────────────── */
export function AdminReportsTab() {
  const [subTab, setSubTab] = useState<SubTab>('teachers');

  const subTabs: Array<{ id: SubTab; label: string; icon: React.ReactNode }> = [
    { id: 'teachers', label: 'المعلمات', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'supervisors', label: 'المشرفات', icon: <Users className="w-4 h-4" /> }
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <FileText className="w-5 h-5 text-brand-emerald dark:text-brand-gold" />
        <h2 className="text-lg font-bold text-light-text dark:text-dark-text">التقارير</h2>
      </div>

      <div className="flex gap-2 border-b border-light-border dark:border-dark-border pb-2">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-sm font-semibold transition-colors border-b-2 ${
              subTab === tab.id
                ? 'border-brand-emerald text-brand-emerald dark:border-brand-gold dark:text-brand-gold'
                : 'border-transparent text-light-secondary dark:text-dark-secondary hover:text-brand-emerald'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'teachers' && <TeachersSubTab />}
      {subTab === 'supervisors' && <SupervisorsSubTab />}
    </div>
  );
}
