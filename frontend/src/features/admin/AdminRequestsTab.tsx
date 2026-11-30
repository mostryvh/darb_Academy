import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { requestsApi } from '../../api/endpoints';
import { RequestStatus, TeacherRequestItem } from '../../api/types';
import { StatusBadge } from '../../components/StatusBadge';
import { REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, SESSION_MODE_LABELS } from '../../components/labels';

export function AdminRequestsTab({ onReviewed }: { onReviewed: () => void }) {
  const [requests, setRequests] = useState<TeacherRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  const handleDecision = async (id: number, decision: 'Approved' | 'Rejected') => {
    setError(null);
    try {
      await requestsApi.review(id, decision);
      setFeedback(
        decision === 'Approved'
          ? 'تمت الموافقة على الطلب وتحديث بيانات الطالب تلقائياً.'
          : 'تم رفض الطلب.'
      );
      await loadRequests();
      onReviewed();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-4">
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

      <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4">
        <h2 className="text-base font-extrabold">
          طلبات المعلمات (إضافة / إزالة طالب / تغيير نظام الحلقة)
        </h2>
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
              className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border">
                    {REQUEST_TYPE_LABELS[req.request_type]}
                  </span>
                  <StatusBadge label={REQUEST_STATUS_LABELS[req.status]} statusKey={req.status} />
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

              {req.status === 'Pending' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDecision(req.id, 'Approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>موافقة وتنفيذ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(req.id, 'Rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>رفض</span>
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
