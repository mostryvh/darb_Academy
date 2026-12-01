import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Edit3, Forward, MessageSquareReply, Trash2 } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { complaintsApi } from '../../api/endpoints';
import { ComplaintItem } from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { SuccessBanner } from '../../components/SuccessBanner';
import { COMPLAINT_STATUS_LABELS, ROLE_LABELS } from '../../components/labels';

type TargetRoleFilter = '' | 'SuperAdmin' | 'Teacher' | 'Supervisor' | 'Student';

export function AdminComplaintsTab({
  onChanged,
  highlightId
}: {
  onChanged: () => void;
  highlightId?: string | null;
}) {
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [targetRole, setTargetRole] = useState<TargetRoleFilter>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selected, setSelected] = useState<ComplaintItem | null>(null);
  const [editedMessage, setEditedMessage] = useState('');
  const [adminReply, setAdminReply] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await complaintsApi.list({
        target_role: targetRole || undefined
      });
      setComplaints(res.data.complaints);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [targetRole]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  const openModeration = (c: ComplaintItem) => {
    setSelected(c);
    setEditedMessage(c.edited_message ?? c.message);
    setAdminReply(c.admin_reply ?? '');
  };

  const handleForward = async () => {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      const trimmed = editedMessage.trim();
      await complaintsApi.forward(
        selected.id,
        trimmed && trimmed !== selected.message ? trimmed : undefined
      );
      setSelected(null);
      setFeedback('تم اعتماد الشكوى وتوجيهها للطرف المعني.');
      await loadComplaints();
      onChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const hasExistingReply = (c: ComplaintItem) =>
    Boolean(c.admin_reply && c.admin_reply.trim().length > 0) ||
    c.status === 'Replied' ||
    c.status === 'Closed';

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !adminReply.trim()) return;
    const editingExisting = hasExistingReply(selected);
    setSubmitting(true);
    setError(null);
    try {
      await complaintsApi.reply(selected.id, {
        admin_reply: adminReply.trim(),
        status: selected.status === 'Closed' ? 'Closed' : 'Replied'
      });
      setSelected(null);
      setFeedback(
        editingExisting
          ? 'تم تعديل رد الإدارة بنجاح.'
          : 'تم إرسال رد الإدارة للمُشتكي وإشعاره.'
      );
      await loadComplaints();
      onChanged();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await complaintsApi.remove(id);
      setFeedback('تم حذف الشكوى.');
      await loadComplaints();
      onChanged();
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

      {/* Role Category Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: '', label: 'الكل' },
            { key: 'SuperAdmin', label: 'موجهة للإدارة' },
            { key: 'Teacher', label: 'شكاوى المعلمات' },
            { key: 'Supervisor', label: 'شكاوى المشرفات' },
            { key: 'Student', label: 'شكاوى الطلاب' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setTargetRole(tab.key)}
            className={`px-4 py-2 rounded-[10px] text-xs font-bold border transition-colors ${
              targetRole === tab.key
                ? 'bg-brand-emerald text-white border-brand-emerald'
                : 'bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border hover:border-brand-gold'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
            جارٍ تحميل الشكاوى...
          </div>
        ) : complaints.length === 0 ? (
          <div className="p-8 text-center text-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] text-light-secondary dark:text-dark-secondary">
            لا توجد شكاوى في هذا القسم.
          </div>
        ) : (
          complaints.map((c) => (
            <div
              key={c.id}
              className={`p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border space-y-2.5 ${
                highlightId && String(c.id) === highlightId
                  ? 'border-brand-gold ring-2 ring-brand-gold/40'
                  : 'border-light-border dark:border-dark-border'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold">من: {c.complainant_name}</span>
                  <span>←</span>
                  <span className="font-bold">
                    ضد: {c.target_user_name} ({ROLE_LABELS[c.target_role]})
                  </span>
                  <StatusBadge label={COMPLAINT_STATUS_LABELS[c.status]} statusKey={c.status} />
                  <StatusBadge
                    label={c.is_forwarded_to_target ? 'مُوجّهة للطرف' : 'مخفية حتى الاعتماد'}
                    variant={c.is_forwarded_to_target ? 'approved' : 'pending'}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openModeration(c)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-xs font-bold ${
                      hasExistingReply(c)
                        ? 'border border-brand-emerald dark:border-brand-gold bg-light-subtle dark:bg-dark-subtle text-brand-emerald dark:text-brand-gold hover:border-brand-gold'
                        : 'bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald'
                    }`}
                  >
                    {hasExistingReply(c) ? (
                      <>
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل الرد</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>مراجعة وتوجيه / رد</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.id)}
                    className="p-1.5 rounded-[8px] text-status-alert-text dark:text-status-alert-text-dark hover:bg-status-alert-bg dark:hover:bg-status-alert-bg-dark"
                    aria-label="حذف الشكوى"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-sm bg-light-subtle dark:bg-dark-subtle p-3 rounded-[10px]">
                {c.message}
              </p>
              {c.edited_message && (
                <p className="text-xs text-light-secondary dark:text-dark-secondary">
                  <strong>النص المنقح للمستهدف:</strong> {c.edited_message}
                </p>
              )}
              {c.admin_reply && (
                <p className="text-xs text-status-approved-text dark:text-status-approved-text-dark font-semibold">
                  رد الإدارة: {c.admin_reply}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected && hasExistingReply(selected) ? 'تعديل رد الإدارة / مراجعة الشكوى' : 'بوابة مراجعة الشكوى'}
      >
        {selected && (
          <div className="space-y-5">
            {(!selected.is_forwarded_to_target && selected.target_role !== 'SuperAdmin') ? (
              <>
                <div className="space-y-2">
                  <label className="block text-xs font-bold">
                    تعديل نص الشكوى قبل التوجيه للطرف (اختياري)
                  </label>
                  <textarea
                    rows={3}
                    value={editedMessage}
                    onChange={(e) => setEditedMessage(e.target.value)}
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleForward()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold"
                  >
                    <Forward className="w-4 h-4" />
                    <span>اعتماد وتوجيه للطرف ({selected.target_user_name})</span>
                  </button>
                </div>

                <hr className="border-light-border dark:border-dark-border" />
              </>
            ) : selected.is_forwarded_to_target ? (
              <div className="p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
                تم اعتماد وتوجيه هذه الشكوى للطرف ({selected.target_user_name}) مسبقاً.
              </div>
            ) : null}

            <form onSubmit={(e) => void handleReply(e)} className="space-y-2.5">
              <label className="block text-xs font-bold">
                {hasExistingReply(selected)
                  ? `تعديل الرد الحالي للمُشتكي (${selected.complainant_name})`
                  : `رد الإدارة للمُشتكي (${selected.complainant_name})`}
              </label>
              <textarea
                rows={3}
                required
                value={adminReply}
                onChange={(e) => setAdminReply(e.target.value)}
                placeholder="اكتب رد الإدارة هنا..."
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                >
                  {hasExistingReply(selected) ? (
                    <>
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>تعديل الرد</span>
                    </>
                  ) : (
                    <span>إرسال الرد وإشعار المُشتكي</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
