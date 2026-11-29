import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Megaphone,
  MessageSquareWarning,
  Users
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
  ComplaintItem,
  ReportItem,
  ScheduleItem,
  StudentRecord,
  UserSummary
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  AUDIENCE_LABELS,
  COMPLAINT_STATUS_LABELS,
  SESSION_STATUS_LABELS
} from '../../components/labels';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';

type SupervisorTab = 'teachers' | 'schedules' | 'reports' | 'complaints' | 'announcements';

export function SupervisorDashboard() {
  const [activeTab, setActiveTab] = useState<SupervisorTab>('teachers');
  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      const [teaRes, stuRes, schRes, repRes, compRes, annRes] = await Promise.all([
        usersApi.list({ role: 'Teacher', limit: 100 }),
        studentsApi.list(),
        schedulesApi.listSchedules(),
        reportsApi.list(),
        complaintsApi.list(),
        announcementsApi.list()
      ]);
      setTeachers(teaRes.data.users);
      setStudents(stuRes.data.students);
      setSchedules(schRes.data.schedules);
      setReports(repRes.data.reports);
      setComplaints(compRes.data.complaints);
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

  const navItems: SidebarNavItem[] = [
    { id: 'teachers', label: 'المعلمات المسندات', icon: <Users className="w-4 h-4" /> },
    { id: 'schedules', label: 'متابعة الجداول', icon: <Calendar className="w-4 h-4" /> },
    { id: 'reports', label: 'التقارير والتقييمات', icon: <FileText className="w-4 h-4" /> },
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
      onTabChange={(id) => setActiveTab(id as SupervisorTab)}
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
          <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs">
                <tr>
                  <th className="py-3 px-4">المعلمة</th>
                  <th className="py-3 px-4">الطالب</th>
                  <th className="py-3 px-4">التاريخ والوقت</th>
                  <th className="py-3 px-4">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-bold">{s.teacher_name}</td>
                    <td className="py-2.5 px-4">{s.student_name}</td>
                    <td className="py-2.5 px-4 text-xs">
                      {s.session_date} — {s.start_time.slice(0, 5)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge label={SESSION_STATUS_LABELS[s.status]} statusKey={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لا توجد تقارير متاحة حالياً.
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold">
                      {r.type === 'Teacher_Eval' ? 'تقييم معلمة' : 'تقدم طالب'}: {r.target_user_name}
                    </span>
                    <span className="text-xs text-light-secondary dark:text-dark-secondary">
                      بواسطة: {r.author_name}
                    </span>
                  </div>
                  <p className="text-xs text-light-secondary dark:text-dark-secondary">
                    حضور: {r.attendance_count} | غياب: {r.absence_count}
                    {r.memorized_amount ? ` | الحفظ: ${r.memorized_amount}` : ''}
                    {r.recited_amount ? ` | المراجعة: ${r.recited_amount}` : ''}
                  </p>
                  {r.notes && <p className="text-xs">{r.notes}</p>}
                </div>
              ))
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
                  <option value="">اختر معلمة أو طالباً...</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      معلمة: {t.full_name}
                    </option>
                  ))}
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      طالب: {st.full_name}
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
                    className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2"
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
                  className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-1.5"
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
                <span
                  key={st.id}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-light-subtle dark:bg-dark-subtle"
                >
                  {st.full_name} ({st.circle_system_name ?? 'غير محدد'})
                </span>
              ))}
            </div>
          </div>
          <div>
            <h4 className="text-xs font-bold mb-2">أحدث الجلسات ({inspectSchedules.length})</h4>
            <div className="space-y-1.5">
              {inspectSchedules.slice(0, 10).map((s) => (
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
    </DashboardLayout>
  );
}
