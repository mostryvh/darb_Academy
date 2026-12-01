import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CalendarPlus, CheckCheck, Edit3, Plus, Trash2 } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { schedulesApi, studentsApi, usersApi } from '../../api/endpoints';
import {
  CircleSystem,
  ScheduleApprovalStatus,
  ScheduleItem,
  SessionMode,
  SessionStatus,
  StudentRecord,
  UserSummary
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { SuccessBanner } from '../../components/SuccessBanner';
import { SESSION_MODE_LABELS, formatArabicMonth } from '../../components/labels';
import { groupSchedulesByStudent } from '../../components/scheduleUtils';

interface AdminSchedulesTabProps {
  circleSystems: CircleSystem[];
  onCircleSystemsChanged: () => void;
}

const WEEKDAY_OPTIONS = [
  { value: 6, label: 'السبت' },
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' }
] as const;

export function AdminSchedulesTab({
  circleSystems,
  onCircleSystemsChanged
}: AdminSchedulesTabProps) {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<SessionStatus | ''>('');
  const [approvalFilter, setApprovalFilter] = useState<ScheduleApprovalStatus | ''>('');

  // Create / Edit Circle System
  const [sysModalOpen, setSysModalOpen] = useState(false);
  const [editingSystem, setEditingSystem] = useState<CircleSystem | null>(null);
  const [sysName, setSysName] = useState('');
  const [sysMode, setSysMode] = useState<SessionMode>('Individual');
  const [sysCount, setSysCount] = useState(8);
  const [sysDesc, setSysDesc] = useState('');
  const [deletingSystem, setDeletingSystem] = useState<CircleSystem | null>(null);
  const [deletingSystemLoading, setDeletingSystemLoading] = useState(false);

  // Create Schedule (Single vs Batch & Single vs Multi Students)
  const [newSchOpen, setNewSchOpen] = useState(false);
  const [schMode, setSchMode] = useState<'single' | 'batch'>('single');
  const [studentSelectionMode, setStudentSelectionMode] = useState<'one' | 'multi'>('one');
  const [schStudentId, setSchStudentId] = useState('');
  const [schStudentIds, setSchStudentIds] = useState<string[]>([]);
  const [studentFilterText, setStudentFilterText] = useState('');
  const [schTeacherId, setSchTeacherId] = useState('');
  const [schDate, setSchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [schTime, setSchTime] = useState('16:00');
  const [schTotalSessions, setSchTotalSessions] = useState(8);
  const [schWeekdays, setSchWeekdays] = useState<number[]>([]);
  const [schIntervalDays, setSchIntervalDays] = useState(7);
  const [schNotes, setSchNotes] = useState('');
  const [submittingSchedule, setSubmittingSchedule] = useState(false);

  const approvedStudents = students.filter((st) => st.status === 'Approved');
  const filteredApprovedStudents = approvedStudents.filter((st) =>
    st.full_name.toLowerCase().includes(studentFilterText.trim().toLowerCase())
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [schRes, stuRes, teaRes] = await Promise.all([
        schedulesApi.listSchedules({
          status: statusFilter || undefined,
          approval_status: approvalFilter || undefined
        }),
        studentsApi.list(),
        usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 })
      ]);
      setSchedules(schRes.data.schedules);
      setStudents(stuRes.data.students);
      setTeachers(teaRes.data.users);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, approvalFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNewSystemModal = () => {
    setEditingSystem(null);
    setSysName('');
    setSysMode('Individual');
    setSysCount(8);
    setSysDesc('');
    setSysModalOpen(true);
  };

  const openEditSystemModal = (cs: CircleSystem) => {
    setEditingSystem(cs);
    setSysName(cs.name);
    setSysMode(cs.session_mode ?? 'Individual');
    setSysCount(cs.sessions_per_month);
    setSysDesc(cs.description ?? '');
    setSysModalOpen(true);
  };

  const handleSaveSystem = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingSystem) {
        await schedulesApi.updateCircleSystem(editingSystem.id, {
          name: sysName.trim(),
          session_mode: sysMode,
          sessions_per_month: Number(sysCount),
          description: sysDesc.trim() || null
        });
        setFeedback('تم تحديث نظام الحلقة بنجاح.');
      } else {
        await schedulesApi.createCircleSystem({
          name: sysName.trim(),
          session_mode: sysMode,
          sessions_per_month: Number(sysCount),
          description: sysDesc.trim() || undefined
        });
        setFeedback('تمت إضافة نظام الحلقة بنجاح.');
      }
      setSysModalOpen(false);
      onCircleSystemsChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleToggleSystem = async (cs: CircleSystem) => {
    try {
      await schedulesApi.updateCircleSystem(cs.id, { is_active: !cs.is_active });
      onCircleSystemsChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleConfirmDeleteSystem = async () => {
    if (!deletingSystem) return;
    setDeletingSystemLoading(true);
    setError(null);
    try {
      await schedulesApi.deleteCircleSystem(deletingSystem.id);
      setFeedback(`تم حذف نظام الحلقة "${deletingSystem.name}" بنجاح.`);
      setDeletingSystem(null);
      onCircleSystemsChanged();
    } catch (err) {
      setDeletingSystem(null);
      setError(extractApiErrorMessage(err));
    } finally {
      setDeletingSystemLoading(false);
    }
  };

  const toggleStudentInMulti = (id: string) => {
    setSchStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleWeekday = (day: number) => {
    setSchWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const selectedSingleStudent = approvedStudents.find((s) => s.id === schStudentId);

  const handleCreateSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittingSchedule(true);

    try {
      const targetIds =
        studentSelectionMode === 'one' ? (schStudentId ? [schStudentId] : []) : schStudentIds;
      if (targetIds.length === 0) {
        setError('يرجى اختيار طالب واحد على الأقل.');
        setSubmittingSchedule(false);
        return;
      }

      const res = await schedulesApi.createSchedule({
        mode: schMode,
        student_ids: targetIds,
        teacher_id: schTeacherId || undefined,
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

      setNewSchOpen(false);
      setSchNotes('');
      setFeedback(res.message ?? `تم إنشاء ${res.data.created_count} موعداً بنجاح.`);
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const handleApproveStudentSchedules = async (scheduleIds: number[]) => {
    if (scheduleIds.length === 0) return;
    setError(null);
    try {
      await schedulesApi.approveBatchSchedules(scheduleIds, 'Approved');
      setFeedback(`تم اعتماد ${scheduleIds.length} موعداً بنجاح.`);
      await loadAll();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const studentScheduleSummaries = groupSchedulesByStudent(schedules);
  const totalPendingApprovals = schedules.filter((s) => s.approval_status === 'Pending').length;

  const selectedStudentsCount =
    studentSelectionMode === 'one' ? (schStudentId ? 1 : 0) : schStudentIds.length;
  const estimatedRows =
    selectedStudentsCount * (schMode === 'single' ? 1 : Math.max(1, Number(schTotalSessions) || 1));

  return (
    <div className="space-y-6">
      <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />
      {error && (
        <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold">
          {error}
        </div>
      )}

      {/* Circle Systems Section */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-extrabold">أنظمة الحلقات الشهرية (فردي / جماعي)</h2>
          <button
            type="button"
            onClick={openNewSystemModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>نظام جديد</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {circleSystems.map((cs) => (
            <div
              key={cs.id}
              className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{cs.name}</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-brand-emerald dark:text-brand-gold">
                    {cs.sessions_per_month} حلقة
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    {SESSION_MODE_LABELS[cs.session_mode ?? 'Individual']}
                  </span>
                  <span className="text-[11px] text-light-secondary dark:text-dark-secondary">
                    {cs.is_active ? 'نشط' : 'معطل'}
                  </span>
                </div>
                {cs.description && (
                  <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1.5">
                    {cs.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-light-border dark:border-dark-border gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleSystem(cs)}
                  className="text-[11px] font-bold underline text-brand-emerald dark:text-brand-gold"
                >
                  {cs.is_active ? 'إيقاف' : 'تفعيل'}
                </button>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openEditSystemModal(cs)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-light-secondary dark:text-dark-secondary hover:text-brand-emerald dark:hover:text-brand-gold"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>تعديل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingSystem(cs)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-status-alert-text dark:text-status-alert-text-dark hover:underline"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Schedules Section (Deduplicated per Student) */}
      <section className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">جداول الطلاب (ملخص موحّد لكل طالب)</h2>
            <p className="text-xs text-light-secondary dark:text-dark-secondary mt-0.5">
              اضغط على اسم الطالب أو «عرض جدول الطالب» لاستعراض كافة حصصه واعتمادها وتعديلها.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value as ScheduleApprovalStatus | '')}
              className="flex-1 sm:flex-none px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
            >
              <option value="">كل حالات الاعتماد</option>
              <option value="Pending">بانتظار الاعتماد ({totalPendingApprovals})</option>
              <option value="Approved">معتمد</option>
              <option value="Rejected">مرفوض</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as SessionStatus | '')}
              className="flex-1 sm:flex-none px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
            >
              <option value="">كل حالات الحصص</option>
              <option value="Scheduled">مجدولة</option>
              <option value="Completed">مكتملة</option>
              <option value="Absent">غائب</option>
              <option value="Cancelled">ملغاة</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setSchStudentIds([]);
                setSchWeekdays([]);
                setNewSchOpen(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>إضافة موعد / جدول</span>
            </button>
          </div>
        </div>

        {totalPendingApprovals > 0 && (
          <div className="p-3 rounded-[10px] bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark text-xs font-bold flex flex-wrap items-center justify-between gap-2">
            <span>يوجد {totalPendingApprovals} موعداً مضافاً من المعلمات وبانتظار اعتماد الإدارة.</span>
            <button
              type="button"
              onClick={() => setApprovalFilter('Pending')}
              className="underline font-extrabold"
            >
              عرض المعلقة فقط
            </button>
          </div>
        )}

        <div className="overflow-x-auto overflow-y-auto max-h-[270px] rounded-[10px] border border-light-border dark:border-dark-border">
          <table className="w-full min-w-[680px] text-right text-sm">
            <thead className="sticky top-0 z-10 bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
              <tr>
                <th className="py-2.5 px-3">الطالب</th>
                <th className="py-2.5 px-3">النظام / المعلمة</th>
                <th className="py-2.5 px-3">الملخص</th>
                <th className="py-2.5 px-3">أقرب موعد</th>
                <th className="py-2.5 px-3">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                    جارٍ تحميل الجداول...
                  </td>
                </tr>
              ) : studentScheduleSummaries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                    لا توجد جلسات مسجلة حالياً.
                  </td>
                </tr>
              ) : (
                studentScheduleSummaries.map((item) => (
                  <tr key={item.student_id}>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/students/${item.student_id}`)}
                        className="font-extrabold text-brand-emerald dark:text-brand-gold hover:underline text-right"
                      >
                        {item.student_name}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <div className="font-semibold">
                        {item.circle_system_name ?? 'غير محدد'}
                        {item.session_mode ? ` (${SESSION_MODE_LABELS[item.session_mode]})` : ''}
                      </div>
                      <div className="text-light-secondary dark:text-dark-secondary">
                        {item.teacher_name}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs">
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
                    <td className="py-3 px-3 text-xs">
                      {item.next_session_date
                        ? `${item.next_session_date} — ${item.next_session_time}`
                        : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/students/${item.student_id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>عرض جدول الطالب</span>
                        </button>
                        {item.pending_approval_count > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleApproveStudentSchedules(item.pending_ids)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-brand-emerald text-white text-xs font-bold"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>اعتماد الكل</span>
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

      {/* Circle System Create / Edit Modal */}
      <Modal
        isOpen={sysModalOpen}
        onClose={() => setSysModalOpen(false)}
        title={editingSystem ? `تعديل نظام: ${editingSystem.name}` : 'إضافة نظام حلقة جديد'}
      >
        <form onSubmit={(e) => void handleSaveSystem(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-bold mb-1">اسم النظام</label>
            <input
              type="text"
              required
              value={sysName}
              onChange={(e) => setSysName(e.target.value)}
              placeholder="مثال: نظام 8 حلقات فردي"
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">نوع الحلقة</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                {(
                  [
                    { value: 'Individual', label: 'فردي' },
                    { value: 'Group', label: 'جماعي' }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSysMode(item.value)}
                    className={`py-1.5 rounded-[8px] text-xs font-bold transition-colors ${
                      sysMode === item.value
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
              <label className="block text-xs font-bold mb-1">عدد الحلقات شهرياً</label>
              <input
                type="number"
                required
                min={1}
                max={60}
                value={sysCount}
                onChange={(e) => setSysCount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">الوصف (اختياري)</label>
            <input
              type="text"
              value={sysDesc}
              onChange={(e) => setSysDesc(e.target.value)}
              placeholder="مثال: حلقتان أسبوعياً لمدة 30 دقيقة"
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSysModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button type="submit" className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold">
              {editingSystem ? 'حفظ التعديلات' : 'حفظ النظام'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Schedule Create Modal (Single vs Batch & Single vs Multi Students) */}
      <Modal
        isOpen={newSchOpen}
        onClose={() => setNewSchOpen(false)}
        title="إضافة موعد أو جدول حصص"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={(e) => void handleCreateSchedule(e)} className="space-y-4">
          {/* Schedule Mode Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
            <button
              type="button"
              onClick={() => setSchMode('single')}
              className={`py-2 rounded-[9px] text-xs font-bold transition-colors ${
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
              className={`py-2 rounded-[9px] text-xs font-bold transition-colors ${
                schMode === 'batch'
                  ? 'bg-brand-emerald text-white'
                  : 'text-light-secondary dark:text-dark-secondary'
              }`}
            >
              جدول دفعة (عدة مواعيد)
            </button>
          </div>

          {/* Student Selection Mode Toggle */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold">اختيار الطلاب</label>
              <div className="inline-flex rounded-[8px] border border-light-border dark:border-dark-border overflow-hidden text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setStudentSelectionMode('one')}
                  className={`px-2.5 py-1 ${
                    studentSelectionMode === 'one'
                      ? 'bg-brand-gold text-brand-emerald'
                      : 'bg-light-bg dark:bg-dark-bg'
                  }`}
                >
                  طالب واحد
                </button>
                <button
                  type="button"
                  onClick={() => setStudentSelectionMode('multi')}
                  className={`px-2.5 py-1 ${
                    studentSelectionMode === 'multi'
                      ? 'bg-brand-gold text-brand-emerald'
                      : 'bg-light-bg dark:bg-dark-bg'
                  }`}
                >
                  عدة طلاب (حلقة جماعية)
                </button>
              </div>
            </div>

            {studentSelectionMode === 'one' ? (
              <select
                required
                value={schStudentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSchStudentId(id);
                  const found = approvedStudents.find((st) => st.id === id);
                  if (found?.sessions_per_month && schMode === 'batch') {
                    setSchTotalSessions(found.sessions_per_month);
                  }
                }}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">اختر الطالب...</option>
                {approvedStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                    {st.circle_system_name ? ` (${st.circle_system_name})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-3 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={studentFilterText}
                    onChange={(e) => setStudentFilterText(e.target.value)}
                    placeholder="تصفية الطلاب..."
                    className="flex-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSchStudentIds(
                        schStudentIds.length === approvedStudents.length
                          ? []
                          : approvedStudents.map((s) => s.id)
                      )
                    }
                    className="px-2.5 py-1.5 rounded-[8px] bg-light-subtle dark:bg-dark-subtle text-[11px] font-bold"
                  >
                    {schStudentIds.length === approvedStudents.length ? 'إلغاء الكل' : 'تحديد الكل'}
                  </button>
                </div>

                <div className="max-h-36 overflow-y-auto space-y-1">
                  {filteredApprovedStudents.map((st) => {
                    const checked = schStudentIds.includes(st.id);
                    return (
                      <label
                        key={st.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-[8px] hover:bg-light-subtle dark:hover:bg-dark-subtle text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudentInMulti(st.id)}
                          />
                          <span className="font-semibold">{st.full_name}</span>
                        </span>
                        <span className="text-[11px] text-light-secondary dark:text-dark-secondary">
                          {st.circle_system_name ?? 'غير محدد'}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] font-bold text-brand-emerald dark:text-brand-gold">
                  تم تحديد: {schStudentIds.length} طالب
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              المعلمة (اختياري إذا كان الطالب مسنداً لمعلمة)
            </label>
            <select
              value={schTeacherId}
              onChange={(e) => setSchTeacherId(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            >
              <option value="">المعلمة المسندة لكل طالب تلقائياً</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">
                {schMode === 'batch' ? 'تاريخ البداية' : 'تاريخ الجلسة'}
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
            <div className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold">عدد الحصص</label>
                    {selectedSingleStudent?.sessions_per_month && (
                      <button
                        type="button"
                        onClick={() =>
                          setSchTotalSessions(selectedSingleStudent.sessions_per_month ?? 8)
                        }
                        className="text-[11px] font-bold underline text-brand-emerald dark:text-brand-gold"
                      >
                        تعبئة من النظام ({selectedSingleStudent.sessions_per_month})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min={1}
                    max={60}
                    value={schTotalSessions}
                    onChange={(e) => setSchTotalSessions(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                  />
                </div>

                {schWeekdays.length === 0 && (
                  <div>
                    <label className="block text-xs font-bold mb-1">التكرار كل (أيام)</label>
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

              <div>
                <label className="block text-xs font-bold mb-1.5">
                  أيام الأسبوع الثابتة (اختياري — اتركها فارغة للتكرار كل {schIntervalDays} أيام)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const active = schWeekdays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleWeekday(day.value)}
                        className={`px-2.5 py-1 rounded-[8px] text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-brand-emerald text-white border-brand-emerald'
                            : 'bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border'
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs font-bold text-brand-emerald dark:text-brand-gold">
                سيتم إنشاء إجمالي: {estimatedRows} سجل موعد في جدول دفعة مستقل
              </p>
              {selectedSingleStudent?.sessions_per_month &&
                studentSelectionMode === 'one' &&
                schDate && (() => {
                  const [sy, sm] = schDate.split('-').map(Number);
                  const activeCnt = schedules.filter((s) => {
                    const [y, m] = s.session_date.split('-').map(Number);
                    return (
                      s.student_id === selectedSingleStudent.id &&
                      y === sy &&
                      m === sm &&
                      !s.is_overflow &&
                      s.status !== 'Cancelled' &&
                      s.approval_status !== 'Rejected'
                    );
                  }).length;
                  return (
                    <p className="text-[11px] text-light-secondary dark:text-dark-secondary">
                      رصيد {formatArabicMonth(sm, sy)} المستخدم للطالب: {activeCnt} من{' '}
                      {selectedSingleStudent.sessions_per_month} (أي حصص تتجاوز الباقة الشهرية ستُوضع تلقائياً في جدول إضافي مستقل).
                    </p>
                  );
                })()}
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

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewSchOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submittingSchedule}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold disabled:opacity-60"
            >
              {submittingSchedule ? 'جارٍ الحفظ...' : schMode === 'batch' ? 'إنشاء الجدول' : 'إنشاء الموعد'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deletingSystem)}
        onClose={() => setDeletingSystem(null)}
        title="تأكيد حذف نظام الحلقة"
      >
        {deletingSystem && (
          <div className="space-y-4">
            <p className="text-sm text-light-text dark:text-dark-text">
              هل أنت متأكد من حذف نظام الحلقة <strong>{deletingSystem.name}</strong>؟
            </p>
            <p className="text-xs text-light-secondary dark:text-dark-secondary">
              ملاحظة: سيتم منع الحذف تلقائياً إذا كان هناك طلاب أو جداول أو طلبات معلقة مرتبطة بهذا النظام حفاظاً على سلامة البيانات.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSystem(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingSystemLoading}
                onClick={() => void handleConfirmDeleteSystem()}
                className="px-4 py-2 rounded-[10px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
              >
                {deletingSystemLoading ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
