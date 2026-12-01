import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface SuccessBannerProps {
  message: string | null;
  onDismiss: () => void;
  durationMs?: number;
  className?: string;
}

/** Flat RTL success feedback banner that auto-dismisses after durationMs (default 3.5s). */
export function SuccessBanner({
  message,
  onDismiss,
  durationMs = 3500,
  className = ''
}: SuccessBannerProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs]);

  if (!message) return null;

  return (
    <div
      role="status"
      className={`p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-bold flex items-center justify-between gap-2 animate-fade-slide ${className}`.trim()}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 opacity-80 hover:opacity-100"
        aria-label="إغلاق التنبيه"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
