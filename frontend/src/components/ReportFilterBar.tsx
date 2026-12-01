import { RotateCcw, Search } from 'lucide-react';
import { CircleSystem, UserSummary } from '../api/types';

interface ReportFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  teacherId: string;
  onTeacherChange: (value: string) => void;
  circleSystemId: string;
  onCircleSystemChange: (value: string) => void;
  teachers: UserSummary[];
  circleSystems: CircleSystem[];
  searchPlaceholder?: string;
  hideTeacherSelect?: boolean;
}

export function ReportFilterBar({
  search,
  onSearchChange,
  teacherId,
  onTeacherChange,
  circleSystemId,
  onCircleSystemChange,
  teachers,
  circleSystems,
  searchPlaceholder = 'بحث باسم المعلمة أو الطالبة، رقم الجوال، أو البريد الإلكتروني...',
  hideTeacherSelect = false
}: ReportFilterBarProps) {
  const hasActiveFilters =
    search.trim().length > 0 || teacherId !== 'ALL' || circleSystemId !== 'ALL';

  const handleReset = () => {
    onSearchChange('');
    onTeacherChange('ALL');
    onCircleSystemChange('ALL');
  };

  return (
    <div className="p-3.5 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border space-y-2.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div
          className={`relative ${
            hideTeacherSelect ? 'md:col-span-7' : 'md:col-span-5'
          }`}
        >
          <Search className="w-4 h-4 text-light-secondary dark:text-dark-secondary absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pr-9 pl-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
          />
        </div>

        {!hideTeacherSelect && (
          <div className="md:col-span-3">
            <select
              value={teacherId}
              onChange={(e) => onTeacherChange(e.target.value)}
              aria-label="تصفية حسب المعلمة"
              className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
            >
              <option value="ALL">جميع المعلمات</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div
          className={
            hideTeacherSelect
              ? hasActiveFilters
                ? 'md:col-span-4'
                : 'md:col-span-5'
              : hasActiveFilters
                ? 'md:col-span-3'
                : 'md:col-span-4'
          }
        >
          <select
            value={circleSystemId}
            onChange={(e) => onCircleSystemChange(e.target.value)}
            aria-label="تصفية حسب نظام الحلقة"
            className="w-full px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-xs font-semibold"
          >
            <option value="ALL">جميع نظم الحلقات</option>
            {circleSystems.map((cs) => (
              <option key={cs.id} value={String(cs.id)}>
                {cs.name}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <div className="md:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              title="إعادة ضبط الفلاتر"
              className="w-full md:w-auto inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs font-bold hover:border-brand-gold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="md:hidden">مسح الفلاتر</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
