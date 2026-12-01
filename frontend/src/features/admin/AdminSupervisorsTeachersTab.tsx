import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { studentsApi, usersApi } from '../../api/endpoints';
import {
  AccountStatus,
  GenderType,
  StudentRecord,
  SupervisorHierarchyItem,
  TeacherHierarchyItem,
  UserSummary
} from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { SuccessBanner } from '../../components/SuccessBanner';
import { ROLE_LABELS, SESSION_MODE_LABELS, STATUS_LABELS } from '../../components/labels';

interface AdminSupervisorsTeachersTabProps {
  onDataChanged: () => void;
}

function ProfileEditorCard({
  person,
  roleLabel,
  onSaved,
  onSuccess,
  onError
}: {
  person: UserSummary;
  roleLabel: string;
  onSaved: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(person.full_name);
  const [email, setEmail] = useState(person.email);
  const [phone, setPhone] = useState(person.phone);
  const [gender, setGender] = useState<GenderType>(person.gender);
  const [age, setAge] = useState(person.age !== null ? String(person.age) : '');
  const [status, setStatus] = useState<AccountStatus>(person.status);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(person.full_name);
    setEmail(person.email);
    setPhone(person.phone);
    setGender(person.gender);
    setAge(person.age !== null ? String(person.age) : '');
    setStatus(person.status);
    setPassword('');
    setShowPassword(false);
    setEditing(false);
  }, [person]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      await usersApi.update(person.id, {
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        gender,
        age: age.trim() ? Number(age) : null,
        status,
        ...(password.trim() ? { password } : {})
      });
      setEditing(false);
      setPassword('');
      onSuccess(`تم تحديث بيانات ${roleLabel} (${fullName.trim()}) بنجاح.`);
      await onSaved();
    } catch (err) {
      onError(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
              {ROLE_LABELS[person.role]}
            </span>
            <StatusBadge label={STATUS_LABELS[person.status]} statusKey={person.status} />
          </div>
          <h2 className="text-lg font-extrabold text-light-text dark:text-dark-text">
            {person.full_name}
          </h2>
          <p className="text-xs text-light-secondary dark:text-dark-secondary">
            {person.email} — {person.phone}
            {person.age !== null ? ` — العمر: ${person.age}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{editing ? 'إغلاق التعديل' : `تعديل بيانات ${roleLabel}`}</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="pt-4 border-t border-light-border dark:border-dark-border space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                minLength={3}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الحالة</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AccountStatus)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="Approved">معتمد</option>
                <option value="Pending">قيد المراجعة</option>
                <option value="Rejected">مرفوض / معطل</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">النوع</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderType)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="Female">أنثى</option>
                <option value="Male">ذكر</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">العمر (اختياري)</label>
              <input
                type="number"
                min={4}
                max={119}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>

          <div className="max-w-md">
            <label className="block text-xs font-bold mb-1">
              كلمة مرور جديدة (اختياري — اتركها فارغة للإبقاء على الحالية)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 pl-9 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary"
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function AdminSupervisorsTeachersTab({ onDataChanged }: AdminSupervisorsTeachersTabProps) {
  const navigate = useNavigate();
  const [supervisors, setSupervisors] = useState<SupervisorHierarchyItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherHierarchyItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [overviewMode, setOverviewMode] = useState<'hierarchy' | 'all_teachers'>('hierarchy');

  const [selectedSupervisorId, setSelectedSupervisorId] = useState<string | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [returnToSupervisorId, setReturnToSupervisorId] = useState<string | null>(null);

  // Actions state
  const [teacherToAddId, setTeacherToAddId] = useState('');
  const [supervisorToLinkId, setSupervisorToLinkId] = useState('');
  const [studentToAddId, setStudentToAddId] = useState('');
  const [studentAssignSearch, setStudentAssignSearch] = useState('');
  const [confirmUnassignTeacherId, setConfirmUnassignTeacherId] = useState<string | null>(null);
  const [confirmUnassignSupId, setConfirmUnassignSupId] = useState<string | null>(null);
  const [confirmUnassignStudentId, setConfirmUnassignStudentId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadHierarchy = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, studentsRes] = await Promise.all([
        usersApi.getSupervisorsOverview(),
        studentsApi.list()
      ]);
      setSupervisors(overviewRes.data.supervisors);
      setTeachers(overviewRes.data.teachers);
      setStudents(studentsRes.data.students);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHierarchy();
  }, [loadHierarchy]);

  const handleSaved = async () => {
    await loadHierarchy();
    onDataChanged();
  };

  const resetFormInputs = () => {
    setTeacherToAddId('');
    setSupervisorToLinkId('');
    setStudentToAddId('');
    setStudentAssignSearch('');
    setConfirmUnassignTeacherId(null);
    setConfirmUnassignSupId(null);
    setConfirmUnassignStudentId(null);
  };

  const openSupervisor = (supId: string) => {
    resetFormInputs();
    setSelectedTeacherId(null);
    setReturnToSupervisorId(null);
    setSelectedSupervisorId(supId);
  };

  const openTeacher = (teacherId: string, fromSupervisorId: string | null = null) => {
    resetFormInputs();
    setReturnToSupervisorId(fromSupervisorId);
    setSelectedSupervisorId(fromSupervisorId);
    setSelectedTeacherId(teacherId);
  };

  const goHome = () => {
    resetFormInputs();
    setSelectedTeacherId(null);
    setSelectedSupervisorId(null);
    setReturnToSupervisorId(null);
  };

  const teachersById = new Map(teachers.map((t) => [t.id, t]));
  const supervisorsById = new Map(supervisors.map((s) => [s.id, s]));

  const activeSupervisor = selectedSupervisorId
    ? supervisorsById.get(selectedSupervisorId) ?? null
    : null;
  const activeTeacher = selectedTeacherId
    ? teachersById.get(selectedTeacherId) ?? null
    : null;
  const returnSupervisor = returnToSupervisorId
    ? supervisorsById.get(returnToSupervisorId) ?? null
    : null;

  // Assign / Remove Teacher <-> Supervisor
  const handleAddTeacherToSupervisor = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSupervisor || !teacherToAddId) return;
    setSubmitting(true);
    setError(null);
    try {
      await usersApi.assignTeacherToSupervisor(activeSupervisor.id, teacherToAddId);
      setTeacherToAddId('');
      setFeedback('تم إسناد المعلمة للمشرفة بنجاح.');
      await handleSaved();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveTeacherFromSupervisor = async (supId: string, teacherId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await usersApi.unassignTeacherFromSupervisor(supId, teacherId);
      setConfirmUnassignTeacherId(null);
      setConfirmUnassignSupId(null);
      setFeedback('تمت إزالة المعلمة من إشراف المشرفة بنجاح.');
      await handleSaved();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkSupervisorToActiveTeacher = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTeacher || !supervisorToLinkId) return;
    setSubmitting(true);
    setError(null);
    try {
      await usersApi.assignTeacherToSupervisor(supervisorToLinkId, activeTeacher.id);
      setSupervisorToLinkId('');
      setFeedback('تم ربط المعلمة بالمشرفة بنجاح.');
      await handleSaved();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Assign / Remove Student <-> Teacher directly (no teacher request required)
  const handleAssignStudentToTeacher = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTeacher || !studentToAddId) return;
    setSubmitting(true);
    setError(null);
    try {
      await studentsApi.updateFull(studentToAddId, { teacher_id: activeTeacher.id });
      setStudentToAddId('');
      setStudentAssignSearch('');
      setFeedback('تم إسناد الطالب للمعلمة مباشرة بنجاح.');
      await handleSaved();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassignStudentFromTeacher = async (studentId: string) => {
    setSubmitting(true);
    setError(null);
    try {
      await studentsApi.updateFull(studentId, { teacher_id: null });
      setConfirmUnassignStudentId(null);
      setFeedback('تمت إزالة الطالب من قائمة المعلمة بنجاح.');
      await handleSaved();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const unassignedTeachers = teachers.filter((t) => t.assigned_supervisor_ids.length === 0);
  const queryText = search.trim().toLowerCase();
  const matchesPersonSearch = (u: UserSummary) =>
    !queryText ||
    u.full_name.toLowerCase().includes(queryText) ||
    u.email.toLowerCase().includes(queryText) ||
    u.phone.toLowerCase().includes(queryText);

  const filteredSupervisors = supervisors.filter((sup) => {
    if (matchesPersonSearch(sup)) return true;
    return sup.assigned_teacher_ids.some((tid) => {
      const t = teachersById.get(tid);
      return t ? matchesPersonSearch(t) : false;
    });
  });

  const filteredUnassignedTeachers = unassignedTeachers.filter(matchesPersonSearch);
  const filteredAllTeachers = teachers.filter(matchesPersonSearch);

  return (
    <div className="space-y-5">
      <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />
      {error && (
        <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ─── LEVEL 3: TEACHER DETAIL VIEW ─────────────────────────────────── */}
      {activeTeacher && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            {returnSupervisor ? (
              <>
                <button
                  type="button"
                  onClick={() => openSupervisor(returnSupervisor.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>العودة إلى المشرفة: {returnSupervisor.full_name}</span>
                </button>
                <span className="text-xs text-light-secondary dark:text-dark-secondary">|</span>
                <button
                  type="button"
                  onClick={goHome}
                  className="text-xs font-bold text-light-secondary dark:text-dark-secondary hover:underline"
                >
                  القائمة الرئيسية للمشرفات والمعلمات
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={goHome}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة إلى إدارة المشرفات والمعلمات</span>
              </button>
            )}
          </div>

          <ProfileEditorCard
            person={activeTeacher}
            roleLabel="المعلمة"
            onSaved={handleSaved}
            onSuccess={setFeedback}
            onError={setError}
          />

          {/* Teacher <-> Supervisor Links */}
          <div className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-3">
            <h3 className="text-sm font-extrabold">
              المشرفات المسؤولات عن المعلمة ({activeTeacher.assigned_supervisor_ids.length})
            </h3>

            {activeTeacher.status === 'Approved' ? (
              <form
                onSubmit={(e) => void handleLinkSupervisorToActiveTeacher(e)}
                className="flex flex-wrap gap-2"
              >
                <select
                  required
                  value={supervisorToLinkId}
                  onChange={(e) => setSupervisorToLinkId(e.target.value)}
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
                >
                  <option value="">اختر مشرفة لربط المعلمة بها...</option>
                  {supervisors
                    .filter(
                      (s) =>
                        s.status === 'Approved' &&
                        !activeTeacher.assigned_supervisor_ids.includes(s.id)
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.phone})
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={submitting || !supervisorToLinkId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>ربط بالمشرفة</span>
                </button>
              </form>
            ) : (
              <p className="text-xs text-status-pending-text dark:text-status-pending-text-dark font-semibold">
                يجب أن يكون حساب المعلمة معتمداً قبل ربطها بمشرفة.
              </p>
            )}

            {activeTeacher.assigned_supervisor_ids.length === 0 ? (
              <p className="text-xs text-light-secondary dark:text-dark-secondary">
                هذه المعلمة غير مسندة لأي مشرفة حالياً.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {activeTeacher.assigned_supervisor_ids.map((supId) => {
                  const sup = supervisorsById.get(supId);
                  if (!sup) return null;
                  return (
                    <div
                      key={sup.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => openSupervisor(sup.id)}
                        className="font-bold text-brand-emerald dark:text-brand-gold hover:underline"
                      >
                        {sup.full_name}
                      </button>
                      {confirmUnassignSupId === sup.id ? (
                        <>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              void handleRemoveTeacherFromSupervisor(sup.id, activeTeacher.id)
                            }
                            className="px-2 py-0.5 rounded-[6px] bg-status-alert-text text-white text-[11px] font-bold"
                          >
                            تأكيد
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnassignSupId(null)}
                            className="text-[11px] font-bold"
                          >
                            إلغاء
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnassignSupId(sup.id)}
                          className="text-status-alert-text dark:text-status-alert-text-dark hover:underline text-[11px] font-bold"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Direct Student Management under Teacher */}
          {(() => {
            const teacherStudents = students.filter((st) => st.teacher_id === activeTeacher.id);
            const candidateSearch = studentAssignSearch.trim().toLowerCase();
            const availableStudents = students
              .filter((st) => st.status === 'Approved' && st.teacher_id !== activeTeacher.id)
              .filter(
                (st) =>
                  !candidateSearch ||
                  st.full_name.toLowerCase().includes(candidateSearch) ||
                  st.phone.toLowerCase().includes(candidateSearch) ||
                  st.email.toLowerCase().includes(candidateSearch)
              )
              .sort((a, b) => Number(Boolean(a.teacher_id)) - Number(Boolean(b.teacher_id)));

            return (
              <div className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold">
                      الطلاب المسندون للمعلمة ({teacherStudents.length})
                    </h3>
                    <p className="text-xs text-light-secondary dark:text-dark-secondary">
                      إسناد أو إزالة الطلاب مباشرة من المعلمة (بدون الحاجة لطلب معلمة)
                    </p>
                  </div>
                </div>

                {activeTeacher.status === 'Approved' ? (
                  <form
                    onSubmit={(e) => void handleAssignStudentToTeacher(e)}
                    className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-2.5"
                  >
                    <p className="text-xs font-extrabold">إضافة طالب مباشرة إلى المعلمة</p>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-4 relative">
                        <Search className="w-3.5 h-3.5 text-light-secondary dark:text-dark-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={studentAssignSearch}
                          onChange={(e) => setStudentAssignSearch(e.target.value)}
                          placeholder="تصفية الطلاب بالاسم أو الجوال..."
                          className="w-full pr-8 pl-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs"
                        />
                      </div>
                      <div className="md:col-span-5">
                        <select
                          required
                          value={studentToAddId}
                          onChange={(e) => setStudentToAddId(e.target.value)}
                          className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-semibold"
                        >
                          <option value="">اختر طالباً لإسناده مباشرة...</option>
                          {availableStudents.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.full_name}
                              {st.circle_system_name ? ` — ${st.circle_system_name}` : ''}
                              {st.teacher_name
                                ? ` (حالياً لدى: ${st.teacher_name})`
                                : ' (بدون معلمة)'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-3">
                        <button
                          type="submit"
                          disabled={submitting || !studentToAddId}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>إضافة طالب للمعلمة</span>
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <p className="text-xs text-status-pending-text dark:text-status-pending-text-dark font-semibold">
                    يجب اعتماد حساب المعلمة أولاً لإسناد طلاب إليها.
                  </p>
                )}

                {teacherStudents.length === 0 ? (
                  <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
                    لا يوجد طلاب مسندون لهذه المعلمة حالياً.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {teacherStudents.map((st) => (
                      <div
                        key={st.id}
                        className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/students/${st.id}`)}
                              className="text-sm font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
                            >
                              {st.full_name}
                            </button>
                            <StatusBadge label={STATUS_LABELS[st.status]} statusKey={st.status} />
                          </div>
                          <p className="text-xs text-light-secondary dark:text-dark-secondary">
                            نظام الحلقة: {st.circle_system_name ?? 'غير محدد'}
                            {st.session_mode
                              ? ` (${SESSION_MODE_LABELS[st.session_mode]})`
                              : ''}
                            {st.current_level ? ` — المستوى: ${st.current_level}` : ''}
                          </p>
                          <p className="text-[11px] text-light-secondary dark:text-dark-secondary">
                            جوال الطالب: {st.phone} | ولي الأمر: {st.guardian_phone}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/students/${st.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>ملف الطالب</span>
                          </button>

                          {confirmUnassignStudentId === st.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleUnassignStudentFromTeacher(st.id)}
                                className="px-2.5 py-1.5 rounded-[8px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
                              >
                                تأكيد الإزالة
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnassignStudentId(null)}
                                className="px-2 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border text-xs font-bold"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmUnassignStudentId(st.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold hover:border-status-alert-text"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>إزالة من المعلمة</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ─── LEVEL 2: SUPERVISOR DETAIL VIEW ──────────────────────────────── */}
      {activeSupervisor && !activeTeacher && (
        <div className="space-y-5">
          <button
            type="button"
            onClick={goHome}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-emerald dark:text-brand-gold hover:underline"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى قائمة المشرفات والمعلمات</span>
          </button>

          <ProfileEditorCard
            person={activeSupervisor}
            roleLabel="المشرفة"
            onSaved={handleSaved}
            onSuccess={setFeedback}
            onError={setError}
          />

          <div className="p-5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold">
                المعلمات المسندات للمشرفة ({activeSupervisor.assigned_teacher_ids.length})
              </h3>
              <p className="text-xs text-light-secondary dark:text-dark-secondary">
                اضغط على أي معلمة لفتح ملفها وتعديل بياناتها وإدارة طلابها مباشرة
              </p>
            </div>

            {activeSupervisor.status === 'Approved' ? (
              <form
                onSubmit={(e) => void handleAddTeacherToSupervisor(e)}
                className="flex flex-wrap gap-2"
              >
                <select
                  required
                  value={teacherToAddId}
                  onChange={(e) => setTeacherToAddId(e.target.value)}
                  className="flex-1 min-w-[220px] px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
                >
                  <option value="">اختر معلمة لإضافتها تحت إشراف هذه المشرفة...</option>
                  {teachers
                    .filter(
                      (t) =>
                        t.status === 'Approved' &&
                        !activeSupervisor.assigned_teacher_ids.includes(t.id)
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.phone}) — {t.student_count} طلاب
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  disabled={submitting || !teacherToAddId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة معلمة</span>
                </button>
              </form>
            ) : (
              <p className="text-xs text-status-pending-text dark:text-status-pending-text-dark font-semibold">
                يجب اعتماد حساب المشرفة أولاً قبل إسناد معلمات إليها.
              </p>
            )}

            {activeSupervisor.assigned_teacher_ids.length === 0 ? (
              <p className="text-sm text-light-secondary dark:text-dark-secondary text-center py-6">
                لا توجد معلمات مسندات لهذه المشرفة حالياً.
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeSupervisor.assigned_teacher_ids.map((tid) => {
                  const teacher = teachersById.get(tid);
                  if (!teacher) return null;
                  const teacherStudentsCount = students.filter(
                    (s) => s.teacher_id === teacher.id
                  ).length;

                  return (
                    <div
                      key={teacher.id}
                      className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => openTeacher(teacher.id, activeSupervisor.id)}
                        className="text-right min-w-0 flex-1 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-brand-emerald dark:text-brand-gold hover:underline">
                            {teacher.full_name}
                          </span>
                          <StatusBadge
                            label={STATUS_LABELS[teacher.status]}
                            statusKey={teacher.status}
                          />
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                            {teacherStudentsCount} طلاب
                          </span>
                        </div>
                        <p className="text-xs text-light-secondary dark:text-dark-secondary">
                          {teacher.email} — {teacher.phone}
                        </p>
                      </button>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openTeacher(teacher.id, activeSupervisor.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                          <span>تفاصيل المعلمة والطلاب</span>
                        </button>

                        {confirmUnassignTeacherId === teacher.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleRemoveTeacherFromSupervisor(
                                  activeSupervisor.id,
                                  teacher.id
                                )
                              }
                              className="px-2.5 py-1.5 rounded-[8px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
                            >
                              تأكيد الإزالة
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnassignTeacherId(null)}
                              className="px-2 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border text-xs font-bold"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnassignTeacherId(teacher.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold hover:border-status-alert-text"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>إزالة من المشرفة</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── LEVEL 1: OVERVIEW (SUPERVISORS + UNASSIGNED TEACHERS) ──────── */}
      {!activeSupervisor && !activeTeacher && (
        <div className="space-y-5">
          {/* Header & Controls */}
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">إدارة المشرفات والمعلمات</h2>
              <p className="text-xs text-light-secondary dark:text-dark-secondary">
                استعراض المشرفات والمعلمات غير المسندات، مع إمكانية التعديل المباشر وإسناد المعلمات والطلاب
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOverviewMode('hierarchy')}
                className={`px-3.5 py-1.5 rounded-[10px] text-xs font-bold border transition-colors ${
                  overviewMode === 'hierarchy'
                    ? 'bg-brand-emerald text-white border-brand-emerald'
                    : 'bg-light-subtle dark:bg-dark-subtle border-light-border dark:border-dark-border'
                }`}
              >
                المشرفات + غير المسندات
              </button>
              <button
                type="button"
                onClick={() => setOverviewMode('all_teachers')}
                className={`px-3.5 py-1.5 rounded-[10px] text-xs font-bold border transition-colors ${
                  overviewMode === 'all_teachers'
                    ? 'bg-brand-emerald text-white border-brand-emerald'
                    : 'bg-light-subtle dark:bg-dark-subtle border-light-border dark:border-dark-border'
                }`}
              >
                جميع المعلمات ({teachers.length})
              </button>
            </div>
          </div>

          {/* Search & KPI Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
            <div className="md:col-span-6 p-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex items-center">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-light-secondary dark:text-dark-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث باسم المشرفة أو المعلمة، البريد، أو الهاتف..."
                  className="w-full pr-9 pl-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs focus:outline-none focus:border-brand-emerald"
                />
              </div>
            </div>
            <div className="md:col-span-2 p-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
                المشرفات
              </p>
              <p className="text-lg font-extrabold">{supervisors.length}</p>
            </div>
            <div className="md:col-span-2 p-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
                إجمالي المعلمات
              </p>
              <p className="text-lg font-extrabold text-brand-emerald dark:text-brand-gold">
                {teachers.length}
              </p>
            </div>
            <div className="md:col-span-2 p-3 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-[11px] font-bold text-light-secondary dark:text-dark-secondary">
                غير مسندات لمشرفة
              </p>
              <p className="text-lg font-extrabold text-status-alert-text dark:text-status-alert-text-dark">
                {unassignedTeachers.length}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
              جارٍ تحميل بيانات المشرفات والمعلمات...
            </div>
          ) : overviewMode === 'hierarchy' ? (
            <div className="space-y-6">
              {/* Section 1: All Supervisors */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
                  <h3 className="text-sm sm:text-base font-extrabold">
                    المشرفات ({filteredSupervisors.length})
                  </h3>
                </div>

                {filteredSupervisors.length === 0 ? (
                  <div className="p-6 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                    لا توجد مشرفات مطابقة للبحث الحالي.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredSupervisors.map((sup) => {
                      const supTeachers = sup.assigned_teacher_ids
                        .map((tid) => teachersById.get(tid))
                        .filter((t): t is TeacherHierarchyItem => Boolean(t));
                      const supStudentTotal = supTeachers.reduce(
                        (sum, t) => sum + students.filter((s) => s.teacher_id === t.id).length,
                        0
                      );

                      return (
                        <button
                          key={sup.id}
                          type="button"
                          onClick={() => openSupervisor(sup.id)}
                          className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2 w-full">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="text-base font-extrabold text-light-text dark:text-dark-text truncate">
                                  {sup.full_name}
                                </h4>
                                <p className="text-xs text-light-secondary dark:text-dark-secondary truncate">
                                  {sup.email}
                                </p>
                                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                                  {sup.phone}
                                </p>
                              </div>
                              <StatusBadge label={STATUS_LABELS[sup.status]} statusKey={sup.status} />
                            </div>

                            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                              <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                                {supTeachers.length} معلمات
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                                {supStudentTotal} طلاب
                              </span>
                            </div>

                            {supTeachers.length > 0 && (
                              <p className="text-[11px] text-light-secondary dark:text-dark-secondary truncate">
                                المعلمات:{' '}
                                {supTeachers
                                  .slice(0, 3)
                                  .map((t) => t.full_name)
                                  .join('، ')}
                                {supTeachers.length > 3
                                  ? ` (+${supTeachers.length - 3})`
                                  : ''}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-light-border dark:border-dark-border flex items-center justify-between text-xs font-bold text-brand-emerald dark:text-brand-gold">
                            <span>إدارة المشرفة والمعلمات</span>
                            <ChevronLeft className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 2: Unassigned Teachers */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-status-alert-text dark:text-status-alert-text-dark" />
                  <h3 className="text-sm sm:text-base font-extrabold">
                    معلمات غير مسندات لأي مشرفة ({filteredUnassignedTeachers.length})
                  </h3>
                </div>

                {filteredUnassignedTeachers.length === 0 ? (
                  <div className="p-6 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
                    {unassignedTeachers.length === 0
                      ? 'جميع المعلمات مسندات لمشرفات حالياً.'
                      : 'لا توجد معلمات غير مسندات مطابقة للبحث.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredUnassignedTeachers.map((teacher) => {
                      const tStudentCount = students.filter(
                        (s) => s.teacher_id === teacher.id
                      ).length;
                      return (
                        <button
                          key={teacher.id}
                          type="button"
                          onClick={() => openTeacher(teacher.id, null)}
                          className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-brand-gold hover:border-brand-emerald transition-colors flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-2 w-full">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="text-base font-extrabold truncate">
                                  {teacher.full_name}
                                </h4>
                                <p className="text-xs text-light-secondary dark:text-dark-secondary truncate">
                                  {teacher.email}
                                </p>
                                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                                  {teacher.phone}
                                </p>
                              </div>
                              <StatusBadge
                                label={STATUS_LABELS[teacher.status]}
                                statusKey={teacher.status}
                              />
                            </div>

                            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                              <span className="px-2.5 py-0.5 rounded-full bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark">
                                بدون مشرفة
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                                {tStudentCount} طلاب
                              </span>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-light-border dark:border-dark-border flex items-center justify-between text-xs font-bold text-brand-emerald dark:text-brand-gold">
                            <span>إدارة المعلمة والطلاب</span>
                            <ChevronLeft className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* All Teachers Flat Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredAllTeachers.length === 0 ? (
                <div className="col-span-full p-6 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                  لا توجد معلمات مطابقة للبحث الحالي.
                </div>
              ) : (
                filteredAllTeachers.map((teacher) => {
                  const tStudentCount = students.filter(
                    (s) => s.teacher_id === teacher.id
                  ).length;
                  const supNames = teacher.assigned_supervisor_ids
                    .map((sid) => supervisorsById.get(sid)?.full_name)
                    .filter((name): name is string => Boolean(name));

                  return (
                    <button
                      key={teacher.id}
                      type="button"
                      onClick={() => openTeacher(teacher.id, null)}
                      className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2 w-full">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-base font-extrabold truncate">
                              {teacher.full_name}
                            </h4>
                            <p className="text-xs text-light-secondary dark:text-dark-secondary truncate">
                              {teacher.email}
                            </p>
                            <p className="text-xs text-light-secondary dark:text-dark-secondary">
                              {teacher.phone}
                            </p>
                          </div>
                          <StatusBadge
                            label={STATUS_LABELS[teacher.status]}
                            statusKey={teacher.status}
                          />
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                          <span className="px-2.5 py-0.5 rounded-full bg-light-subtle dark:bg-dark-subtle">
                            {tStudentCount} طلاب
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full ${
                              supNames.length > 0
                                ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                                : 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                            }`}
                          >
                            {supNames.length > 0
                              ? `المشرفة: ${supNames.join('، ')}`
                              : 'بدون مشرفة'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-light-border dark:border-dark-border flex items-center justify-between text-xs font-bold text-brand-emerald dark:text-brand-gold">
                        <span>إدارة المعلمة والطلاب</span>
                        <ChevronLeft className="w-4 h-4" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
