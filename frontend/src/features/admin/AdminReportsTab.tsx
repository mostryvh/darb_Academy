import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  FileText,
  Users
} from 'lucide-react';
import { reportsApi, schedulesApi, usersApi } from '../../api/endpoints';
import {
  CircleSystem,
  ReportItem,
  TeacherAttendanceLog,
  UserSummary
} from '../../api/types';
import { ReportFilterBar } from '../../components/ReportFilterBar';
import { matchesReportFilters, matchesSearch } from '../../components/reportFilterUtils';

type SubTab = 'teachers' | 'supervisors' | 'evaluations';

interface TeacherReportsView {
  teacher: UserSummary;
  reports: ReportItem[];
}

interface SupervisorReportsView {
  supervisor: UserSummary;
  teacherRows: Array<{ teacher: UserSummary; reports: ReportItem[] }>;
  evalReports: ReportItem[];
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
          <span>بانتظار الاطلاع: {unreviewedCount}</span>
        </span>
      </div>
    </div>
  );
}

function TeacherEvalCard({
  report,
  onMarkReviewed
}: {
  report: ReportItem;
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const [marking, setMarking] = useState(false);

  const coverageLabel =
    report.absence_count === 0
      ? 'لا يوجد غياب'
      : report.absences_covered
        ? 'تم تعويض جميع الغيابات'
        : 'يوجد غياب بدون تعويض';

  return (
    <div
      className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-3 ${
        report.is_reviewed
          ? 'border-light-border dark:border-dark-border'
          : 'border-brand-gold'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm sm:text-base font-extrabold text-light-text dark:text-dark-text">
            المعلمة: {report.target_user_name}
          </h4>
          <p className="text-xs text-light-secondary dark:text-dark-secondary">
            المشرفة: {report.author_name} — {formatDate(report.created_at)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {report.performance_level && (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
              مستوى الأداء: {report.performance_level}
            </span>
          )}
          {report.is_reviewed ? (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
              تم الاطلاع ✓
            </span>
          ) : (
            <button
              type="button"
              disabled={marking}
              onClick={async () => {
                setMarking(true);
                try {
                  await onMarkReviewed(report.id);
                } finally {
                  setMarking(false);
                }
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              <span>تم الاطلاع / اعتماد</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div className="p-2 rounded-[10px] bg-light-subtle dark:bg-dark-subtle">
          <span className="text-[11px] text-light-secondary dark:text-dark-secondary block">
            عدد الطالبات
          </span>
          <strong className="font-extrabold">{report.student_count_snapshot ?? 0}</strong>
        </div>
        <div className="p-2 rounded-[10px] bg-light-subtle dark:bg-dark-subtle sm:col-span-2">
          <span className="text-[11px] text-light-secondary dark:text-dark-secondary block">
            نظم الحلقات
          </span>
          <strong className="font-bold">
            {report.circle_systems_summary ?? 'لا توجد حلقات مسجلة'}
          </strong>
        </div>
        <div className="p-2 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
          <span className="text-[11px] block">الحضور / التعويض</span>
          <strong className="font-extrabold">
            {report.attendance_count} حضور | {report.makeup_count} تعويض
          </strong>
        </div>
        <div className="p-2 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark">
          <span className="text-[11px] block">الغيابات</span>
          <strong className="font-extrabold">{report.absence_count} غياب</strong>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`px-2.5 py-0.5 rounded-full font-bold ${
            report.absence_count === 0 || report.absences_covered
              ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
              : 'bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark'
          }`}
        >
          حالة الغيابات: {coverageLabel}
        </span>
      </div>

      {report.notes && (
        <p className="text-xs text-light-text dark:text-dark-text bg-light-subtle dark:bg-dark-subtle p-2.5 rounded-[10px]">
          {report.notes}
        </p>
      )}
    </div>
  );
}

/** ─── Teacher Detail Panel ───────────────────────────────────────────────── */
function TeacherDetail({
  view,
  circleSystems,
  search,
  onSearchChange,
  circleSystemId,
  onCircleSystemChange,
  onBack,
  onMarkReviewed
}: {
  view: TeacherReportsView;
  circleSystems: CircleSystem[];
  search: string;
  onSearchChange: (v: string) => void;
  circleSystemId: string;
  onCircleSystemChange: (v: string) => void;
  onBack: () => void;
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const { teacher, reports } = view;
  const filteredReports = reports.filter((r) =>
    matchesReportFilters(r, {
      search,
      teacherId: teacher.id,
      circleSystemId
    })
  );

  const byStudent = filteredReports.reduce<Record<string, ReportItem[]>>((acc, r) => {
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

      <ReportFilterBar
        hideTeacherSelect
        search={search}
        onSearchChange={onSearchChange}
        teacherId={teacher.id}
        onTeacherChange={() => {}}
        circleSystemId={circleSystemId}
        onCircleSystemChange={onCircleSystemChange}
        teachers={[teacher]}
        circleSystems={circleSystems}
        searchPlaceholder="بحث باسم الطالبة، رقم الجوال، أو البريد الإلكتروني..."
      />

      <ReportsSummaryBar reports={filteredReports} />

      {Object.keys(byStudent).length === 0 ? (
        <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
          لا توجد تقارير مطابقة للتصفية الحالية لدى هذه المعلمة.
        </p>
      ) : (
        Object.entries(byStudent).map(([, studentReports]) => {
          const student = studentReports[0];
          return (
            <StudentReportGroup
              key={student.target_user_id}
              studentName={student.target_user_name}
              circleSystemName={student.target_circle_system_name}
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
  circleSystems,
  onBack,
  onMarkReviewed
}: {
  view: SupervisorReportsView;
  circleSystems: CircleSystem[];
  onBack: () => void;
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const { supervisor, teacherRows, evalReports } = view;
  const [search, setSearch] = useState('');
  const [filterTeacherId, setFilterTeacherId] = useState('ALL');
  const [filterCircleId, setFilterCircleId] = useState('ALL');

  const teachersList = teacherRows.map((row) => row.teacher);
  const teachersById = new Map(teachersList.map((t) => [t.id, t]));

  const filteredTeacherRows = teacherRows
    .filter(({ teacher }) => filterTeacherId === 'ALL' || teacher.id === filterTeacherId)
    .map(({ teacher, reports }) => ({
      teacher,
      reports: reports.filter((r) =>
        matchesReportFilters(r, {
          search,
          teacherId: filterTeacherId,
          circleSystemId: filterCircleId,
          teachersById
        })
      )
    }))
    .filter(({ teacher, reports }) => {
      if (filterTeacherId !== 'ALL') return true;
      if (filterCircleId !== 'ALL') return reports.length > 0;
      if (search.trim()) {
        return (
          reports.length > 0 ||
          matchesSearch(search, teacher.full_name, teacher.phone, teacher.email)
        );
      }
      return true;
    });

  const filteredEvalReports = evalReports.filter((r) => {
    if (filterTeacherId !== 'ALL' && r.target_user_id !== filterTeacherId) return false;
    const teacher = teachersById.get(r.target_user_id);
    return matchesSearch(
      search,
      r.target_user_name,
      r.author_name,
      teacher?.phone,
      teacher?.email
    );
  });

  const allReports = [
    ...filteredTeacherRows.flatMap((t) => t.reports),
    ...filteredEvalReports
  ];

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
          المعلمات المسندات: {teacherRows.length} | تقارير التقييم: {evalReports.length}
        </div>
      </div>

      <ReportFilterBar
        search={search}
        onSearchChange={setSearch}
        teacherId={filterTeacherId}
        onTeacherChange={setFilterTeacherId}
        circleSystemId={filterCircleId}
        onCircleSystemChange={setFilterCircleId}
        teachers={teachersList}
        circleSystems={circleSystems}
      />

      <ReportsSummaryBar reports={allReports} />

      {filteredEvalReports.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-extrabold">
            تقارير حضور وأداء المعلمات الصادرة عن المشرفة ({filteredEvalReports.length})
          </h3>
          {filteredEvalReports.map((rep) => (
            <TeacherEvalCard key={rep.id} report={rep} onMarkReviewed={onMarkReviewed} />
          ))}
        </div>
      )}

      {filteredTeacherRows.length === 0 ? (
        <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
          لا توجد معلمات أو تقارير مطابقة للتصفية الحالية.
        </p>
      ) : (
        filteredTeacherRows.map(({ teacher, reports }) => (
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
  const totalCount = reports.length;
  const reviewedCount = reports.filter((r) => r.is_reviewed).length;
  const pendingCount = totalCount - reviewedCount;

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
      <button
        type="button"
        className="w-full flex flex-wrap items-center justify-between gap-2 p-4 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
          <span className="font-semibold text-light-text dark:text-dark-text">{teacher.full_name}</span>
          <span className="text-xs text-light-secondary dark:text-dark-secondary">({teacher.phone})</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="px-2 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
            إجمالي: {totalCount}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
            معتمد: {reviewedCount}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark">
            لم يُعتمد: {pendingCount}
          </span>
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
                circleSystemName={studentReports[0].target_circle_system_name}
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
  circleSystemName,
  reports,
  onMarkReviewed
}: {
  studentName: string;
  circleSystemName?: string | null;
  reports: ReportItem[];
  onMarkReviewed: (reportId: number) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[12px] overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-light-text dark:text-dark-text">{studentName}</span>
          {circleSystemName && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-light-subtle dark:bg-dark-subtle">
              {circleSystemName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-light-secondary dark:text-dark-secondary">
          <span>عرض التقارير ({reports.length})</span>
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
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [detail, setDetail] = useState<TeacherReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [search, setSearch] = useState('');
  const [filterTeacherId, setFilterTeacherId] = useState('ALL');
  const [filterCircleId, setFilterCircleId] = useState('ALL');

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const [teaRes, csRes, repRes] = await Promise.all([
        usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 }),
        schedulesApi.listCircleSystems(),
        reportsApi.list({ type: 'Student_Progress' })
      ]);
      setTeachers(teaRes.data.users);
      setCircleSystems(csRes.data.circle_systems);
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
      const res = await reportsApi.list({ type: 'Student_Progress', author_id: teacher.id });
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
        circleSystems={circleSystems}
        search={search}
        onSearchChange={setSearch}
        circleSystemId={filterCircleId}
        onCircleSystemChange={setFilterCircleId}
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

  const teachersById = new Map(teachers.map((t) => [t.id, t]));
  const filteredReports = allReports.filter((r) =>
    matchesReportFilters(r, {
      search,
      teacherId: filterTeacherId,
      circleSystemId: filterCircleId,
      teachersById
    })
  );

  const visibleTeacherRows = teachers
    .filter((t) => filterTeacherId === 'ALL' || t.id === filterTeacherId)
    .map((teacher) => {
      const tReports = filteredReports.filter((r) => r.author_id === teacher.id);
      const total = tReports.length;
      const reviewed = tReports.filter((r) => r.is_reviewed).length;
      const pending = total - reviewed;
      return { teacher, total, reviewed, pending };
    })
    .filter(({ teacher, total }) => {
      if (filterTeacherId !== 'ALL') return true;
      if (filterCircleId !== 'ALL') return total > 0;
      if (search.trim()) {
        return (
          total > 0 || matchesSearch(search, teacher.full_name, teacher.phone, teacher.email)
        );
      }
      return true;
    });

  return (
    <div className="space-y-4">
      <ReportFilterBar
        search={search}
        onSearchChange={setSearch}
        teacherId={filterTeacherId}
        onTeacherChange={setFilterTeacherId}
        circleSystemId={filterCircleId}
        onCircleSystemChange={setFilterCircleId}
        teachers={teachers}
        circleSystems={circleSystems}
      />

      <ReportsSummaryBar reports={filteredReports} />

      {visibleTeacherRows.length === 0 ? (
        <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
          لا توجد معلمات أو تقارير مطابقة للبحث أو التصفية الحالية.
        </p>
      ) : (
        <>
          {loadingDetail && (
            <p className="text-xs text-light-secondary dark:text-dark-secondary text-center">
              جاري تحميل بيانات المعلمة…
            </p>
          )}
          <div className="overflow-x-auto rounded-[14px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
            <table className="min-w-[680px] w-full text-sm">
              <thead className="bg-light-subtle dark:bg-dark-subtle">
                <tr>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    المعلمة
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    الجوال / البريد
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    إجمالي التقارير
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    تم الاطلاع / معتمد
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    لم يُعتمد بعد
                  </th>
                  <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">
                    إجراء
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {visibleTeacherRows.map(({ teacher: t, total, reviewed, pending }) => (
                  <tr
                    key={t.id}
                    className="hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
                  >
                    <td className="px-4 py-3 font-bold text-light-text dark:text-dark-text">
                      {t.full_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-light-secondary dark:text-dark-secondary">
                      <div>{t.phone}</div>
                      <div>{t.email}</div>
                    </td>
                    <td className="px-4 py-3 font-bold text-xs">{total}</td>
                    <td className="px-4 py-3 font-bold text-xs text-status-approved-text dark:text-status-approved-text-dark">
                      {reviewed}
                    </td>
                    <td className="px-4 py-3 font-bold text-xs text-status-alert-text dark:text-status-alert-text-dark">
                      {pending}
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
                ))}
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
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [allReports, setAllReports] = useState<ReportItem[]>([]);
  const [detail, setDetail] = useState<SupervisorReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadSupervisors = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, csRes, repRes] = await Promise.all([
        usersApi.list({ role: 'Supervisor', status: 'Approved', limit: 100 }),
        schedulesApi.listCircleSystems(),
        reportsApi.list()
      ]);
      setSupervisors(supRes.data.users);
      setCircleSystems(csRes.data.circle_systems);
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
      const [userRes, evalRes] = await Promise.all([
        usersApi.getById(supervisor.id),
        reportsApi.list({ type: 'Teacher_Eval', author_id: supervisor.id })
      ]);
      const assignedTeachers = userRes.data.user.assigned_teachers ?? [];

      const teacherRows = await Promise.all(
        assignedTeachers.map(async (t) => {
          const rRes = await reportsApi.list({ type: 'Student_Progress', author_id: t.id });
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

      setDetail({ supervisor, teacherRows, evalReports: evalRes.data.reports });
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
            evalReports: prev.evalReports.map((r) => (r.id === reportId ? updated : r)),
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
        circleSystems={circleSystems}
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

/** ─── Sub-tab 3: Teacher Performance & Attendance Evaluations ─────────────── */
function TeacherEvalsSubTab() {
  const [evalReports, setEvalReports] = useState<ReportItem[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<TeacherAttendanceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [coverageFilter, setCoverageFilter] = useState<'ALL' | 'UNCOVERED' | 'COVERED'>('ALL');
  const [showLogs, setShowLogs] = useState(false);

  const loadEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, logsRes] = await Promise.all([
        reportsApi.list({ type: 'Teacher_Eval' }),
        reportsApi.listTeacherAttendance()
      ]);
      setEvalReports(repRes.data.reports);
      setAttendanceLogs(logsRes.data.logs);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvaluations();
  }, [loadEvaluations]);

  const handleMarkReviewed = async (reportId: number) => {
    const res = await reportsApi.review(reportId);
    const updated = res.data.report;
    setEvalReports((prev) => prev.map((r) => (r.id === reportId ? updated : r)));
  };

  const filteredReports = evalReports.filter((r) => {
    const q = searchTerm.trim().toLowerCase();
    if (
      q &&
      !r.target_user_name.toLowerCase().includes(q) &&
      !r.author_name.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (coverageFilter === 'UNCOVERED') {
      return r.absence_count > 0 && !r.absences_covered;
    }
    if (coverageFilter === 'COVERED') {
      return r.absence_count === 0 || Boolean(r.absences_covered);
    }
    return true;
  });

  if (loading) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
        جاري التحميل…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <ReportsSummaryBar reports={evalReports} />

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث باسم المعلمة أو المشرفة..."
            className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs min-w-[200px]"
          />
          <select
            value={coverageFilter}
            onChange={(e) =>
              setCoverageFilter(e.target.value as 'ALL' | 'UNCOVERED' | 'COVERED')
            }
            className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
          >
            <option value="ALL">جميع تقارير التقييم</option>
            <option value="UNCOVERED">غيابات بدون تعويض</option>
            <option value="COVERED">مستوفاة / تم التعويض</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowLogs((prev) => !prev)}
          className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
        >
          {showLogs
            ? 'إخفاء السجل التفصيلي للحضور'
            : `عرض سجل حضور وغياب المعلمات (${attendanceLogs.length})`}
        </button>
      </div>

      {showLogs && (
        <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2.5">
          <h3 className="text-sm font-extrabold">
            سجل الحضور والغياب والتعويض المسجل من المشرفات ({attendanceLogs.length})
          </h3>
          {attendanceLogs.length === 0 ? (
            <p className="text-xs text-light-secondary dark:text-dark-secondary">
              لا توجد سجلات حضور أو غياب مسجلة بعد.
            </p>
          ) : (
            <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
              {attendanceLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <strong>{log.teacher_name}</strong> — {log.session_date}
                    <span className="text-light-secondary dark:text-dark-secondary">
                      {' '}
                      (بواسطة: {log.supervisor_name})
                    </span>
                    {log.notes && (
                      <span className="text-light-secondary dark:text-dark-secondary">
                        {' '}
                        — {log.notes}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        log.status === 'Present'
                          ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                          : 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                      }`}
                    >
                      {log.status === 'Present' ? 'حاضر' : 'غائب'}
                    </span>
                    {log.status === 'Absent' && (
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${
                          log.makeup_provided
                            ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                            : 'bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark'
                        }`}
                      >
                        {log.makeup_provided
                          ? `تم التعويض${log.makeup_date ? ` (${log.makeup_date})` : ''}`
                          : 'بدون تعويض'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {filteredReports.length === 0 ? (
        <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
          لا توجد تقارير تقييم وأداء للمعلمات مطابقة للتصفية الحالية.
        </p>
      ) : (
        <div className="space-y-3">
          {filteredReports.map((rep) => (
            <TeacherEvalCard
              key={rep.id}
              report={rep}
              onMarkReviewed={handleMarkReviewed}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** ─── Main AdminReportsTab ──────────────────────────────────────────────── */
export function AdminReportsTab() {
  const [subTab, setSubTab] = useState<SubTab>('teachers');

  const subTabs: Array<{ id: SubTab; label: string; icon: React.ReactNode }> = [
    { id: 'teachers', label: 'تقارير تقدم الطالبات', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'supervisors', label: 'المشرفات', icon: <Users className="w-4 h-4" /> },
    {
      id: 'evaluations',
      label: 'تقارير أداء وحضور المعلمات',
      icon: <ClipboardCheck className="w-4 h-4" />
    }
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <FileText className="w-5 h-5 text-brand-emerald dark:text-brand-gold" />
        <h2 className="text-lg font-bold text-light-text dark:text-dark-text">التقارير</h2>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-light-border dark:border-dark-border pb-2">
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
      {subTab === 'evaluations' && <TeacherEvalsSubTab />}
    </div>
  );
}
