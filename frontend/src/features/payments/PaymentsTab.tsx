import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Paperclip,
  Send,
  Upload,
  X
} from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { paymentsApi, usersApi } from '../../api/endpoints';
import {
  PaymentItem,
  PaymentsOverviewResponse,
  PaymentStatus,
  StudentPaymentStatusEntry,
  UserSummary
} from '../../api/types';
import {
  AttachmentPreviewLink,
  AttachmentPreviewModal,
  PreviewAttachmentData
} from '../../components/AttachmentPreviewModal';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  ARABIC_MONTH_NAMES,
  formatArabicMonth,
  PAYMENT_STATUS_LABELS,
  SESSION_MODE_LABELS
} from '../../components/labels';
import { useAuth } from '../auth/AuthContext';

type StaffSubTab = 'submitted' | 'paid' | 'unpaid';

export function PaymentsTab({ onChanged }: { onChanged?: () => void }) {
  const { user } = useAuth();
  const isStudent = user?.role === 'Student';
  const canFilterTeachers = user?.role === 'SuperAdmin' || user?.role === 'Supervisor';

  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | ''>('');
  const [teacherFilter, setTeacherFilter] = useState('');

  const [overview, setOverview] = useState<PaymentsOverviewResponse | null>(null);
  const [teachers, setTeachers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Staff UI state
  const [staffSubTab, setStaffSubTab] = useState<StaffSubTab>('submitted');
  const [reviewTarget, setReviewTarget] = useState<PaymentItem | null>(null);
  const [reviewReply, setReviewReply] = useState('');
  const [remindTarget, setRemindTarget] = useState<StudentPaymentStatusEntry | null>(null);
  const [remindAllOpen, setRemindAllOpen] = useState(false);
  const [remindMessage, setRemindMessage] = useState('');

  // Student upload / edit state
  const [amount, setAmount] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [studentNotes, setStudentNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<PreviewAttachmentData | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, teaRes] = await Promise.all([
        paymentsApi.list({
          month,
          year,
          status: statusFilter || undefined,
          teacher_id: canFilterTeachers && teacherFilter ? teacherFilter : undefined
        }),
        canFilterTeachers
          ? usersApi.list({ role: 'Teacher', status: 'Approved', limit: 100 })
          : Promise.resolve(null)
      ]);
      setOverview(payRes.data);
      if (teaRes) {
        setTeachers(teaRes.data.users);
      }

      if (isStudent && payRes.data.current_month_payment?.status === 'Rejected') {
        const cur = payRes.data.current_month_payment;
        setAmount(cur.amount ?? '');
        setTransferRef(cur.transfer_reference ?? '');
        setStudentNotes(cur.student_notes ?? '');
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [month, year, statusFilter, teacherFilter, canFilterTeachers, isStudent]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    setReceiptFile(file);
    if (file && file.type.startsWith('image/')) {
      setLocalPreviewUrl(URL.createObjectURL(file));
    }
  };

  const resetUploadForm = () => {
    setAmount('');
    setTransferRef('');
    setStudentNotes('');
    setReceiptFile(null);
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    setFileInputKey((k) => k + 1);
  };

  const handleStudentSubmit = async (e: FormEvent, existingRejectedId?: number) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      if (existingRejectedId) {
        await paymentsApi.updateRejected(existingRejectedId, {
          amount: amount.trim(),
          transfer_reference: transferRef.trim(),
          student_notes: studentNotes.trim(),
          receipt: receiptFile
        });
        setFeedback('تم تعديل وإعادة رفع إيصال الدفع للمراجعة بنجاح.');
      } else {
        if (!receiptFile) {
          setError('يرجى إرفاق صورة إيصال التحويل أولاً.');
          setSubmitting(false);
          return;
        }
        await paymentsApi.submit({
          billing_month: month,
          billing_year: year,
          amount: amount.trim() || undefined,
          transfer_reference: transferRef.trim() || undefined,
          student_notes: studentNotes.trim() || undefined,
          receipt: receiptFile
        });
        setFeedback(`تم رفع إيصال دفع ${formatArabicMonth(month, year)} بنجاح.`);
      }

      resetUploadForm();
      await loadData();
      onChanged?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewDecision = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewTarget) return;
    if (decision === 'Rejected' && reviewReply.trim().length < 3) {
      setError('يرجى كتابة سبب الرفض أو الخطأ ليتمكن الطالب من التعديل وإعادة الرفع.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await paymentsApi.review(reviewTarget.id, {
        status: decision,
        reviewer_reply: reviewReply.trim() || undefined
      });
      setReviewTarget(null);
      setReviewReply('');
      setFeedback(
        decision === 'Approved'
          ? 'تم اعتماد عملية الدفع وإشعار الطالب بنجاح.'
          : 'تم رفض الإيصال وإرسال السبب للطالب لإعادة الرفع.'
      );
      await loadData();
      onChanged?.();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const defaultReminderText = `تذكير بموعد سداد اشتراك ${formatArabicMonth(month, year)}، يرجى التحويل ورفع صورة الإيصال عبر تبويب المدفوعات.`;

  const openRemindModal = (st: StudentPaymentStatusEntry) => {
    setRemindAllOpen(false);
    setRemindTarget(st);
    setRemindMessage(defaultReminderText);
  };

  const openRemindAllModal = () => {
    setRemindTarget(null);
    setRemindAllOpen(true);
    setRemindMessage(defaultReminderText);
  };

  const handleSendReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (!remindTarget && !remindAllOpen) return;
    setSubmitting(true);
    setError(null);
    try {
      if (remindAllOpen) {
        const res = await paymentsApi.remindAll({
          billing_month: month,
          billing_year: year,
          teacher_id: canFilterTeachers && teacherFilter ? teacherFilter : undefined,
          message: remindMessage.trim() || undefined
        });
        setRemindAllOpen(false);
        setFeedback(
          res.message ??
            `تم إرسال تذكير بالدفع إلى ${res.data.reminded_count} طالب بنجاح.`
        );
      } else if (remindTarget) {
        const res = await paymentsApi.remind({
          student_id: remindTarget.student_id,
          billing_month: month,
          billing_year: year,
          message: remindMessage.trim() || undefined
        });
        setRemindTarget(null);
        setFeedback(res.message ?? `تم إرسال التذكير إلى ${remindTarget.full_name}.`);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const currentPayment = overview?.current_month_payment ?? null;
  const counts = overview?.counts ?? {
    total_students: 0,
    approved_count: 0,
    pending_count: 0,
    rejected_count: 0,
    not_submitted_count: 0,
    unpaid_count: 0
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Period Filter */}
      <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-brand-gold" />
          <div>
            <h2 className="text-base font-extrabold">
              المدفوعات الشهرية — {formatArabicMonth(month, year)}
            </h2>
            <p className="text-xs text-light-secondary dark:text-dark-secondary">
              {isStudent
                ? 'ارفع صورة إيصال التحويل مرة واحدة شهرياً؛ يُسمح بالتعديل فقط في حال رفض الإيصال أو وجود خطأ.'
                : 'متابعة التحويلات الشهرية، اعتماد الإيصالات أو رفضها، ومعرفة من دفع ومن لم يدفع.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
          >
            {Object.entries(ARABIC_MONTH_NAMES).map(([num, label]) => (
              <option key={num} value={Number(num)}>
                شهر {label} ({num})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={2020}
            max={2100}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
          />

          {!isStudent && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | '')}
                className="px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
              >
                <option value="">كل حالات الإيصالات</option>
                <option value="Pending">قيد المراجعة</option>
                <option value="Approved">معتمد</option>
                <option value="Rejected">مرفوض</option>
              </select>
              {canFilterTeachers && (
                <select
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  className="px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-bold"
                >
                  <option value="">كل المعلمات</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </div>

      {/* ─── STUDENT VIEW ────────────────────────────────────────────────────── */}
      {isStudent && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-1 min-w-0 overflow-hidden bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h3 className="text-sm font-extrabold">
                حالة دفع {formatArabicMonth(month, year)}
              </h3>
              {currentPayment ? (
                <StatusBadge
                  label={PAYMENT_STATUS_LABELS[currentPayment.status]}
                  statusKey={currentPayment.status}
                />
              ) : (
                <StatusBadge label="لم يُرفع بعد" variant="pending" />
              )}
            </div>

            {loading ? (
              <p className="text-xs text-light-secondary dark:text-dark-secondary py-4">
                جارٍ التحميل...
              </p>
            ) : currentPayment && currentPayment.status !== 'Rejected' ? (
              <div className="space-y-3 min-w-0">
                <div
                  className={`p-3 rounded-[10px] text-xs font-bold leading-relaxed ${
                    currentPayment.status === 'Approved'
                      ? 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                      : 'bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark'
                  }`}
                >
                  {currentPayment.status === 'Approved'
                    ? 'تم اعتماد اشتراك هذا الشهر بنجاح ولا يلزم أي إجراء إضافي.'
                    : 'تم استلام إيصال هذا الشهر وهو قيد المراجعة. لا يمكن تعديل الإيصال أو إعادة رفعه إلا إذا تم رفضه أو الإبلاغ عن خطأ.'}
                </div>

                <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle space-y-1.5 text-xs min-w-0 overflow-hidden">
                  {currentPayment.amount && (
                    <p className="break-words">
                      <strong>المبلغ:</strong> {currentPayment.amount}
                    </p>
                  )}
                  {currentPayment.transfer_reference && (
                    <p className="break-words">
                      <strong>مرجع التحويل:</strong> {currentPayment.transfer_reference}
                    </p>
                  )}
                  {currentPayment.student_notes && (
                    <p className="break-words">
                      <strong>ملاحظاتك:</strong> {currentPayment.student_notes}
                    </p>
                  )}
                  {currentPayment.reviewer_reply && (
                    <p className="text-brand-emerald dark:text-brand-gold font-bold break-words">
                      <strong>رد المراجعة:</strong> {currentPayment.reviewer_reply}
                    </p>
                  )}
                </div>

                <div className="min-w-0 max-w-full overflow-hidden">
                  <AttachmentPreviewLink
                    attachment={{
                      url: currentPayment.receipt_url,
                      name: currentPayment.receipt_name,
                      mime: currentPayment.receipt_mime,
                      size: currentPayment.receipt_size
                    }}
                    onPreview={setPreviewAttachment}
                    labelPrefix="الإيصال:"
                  />
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleStudentSubmit(e, currentPayment?.id)}
                className="space-y-3"
              >
                {currentPayment?.status === 'Rejected' && (
                  <div className="p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs space-y-1.5">
                    <p className="font-extrabold flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>تم رفض الإيصال السابق — يمكنك التعديل وإعادة الرفع الآن:</span>
                    </p>
                    {currentPayment.reviewer_reply && (
                      <p className="font-semibold">السبب: {currentPayment.reviewer_reply}</p>
                    )}
                    <div className="pt-1">
                      <AttachmentPreviewLink
                        attachment={{
                          url: currentPayment.receipt_url,
                          name: currentPayment.receipt_name,
                          mime: currentPayment.receipt_mime,
                          size: currentPayment.receipt_size
                        }}
                        onPreview={setPreviewAttachment}
                        labelPrefix="الإيصال السابق:"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold mb-1">المبلغ (اختياري)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="مثال: 200"
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">مرجع التحويل / اسم المحول</label>
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="رقم العملية أو الاسم"
                      className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">ملاحظات إضافية (اختياري)</label>
                  <textarea
                    rows={2}
                    value={studentNotes}
                    onChange={(e) => setStudentNotes(e.target.value)}
                    placeholder="تاريخ التحويل أو أي تفاصيل إضافية..."
                    className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {currentPayment?.status === 'Rejected'
                      ? 'صورة إيصال التحويل الجديدة (اختياري إذا أردت الإبقاء على السابقة)'
                      : 'صورة إيصال التحويل *'}
                  </label>
                  <label className="flex items-center justify-center gap-2 w-full min-w-0 overflow-hidden px-3 py-2.5 rounded-[10px] border border-dashed border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold cursor-pointer hover:border-brand-gold transition-colors">
                    <Paperclip className="w-4 h-4 text-brand-gold shrink-0" />
                    <span className="min-w-0 truncate">
                      {receiptFile ? receiptFile.name : 'اختر صورة الإيصال (PNG/JPG/PDF — حد 5MB)'}
                    </span>
                    <input
                      key={fileInputKey}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {localPreviewUrl && (
                    <img
                      src={localPreviewUrl}
                      alt="معاينة الإيصال"
                      className="mt-2 w-full max-h-40 object-contain rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle"
                    />
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'جارٍ الرفع...'
                      : currentPayment?.status === 'Rejected'
                        ? 'تعديل وإعادة رفع الإيصال'
                        : 'رفع إيصال التحويل'}
                  </span>
                </button>
              </form>
            )}
          </section>

          <section className="lg:col-span-2 min-w-0 space-y-3">
            <h3 className="text-sm font-extrabold">سجل مدفوعاتي الشهرية</h3>
            {!overview || overview.payments.length === 0 ? (
              <div className="p-8 text-center rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border text-sm text-light-secondary dark:text-dark-secondary">
                لم تقم برفع أي إيصالات دفع حتى الآن.
              </div>
            ) : (
              overview.payments.map((p) => (
                <div
                  key={p.id}
                  className="min-w-0 overflow-hidden p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">
                      {formatArabicMonth(p.billing_month, p.billing_year)}
                    </span>
                    <StatusBadge label={PAYMENT_STATUS_LABELS[p.status]} statusKey={p.status} />
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-light-secondary dark:text-dark-secondary">
                    {p.amount && <span>المبلغ: {p.amount}</span>}
                    {p.transfer_reference && <span>المرجع: {p.transfer_reference}</span>}
                    <span>تاريخ الرفع: {new Date(p.updated_at).toLocaleDateString('ar-EG')}</span>
                  </div>
                  {p.reviewer_reply && (
                    <p
                      className={`text-xs font-bold p-2.5 rounded-[8px] break-words ${
                        p.status === 'Rejected'
                          ? 'bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark'
                          : 'bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark'
                      }`}
                    >
                      رد {p.reviewer_name ?? 'الإدارة'}: {p.reviewer_reply}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 max-w-full overflow-hidden">
                      <AttachmentPreviewLink
                        attachment={{
                          url: p.receipt_url,
                          name: p.receipt_name,
                          mime: p.receipt_mime,
                          size: p.receipt_size
                        }}
                        onPreview={setPreviewAttachment}
                        labelPrefix="الإيصال:"
                      />
                    </div>
                    {p.status === 'Rejected' && (p.billing_month !== month || p.billing_year !== year) && (
                      <button
                        type="button"
                        onClick={() => {
                          setMonth(p.billing_month);
                          setYear(p.billing_year);
                        }}
                        className="shrink-0 px-3 py-1.5 rounded-[8px] bg-brand-gold text-brand-emerald text-xs font-bold"
                      >
                        تعديل وإعادة رفع الإيصال
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* ─── SUPERVISOR & ADMIN VIEW ─────────────────────────────────────────── */}
      {!isStudent && (
        <>
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-xs text-light-secondary dark:text-dark-secondary">إجمالي الطلاب</p>
              <p className="text-xl sm:text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
                {counts.total_students}
              </p>
            </div>
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-xs text-light-secondary dark:text-dark-secondary flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-status-approved-text dark:text-status-approved-text-dark" />
                <span>من دفع (معتمد)</span>
              </p>
              <p className="text-xl sm:text-2xl font-extrabold text-status-approved-text dark:text-status-approved-text-dark mt-1">
                {counts.approved_count}
              </p>
            </div>
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-xs text-light-secondary dark:text-dark-secondary flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-brand-gold" />
                <span>بانتظار المراجعة</span>
              </p>
              <p className="text-xl sm:text-2xl font-extrabold text-brand-gold-hover dark:text-brand-gold mt-1">
                {counts.pending_count}
              </p>
            </div>
            <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
              <p className="text-xs text-light-secondary dark:text-dark-secondary flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-status-alert-text dark:text-status-alert-text-dark" />
                <span>من لم يدفع</span>
              </p>
              <p className="text-xl sm:text-2xl font-extrabold text-status-alert-text dark:text-status-alert-text-dark mt-1">
                {counts.unpaid_count}
              </p>
            </div>
          </div>

          {/* Sub-Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-light-border dark:border-dark-border pb-2">
            {(
              [
                {
                  id: 'submitted',
                  label: `التحويلات المرفوعة (${overview?.payments.length ?? 0})`
                },
                {
                  id: 'paid',
                  label: `من دفع (${counts.approved_count})`
                },
                {
                  id: 'unpaid',
                  label: `من لم يدفع (${counts.unpaid_count})`
                }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStaffSubTab(t.id)}
                className={`px-4 py-2 rounded-[10px] text-xs font-bold border transition-colors ${
                  staffSubTab === t.id
                    ? 'bg-brand-emerald text-white border-brand-emerald'
                    : 'bg-light-surface dark:bg-dark-surface border-light-border dark:border-dark-border hover:border-brand-gold'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
              جارٍ تحميل بيانات المدفوعات...
            </div>
          ) : (
            <>
              {/* Sub-tab 1: Submitted transfers */}
              {staffSubTab === 'submitted' && (
                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-right text-sm">
                      <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
                        <tr>
                          <th className="py-3 px-4">الطالب</th>
                          <th className="py-3 px-4">النظام / المعلمة</th>
                          <th className="py-3 px-4">تفاصيل التحويل</th>
                          <th className="py-3 px-4">الإيصال</th>
                          <th className="py-3 px-4">الحالة</th>
                          <th className="py-3 px-4">الإجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-border dark:divide-dark-border">
                        {!overview || overview.payments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                              لا توجد تحويلات مرفوعة في {formatArabicMonth(month, year)}.
                            </td>
                          </tr>
                        ) : (
                          overview.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4">
                                <div className="font-extrabold">{p.student_name}</div>
                                <div className="text-[11px] text-light-secondary dark:text-dark-secondary">
                                  {p.student_phone}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs">
                                <div className="font-semibold">
                                  {p.circle_system_name ?? 'غير محدد'}
                                  {p.session_mode ? ` (${SESSION_MODE_LABELS[p.session_mode]})` : ''}
                                </div>
                                <div className="text-light-secondary dark:text-dark-secondary">
                                  {p.teacher_name ?? 'بدون معلمة'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs space-y-0.5">
                                <div>
                                  <strong>المبلغ:</strong> {p.amount ?? '—'}
                                </div>
                                <div>
                                  <strong>المرجع:</strong> {p.transfer_reference ?? '—'}
                                </div>
                                {p.student_notes && (
                                  <div className="text-light-secondary dark:text-dark-secondary">
                                    {p.student_notes}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 max-w-[240px]">
                                <div className="min-w-0 max-w-full overflow-hidden">
                                  <AttachmentPreviewLink
                                    attachment={{
                                      url: p.receipt_url,
                                      name: p.receipt_name,
                                      mime: p.receipt_mime,
                                      size: p.receipt_size
                                    }}
                                    onPreview={setPreviewAttachment}
                                    labelPrefix="معاينة"
                                  />
                                </div>
                              </td>
                              <td className="py-3 px-4 space-y-1">
                                <StatusBadge
                                  label={PAYMENT_STATUS_LABELS[p.status]}
                                  statusKey={p.status}
                                />
                                {p.reviewer_reply && (
                                  <p className="text-[11px] text-light-secondary dark:text-dark-secondary max-w-[200px]">
                                    {p.reviewer_reply}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewTarget(p);
                                    setReviewReply(p.reviewer_reply ?? '');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>مراجعة / قرار</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sub-tab 2: Paid students */}
              {staffSubTab === 'paid' && (
                <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-right text-sm">
                      <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
                        <tr>
                          <th className="py-3 px-4">الطالب</th>
                          <th className="py-3 px-4">النظام / المعلمة</th>
                          <th className="py-3 px-4">المبلغ</th>
                          <th className="py-3 px-4">تاريخ الاعتماد</th>
                          <th className="py-3 px-4">الإيصال</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-border dark:divide-dark-border">
                        {!overview || overview.paid_students.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                              لا يوجد طلاب معتمد دفعهم في {formatArabicMonth(month, year)} بعد.
                            </td>
                          </tr>
                        ) : (
                          overview.paid_students.map((st) => (
                            <tr key={st.student_id}>
                              <td className="py-3 px-4 font-extrabold">{st.full_name}</td>
                              <td className="py-3 px-4 text-xs">
                                <div>{st.circle_system_name ?? 'غير محدد'}</div>
                                <div className="text-light-secondary dark:text-dark-secondary">
                                  {st.teacher_name ?? '—'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs font-bold">{st.amount ?? '—'}</td>
                              <td className="py-3 px-4 text-xs">
                                {st.reviewed_at
                                  ? new Date(st.reviewed_at).toLocaleDateString('ar-EG')
                                  : '—'}
                              </td>
                              <td className="py-3 px-4 max-w-[240px]">
                                {st.receipt_url && (
                                  <div className="min-w-0 max-w-full overflow-hidden">
                                    <AttachmentPreviewLink
                                      attachment={{
                                        url: st.receipt_url,
                                        name: 'عرض الإيصال',
                                        mime: null
                                      }}
                                      onPreview={setPreviewAttachment}
                                      labelPrefix=""
                                    />
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sub-tab 3: Unpaid students + Payment Reminder */}
              {staffSubTab === 'unpaid' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
                    <div className="text-xs font-bold text-light-secondary dark:text-dark-secondary">
                      إجمالي من لم يدفع / يحتاج إعادة رفع:{' '}
                      <span className="text-status-alert-text dark:text-status-alert-text-dark font-extrabold">
                        {overview?.unpaid_students.length ?? 0}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!overview || overview.unpaid_students.length === 0 || submitting}
                      onClick={openRemindAllModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <BellRing className="w-4 h-4 shrink-0" />
                      <span>إرسال تذكير للجميع</span>
                    </button>
                  </div>

                  <div className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-right text-sm">
                        <thead className="bg-light-subtle dark:bg-dark-subtle border-b border-light-border dark:border-dark-border text-xs text-light-secondary dark:text-dark-secondary">
                          <tr>
                            <th className="py-3 px-4">الطالب</th>
                            <th className="py-3 px-4">الهاتف / ولي الأمر</th>
                            <th className="py-3 px-4">النظام / المعلمة</th>
                            <th className="py-3 px-4">الحالة</th>
                            <th className="py-3 px-4">تذكير</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-border dark:divide-dark-border">
                          {!overview || overview.unpaid_students.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-light-secondary dark:text-dark-secondary">
                                جميع الطلاب قاموا برفع واعتماد الدفع لهذا الشهر.
                              </td>
                            </tr>
                          ) : (
                            overview.unpaid_students.map((st) => (
                              <tr key={st.student_id}>
                                <td className="py-3 px-4 font-extrabold">{st.full_name}</td>
                                <td className="py-3 px-4 text-xs text-light-secondary dark:text-dark-secondary">
                                  <div>الطالب: {st.phone}</div>
                                  <div>ولي الأمر: {st.guardian_phone}</div>
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  <div>{st.circle_system_name ?? 'غير محدد'}</div>
                                  <div className="text-light-secondary dark:text-dark-secondary">
                                    {st.teacher_name ?? '—'}
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  {st.payment_status === 'Rejected' ? (
                                    <div className="space-y-1">
                                      <StatusBadge label="مرفوض (يحتاج إعادة رفع)" variant="alert" />
                                      {st.reviewer_reply && (
                                        <p className="text-[11px] text-status-alert-text dark:text-status-alert-text-dark">
                                          {st.reviewer_reply}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <StatusBadge label="لم يرفع إيصالاً" variant="pending" />
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <button
                                    type="button"
                                    onClick={() => openRemindModal(st)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-brand-gold hover:bg-brand-gold-hover text-brand-emerald text-xs font-bold"
                                  >
                                    <BellRing className="w-3.5 h-3.5" />
                                    <span>تذكير بموعد الدفع</span>
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Staff Review Payment Modal (Screenshot + Approve/Reject) */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`مراجعة دفع: ${reviewTarget?.student_name ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {reviewTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <strong>الفترة:</strong> {formatArabicMonth(reviewTarget.billing_month, reviewTarget.billing_year)}
              </div>
              <div>
                <strong>المبلغ:</strong> {reviewTarget.amount ?? 'غير محدد'}
              </div>
              <div>
                <strong>مرجع التحويل:</strong> {reviewTarget.transfer_reference ?? '—'}
              </div>
              <div>
                <strong>الحالة الحالية:</strong> {PAYMENT_STATUS_LABELS[reviewTarget.status]}
              </div>
              {reviewTarget.student_notes && (
                <div className="sm:col-span-2">
                  <strong>ملاحظات الطالب:</strong> {reviewTarget.student_notes}
                </div>
              )}
            </div>

            <div className="rounded-[12px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg p-3 flex items-center justify-center">
              {reviewTarget.receipt_mime === 'application/pdf' ||
              reviewTarget.receipt_url.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={reviewTarget.receipt_url}
                  title={reviewTarget.receipt_name}
                  className="w-full h-72 rounded-[8px] bg-white"
                />
              ) : (
                <img
                  src={reviewTarget.receipt_url}
                  alt={reviewTarget.receipt_name}
                  className="max-h-80 w-auto max-w-full object-contain rounded-[8px]"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                رد المراجعة / سبب الرفض (مطلوب في حالة الرفض لإتاحة التعديل للطالب)
              </label>
              <textarea
                rows={3}
                value={reviewReply}
                onChange={(e) => setReviewReply(e.target.value)}
                placeholder="مثال: تم استلام التحويل بنجاح / أو التحويل لم يصل أو الصورة غير واضحة..."
                className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReviewDecision('Rejected')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold disabled:opacity-60"
              >
                <X className="w-4 h-4" />
                <span>رفض / خطأ أو لم تصل</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReviewDecision('Approved')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>اعتماد (وصل التحويل)</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Send Payment Reminder Modal (Single or All Unpaid) */}
      <Modal
        isOpen={Boolean(remindTarget) || remindAllOpen}
        onClose={() => {
          setRemindTarget(null);
          setRemindAllOpen(false);
        }}
        title={
          remindAllOpen
            ? `إرسال تذكير بالدفع لجميع غير المسددين (${overview?.unpaid_students.length ?? 0})`
            : `إرسال تذكير بالدفع إلى: ${remindTarget?.full_name ?? ''}`
        }
      >
        <form onSubmit={(e) => void handleSendReminder(e)} className="space-y-3.5">
          {remindAllOpen && (
            <div className="p-3 rounded-[10px] bg-light-subtle dark:bg-dark-subtle text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              سيتم إرسال إشعار فوري داخل المنصة ورسالة تذكير لجميع الطلاب غير المسددين أو المرفوضة إيصالاتهم ضمن النطاق المحدد ({overview?.unpaid_students.length ?? 0} طالب).
            </div>
          )}
          <div>
            <label className="block text-xs font-bold mb-1">نص رسالة التذكير</label>
            <textarea
              rows={4}
              required
              value={remindMessage}
              onChange={(e) => setRemindMessage(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRemindTarget(null);
                setRemindAllOpen(false);
              }}
              className="px-4 py-2 rounded-[10px] border border-light-border dark:border-dark-border text-xs font-bold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-xs font-bold disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'جارٍ الإرسال...'
                  : remindAllOpen
                    ? 'إرسال التذكير للجميع'
                    : 'إرسال التذكير الآن'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      <AttachmentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </div>
  );
}
