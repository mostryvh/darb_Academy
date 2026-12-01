import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Trash2, X } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { requestsApi } from '../../api/endpoints';
import { RequestStatus, TeacherRequestItem } from '../../api/types';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { SuccessBanner } from '../../components/SuccessBanner';
import { REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, SESSION_MODE_LABELS } from '../../components/labels';

export function AdminRequestsTab({ onReviewed }: { onReviewed: () => void }) {
  const [requests, setRequests] = useState<TeacherRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedRequest, setSelectedRequest] = useState<TeacherRequestItem | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [deletingRequest, setDeletingRequest] = useState<TeacherRequestItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestsApi.list({ status: statusFilter || undefined });
      setRequests(res.data.requests);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const openDetailsModal = (req: TeacherRequestItem) => {
    setSelectedRequest(req);
    setAdminNotes(req.admin_notes ?? '');
  };

  const handleDecision = async (
    id: number,
    decision: 'Approved' | 'Rejected',
    notes?: string
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      await requestsApi.review(id, decision, notes);
      setFeedback(
        decision === 'Approved'
          ? 'تمت الموافقة على الطلب وتحديث بيانات الطالب تلقائياً.'
          : 'تم رفض الطلب.'
      );
      setSelectedRequest(null);
      setAdminNotes('');
      await loadRequests();
      onReviewed();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingRequest) return;
    setSubmitting(true);
    setError(null);
    try {
      await requestsApi.remove(deletingRequest.id);
      if (selectedRequest?.id === deletingRequest.id) {
        setSelectedRequest(null);
      }
      setDeletingRequest(null);
      setFeedback('تم حذف الطلب بنجاح.');
      await loadRequests();
      onReviewed();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const formatDateTime = (iso: string | null | undefined) =>
    iso
      ? new Date(iso).toLocaleString('ar-SA', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '—';

  return (
    <div className="space-y-4">
      <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />
      {error && (
        <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4">
        <div>
          <h2 className="text-base font-extrabold">
            طلبات المعلمات (إضافة / إزالة طالب / تغيير نظام الحلقة)
          </h2>
          <p className="text-[11px] text-light-secondary dark:text-dark-secondary mt-0.5">
            اضغط على أي طلب لعرض التفاصيل الكاملة. يتم تنظيف الطلبات المعالجة الأقدم من 30 يوماً تلقائياً.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as RequestStatus | '')}
          className="px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
        >
          <option value="">كل الحالات</option>
          <option value="Pending">معلق</option>
          <option value="Approved">مقبول</option>
          <option value="Rejected">مرفوض</option>
        </select>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
            جارٍ تحميل الطلبات...
          </div>
        ) : requests.length === 0 ? (
          <div className="p-8 text-center text-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] text-light-secondary dark:text-dark-secondary">
            لا توجد طلبات معلمات حالياً.
          </div>
        ) : (
          requests.map((req) => (
            <div
              key={req.id}
              role="button"
              tabIndex={0}
              onClick={() => openDetailsModal(req)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDetailsModal(req);
                }
              }}
              className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors flex flex-wrap items-center justify-between gap-4 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                    {REQUEST_TYPE_LABELS[req.request_type]}
                  </span>
                  <StatusBadge label={REQUEST_STATUS_LABELS[req.status]} statusKey={req.status} />
                  <span className="text-[11px] text-light-secondary dark:text-dark-secondary">
                    {formatDateTime(req.created_at)}
                  </span>
                </div>
                <p className="text-sm font-bold">
                  المعلمة: {req.teacher_name} — الطالب: {req.student_name}
                </p>
                {req.request_type === 'Change_Circle' && (
                  <p className="text-xs font-semibold text-brand-emerald dark:text-brand-gold">
                    من: {req.current_circle_system_name ?? 'غير محدد'} ← إلى:{' '}
                    {req.requested_circle_system_name ?? 'غير محدد'}
                    {req.requested_circle_sessions_per_month
                      ? ` (${req.requested_circle_sessions_per_month} حصص/شهر`
                      : ''}
                    {req.requested_circle_session_mode
                      ? ` — ${SESSION_MODE_LABELS[req.requested_circle_session_mode]})`
                      : req.requested_circle_sessions_per_month
                        ? ')'
                        : ''}
                  </p>
                )}
                {req.reason && (
                  <p className="text-xs text-light-secondary dark:text-dark-secondary">
                    السبب: {req.reason}
                  </p>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => openDetailsModal(req)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>التفاصيل</span>
                </button>
                {req.status === 'Pending' && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDecision(req.id, 'Approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>موافقة وتنفيذ</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDecision(req.id, 'Rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDeletingRequest(req)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold hover:border-status-alert-text"
                  aria-label="حذف الطلب"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Request Full Details Modal */}
      <Modal
        isOpen={Boolean(selectedRequest)}
        onClose={() => setSelectedRequest(null)}
        title={`تفاصيل الطلب #${selectedRequest?.id ?? ''}`}
        maxWidthClass="max-w-lg"
      >
        {selectedRequest && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                {REQUEST_TYPE_LABELS[selectedRequest.request_type]}
              </span>
              <StatusBadge
                label={REQUEST_STATUS_LABELS[selectedRequest.status]}
                statusKey={selectedRequest.status}
              />
            </div>

            <div className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-light-secondary dark:text-dark-secondary">المعلمة:</span>
                <strong className="font-bold">{selectedRequest.teacher_name}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-secondary dark:text-dark-secondary">الطالب:</span>
                <strong className="font-bold">{selectedRequest.student_name}</strong>
              </div>
              {selectedRequest.request_type === 'Change_Circle' && (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-secondary dark:text-dark-secondary">
                      النظام الحالي:
                    </span>
                    <strong className="font-bold">
                      {selectedRequest.current_circle_system_name ?? 'غير محدد'}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-secondary dark:text-dark-secondary">
                      النظام المطلوب:
                    </span>
                    <strong className="font-bold text-brand-emerald dark:text-brand-gold">
                      {selectedRequest.requested_circle_system_name ?? 'غير محدد'}
                      {selectedRequest.requested_circle_sessions_per_month
                        ? ` (${selectedRequest.requested_circle_sessions_per_month} حصص/شهر`
                        : ''}
                      {selectedRequest.requested_circle_session_mode
                        ? ` — ${SESSION_MODE_LABELS[selectedRequest.requested_circle_session_mode]})`
                        : selectedRequest.requested_circle_sessions_per_month
                          ? ')'
                          : ''}
                    </strong>
                  </div>
                </>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-light-secondary dark:text-dark-secondary">تاريخ الطلب:</span>
                <span className="font-semibold">{formatDateTime(selectedRequest.created_at)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-secondary dark:text-dark-secondary">تمت المراجعة بواسطة:</span>
                <span className="font-semibold">{selectedRequest.reviewer_name ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-light-secondary dark:text-dark-secondary">تاريخ القرار:</span>
                <span className="font-semibold">
                  {formatDateTime(selectedRequest.reviewed_at)}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold">سبب الطلب من المعلمة:</p>
              <p className="text-xs p-3 rounded-[10px] bg-light-bg dark:bg-dark-bg border border-light-border dark:border-dark-border">
                {selectedRequest.reason || 'لم يُذكر سبب.'}
              </p>
            </div>

            {selectedRequest.status === 'Pending' ? (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    ملاحظات الإدارة على القرار (اختياري)
                  </label>
                  <textarea
                    rows={2}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="أضف ملاحظة إدارية تُحفظ مع قرار الموافقة أو الرفض..."
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs"
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDeletingRequest(selectedRequest)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف الطلب</span>
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void handleDecision(selectedRequest.id, 'Rejected', adminNotes)
                      }
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold disabled:opacity-60"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>رفض الطلب</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void handleDecision(selectedRequest.id, 'Approved', adminNotes)
                      }
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>موافقة وتنفيذ</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold">ملاحظات وقرار الإدارة:</p>
                  <p className="text-xs p-3 rounded-[10px] bg-light-bg dark:bg-dark-bg border border-light-border dark:border-dark-border">
                    {selectedRequest.admin_notes?.trim()
                      ? selectedRequest.admin_notes
                      : `القرار: ${REQUEST_STATUS_LABELS[selectedRequest.status]} (بدون ملاحظات إضافية)`}
                  </p>
                </div>
                <div className="flex justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeletingRequest(selectedRequest)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف الطلب</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRequest(null)}
                    className="px-4 py-1.5 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Confirm Delete Request Modal */}
      <Modal
        isOpen={Boolean(deletingRequest)}
        onClose={() => setDeletingRequest(null)}
        title="تأكيد حذف الطلب"
      >
        {deletingRequest && (
          <div className="space-y-4">
            <p className="text-sm">
              هل أنت متأكد من حذف طلب المعلمة <strong>{deletingRequest.teacher_name}</strong>{' '}
              المرتبط بالطالب <strong>{deletingRequest.student_name}</strong>؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingRequest(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-[10px] bg-status-alert-text text-white text-xs font-bold disabled:opacity-60"
              >
                {submitting ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
