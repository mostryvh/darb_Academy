import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  Users
} from 'lucide-react';
import { reportsApi, usersApi } from '../../api/endpoints';
import { ReportItem, UserSummary } from '../../api/types';

type SubTab = 'teachers' | 'supervisors';

interface TeacherRow extends UserSummary {
  _studentCount?: number;
  _reportCount?: number;
}

interface TeacherReportsView {
  teacher: UserSummary;
  reports: ReportItem[];
}

interface SupervisorRow extends UserSummary {
  _teacherCount?: number;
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

/** ─── Teacher Detail Panel ───────────────────────────────────────────────── */
function TeacherDetail({
  view,
  onBack
}: {
  view: TeacherReportsView;
  onBack: () => void;
}) {
  const { teacher, reports } = view;

  // Group reports by student
  const byStudent = reports.reduce<Record<string, ReportItem[]>>((acc, r) => {
    const key = r.target_user_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {/* Back */}
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-sm text-brand-emerald hover:underline"
      >
        <ArrowRight className="w-4 h-4" />
        العودة إلى قائمة المعلمات
      </button>

      {/* Teacher Profile Card */}
      <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <p className="text-lg font-bold text-light-text dark:text-dark-text">{teacher.full_name}</p>
          <p className="text-sm text-light-secondary dark:text-dark-secondary">{teacher.email}</p>
          <p className="text-sm text-light-secondary dark:text-dark-secondary">{teacher.phone}</p>
        </div>
        <div className="flex gap-4 text-center">
          <div className="bg-brand-emerald/10 dark:bg-brand-emerald/20 rounded-xl px-4 py-2">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">طلاب</p>
            <p className="text-xl font-extrabold text-brand-emerald">{Object.keys(byStudent).length}</p>
          </div>
          <div className="bg-brand-gold/10 dark:bg-brand-gold/20 rounded-xl px-4 py-2">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">تقارير</p>
            <p className="text-xl font-extrabold text-brand-gold">{reports.length}</p>
          </div>
        </div>
      </div>

      {/* Reports grouped by student */}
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
  onBack
}: {
  view: SupervisorReportsView;
  onBack: () => void;
}) {
  const { supervisor, teacherRows } = view;
  const totalReports = teacherRows.reduce((s, t) => s + t.reports.length, 0);

  return (
    <div className="space-y-4">
      {/* Back */}
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-sm text-brand-emerald hover:underline"
      >
        <ArrowRight className="w-4 h-4" />
        العودة إلى قائمة المشرفات
      </button>

      {/* Supervisor Profile Card */}
      <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <p className="text-lg font-bold text-light-text dark:text-dark-text">{supervisor.full_name}</p>
          <p className="text-sm text-light-secondary dark:text-dark-secondary">{supervisor.email}</p>
          <p className="text-sm text-light-secondary dark:text-dark-secondary">{supervisor.phone}</p>
        </div>
        <div className="flex gap-4 text-center">
          <div className="bg-brand-emerald/10 dark:bg-brand-emerald/20 rounded-xl px-4 py-2">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">معلمات</p>
            <p className="text-xl font-extrabold text-brand-emerald">{teacherRows.length}</p>
          </div>
          <div className="bg-brand-gold/10 dark:bg-brand-gold/20 rounded-xl px-4 py-2">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">تقارير</p>
            <p className="text-xl font-extrabold text-brand-gold">{totalReports}</p>
          </div>
        </div>
      </div>

      {/* Per-teacher breakdown */}
      {teacherRows.length === 0 ? (
        <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
          لا توجد معلمات مسندة لهذه المشرفة.
        </p>
      ) : (
        teacherRows.map(({ teacher, reports }) => (
          <TeacherAccordion key={teacher.id} teacher={teacher} reports={reports} />
        ))
      )}
    </div>
  );
}

/** ─── Collapsible teacher section inside Supervisor detail ──────────────── */
function TeacherAccordion({ teacher, reports }: { teacher: UserSummary; reports: ReportItem[] }) {
  const [open, setOpen] = useState(false);
  const byStudent = reports.reduce<Record<string, ReportItem[]>>((acc, r) => {
    const key = r.target_user_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-4 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center gap-3">
          <BookOpen className="w-4 h-4 text-brand-emerald" />
          <span className="font-semibold text-light-text dark:text-dark-text">{teacher.full_name}</span>
          <span className="text-xs text-light-secondary dark:text-dark-secondary">({teacher.phone})</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs bg-brand-emerald/10 text-brand-emerald rounded-full px-2 py-0.5">
            {Object.keys(byStudent).length} طالب — {reports.length} تقرير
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
                reports={studentReports}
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
  reports
}: {
  studentName: string;
  reports: ReportItem[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-light-border dark:border-dark-border rounded-[12px] overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3 bg-light-surface dark:bg-dark-surface hover:bg-light-bg dark:hover:bg-dark-bg transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="font-medium text-light-text dark:text-dark-text">{studentName}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-brand-gold/15 text-brand-gold-hover rounded-full px-2 py-0.5">
            {reports.length} تقرير
          </span>
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>
      {open && (
        <div className="divide-y divide-light-border dark:divide-dark-border">
          {reports.map((r) => (
            <div key={r.id} className="px-4 py-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-light-secondary dark:text-dark-secondary text-xs">{formatDate(r.created_at)}</span>
                <span className="text-xs font-medium text-brand-emerald">
                  حضور: {r.attendance_count} | غياب: {r.absence_count}
                </span>
              </div>
              {r.memorized_amount && (
                <p className="text-light-text dark:text-dark-text">
                  <span className="text-light-secondary dark:text-dark-secondary">حفظ: </span>
                  {r.memorized_amount}
                </p>
              )}
              {r.recited_amount && (
                <p className="text-light-text dark:text-dark-text">
                  <span className="text-light-secondary dark:text-dark-secondary">مراجعة: </span>
                  {r.recited_amount}
                </p>
              )}
              {r.notes && (
                <p className="text-light-text dark:text-dark-text">
                  <span className="text-light-secondary dark:text-dark-secondary">ملاحظات: </span>
                  {r.notes}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** ─── Teachers Sub-Tab ───────────────────────────────────────────────────── */
function TeachersSubTab() {
  const [loading, setLoading] = useState(true);
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [detail, setDetail] = useState<TeacherReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.list({ role: 'Teacher', status: 'Approved', limit: 200 });
      setTeachers(res.data.users);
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

  if (detail) {
    return <TeacherDetail view={detail} onBack={() => setDetail(null)} />;
  }

  if (loading) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">جاري التحميل…</p>
    );
  }

  if (teachers.length === 0) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
        لا توجد معلمات معتمدات.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {loadingDetail && (
        <p className="text-xs text-light-secondary dark:text-dark-secondary text-center">جاري تحميل بيانات المعلمة…</p>
      )}
      <div className="overflow-x-auto rounded-[14px] border border-light-border dark:border-dark-border">
        <table className="min-w-[560px] w-full text-sm">
          <thead className="bg-light-surface dark:bg-dark-surface">
            <tr>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">الاسم</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">الجوال</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">تاريخ التسجيل</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {teachers.map((t) => (
              <tr key={t.id} className="hover:bg-light-bg dark:hover:bg-dark-bg transition-colors">
                <td className="px-4 py-3 font-medium text-light-text dark:text-dark-text">{t.full_name}</td>
                <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">{t.phone}</td>
                <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">{formatDate(t.created_at)}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => void openTeacherDetail(t)}
                    className="text-xs font-semibold text-brand-emerald hover:text-brand-emerald-hover border border-brand-emerald hover:border-brand-emerald-hover rounded-lg px-3 py-1 transition-colors"
                  >
                    عرض التقارير
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** ─── Supervisors Sub-Tab ───────────────────────────────────────────────── */
function SupervisorsSubTab() {
  const [loading, setLoading] = useState(true);
  const [supervisors, setSupervisors] = useState<SupervisorRow[]>([]);
  const [detail, setDetail] = useState<SupervisorReportsView | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadSupervisors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.list({ role: 'Supervisor', status: 'Approved', limit: 200 });
      setSupervisors(res.data.users);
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
      // Get supervised teachers from supervisor's assigned_teachers field
      const userRes = await usersApi.getById(supervisor.id);
      const assignedTeachers = userRes.data.user.assigned_teachers ?? [];

      // For each teacher, fetch their reports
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

  if (detail) {
    return <SupervisorDetail view={detail} onBack={() => setDetail(null)} />;
  }

  if (loading) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">جاري التحميل…</p>
    );
  }

  if (supervisors.length === 0) {
    return (
      <p className="text-center text-light-secondary dark:text-dark-secondary py-10">
        لا توجد مشرفات معتمدات.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {loadingDetail && (
        <p className="text-xs text-light-secondary dark:text-dark-secondary text-center">جاري تحميل بيانات المشرفة…</p>
      )}
      <div className="overflow-x-auto rounded-[14px] border border-light-border dark:border-dark-border">
        <table className="min-w-[560px] w-full text-sm">
          <thead className="bg-light-surface dark:bg-dark-surface">
            <tr>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">الاسم</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">الجوال</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">تاريخ التسجيل</th>
              <th className="px-4 py-3 text-right text-light-secondary dark:text-dark-secondary font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {supervisors.map((s) => (
              <tr key={s.id} className="hover:bg-light-bg dark:hover:bg-dark-bg transition-colors">
                <td className="px-4 py-3 font-medium text-light-text dark:text-dark-text">{s.full_name}</td>
                <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">{s.phone}</td>
                <td className="px-4 py-3 text-light-secondary dark:text-dark-secondary">{formatDate(s.created_at)}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => void openSupervisorDetail(s)}
                    className="text-xs font-semibold text-brand-emerald hover:text-brand-emerald-hover border border-brand-emerald hover:border-brand-emerald-hover rounded-lg px-3 py-1 transition-colors"
                  >
                    عرض التفاصيل
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
      {/* Header */}
      <div className="flex items-center gap-3">
        <FileText className="w-5 h-5 text-brand-emerald" />
        <h2 className="text-lg font-bold text-light-text dark:text-dark-text">التقارير</h2>
      </div>

      {/* Sub-tab switcher */}
      <div className="flex gap-2 border-b border-light-border dark:border-dark-border pb-2">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-sm font-semibold transition-colors border-b-2 ${
              subTab === tab.id
                ? 'border-brand-emerald text-brand-emerald'
                : 'border-transparent text-light-secondary dark:text-dark-secondary hover:text-brand-emerald'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {subTab === 'teachers' && <TeachersSubTab />}
      {subTab === 'supervisors' && <SupervisorsSubTab />}
    </div>
  );
}
