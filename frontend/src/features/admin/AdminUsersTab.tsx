import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { studentsApi, usersApi } from '../../api/endpoints';
import {
  AccountStatus,
  CircleSystem,
  GenderType,
  UserDetails,
  UserRole,
  UserSummary
} from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { SuccessBanner } from '../../components/SuccessBanner';
import { ROLE_LABELS, STATUS_LABELS } from '../../components/labels';
import { PROTECTED_OWNER_EMAIL, isProtectedOwnerEmail } from '../../config/owner';
import { useAuth } from '../auth/AuthContext';

interface AdminUsersTabProps {
  circleSystems: CircleSystem[];
  onDataChanged: () => void;
  defaultFilterStatus?: AccountStatus | '';
}

export function AdminUsersTab({
  circleSystems,
  onDataChanged,
  defaultFilterStatus = ''
}: AdminUsersTabProps) {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const isCurrentPrimaryOwner = Boolean(
    currentUser &&
      (currentUser.is_primary_owner || isProtectedOwnerEmail(currentUser.email))
  );
  const currentCanDeleteUsers =
    isCurrentPrimaryOwner || Boolean(currentUser?.can_delete_users);

  const [users, setUsers] = useState<UserSummary[]>([]);
  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [supervisors, setSupervisors] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>(defaultFilterStatus);

  // Approve Modal
  const [approveTarget, setApproveTarget] = useState<UserDetails | null>(null);
  const [approveCircleId, setApproveCircleId] = useState<number | ''>('');
  const [approveTeacherId, setApproveTeacherId] = useState('');
  const [approveSupervisorId, setApproveSupervisorId] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // Reject Modal
  const [rejectTarget, setRejectTarget] = useState<UserSummary | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<UserSummary | null>(null);

  // Create User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>('Student');
  const [newGender, setNewGender] = useState<GenderType>('Male');
  const [newAge, setNewAge] = useState('');
  const [newGuardianPhone, setNewGuardianPhone] = useState('');
  const [newCircleId, setNewCircleId] = useState<number | ''>('');
  const [newTeacherId, setNewTeacherId] = useState('');
  const [newCanDeleteUsers, setNewCanDeleteUsers] = useState(false);

  // Edit User / Student Modal
  const [editTarget, setEditTarget] = useState<UserDetails | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editRole, setEditRole] = useState<UserRole>('Student');
  const [editStatus, setEditStatus] = useState<AccountStatus>('Approved');
  const [editGuardianPhone, setEditGuardianPhone] = useState('');
  const [editCircleId, setEditCircleId] = useState<number | ''>('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editCurrentLevel, setEditCurrentLevel] = useState('');
  const [editCanDeleteUsers, setEditCanDeleteUsers] = useState(false);

  // Supervisor-Teacher Linking Modal
  const [linkModalSup, setLinkModalSup] = useState<UserDetails | null>(null);
  const [linkTeacherId, setLinkTeacherId] = useState('');

  useEffect(() => {
    setStatusFilter(defaultFilterStatus);
  }, [defaultFilterStatus]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, teachersRes, supRes] = await Promise.all([
        usersApi.list({
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
          limit: 100
        }),
        usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 }),
        usersApi.list({ role: 'Supervisor', status: 'Approved', limit: 100 })
      ]);
      setUsers(usersRes.data.users);
      setTeachers(teachersRes.data.users);
      setSupervisors(supRes.data.users);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openApproveModal = async (u: UserSummary) => {
    setError(null);
    try {
      const detailsRes = await usersApi.getById(u.id);
      const full = detailsRes.data.user;
      setApproveTarget(full);
      setApproveCircleId(full.student_profile?.circle_system_id ?? '');
      setApproveTeacherId(full.student_profile?.teacher_id ?? '');
      setApproveSupervisorId('');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleApproveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setSubmittingAction(true);
    setError(null);

    try {
      await usersApi.approve(approveTarget.id, {
        ...(approveTarget.role === 'Student'
          ? {
              circle_system_id: approveCircleId ? Number(approveCircleId) : undefined,
              teacher_id: approveTeacherId || null
            }
          : {}),
        ...(approveTarget.role === 'Teacher' && approveSupervisorId
          ? { supervisor_id: approveSupervisorId }
          : {})
      });
      setApproveTarget(null);
      setFeedback(`تم اعتماد حساب (${approveTarget.full_name}) بنجاح.`);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRejectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setSubmittingAction(true);
    setError(null);

    try {
      await usersApi.reject(rejectTarget.id, rejectReason.trim() || undefined);
      setRejectTarget(null);
      setRejectReason('');
      setFeedback('تم رفض الحساب وتسجيل السبب.');
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setSubmittingAction(true);
    setError(null);

    try {
      await usersApi.remove(deleteTarget.id);
      setFeedback(`تم حذف المستخدم (${deleteTarget.full_name}) نهائياً بنجاح.`);
      setDeleteTarget(null);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingAction(true);
    setError(null);

    try {
      await usersApi.create({
        full_name: newFullName.trim(),
        email: newEmail.trim(),
        phone: newPhone.trim(),
        password: newPassword,
        role: newRole,
        gender: newGender,
        age: newAge ? Number(newAge) : undefined,
        ...(isCurrentPrimaryOwner && newRole === 'SuperAdmin'
          ? { can_delete_users: newCanDeleteUsers }
          : {}),
        ...(newRole === 'Student'
          ? {
              guardian_phone: newGuardianPhone.trim(),
              circle_system_id: newCircleId ? Number(newCircleId) : undefined,
              teacher_id: newTeacherId || null
            }
          : {})
      });
      setCreateOpen(false);
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setShowNewPassword(false);
      setNewAge('');
      setNewGuardianPhone('');
      setNewCanDeleteUsers(false);
      setFeedback('تم إنشاء الحساب واعتماده بنجاح.');
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const openEditModal = async (u: UserSummary) => {
    setError(null);
    if (!isCurrentPrimaryOwner && (isProtectedOwnerEmail(u.email) || u.role === 'SuperAdmin')) {
      setError('فقط المالك الرئيسي للموقع يمكنه تعديل حسابات السوبر أدمن.');
      return;
    }
    try {
      const res = await usersApi.getById(u.id);
      const full = res.data.user;
      setEditTarget(full);
      setEditFullName(full.full_name);
      setEditEmail(full.email);
      setEditPhone(full.phone);
      setEditPassword('');
      setShowEditPassword(false);
      setEditRole(full.role);
      setEditStatus(full.status);
      setEditGuardianPhone(full.student_profile?.guardian_phone ?? '');
      setEditCircleId(full.student_profile?.circle_system_id ?? '');
      setEditTeacherId(full.student_profile?.teacher_id ?? '');
      setEditCurrentLevel(full.student_profile?.current_level ?? 'مبتدئ');
      setEditCanDeleteUsers(Boolean(full.can_delete_users));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmittingAction(true);
    setError(null);

    try {
      const optionalPassword = editPassword.trim() ? editPassword : undefined;
      const targetIsOwner = isProtectedOwnerEmail(editTarget.email);

      if (editTarget.role === 'Student' && editRole === 'Student') {
        await studentsApi.updateFull(editTarget.id, {
          full_name: editFullName.trim(),
          email: editEmail.trim(),
          phone: editPhone.trim(),
          ...(optionalPassword ? { password: optionalPassword } : {}),
          status: editStatus,
          guardian_phone: editGuardianPhone.trim(),
          circle_system_id: editCircleId ? Number(editCircleId) : null,
          teacher_id: editTeacherId || null,
          current_level: editCurrentLevel.trim() || 'مبتدئ'
        });
      } else {
        await usersApi.update(editTarget.id, {
          full_name: editFullName.trim(),
          ...(targetIsOwner ? {} : { email: editEmail.trim() }),
          phone: editPhone.trim(),
          ...(optionalPassword ? { password: optionalPassword } : {}),
          ...(targetIsOwner ? {} : { role: editRole, status: editStatus }),
          ...(isCurrentPrimaryOwner && !targetIsOwner && editRole === 'SuperAdmin'
            ? { can_delete_users: editCanDeleteUsers }
            : {}),
          ...(editRole === 'Student'
            ? {
                guardian_phone: editGuardianPhone.trim() || undefined,
                circle_system_id: editCircleId ? Number(editCircleId) : null,
                teacher_id: editTeacherId || null,
                current_level: editCurrentLevel.trim() || 'مبتدئ'
              }
            : {})
        });
      }

      setEditTarget(null);
      setEditPassword('');
      setFeedback('تم تحديث بيانات المستخدم بنجاح.');
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeactivate = async (u: UserSummary) => {
    setError(null);
    try {
      await usersApi.deactivate(u.id, 'تعطيل الحساب من لوحة السوبر أدمن');
      setFeedback(`تم تعطيل حساب (${u.full_name}).`);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const openSupervisorLinkModal = async (u: UserSummary) => {
    try {
      const res = await usersApi.getById(u.id);
      setLinkModalSup(res.data.user);
      setLinkTeacherId('');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  const handleLinkTeacher = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkModalSup || !linkTeacherId) return;
    setSubmittingAction(true);
    try {
      await usersApi.assignTeacherToSupervisor(linkModalSup.id, linkTeacherId);
      const updated = await usersApi.getById(linkModalSup.id);
      setLinkModalSup(updated.data.user);
      setLinkTeacherId('');
      setFeedback('تم ربط المعلمة بالمشرفة بنجاح.');
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleUnlinkTeacher = async (teacherId: string) => {
    if (!linkModalSup) return;
    try {
      await usersApi.unassignTeacherFromSupervisor(linkModalSup.id, teacherId);
      const updated = await usersApi.getById(linkModalSup.id);
      setLinkModalSup(updated.data.user);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
      <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />
      {error && (
        <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold">
          {error}
        </div>
      )}

      {!isCurrentPrimaryOwner && (
        <div className="p-3 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-brand-gold text-xs flex items-start gap-2">
          <Lock className="w-4 h-4 text-brand-emerald dark:text-brand-gold shrink-0 mt-0.5" />
          <div>
            {currentCanDeleteUsers ? (
              <span>
                أنت مسجل بصلاحية <strong>أدمن فرعي (مع إذن حذف المستخدمين)</strong>. يمكنك حذف
                الطلاب والمعلمات والمشرفات، بينما يبقى حساب المالك الرئيسي ({PROTECTED_OWNER_EMAIL})
                وترقية/تعديل السوبر أدمن حصراً للمالك الرئيسي.
              </span>
            ) : (
              <span>
                أنت مسجل بصلاحية <strong>أدمن فرعي مقيد</strong>: لا يمكنك تعديل حساب المالك الرئيسي (
                {PROTECTED_OWNER_EMAIL}) أو منح/تعديل صلاحيات السوبر أدمن أو حذف الطلاب والمعلمات
                والمشرفات بدون إذن صريح من المالك الرئيسي.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو البريد أو الهاتف..."
            className="w-full pr-9 pl-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
          className="w-full sm:w-auto px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
        >
          <option value="">كل الأدوار</option>
          <option value="Student">طالب</option>
          <option value="Teacher">معلمة</option>
          <option value="Supervisor">مشرفة</option>
          <option value="SuperAdmin">سوبر أدمن</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as AccountStatus | '')}
          className="w-full sm:w-auto px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
        >
          <option value="">كل الحالات</option>
          <option value="Pending">قيد المراجعة</option>
          <option value="Approved">معتمد</option>
          <option value="Rejected">مرفوض / معطل</option>
        </select>

        <button
          type="button"
          onClick={() => {
            setNewCircleId(circleSystems[0]?.id ?? '');
            setShowNewPassword(false);
            setNewRole('Student');
            setNewCanDeleteUsers(false);
            setCreateOpen(true);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مستخدم</span>
        </button>
      </div>

      {/* Users Table */}
      <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-right text-sm">
            <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
              <tr>
                <th className="py-3 px-4 font-bold">الاسم</th>
                <th className="py-3 px-4 font-bold">البريد / الهاتف</th>
                <th className="py-3 px-4 font-bold">الدور</th>
                <th className="py-3 px-4 font-bold">الحالة</th>
                <th className="py-3 px-4 font-bold">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                    جارٍ تحميل المستخدمين...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                    لا توجد نتائج مطابقة.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const targetIsOwner =
                    Boolean(u.is_primary_owner) || isProtectedOwnerEmail(u.email);
                  const targetIsSuperAdmin = u.role === 'SuperAdmin';
                  const canEditTarget =
                    isCurrentPrimaryOwner || (!targetIsOwner && !targetIsSuperAdmin);
                  const canDeleteTarget =
                    u.id !== currentUser?.id &&
                    !targetIsOwner &&
                    (!targetIsSuperAdmin || isCurrentPrimaryOwner) &&
                    currentCanDeleteUsers;

                  return (
                    <tr key={u.id} className="hover:bg-light-subtle/50 dark:hover:bg-dark-subtle/50">
                      <td className="py-3 px-4 font-bold">
                        {u.role === 'Student' ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/students/${u.id}`)}
                            className="text-right text-brand-emerald dark:text-brand-gold hover:underline font-extrabold"
                          >
                            {u.full_name}
                          </button>
                        ) : (
                          <div>{u.full_name}</div>
                        )}
                        {targetIsOwner && (
                          <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle border border-brand-gold text-brand-emerald dark:text-brand-gold">
                            <Lock className="w-3 h-3" />
                            <span>المالك الرئيسي (محمي)</span>
                          </span>
                        )}
                        {!targetIsOwner && targetIsSuperAdmin && (
                          <span
                            className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              u.can_delete_users
                                ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                                : 'bg-light-subtle dark:bg-dark-subtle text-light-secondary dark:text-dark-secondary'
                            }`}
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>
                              {u.can_delete_users ? 'حذف بإذن المالك: مفعّل' : 'حذف المستخدمين: مقيد'}
                            </span>
                          </span>
                        )}
                        {!u.is_verified && (
                          <span className="block text-[11px] font-semibold text-status-alert-text dark:text-status-alert-text-dark">
                            لم يؤكد البريد بعد
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-light-secondary dark:text-dark-secondary">
                        <div>{u.email}</div>
                        <div>{u.phone}</div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-xs">{ROLE_LABELS[u.role]}</td>
                      <td className="py-3 px-4">
                        <StatusBadge label={STATUS_LABELS[u.status]} statusKey={u.status} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {u.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void openApproveModal(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>اعتماد</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTarget(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            </>
                          )}
                          {u.role === 'Student' && (
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/students/${u.id}`)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-brand-emerald/40 dark:border-brand-gold/40 text-xs font-bold text-brand-emerald dark:text-brand-gold"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>الملف</span>
                            </button>
                          )}
                          {canEditTarget && (
                            <button
                              type="button"
                              onClick={() => void openEditModal(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-semibold hover:border-brand-gold"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>تعديل</span>
                            </button>
                          )}
                          {u.role === 'Supervisor' && (
                            <button
                              type="button"
                              onClick={() => void openSupervisorLinkModal(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-brand-gold text-xs font-semibold text-brand-gold-hover dark:text-brand-gold"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>ربط معلمات</span>
                            </button>
                          )}
                          {u.status === 'Approved' && !targetIsSuperAdmin && !targetIsOwner && (
                            <button
                              type="button"
                              onClick={() => void handleDeactivate(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-xs font-semibold text-status-pending-text dark:text-status-pending-text-dark hover:bg-status-pending-bg dark:hover:bg-status-pending-bg-dark"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                              <span>تعطيل</span>
                            </button>
                          )}
                          {canDeleteTarget && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-xs font-semibold text-status-alert-text dark:text-status-alert-text-dark hover:bg-status-alert-bg dark:hover:bg-status-alert-bg-dark"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          )}
                          {!canDeleteTarget &&
                            !targetIsOwner &&
                            !targetIsSuperAdmin &&
                            !currentCanDeleteUsers && (
                              <span
                                title="الحذف يتطلب إذن المالك الرئيسي"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] text-[11px] font-semibold text-light-secondary dark:text-dark-secondary bg-light-subtle dark:bg-dark-subtle"
                              >
                                <Lock className="w-3 h-3" />
                                <span>حذف مقيد</span>
                              </span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Approve Modal */}
      <Modal
        isOpen={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title={`اعتماد حساب: ${approveTarget?.full_name ?? ''}`}
      >
        {approveTarget && (
          <form onSubmit={(e) => void handleApproveSubmit(e)} className="space-y-4">
            <p className="text-xs text-light-secondary dark:text-dark-secondary">
              الدور: <strong>{ROLE_LABELS[approveTarget.role]}</strong> — {approveTarget.email}
            </p>

            {approveTarget.role === 'Student' && (
              <>
                <div>
                  <label className="block text-xs font-bold mb-1">نظام الحلقات</label>
                  <select
                    value={approveCircleId}
                    onChange={(e) => setApproveCircleId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  >
                    <option value="">الإبقاء على النظام الحالي</option>
                    {circleSystems.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">تعيين المعلمة (اختياري)</label>
                  <select
                    value={approveTeacherId}
                    onChange={(e) => setApproveTeacherId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  >
                    <option value="">بدون تعيين معلمة حالياً</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {approveTarget.role === 'Teacher' && (
              <div>
                <label className="block text-xs font-bold mb-1">إسناد إلى مشرفة (اختياري)</label>
                <select
                  value={approveSupervisorId}
                  onChange={(e) => setApproveSupervisorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                >
                  <option value="">بدون ربط بمشرفة حالياً</option>
                  {supervisors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
              >
                {submittingAction ? 'جارٍ الاعتماد...' : 'تأكيد الاعتماد'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`رفض طلب: ${rejectTarget?.full_name ?? ''}`}
      >
        <form onSubmit={(e) => void handleRejectSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">سبب الرفض (يسجل في سجل التدقيق)</label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="مثال: بيانات غير مكتملة..."
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submittingAction}
              className="px-4 py-2 rounded-[10px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
            >
              تأكيد الرفض
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="تأكيد حذف المستخدم نهائياً"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs leading-relaxed">
              هل أنت متأكد من حذف حساب <strong>{deleteTarget.full_name}</strong> ({ROLE_LABELS[deleteTarget.role]})؟
              <br />
              سيتم حذف جميع بياناته المرتبطة (مثل الجداول والملف الشخصي) وتسجيل العملية في سجل التدقيق ولا يمكن التراجع عن هذا الإجراء.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => void handleDeleteConfirm()}
                className="px-4 py-2 rounded-[10px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
              >
                {submittingAction ? 'جارٍ الحذف...' : 'نعم، احذف الحساب'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Create User Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="إضافة مستخدم معتمد">
        <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">الدور</label>
              <select
                value={newRole}
                onChange={(e) => {
                  const role = e.target.value as UserRole;
                  setNewRole(role);
                  if (role !== 'SuperAdmin') setNewCanDeleteUsers(false);
                }}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="Student">طالب</option>
                <option value="Teacher">معلمة</option>
                <option value="Supervisor">مشرفة</option>
                {isCurrentPrimaryOwner && <option value="SuperAdmin">سوبر أدمن</option>}
              </select>
            </div>
          </div>

          {isCurrentPrimaryOwner && newRole === 'SuperAdmin' && (
            <label className="flex items-center gap-2 p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-brand-gold text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={newCanDeleteUsers}
                onChange={(e) => setNewCanDeleteUsers(e.target.checked)}
                className="w-4 h-4 accent-brand-emerald"
              />
              <span>منح صلاحية حذف الطلاب والمعلمات والمشرفات (إذن صريح من المالك الرئيسي)</span>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">النوع</label>
              <select
                value={newGender}
                onChange={(e) => setNewGender(e.target.value as GenderType)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="Male">ذكر</option>
                <option value="Female">أنثى</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">العمر</label>
              <input
                type="number"
                value={newAge}
                onChange={(e) => setNewAge(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">كلمة المرور</label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 pl-9 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary"
                  aria-label={showNewPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {newRole === 'Student' && (
            <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle space-y-2.5">
              <div>
                <label className="block text-xs font-bold mb-1">رقم ولي الأمر</label>
                <input
                  type="tel"
                  required
                  value={newGuardianPhone}
                  onChange={(e) => setNewGuardianPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1">نظام الحلقة</label>
                  <select
                    required
                    value={newCircleId}
                    onChange={(e) => setNewCircleId(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                  >
                    {circleSystems.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">المعلمة</label>
                  <select
                    value={newTeacherId}
                    onChange={(e) => setNewTeacherId(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                  >
                    <option value="">بدون تعيين</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submittingAction}
              className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
            >
              حفظ وإنشاء
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User / Full Student Editor Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`تعديل بيانات: ${editTarget?.full_name ?? ''}`}
      >
        {editTarget && (
          <form onSubmit={(e) => void handleEditSubmit(e)} className="space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  required
                  disabled={isProtectedOwnerEmail(editTarget.email)}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm disabled:opacity-60"
                />
                {isProtectedOwnerEmail(editTarget.email) && (
                  <p className="text-[11px] text-light-secondary dark:text-dark-secondary mt-1">
                    بريد المالك الرئيسي محمي ولا يمكن تغييره.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                كلمة مرور جديدة (اختياري — اتركها فارغة للإبقاء على الحالية)
              </label>
              <div className="relative">
                <input
                  type={showEditPassword ? 'text' : 'password'}
                  minLength={8}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 pl-9 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowEditPassword((prev) => !prev)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary"
                  aria-label={showEditPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">الدور</label>
                <select
                  value={editRole}
                  disabled={isProtectedOwnerEmail(editTarget.email)}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    setEditRole(role);
                    if (role !== 'SuperAdmin') setEditCanDeleteUsers(false);
                  }}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm disabled:opacity-60"
                >
                  <option value="Student">طالب</option>
                  <option value="Teacher">معلمة</option>
                  <option value="Supervisor">مشرفة</option>
                  {isCurrentPrimaryOwner && <option value="SuperAdmin">سوبر أدمن</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الحالة</label>
                <select
                  value={editStatus}
                  disabled={isProtectedOwnerEmail(editTarget.email)}
                  onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                  className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm disabled:opacity-60"
                >
                  <option value="Approved">معتمد</option>
                  <option value="Pending">قيد المراجعة</option>
                  <option value="Rejected">مرفوض / معطل</option>
                </select>
              </div>
            </div>

            {isCurrentPrimaryOwner &&
              !isProtectedOwnerEmail(editTarget.email) &&
              editRole === 'SuperAdmin' && (
                <label className="flex items-center gap-2 p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-brand-gold text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editCanDeleteUsers}
                    onChange={(e) => setEditCanDeleteUsers(e.target.checked)}
                    className="w-4 h-4 accent-brand-emerald"
                  />
                  <span>منح صلاحية حذف الطلاب والمعلمات والمشرفات (إذن صريح من المالك الرئيسي)</span>
                </label>
              )}

            {editRole === 'Student' && (
              <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold mb-1">رقم ولي الأمر</label>
                    <input
                      type="tel"
                      value={editGuardianPhone}
                      onChange={(e) => setEditGuardianPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">المستوى الحالي</label>
                    <input
                      type="text"
                      value={editCurrentLevel}
                      onChange={(e) => setEditCurrentLevel(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold mb-1">نظام الحلقة</label>
                    <select
                      value={editCircleId}
                      onChange={(e) => setEditCircleId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                    >
                      <option value="">غير محدد</option>
                      {circleSystems.map((cs) => (
                        <option key={cs.id} value={cs.id}>
                          {cs.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">المعلمة المسؤولة</label>
                    <select
                      value={editTeacherId}
                      onChange={(e) => setEditTeacherId(e.target.value)}
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm"
                    >
                      <option value="">بدون معلمة</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submittingAction}
                className="px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
              >
                حفظ التعديلات
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Supervisor-Teacher Link Modal */}
      <Modal
        isOpen={Boolean(linkModalSup)}
        onClose={() => setLinkModalSup(null)}
        title={`ربط المعلمات بالمشرفة: ${linkModalSup?.full_name ?? ''}`}
      >
        {linkModalSup && (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleLinkTeacher(e)} className="flex gap-2">
              <select
                required
                value={linkTeacherId}
                onChange={(e) => setLinkTeacherId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              >
                <option value="">اختر معلمة لإسنادها...</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submittingAction}
                className="px-4 py-2 rounded-[10px] bg-brand-emerald text-white text-xs font-bold"
              >
                إسناد
              </button>
            </form>

            <div className="space-y-2">
              <p className="text-xs font-bold text-light-secondary dark:text-dark-secondary">
                المعلمات المسندات حالياً:
              </p>
              {!linkModalSup.assigned_teachers || linkModalSup.assigned_teachers.length === 0 ? (
                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                  لا توجد معلمات مسندات بعد.
                </p>
              ) : (
                linkModalSup.assigned_teachers.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle text-xs"
                  >
                    <span className="font-bold">{t.full_name}</span>
                    <button
                      type="button"
                      onClick={() => void handleUnlinkTeacher(t.id)}
                      className="text-status-alert-text dark:text-status-alert-text-dark font-bold hover:underline"
                    >
                      إلغاء الربط
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
