import { FormEvent, useEffect, useState } from 'react';
import { CalendarCheck2, Check, ClipboardCheck, Pencil, Trash2, X } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { reportsApi } from '../../api/endpoints';
import {
  TeacherAttendanceLog,
  TeacherAttendanceStatus,
  UserSummary
} from '../../api/types';

interface TeacherAttendanceSectionProps {
  teachers: UserSummary[];
  logs: TeacherAttendanceLog[];
  lockedTeacher?: UserSummary;
  onRefresh: () => Promise<void>;
  onSuccess: (message: string) => void;
  onError: (message: string | null) => void;
  onOpenEvalModal: (teacher: UserSummary) => void;
}

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export function TeacherAttendanceSection({
  teachers,
  logs,
  lockedTeacher,
  onRefresh,
  onSuccess,
  onError,
  onOpenEvalModal
}: TeacherAttendanceSectionProps) {
  const [formTeacherId, setFormTeacherId] = useState(
    lockedTeacher?.id ?? teachers[0]?.id ?? ''
  );
  const [sessionDate, setSessionDate] = useState(getTodayIso());
  const [status, setStatus] = useState<TeacherAttendanceStatus>('Present');
  const [makeupProvided, setMakeupProvided] = useState(false);
  const [makeupDate, setMakeupDate] = useState('');
  const [makeupNotes, setMakeupNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [filterTeacherId, setFilterTeacherId] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | TeacherAttendanceStatus>('ALL');
  const [onlyUncompensated, setOnlyUncompensated] = useState(false);

  const [editingLogId, setEditingLogId] = useState<number | null>(null);
  const [editStatus, setEditStatus] = useState<TeacherAttendanceStatus>('Absent');
  const [editMakeupProvided, setEditMakeupProvided] = useState(false);
  const [editMakeupDate, setEditMakeupDate] = useState('');
  const [editMakeupNotes, setEditMakeupNotes] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    if (lockedTeacher) {
      setFormTeacherId(lockedTeacher.id);
    } else if (!formTeacherId && teachers.length > 0) {
      setFormTeacherId(teachers[0].id);
    }
  }, [lockedTeacher, teachers, formTeacherId]);

  const activeTeacherForEval =
    lockedTeacher ??
    teachers.find(
      (t) => t.id === (filterTeacherId !== 'ALL' ? filterTeacherId : formTeacherId)
    ) ??
    teachers[0] ??
    null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const targetTeacherId = lockedTeacher?.id ?? formTeacherId;
    if (!targetTeacherId) {
      onError('يرجى اختيار المعلمة أولاً.');
      return;
    }
    setSubmitting(true);
    onError(null);
    try {
      await reportsApi.createTeacherAttendance({
        teacher_id: targetTeacherId,
        session_date: sessionDate,
        status,
        makeup_provided: status === 'Absent' ? makeupProvided : false,
        makeup_date: status === 'Absent' && makeupProvided && makeupDate ? makeupDate : null,
        makeup_notes:
          status === 'Absent' && makeupProvided && makeupNotes.trim()
            ? makeupNotes.trim()
            : null,
        notes: notes.trim() || null
      });
      setMakeupProvided(false);
      setMakeupDate('');
      setMakeupNotes('');
      setNotes('');
      onSuccess('تم تسجيل سجل حضور المعلمة بنجاح.');
      await onRefresh();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (log: TeacherAttendanceLog, prefillMakeup = false) => {
    setEditingLogId(log.id);
    setEditStatus(log.status);
    setEditMakeupProvided(prefillMakeup ? true : log.makeup_provided);
    setEditMakeupDate(log.makeup_date ?? (prefillMakeup ? getTodayIso() : ''));
    setEditMakeupNotes(log.makeup_notes ?? '');
    setEditNotes(log.notes ?? '');
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (logId: number) => {
    setSavingEdit(true);
    onError(null);
    try {
      await reportsApi.updateTeacherAttendance(logId, {
        status: editStatus,
        makeup_provided: editStatus === 'Absent' ? editMakeupProvided : false,
        makeup_date:
          editStatus === 'Absent' && editMakeupProvided && editMakeupDate
            ? editMakeupDate
            : null,
        makeup_notes:
          editStatus === 'Absent' && editMakeupProvided && editMakeupNotes.trim()
            ? editMakeupNotes.trim()
            : null,
        notes: editNotes.trim() || null
      });
      setEditingLogId(null);
      onSuccess('تم تحديث سجل المعلمة بنجاح.');
      await onRefresh();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (logId: number) => {
    onError(null);
    try {
      await reportsApi.deleteTeacherAttendance(logId);
      setConfirmDeleteId(null);
      onSuccess('تم حذف سجل المعلمة بنجاح.');
      await onRefresh();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    }
  };

  const scopedLogs = logs.filter((log) => {
    if (lockedTeacher && log.teacher_id !== lockedTeacher.id) return false;
    if (!lockedTeacher && filterTeacherId !== 'ALL' && log.teacher_id !== filterTeacherId) {
      return false;
    }
    if (filterStatus !== 'ALL' && log.status !== filterStatus) return false;
    if (onlyUncompensated && !(log.status === 'Absent' && !log.makeup_provided)) {
      return false;
    }
    return true;
  });

  const baseLogsForMetrics = logs.filter((log) =>
    lockedTeacher
      ? log.teacher_id === lockedTeacher.id
      : filterTeacherId === 'ALL' || log.teacher_id === filterTeacherId
  );
  const presentCount = baseLogsForMetrics.filter((l) => l.status === 'Present').length;
  const absentLogs = baseLogsForMetrics.filter((l) => l.status === 'Absent');
  const absentCount = absentLogs.length;
  const makeupCount = absentLogs.filter((l) => l.makeup_provided).length;
  const uncompensatedCount = absentCount - makeupCount;

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="w-5 h-5 text-brand-emerald dark:text-brand-gold" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold">
              {lockedTeacher
                ? `سجل حضور وتعويض المعلمة: ${lockedTeacher.full_name}`
                : 'متابعة حضور المعلمات والتعويض'}
            </h3>
            <p className="text-xs text-light-secondary dark:text-dark-secondary">
              تسجيل أيام الحضور والغياب وتوثيق جلسات التعويض البديلة قبل رفع التقرير للإدارة
            </p>
          </div>
        </div>

        {activeTeacherForEval && (
          <button
            type="button"
            onClick={() => onOpenEvalModal(activeTeacherForEval)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>
              إعداد تقرير للإدارة ({activeTeacherForEval.full_name})
            </span>
          </button>
        )}
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
            إجمالي الحضور
          </p>
          <p className="text-lg font-extrabold text-status-approved-text dark:text-status-approved-text-dark">
            {presentCount}
          </p>
        </div>
        <div className="p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
            إجمالي الغياب
          </p>
          <p className="text-lg font-extrabold text-status-alert-text dark:text-status-alert-text-dark">
            {absentCount}
          </p>
        </div>
        <div className="p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
            غيابات تم تعويضها
          </p>
          <p className="text-lg font-extrabold text-brand-emerald dark:text-brand-gold">
            {makeupCount}
          </p>
        </div>
        <div className="p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
          <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
            غيابات بدون تعويض
          </p>
          <p className="text-lg font-extrabold">
            {uncompensatedCount}
          </p>
        </div>
      </div>

      {/* Create Log Form */}
      {teachers.length > 0 && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3"
        >
          <h4 className="text-xs font-extrabold">إضافة سجل حضور / غياب جديد</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {!lockedTeacher && (
              <div>
                <label className="block text-[11px] font-bold mb-1">المعلمة</label>
                <select
                  value={formTeacherId}
                  onChange={(e) => setFormTeacherId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold mb-1">تاريخ الحصة / اليوم</label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">حالة الحضور</label>
              <select
                value={status}
                onChange={(e) => {
                  const next = e.target.value as TeacherAttendanceStatus;
                  setStatus(next);
                  if (next === 'Present') {
                    setMakeupProvided(false);
                    setMakeupDate('');
                    setMakeupNotes('');
                  }
                }}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
              >
                <option value="Present">حاضر</option>
                <option value="Absent">غائب</option>
              </select>
            </div>

            <div className={lockedTeacher ? 'sm:col-span-2 lg:col-span-2' : ''}>
              <label className="block text-[11px] font-bold mb-1">ملاحظات عامة (اختياري)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="سبب التأخير أو الغياب أو ملاحظة..."
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
              />
            </div>
          </div>

          {status === 'Absent' && (
            <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={makeupProvided}
                  onChange={(e) => setMakeupProvided(e.target.checked)}
                  className="w-4 h-4 accent-brand-emerald"
                />
                <span>تم تقديم حصة تعويض / بديل عن هذا الغياب</span>
              </label>

              {makeupProvided && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      تاريخ حصة التعويض (اختياري)
                    </label>
                    <input
                      type="date"
                      value={makeupDate}
                      onChange={(e) => setMakeupDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">
                      ملاحظات التعويض (اختياري)
                    </label>
                    <input
                      type="text"
                      value={makeupNotes}
                      onChange={(e) => setMakeupNotes(e.target.value)}
                      placeholder="مثال: تم تعويض الحلقة للطالبة..."
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
            >
              {submitting ? 'جارٍ الحفظ...' : 'تسجيل السجل'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-[12px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
        {!lockedTeacher && (
          <select
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
            className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
          >
            <option value="ALL">جميع المعلمات</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </select>
        )}

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'ALL' | TeacherAttendanceStatus)}
          className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
        >
          <option value="ALL">كل الحالات (حضور وغياب)</option>
          <option value="Present">الحضور فقط</option>
          <option value="Absent">الغياب فقط</option>
        </select>

        <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={onlyUncompensated}
            onChange={(e) => setOnlyUncompensated(e.target.checked)}
            className="w-4 h-4 accent-brand-emerald"
          />
          <span>الغيابات بدون تعويض فقط</span>
        </label>
      </div>

      {/* Logs List */}
      {scopedLogs.length === 0 ? (
        <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
          لا توجد سجلات حضور أو غياب مطابقة للتصفية الحالية.
        </div>
      ) : (
        <div className="space-y-2.5">
          {scopedLogs.map((log) => {
            const isEditing = editingLogId === log.id;
            return (
              <div
                key={log.id}
                className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!lockedTeacher && (
                      <span className="text-sm font-extrabold">{log.teacher_name}</span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle">
                      {log.session_date}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        log.status === 'Present'
                          ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                          : 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                      }`}
                    >
                      {log.status === 'Present' ? 'حاضر' : 'غائب'}
                    </span>

                    {log.status === 'Absent' && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          log.makeup_provided
                            ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                            : 'bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark'
                        }`}
                      >
                        {log.makeup_provided
                          ? `تم التعويض ✓${log.makeup_date ? ` (${log.makeup_date})` : ''}`
                          : 'لم يُعوَّض بعد'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {log.status === 'Absent' && !log.makeup_provided && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(log, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>تسجيل التعويض</span>
                      </button>
                    )}

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>
                    )}

                    {confirmDeleteId === log.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(log.id)}
                          className="px-2.5 py-1 rounded-[8px] bg-status-alert-text text-white text-xs font-bold"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-[8px] border border-light-border dark:border-dark-border text-xs font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(log.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold hover:border-status-alert-text"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>

                {(log.notes || log.makeup_notes) && !isEditing && (
                  <div className="text-xs text-light-secondary dark:text-dark-secondary space-y-0.5">
                    {log.notes && <p>ملاحظات: {log.notes}</p>}
                    {log.makeup_provided && log.makeup_notes && (
                      <p>تفاصيل التعويض: {log.makeup_notes}</p>
                    )}
                  </div>
                )}

                {isEditing && (
                  <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-brand-gold space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold mb-1">الحالة</label>
                        <select
                          value={editStatus}
                          onChange={(e) => {
                            const next = e.target.value as TeacherAttendanceStatus;
                            setEditStatus(next);
                            if (next === 'Present') {
                              setEditMakeupProvided(false);
                              setEditMakeupDate('');
                              setEditMakeupNotes('');
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                        >
                          <option value="Present">حاضر</option>
                          <option value="Absent">غائب</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold mb-1">ملاحظات</label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                        />
                      </div>
                    </div>

                    {editStatus === 'Absent' && (
                      <div className="space-y-2">
                        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editMakeupProvided}
                            onChange={(e) => setEditMakeupProvided(e.target.checked)}
                            className="w-4 h-4 accent-brand-emerald"
                          />
                          <span>تم تقديم التعويض</span>
                        </label>
                        {editMakeupProvided && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="date"
                              value={editMakeupDate}
                              onChange={(e) => setEditMakeupDate(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                            />
                            <input
                              type="text"
                              value={editMakeupNotes}
                              onChange={(e) => setEditMakeupNotes(e.target.value)}
                              placeholder="ملاحظات التعويض..."
                              className="w-full px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingLogId(null)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-[8px] border border-light-border dark:border-dark-border text-xs font-bold"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>إلغاء</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(log.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-[8px] bg-brand-emerald text-white text-xs font-bold disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
