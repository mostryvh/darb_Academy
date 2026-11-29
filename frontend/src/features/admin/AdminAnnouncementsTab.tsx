import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Megaphone, Paperclip, Trash2, X } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { announcementsApi } from '../../api/endpoints';
import { AnnouncementItem, AudienceType } from '../../api/types';
import { AUDIENCE_LABELS } from '../../components/labels';

function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminAnnouncementsTab() {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState<AudienceType>('All');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await announcementsApi.list();
      setAnnouncements(res.data.announcements);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setAttachment(file);
    if (file && file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearAttachment = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setAttachment(null);
    setFileInputKey((k) => k + 1);
  };

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await announcementsApi.create({
        title: title.trim(),
        content: content.trim(),
        target_audience: audience,
        attachment
      });
      setTitle('');
      setContent('');
      clearAttachment();
      setFeedback(`تم نشر الإعلان وإشعار ${res.data.notified_users_count} مستخدم.`);
      await loadAnnouncements();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await announcementsApi.remove(id);
      await loadAnnouncements();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <section className="lg:col-span-1 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] p-5 h-fit">
        <div className="flex items-center gap-2 mb-4">
          <Megaphone className="w-5 h-5 text-brand-gold" />
          <h2 className="text-base font-extrabold">نشر إعلان موجه</h2>
        </div>

        {feedback && (
          <div className="mb-3 p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mb-3 p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-bold">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handlePublish(e)} className="space-y-3">
          <div>
            <label className="block text-xs font-bold mb-1">الفئة المستهدفة</label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AudienceType)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            >
              <option value="All">الجميع</option>
              <option value="Students">الطلاب فقط</option>
              <option value="Teachers">المعلمات فقط</option>
              <option value="Supervisors">المشرفات فقط</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">العنوان</label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">نص الإعلان</label>
            <textarea
              rows={4}
              required
              minLength={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              مرفق (صورة أو ملف PDF / Word — اختياري)
            </label>
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-[10px] border border-dashed border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold cursor-pointer hover:border-brand-gold transition-colors">
              <Paperclip className="w-4 h-4 text-brand-gold" />
              <span>{attachment ? attachment.name : 'اختر صورة أو مستنداً (حد أقصى 5MB)'}</span>
              <input
                key={fileInputKey}
                type="file"
                accept="image/*,.pdf,.doc,.docx,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {attachment && (
              <div className="mt-2 p-2.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold">
                    {attachment.name} ({formatFileSize(attachment.size)})
                  </span>
                  <button
                    type="button"
                    onClick={clearAttachment}
                    className="text-status-alert-text dark:text-status-alert-text-dark"
                    aria-label="إزالة المرفق"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="معاينة المرفق"
                    className="w-full max-h-40 object-contain rounded-[8px] bg-light-surface dark:bg-dark-surface"
                  />
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold disabled:opacity-60"
          >
            {submitting ? 'جارٍ النشر...' : 'نشر الإعلان'}
          </button>
        </form>
      </section>

      <section className="lg:col-span-2 space-y-3">
        {loading ? (
          <div className="p-8 text-center text-sm text-light-secondary dark:text-dark-secondary">
            جارٍ تحميل الإعلانات...
          </div>
        ) : announcements.length === 0 ? (
          <div className="p-8 text-center text-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[14px] text-light-secondary dark:text-dark-secondary">
            لا توجد إعلانات منشورة حالياً.
          </div>
        ) : (
          announcements.map((a) => (
            <div
              key={a.id}
              className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border mb-1.5">
                    موجه إلى: {AUDIENCE_LABELS[a.target_audience]}
                  </span>
                  <h3 className="text-base font-extrabold">{a.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(a.id)}
                  className="p-1.5 rounded-[8px] text-status-alert-text dark:text-status-alert-text-dark hover:bg-status-alert-bg dark:hover:bg-status-alert-bg-dark"
                  aria-label="حذف الإعلان"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-light-secondary dark:text-dark-secondary leading-relaxed whitespace-pre-line">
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
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs font-bold hover:border-brand-gold transition-colors"
                    >
                      <FileText className="w-4 h-4 text-brand-emerald dark:text-brand-gold" />
                      <span>{a.attachment_name ?? 'فتح المرفق'}</span>
                      {a.attachment_size && (
                        <span className="text-light-secondary dark:text-dark-secondary">
                          ({formatFileSize(a.attachment_size)})
                        </span>
                      )}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              <p className="text-[11px] text-light-secondary dark:text-dark-secondary">
                {new Date(a.created_at).toLocaleString('ar-EG')}
              </p>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
