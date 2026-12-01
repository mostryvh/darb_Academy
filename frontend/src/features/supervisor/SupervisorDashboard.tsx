import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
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
  reportsApi,
  schedulesApi,
  studentsApi,
  usersApi
} from '../../api/endpoints';
import {
  AnnouncementItem,
  CircleSystem,
  ComplaintItem,
  ComplaintTargetOption,
  ReportItem,
  ScheduleItem,
  StudentRecord,
  TeacherAttendanceLog,
  UserSummary
} from '../../api/types';
import {
  AttachmentPreviewLink,
  AttachmentPreviewModal,
  PreviewAttachmentData
} from '../../components/AttachmentPreviewModal';
import { Modal } from '../../components/Modal';
import { ReportFilterBar } from '../../components/ReportFilterBar';
import { StatusBadge } from '../../components/StatusBadge';
import { SuccessBanner } from '../../components/SuccessBanner';
import {
  matchesReportFilters,
  matchesSearch,
  matchesStudentFilters
} from '../../components/reportFilterUtils';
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
import { TeacherAttendanceSection } from './TeacherAttendanceSection';

type SupervisorTab =
  | 'teachers'
  | 'attendance'
  | 'schedules'
  | 'reports'
  | 'payments'
  | 'complaints'
  | 'announcements';

const VALID_SUPERVISOR_TABS = new Set<SupervisorTab>([
  'teachers',
  'attendance',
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
    if (next !== 'teachers') {
      setSelectedTeacher(null);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    nextParams.delete('ref');
    setSearchParams(nextParams, { replace: true });
  };

  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [teacherAttendanceLogs, setTeacherAttendanceLogs] = useState<TeacherAttendanceLog[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [complaintTargets, setComplaintTargets] = useState<ComplaintTargetOption[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewAttachmentData | null>(null);

  // Selected Teacher Drill-down + Search/Filter inside Assigned Teachers tab
  const [selectedTeacher, setSelectedTeacher] = useState<UserSummary | null>(null);
  const [teachersSearch, setTeachersSearch] = useState('');
  const [teachersFilterTeacherId, setTeachersFilterTeacherId] = useState('ALL');
  const [teachersFilterCircleId, setTeachersFilterCircleId] = useState('ALL');

  // Reports Tab Sub-view, Grouping & Search/Filter
  const [reportsSubTab, setReportsSubTab] = useState<'student_reports' | 'teacher_evals'>(
    'student_reports'
  );
  const [reportsSearch, setReportsSearch] = useState('');
  const [reportsFilterTeacherId, setReportsFilterTeacherId] = useState('ALL');
  const [reportsFilterCircleId, setReportsFilterCircleId] = useState('ALL');
  const [expandedReportTeachers, setExpandedReportTeachers] = useState<Record<string, boolean>>({});

  // Teacher Eval Modal
  const [evalTeacher, setEvalTeacher] = useState<UserSummary | null>(null);
  const [evalAttendance, setEvalAttendance] = useState(0);
  const [evalAbsence, setEvalAbsence] = useState(0);
  const [evalMakeupCount, setEvalMakeupCount] = useState(0);
  const [evalAbsencesCovered, setEvalAbsencesCovered] = useState(true);
  const [evalPerformanceLevel, setEvalPerformanceLevel] = useState('جيد جداً');
  const [evalNotes, setEvalNotes] = useState('');

  // New Complaint
  const [compTargetId, setCompTargetId] = useState('');
  const [compMessage, setCompMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [teaRes, stuRes, csRes, schRes, repRes, attRes, compRes, targetsRes, annRes] =
        await Promise.all([
          usersApi.list({ role: 'Teacher', limit: 100 }),
          studentsApi.list(),
          schedulesApi.listCircleSystems(),
          schedulesApi.listSchedules(),
          reportsApi.list(),
          reportsApi.listTeacherAttendance(),
          complaintsApi.list(),
          complaintsApi.listTargets(),
          announcementsApi.list()
        ]);
      setTeachers(teaRes.data.users);
      setStudents(stuRes.data.students);
      setCircleSystems(csRes.data.circle_systems);
      setSchedules(schRes.data.schedules);
      setReports(repRes.data.reports);
      setTeacherAttendanceLogs(attRes.data.logs);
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
    void loadData();
  }, [loadData]);

  const openEvalModal = (teacher: UserSummary) => {
    const teacherLogs = teacherAttendanceLogs.filter((l) => l.teacher_id === teacher.id);
    let att = 0;
    let abs = 0;
    let mk = 0;
    if (teacherLogs.length > 0) {
      att = teacherLogs.filter((l) => l.status === 'Present').length;
      abs = teacherLogs.filter((l) => l.status === 'Absent').length;
      mk = teacherLogs.filter((l) => l.status === 'Absent' && l.makeup_provided).length;
    } else {
      const tSchedules = schedules.filter((s) => s.teacher_id === teacher.id);
      att = tSchedules.filter((s) => s.status === 'Completed').length;
      abs = tSchedules.filter((s) => s.status === 'Absent').length;
    }
    setEvalTeacher(teacher);
    setEvalAttendance(att);
    setEvalAbsence(abs);
    setEvalMakeupCount(mk);
    setEvalAbsencesCovered(mk >= abs);
    setEvalPerformanceLevel('جيد جداً');
    setEvalNotes('');
  };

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
        makeup_count: evalMakeupCount,
        absences_covered: evalAbsencesCovered,
        performance_level: evalPerformanceLevel,
        notes: evalNotes.trim() || undefined
      });
      setEvalTeacher(null);
      setEvalNotes('');
      setFeedback(`تم إرسال تقرير أداء وحضور المعلمة (${evalTeacher.full_name}) للإدارة بنجاح.`);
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
  const studentProgressReports = reports.filter((r) => r.type === 'Student_Progress');
  const teacherEvalReports = reports.filter((r) => r.type === 'Teacher_Eval');
  const studentsById = new Map(students.map((st) => [st.id, st]));
  const teachersById = new Map(teachers.map((t) => [t.id, t]));

  const hasActiveReportFilter =
    reportsSearch.trim().length > 0 ||
    reportsFilterTeacherId !== 'ALL' ||
    reportsFilterCircleId !== 'ALL';

  const handleReportsSearchChange = (value: string) => {
    setReportsSearch(value);
    setExpandedReportTeachers({});
  };

  const handleReportsTeacherChange = (value: string) => {
    setReportsFilterTeacherId(value);
    setExpandedReportTeachers({});
  };

  const handleReportsCircleChange = (value: string) => {
    setReportsFilterCircleId(value);
    setExpandedReportTeachers({});
  };

  const isReportTeacherOpen = (teacherId: string) => {
    if (expandedReportTeachers[teacherId] !== undefined) {
      return expandedReportTeachers[teacherId];
    }
    return hasActiveReportFilter;
  };

  const toggleReportTeacher = (teacherId: string) => {
    setExpandedReportTeachers((prev) => {
      const current = prev[teacherId] !== undefined ? prev[teacherId] : hasActiveReportFilter;
      return { ...prev, [teacherId]: !current };
    });
  };

  const filteredStudentProgressReports = studentProgressReports.filter((r) =>
    matchesReportFilters(r, {
      search: reportsSearch,
      teacherId: reportsFilterTeacherId,
      circleSystemId: reportsFilterCircleId,
      studentsById,
      teachersById
    })
  );

  // Build teacher list combining assigned teachers and any extra report authors
  const reportTeachersMap = new Map<string, UserSummary>(teachers.map((t) => [t.id, t]));
  for (const r of studentProgressReports) {
    if (!reportTeachersMap.has(r.author_id)) {
      reportTeachersMap.set(r.author_id, {
        id: r.author_id,
        full_name: r.author_name,
        email: r.author_email ?? '',
        phone: r.author_phone ?? '',
        role: 'Teacher',
        gender: 'Female',
        age: null,
        status: 'Approved',
        is_verified: true,
        created_at: ''
      });
    }
  }

  const teacherReportGroups = Array.from(reportTeachersMap.values())
    .filter((t) => reportsFilterTeacherId === 'ALL' || t.id === reportsFilterTeacherId)
    .map((teacher) => {
      const teacherReports = filteredStudentProgressReports.filter(
        (r) => r.author_id === teacher.id
      );
      const totalCount = teacherReports.length;
      const reviewedCount = teacherReports.filter((r) => r.is_reviewed).length;
      const pendingCount = totalCount - reviewedCount;
      return { teacher, reports: teacherReports, totalCount, reviewedCount, pendingCount };
    })
    .filter((group) => {
      if (reportsFilterTeacherId !== 'ALL') return true;
      if (reportsFilterCircleId !== 'ALL') return group.totalCount > 0;
      if (reportsSearch.trim()) {
        return (
          group.totalCount > 0 ||
          matchesSearch(
            reportsSearch,
            group.teacher.full_name,
            group.teacher.phone,
            group.teacher.email
          )
        );
      }
      return true;
    });

  const filteredStudentReportsTotal = filteredStudentProgressReports.length;
  const filteredStudentReportsReviewed = filteredStudentProgressReports.filter(
    (r) => r.is_reviewed
  ).length;
  const filteredStudentReportsPending =
    filteredStudentReportsTotal - filteredStudentReportsReviewed;

  const filteredTeacherEvals = teacherEvalReports.filter((r) => {
    if (reportsFilterTeacherId !== 'ALL' && r.target_user_id !== reportsFilterTeacherId) {
      return false;
    }
    if (reportsFilterCircleId !== 'ALL') {
      const cid = Number(reportsFilterCircleId);
      const teachesCircle = students.some(
        (s) => s.teacher_id === r.target_user_id && s.circle_system_id === cid
      );
      if (!teachesCircle) return false;
    }
    const teacher = teachersById.get(r.target_user_id);
    return matchesSearch(
      reportsSearch,
      r.target_user_name,
      r.target_user_phone,
      r.target_user_email,
      r.author_name,
      teacher?.phone,
      teacher?.email
    );
  });
  const evalsReviewedCount = filteredTeacherEvals.filter((r) => r.is_reviewed).length;
  const evalsPendingCount = filteredTeacherEvals.length - evalsReviewedCount;

  const navItems: SidebarNavItem[] = [
    { id: 'teachers', label: 'المعلمات المسندات', icon: <Users className="w-4 h-4" /> },
    {
      id: 'attendance',
      label: 'حضور المعلمات والتعويض',
      icon: <CalendarCheck2 className="w-4 h-4" />
    },
    { id: 'schedules', label: 'متابعة الجداول', icon: <Calendar className="w-4 h-4" /> },
    {
      id: 'reports',
      label: 'التقارير والتقييمات',
      icon: <FileText className="w-4 h-4" />
    },
    {
      id: 'payments',
      label: 'المدفوعات الشهرية',
      icon: <CreditCard className="w-4 h-4" />
    },
    { id: 'complaints', label: 'الشكاوى', icon: <MessageSquareWarning className="w-4 h-4" /> },
    { id: 'announcements', label: 'الإعلانات', icon: <Megaphone className="w-4 h-4" /> }
  ];

  const activeSelectedTeacher = selectedTeacher
    ? teachers.find((t) => t.id === selectedTeacher.id) ?? selectedTeacher
    : null;
  const selectedTeacherStudents = activeSelectedTeacher
    ? students.filter((st) => st.teacher_id === activeSelectedTeacher.id)
    : [];
  const selectedTeacherSchedules = activeSelectedTeacher
    ? schedules.filter((s) => s.teacher_id === activeSelectedTeacher.id)
    : [];
  const selectedTeacherCircles = Array.from(
    new Set(
      selectedTeacherStudents
        .map((st) => st.circle_system_name)
        .filter((name): name is string => Boolean(name))
    )
  );
  const selectedTeacherLogs = activeSelectedTeacher
    ? teacherAttendanceLogs.filter((l) => l.teacher_id === activeSelectedTeacher.id)
    : [];

  const evalTeacherStudents = evalTeacher
    ? students.filter((st) => st.teacher_id === evalTeacher.id)
    : [];
  const evalTeacherCircles = Array.from(
    new Set(
      evalTeacherStudents
        .map((st) => st.circle_system_name)
        .filter((name): name is string => Boolean(name))
    )
  );

  return (
    <DashboardLayout
      title="لوحة المشرفة"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      <div className="space-y-5">
        <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />
        {error && (
          <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'teachers' && !activeSelectedTeacher && (
          <div className="space-y-4">
            <ReportFilterBar
              search={teachersSearch}
              onSearchChange={setTeachersSearch}
              teacherId={teachersFilterTeacherId}
              onTeacherChange={setTeachersFilterTeacherId}
              circleSystemId={teachersFilterCircleId}
              onCircleSystemChange={setTeachersFilterCircleId}
              teachers={teachers}
              circleSystems={circleSystems}
            />

            {loading ? (
              <p className="text-sm text-light-secondary dark:text-dark-secondary">جارٍ التحميل...</p>
            ) : (
              (() => {
                const hasStudentFilter =
                  teachersSearch.trim().length > 0 || teachersFilterCircleId !== 'ALL';
                const visibleTeachers = teachers.filter((t) => {
                  if (teachersFilterTeacherId !== 'ALL' && t.id !== teachersFilterTeacherId) {
                    return false;
                  }
                  const tStudentsAll = students.filter((s) => s.teacher_id === t.id);
                  const tStudentsFiltered = tStudentsAll.filter((s) =>
                    matchesStudentFilters(s, {
                      search: teachersSearch,
                      circleSystemId: teachersFilterCircleId,
                      teacher: t
                    })
                  );
                  if (teachersFilterCircleId !== 'ALL') {
                    return tStudentsFiltered.length > 0;
                  }
                  if (teachersSearch.trim()) {
                    return (
                      tStudentsFiltered.length > 0 ||
                      matchesSearch(teachersSearch, t.full_name, t.phone, t.email)
                    );
                  }
                  return true;
                });

                if (visibleTeachers.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                      لا توجد معلمات أو طالبات مطابقة للبحث أو الفلتر المحدد.
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visibleTeachers.map((t) => {
                      const tStudentsAll = students.filter((s) => s.teacher_id === t.id);
                      const tStudentsFiltered = hasStudentFilter
                        ? tStudentsAll.filter((s) =>
                            matchesStudentFilters(s, {
                              search: teachersSearch,
                              circleSystemId: teachersFilterCircleId,
                              teacher: t
                            })
                          )
                        : tStudentsAll;
                      const tSchedules = schedules.filter((s) => s.teacher_id === t.id);
                      const completedCount = tSchedules.filter(
                        (s) => s.status === 'Completed'
                      ).length;
                      const rate =
                        tSchedules.length > 0
                          ? Math.round((completedCount / tSchedules.length) * 100)
                          : 0;
                      const tLogs = teacherAttendanceLogs.filter((l) => l.teacher_id === t.id);
                      const tPresent = tLogs.filter((l) => l.status === 'Present').length;
                      const tAbsent = tLogs.filter((l) => l.status === 'Absent').length;
                      const tMakeup = tLogs.filter(
                        (l) => l.status === 'Absent' && l.makeup_provided
                      ).length;

                      return (
                        <div
                          key={t.id}
                          className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors space-y-3"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedTeacher(t)}
                            className="w-full text-right flex items-start justify-between gap-2 group"
                          >
                            <div>
                              <h3 className="text-base font-extrabold group-hover:text-brand-emerald dark:group-hover:text-brand-gold transition-colors">
                                {t.full_name}
                              </h3>
                              <p className="text-xs text-light-secondary dark:text-dark-secondary">
                                {t.email} — {t.phone}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle shrink-0">
                              {hasStudentFilter
                                ? `${tStudentsFiltered.length} مطابقة من ${tStudentsAll.length}`
                                : `${tStudentsAll.length} طالبات`}
                            </span>
                          </button>

                          {hasStudentFilter && tStudentsFiltered.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {tStudentsFiltered.map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => navigate(`/supervisor/students/${st.id}`)}
                                  className="px-2.5 py-1 rounded-[8px] text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border hover:border-brand-gold"
                                >
                                  {st.full_name}
                                  {st.circle_system_name ? ` (${st.circle_system_name})` : ''}
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                            <span className="px-2.5 py-0.5 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
                              حضور المعلمة: {tPresent}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark">
                              الغياب: {tAbsent}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                              التعويض: {tMakeup}
                            </span>
                          </div>

                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span>
                                إنجاز الجلسات ({completedCount} / {tSchedules.length})
                              </span>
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
                              onClick={() => setSelectedTeacher(t)}
                              className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                            >
                              عرض الطالبات والسجل ({tStudentsFiltered.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => openEvalModal(t)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>تقرير أداء للإدارة</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </div>
        )}

        {activeTab === 'teachers' && activeSelectedTeacher && (
          <div className="space-y-5">
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedTeacher(null)}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>العودة إلى قائمة المعلمات المسندات</span>
                </button>
                <h2 className="text-lg font-extrabold">{activeSelectedTeacher.full_name}</h2>
                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                  {activeSelectedTeacher.email} — {activeSelectedTeacher.phone}
                  {selectedTeacherCircles.length > 0 &&
                    ` | نظم الحلقات: ${selectedTeacherCircles.join('، ')}`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openEvalModal(activeSelectedTeacher)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>إرسال تقرير أداء وحضور للإدارة</span>
              </button>
            </div>

            <ReportFilterBar
              hideTeacherSelect
              search={teachersSearch}
              onSearchChange={setTeachersSearch}
              teacherId={teachersFilterTeacherId}
              onTeacherChange={setTeachersFilterTeacherId}
              circleSystemId={teachersFilterCircleId}
              onCircleSystemChange={setTeachersFilterCircleId}
              teachers={teachers}
              circleSystems={circleSystems}
              searchPlaceholder="بحث باسم الطالبة، رقم الجوال، أو البريد الإلكتروني..."
            />

            {/* Students under selected teacher */}
            {(() => {
              const filteredSelectedStudents = selectedTeacherStudents.filter((st) =>
                matchesStudentFilters(st, {
                  search: teachersSearch,
                  circleSystemId: teachersFilterCircleId,
                  teacher: activeSelectedTeacher
                })
              );

              return (
                <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold">
                      الطالبات المسندات للمعلمة ({filteredSelectedStudents.length}
                      {filteredSelectedStudents.length !== selectedTeacherStudents.length
                        ? ` من أصل ${selectedTeacherStudents.length}`
                        : ''}
                      )
                    </h3>
                    <span className="text-xs text-light-secondary dark:text-dark-secondary">
                      اضغط على أي طالبة لعرض ملفها التفصيلي وتقاريرها وجداولها
                    </span>
                  </div>

                  {filteredSelectedStudents.length === 0 ? (
                    <p className="text-sm text-light-secondary dark:text-dark-secondary py-6 text-center">
                      لا توجد طالبات مطابقة للتصفية الحالية لدى هذه المعلمة.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredSelectedStudents.map((st) => {
                        const stReports = studentProgressReports.filter(
                          (r) =>
                            r.target_user_id === st.id &&
                            r.author_id === activeSelectedTeacher.id
                        );
                        const stSchedules = selectedTeacherSchedules.filter(
                          (s) => s.student_id === st.id
                        );
                        const reportsCount = stReports.length;
                        const reportAttendance = stReports.reduce(
                          (sum, r) => sum + r.attendance_count,
                          0
                        );
                        const reportAbsence = stReports.reduce(
                          (sum, r) => sum + r.absence_count,
                          0
                        );
                        const scheduleAttendance = stSchedules.filter(
                          (s) => s.status === 'Completed'
                        ).length;
                        const scheduleAbsence = stSchedules.filter(
                          (s) => s.status === 'Absent'
                        ).length;
                        const attendanceCount =
                          reportsCount > 0 ? reportAttendance : scheduleAttendance;
                        const absenceCount = reportsCount > 0 ? reportAbsence : scheduleAbsence;

                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => navigate(`/supervisor/students/${st.id}`)}
                            className="w-full text-right p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm font-extrabold text-light-text dark:text-dark-text">
                                {st.full_name}
                              </div>
                              <div className="text-xs text-light-secondary dark:text-dark-secondary">
                                نظام الحلقة: {st.circle_system_name ?? 'غير محدد'}
                                {st.session_mode
                                  ? ` (${SESSION_MODE_LABELS[st.session_mode]})`
                                  : ''}
                                {st.current_level ? ` — المستوى: ${st.current_level}` : ''}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                                التقارير: {reportsCount}
                              </span>
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
                                الحضور: {attendanceCount}
                              </span>
                              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark">
                                الغياب: {absenceCount}
                              </span>
                              <ChevronLeft className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Teacher Attendance & Makeup Inline Section */}
            <TeacherAttendanceSection
              teachers={teachers}
              logs={selectedTeacherLogs}
              lockedTeacher={activeSelectedTeacher}
              onRefresh={loadData}
              onSuccess={setFeedback}
              onError={setError}
              onOpenEvalModal={openEvalModal}
            />

            {/* Recent Schedules for Teacher */}
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3">
              <h3 className="text-sm font-extrabold">
                أحدث مواعيد المعلمة ({selectedTeacherSchedules.length})
              </h3>
              {selectedTeacherSchedules.length === 0 ? (
                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                  لا توجد مواعيد مسجلة لهذه المعلمة حالياً.
                </p>
              ) : (
                <div className="max-h-[240px] overflow-y-auto space-y-2 pr-1">
                  {selectedTeacherSchedules.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => navigate(`/supervisor/students/${s.student_id}`)}
                      className="w-full text-right flex items-center justify-between p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle hover:border hover:border-brand-gold text-xs"
                    >
                      <span>
                        {s.student_name} — {s.session_date} ({s.start_time.slice(0, 5)})
                      </span>
                      <StatusBadge label={SESSION_STATUS_LABELS[s.status]} statusKey={s.status} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'attendance' && (
          <TeacherAttendanceSection
            teachers={teachers}
            logs={teacherAttendanceLogs}
            onRefresh={loadData}
            onSuccess={setFeedback}
            onError={setError}
            onOpenEvalModal={openEvalModal}
          />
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
              <div>
                <h2 className="text-base font-extrabold">التقارير والتقييمات</h2>
                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                  مجمّعة حسب المعلمة مع إحصاءات الاعتماد والتصفية حسب المعلمة أو نظام الحلقة
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setReportsSubTab('student_reports')}
                  className={`px-3.5 py-1.5 rounded-[10px] text-xs font-bold border transition-colors ${
                    reportsSubTab === 'student_reports'
                      ? 'bg-brand-emerald text-white border-brand-emerald'
                      : 'bg-light-subtle dark:bg-dark-subtle border-light-border dark:border-dark-border'
                  }`}
                >
                  تقارير المعلمات للطلاب ({teacherReportGroups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReportsSubTab('teacher_evals')}
                  className={`px-3.5 py-1.5 rounded-[10px] text-xs font-bold border transition-colors ${
                    reportsSubTab === 'teacher_evals'
                      ? 'bg-brand-emerald text-white border-brand-emerald'
                      : 'bg-light-subtle dark:bg-dark-subtle border-light-border dark:border-dark-border'
                  }`}
                >
                  تقييمات المعلمات للإدارة ({filteredTeacherEvals.length})
                </button>
              </div>
            </div>

            <ReportFilterBar
              search={reportsSearch}
              onSearchChange={handleReportsSearchChange}
              teacherId={reportsFilterTeacherId}
              onTeacherChange={handleReportsTeacherChange}
              circleSystemId={reportsFilterCircleId}
              onCircleSystemChange={handleReportsCircleChange}
              teachers={teachers}
              circleSystems={circleSystems}
            />

            {reportsSubTab === 'student_reports' ? (
              <>
                <div className="p-3.5 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
                  <span>إجمالي التقارير: {filteredStudentReportsTotal}</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-status-approved-text dark:text-status-approved-text-dark">
                      تم الاطلاع / معتمد: {filteredStudentReportsReviewed}
                    </span>
                    <span className="text-status-alert-text dark:text-status-alert-text-dark">
                      لم يُعتمد بعد: {filteredStudentReportsPending}
                    </span>
                  </div>
                </div>

                {teacherReportGroups.length === 0 ? (
                  <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                    لا توجد معلمات أو تقارير مطابقة للبحث أو التصفية الحالية.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {teacherReportGroups.map(
                      ({ teacher, reports: groupReports, totalCount, reviewedCount, pendingCount }) => {
                        const isOpen = isReportTeacherOpen(teacher.id);
                        const teacherCircleNames = Array.from(
                          new Set(
                            students
                              .filter((s) => s.teacher_id === teacher.id && s.circle_system_name)
                              .map((s) => s.circle_system_name as string)
                          )
                        );

                        return (
                          <div
                            key={teacher.id}
                            className={`rounded-[14px] bg-light-surface dark:bg-dark-surface border overflow-hidden ${
                              pendingCount > 0
                                ? 'border-brand-gold'
                                : 'border-light-border dark:border-dark-border'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleReportTeacher(teacher.id)}
                              className="w-full text-right p-4 hover:bg-light-subtle/50 dark:hover:bg-dark-subtle/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-sm sm:text-base font-extrabold text-light-text dark:text-dark-text">
                                    المعلمة: {teacher.full_name}
                                  </h3>
                                  {teacherCircleNames.length > 0 && (
                                    <span className="text-[11px] font-semibold text-light-secondary dark:text-dark-secondary">
                                      ({teacherCircleNames.join('، ')})
                                    </span>
                                  )}
                                </div>
                                {(teacher.phone || teacher.email) && (
                                  <p className="text-xs text-light-secondary dark:text-dark-secondary">
                                    {teacher.phone}
                                    {teacher.phone && teacher.email ? ' — ' : ''}
                                    {teacher.email}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-bold">
                                <span className="px-2.5 py-1 rounded-full bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                                  إجمالي التقارير: {totalCount}
                                </span>
                                <span className="px-2.5 py-1 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
                                  تم الاطلاع / معتمد: {reviewedCount}
                                </span>
                                <span
                                  className={`px-2.5 py-1 rounded-full ${
                                    pendingCount > 0
                                      ? 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                                      : 'bg-light-subtle dark:bg-dark-subtle text-light-secondary dark:text-dark-secondary'
                                  }`}
                                >
                                  لم يُعتمد بعد: {pendingCount}
                                </span>
                                <span className="inline-flex items-center gap-1 text-brand-emerald dark:text-brand-gold mr-1">
                                  <span>{isOpen ? 'إخفاء التقارير' : 'عرض التقارير'}</span>
                                  {isOpen ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              </div>
                            </button>

                            {isOpen && (
                              <div className="p-4 border-t border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg space-y-2.5">
                                {groupReports.length === 0 ? (
                                  <p className="text-xs text-light-secondary dark:text-dark-secondary text-center py-4">
                                    لا توجد تقارير مسجلة لهذه المعلمة في النطاق المحدد.
                                  </p>
                                ) : (
                                  groupReports.map((r) => {
                                    const student = studentsById.get(r.target_user_id);
                                    const circleName =
                                      r.target_circle_system_name ?? student?.circle_system_name;
                                    const studentPhone = r.target_user_phone ?? student?.phone;
                                    const studentEmail = r.target_user_email ?? student?.email;

                                    return (
                                      <div
                                        key={r.id}
                                        className={`p-3.5 rounded-[12px] bg-light-surface dark:bg-dark-surface border space-y-2 ${
                                          !r.is_reviewed
                                            ? 'border-brand-gold'
                                            : 'border-light-border dark:border-dark-border'
                                        }`}
                                      >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                          <div className="space-y-0.5">
                                            <div className="flex flex-wrap items-center gap-2">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  navigate(`/supervisor/students/${r.target_user_id}`)
                                                }
                                                className="text-sm font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
                                              >
                                                الطالبة: {r.target_user_name}
                                              </button>
                                              {circleName && (
                                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle">
                                                  {circleName}
                                                </span>
                                              )}
                                            </div>
                                            {(studentPhone || studentEmail) && (
                                              <p className="text-[11px] text-light-secondary dark:text-dark-secondary">
                                                {studentPhone}
                                                {studentPhone && studentEmail ? ' — ' : ''}
                                                {studentEmail}
                                              </p>
                                            )}
                                          </div>

                                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <span className="text-[11px] text-light-secondary dark:text-dark-secondary">
                                              {new Date(r.created_at).toLocaleDateString('ar-SA', {
                                                year: 'numeric',
                                                month: 'short',
                                                day: 'numeric'
                                              })}
                                            </span>
                                            {!r.is_reviewed ? (
                                              <button
                                                type="button"
                                                onClick={() => void handleMarkReportReviewed(r.id)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                                              >
                                                <Check className="w-3.5 h-3.5" />
                                                <span>تم الاطلاع / اعتماد</span>
                                              </button>
                                            ) : (
                                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
                                                تم الاطلاع ✓
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex flex-wrap gap-2 text-xs">
                                          <span className="px-2.5 py-0.5 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark font-bold">
                                            حضور: {r.attendance_count}
                                          </span>
                                          <span className="px-2.5 py-0.5 rounded-full bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark font-bold">
                                            غياب: {r.absence_count}
                                          </span>
                                          {r.memorized_amount && (
                                            <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                                              الحفظ: {r.memorized_amount}
                                            </span>
                                          )}
                                          {r.recited_amount && (
                                            <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                                              المراجعة: {r.recited_amount}
                                            </span>
                                          )}
                                        </div>

                                        {r.notes && <p className="text-xs">{r.notes}</p>}
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="p-3.5 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
                  <span>إجمالي تقييمات المعلمات: {filteredTeacherEvals.length}</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-status-approved-text dark:text-status-approved-text-dark">
                      معتمد من الإدارة: {evalsReviewedCount}
                    </span>
                    <span className="text-light-secondary dark:text-dark-secondary">
                      لم يُعتمد بعد: {evalsPendingCount}
                    </span>
                  </div>
                </div>

                {filteredTeacherEvals.length === 0 ? (
                  <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                    لا توجد تقييمات معلمات مطابقة للتصفية الحالية.
                  </div>
                ) : (
                  filteredTeacherEvals.map((r) => (
                    <div
                      key={r.id}
                      className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-2 ${
                        !r.is_reviewed
                          ? 'border-brand-gold'
                          : 'border-light-border dark:border-dark-border'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">
                          تقييم وأداء معلمة: {r.target_user_name}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-light-secondary dark:text-dark-secondary">
                            بواسطة: {r.author_name}
                          </span>
                          {r.is_reviewed ? (
                            <span className="text-[11px] font-bold text-status-approved-text dark:text-status-approved-text-dark">
                              تم الاطلاع ✓
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
                              بانتظار مراجعة الإدارة
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle font-semibold">
                          الطالبات: {r.student_count_snapshot ?? 0}
                        </span>
                        {r.circle_systems_summary && (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle font-semibold">
                            الحلقات: {r.circle_systems_summary}
                          </span>
                        )}
                        <span className="px-2.5 py-0.5 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark font-bold">
                          الحضور: {r.attendance_count}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark font-bold">
                          الغياب: {r.absence_count}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle font-bold">
                          التعويض: {r.makeup_count}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-bold ${
                            r.absence_count === 0 || r.absences_covered
                              ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                              : 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                          }`}
                        >
                          {r.absence_count === 0
                            ? 'لا يوجد غياب'
                            : r.absences_covered
                              ? 'تم تعويض جميع الغيابات'
                              : 'يوجد غياب بدون تعويض'}
                        </span>
                        {r.performance_level && (
                          <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle font-bold">
                            مستوى الأداء: {r.performance_level}
                          </span>
                        )}
                      </div>

                      {r.notes && <p className="text-xs">{r.notes}</p>}
                    </div>
                  ))
                )}
              </>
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
        title={`تقرير أداء وحضور المعلمة للإدارة: ${evalTeacher?.full_name ?? ''}`}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleEvalSubmit(e)} className="space-y-3">
          <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs space-y-1">
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                <strong>المعلمة:</strong> {evalTeacher?.full_name}
              </span>
              <span>
                <strong>عدد الطالبات:</strong> {evalTeacherStudents.length}
              </span>
            </div>
            <div>
              <strong>نظم الحلقات:</strong>{' '}
              {evalTeacherCircles.length > 0
                ? evalTeacherCircles.join('، ')
                : 'لا توجد طالبات مسندات حالياً'}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">عدد الحضور</label>
              <input
                type="number"
                min={0}
                value={evalAttendance}
                onChange={(e) => setEvalAttendance(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عدد الغياب</label>
              <input
                type="number"
                min={0}
                value={evalAbsence}
                onChange={(e) => {
                  const nextAbsence = Number(e.target.value);
                  setEvalAbsence(nextAbsence);
                  setEvalAbsencesCovered(evalMakeupCount >= nextAbsence);
                }}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">مرات التعويض</label>
              <input
                type="number"
                min={0}
                value={evalMakeupCount}
                onChange={(e) => {
                  const nextMakeup = Number(e.target.value);
                  setEvalMakeupCount(nextMakeup);
                  setEvalAbsencesCovered(nextMakeup >= evalAbsence);
                }}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">حالة تعويض الغيابات</label>
              <select
                value={evalAbsencesCovered ? 'yes' : 'no'}
                onChange={(e) => setEvalAbsencesCovered(e.target.value === 'yes')}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
              >
                <option value="yes">نعم (تم تعويض جميع الغيابات / لا يوجد غياب)</option>
                <option value="no">لا (يوجد غياب لم يتم تعويضه)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">مستوى الأداء العام</label>
              <select
                value={evalPerformanceLevel}
                onChange={(e) => setEvalPerformanceLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
              >
                <option value="ممتاز">ممتاز</option>
                <option value="جيد جداً">جيد جداً</option>
                <option value="جيد">جيد</option>
                <option value="مقبول">مقبول</option>
                <option value="يحتاج متابعة">يحتاج متابعة</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">ملاحظات التقييم للإدارة</label>
            <textarea
              rows={3}
              required
              value={evalNotes}
              onChange={(e) => setEvalNotes(e.target.value)}
              placeholder="ملخص الالتزام والانضباط وجودة متابعة الطالبات..."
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
            <button type="submit" className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold">
              إرسال التقرير للإدارة
            </button>
          </div>
        </form>
      </Modal>

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </DashboardLayout>
  );
}
