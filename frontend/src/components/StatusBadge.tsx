type BadgeVariant = 'approved' | 'pending' | 'alert' | 'neutral';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  approved:
    'bg-status-approved-bg text-status-approved-text dark:bg-status-approved-bg-dark dark:text-status-approved-text-dark',
  pending:
    'bg-status-pending-bg text-status-pending-text dark:bg-status-pending-bg-dark dark:text-status-pending-text-dark',
  alert:
    'bg-status-alert-bg text-status-alert-text dark:bg-status-alert-bg-dark dark:text-status-alert-text-dark',
  neutral:
    'bg-light-subtle text-light-secondary dark:bg-dark-subtle dark:text-dark-secondary'
};

const AUTO_VARIANT_MAP: Record<string, BadgeVariant> = {
  Approved: 'approved',
  Completed: 'approved',
  Replied: 'approved',
  Pending: 'pending',
  Scheduled: 'pending',
  Open: 'pending',
  Rejected: 'alert',
  Absent: 'alert',
  Cancelled: 'neutral',
  Closed: 'neutral'
};

export function StatusBadge({
  label,
  statusKey,
  variant
}: {
  label: string;
  statusKey?: string;
  variant?: BadgeVariant;
}) {
  const resolvedVariant = variant ?? (statusKey ? AUTO_VARIANT_MAP[statusKey] : undefined) ?? 'neutral';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${VARIANT_CLASSES[resolvedVariant]}`}
    >
      {label}
    </span>
  );
}
