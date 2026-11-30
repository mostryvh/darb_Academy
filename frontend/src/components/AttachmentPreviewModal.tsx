import { Download, Eye, FileText, Paperclip } from 'lucide-react';
import { Modal } from './Modal';

export interface PreviewAttachmentData {
  url: string;
  name: string | null;
  mime: string | null;
  size?: number | null;
}

export function formatAttachmentSize(bytes?: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentPreviewLink({
  attachment,
  onPreview,
  labelPrefix = 'مرفق:'
}: {
  attachment: PreviewAttachmentData;
  onPreview: (att: PreviewAttachmentData) => void;
  labelPrefix?: string;
}) {
  const displayName = attachment.name ?? 'عرض المرفق';
  const sizeText = formatAttachmentSize(attachment.size);

  return (
    <button
      type="button"
      onClick={() => onPreview(attachment)}
      title={displayName}
      className="inline-flex items-center gap-2 max-w-full min-w-0 overflow-hidden px-3 py-1.5 rounded-[10px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border hover:border-brand-gold text-xs font-bold text-brand-emerald dark:text-brand-gold transition-colors"
    >
      <Paperclip className="w-3.5 h-3.5 shrink-0" />
      {labelPrefix && (
        <span className="text-light-secondary dark:text-dark-secondary font-semibold shrink-0">
          {labelPrefix}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate underline">{displayName}</span>
      {sizeText && (
        <span className="text-[11px] font-normal text-light-secondary dark:text-dark-secondary shrink-0">
          ({sizeText})
        </span>
      )}
      <Eye className="w-3.5 h-3.5 shrink-0" />
    </button>
  );
}

export function AttachmentPreviewModal({
  attachment,
  onClose
}: {
  attachment: PreviewAttachmentData | null;
  onClose: () => void;
}) {
  if (!attachment) return null;

  const isImage =
    Boolean(attachment.mime?.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif)$/i.test(attachment.url);
  const isPdf =
    attachment.mime === 'application/pdf' || /\.pdf$/i.test(attachment.url);
  const isText =
    attachment.mime === 'text/plain' || /\.txt$/i.test(attachment.url);

  return (
    <Modal
      isOpen={Boolean(attachment)}
      onClose={onClose}
      title={attachment.name ?? 'معاينة المرفق'}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="rounded-[12px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg p-2 sm:p-3 flex items-center justify-center">
          {isImage ? (
            <img
              src={attachment.url}
              alt={attachment.name ?? 'معاينة'}
              className="max-h-[65vh] w-auto max-w-full object-contain rounded-[8px]"
            />
          ) : isPdf || isText ? (
            <iframe
              src={attachment.url}
              title={attachment.name ?? 'معاينة المستند'}
              className="w-full h-[65vh] rounded-[8px] bg-white"
            />
          ) : (
            <div className="py-12 px-4 text-center space-y-2">
              <FileText className="w-10 h-10 mx-auto text-brand-gold" />
              <p className="text-sm font-bold">{attachment.name ?? 'ملف مرفق'}</p>
              <p className="text-xs text-light-secondary dark:text-dark-secondary">
                لا يدعم المتصفح معاينة هذا النوع مباشرة؛ يمكنك تحميله عبر الزر أدناه.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-light-secondary dark:text-dark-secondary">
            {attachment.name ?? 'ملف'} {formatAttachmentSize(attachment.size) ? `(${formatAttachmentSize(attachment.size)})` : ''}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={attachment.url}
              download={attachment.name ?? undefined}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل الملف</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[10px] border border-light-border dark:border-dark-border font-bold"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
