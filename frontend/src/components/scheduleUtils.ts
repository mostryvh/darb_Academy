import { ScheduleItem, SessionMode } from '../api/types';
import { formatArabicMonth } from './labels';

export interface StudentScheduleSummary {
  student_id: string;
  student_name: string;
  circle_system_name: string | null;
  session_mode?: SessionMode | null;
  sessions_per_month?: number | null;
  teacher_name: string;
  total_count: number;
  completed_count: number;
  scheduled_count: number;
  pending_approval_count: number;
  pending_ids: number[];
  next_session_date: string | null;
  next_session_time: string | null;
  schedules: ScheduleItem[];
}

export interface ScheduleBatchGroup {
  batch_id: string;
  title: string;
  is_overflow: boolean;
  batch_created_at: string;
  month_label: string;
  month: number;
  year: number;
  active_count: number;
  cancelled_count: number;
  pending_ids: number[];
  schedules: ScheduleItem[];
}

export interface StudentScheduleHeaderSummary {
  total_tables: number;
  total_sessions: number;
  current_schedule_title: string;
  active_month_label: string;
  active_in_current_month: number;
  cancelled_in_current_month: number;
}

export function groupSchedulesByStudent(schedules: ScheduleItem[]): StudentScheduleSummary[] {
  const map = new Map<string, StudentScheduleSummary>();

  for (const s of schedules) {
    let entry = map.get(s.student_id);
    if (!entry) {
      entry = {
        student_id: s.student_id,
        student_name: s.student_name,
        circle_system_name: s.circle_system_name,
        session_mode: s.session_mode,
        sessions_per_month: s.sessions_per_month,
        teacher_name: s.teacher_name,
        total_count: 0,
        completed_count: 0,
        scheduled_count: 0,
        pending_approval_count: 0,
        pending_ids: [],
        next_session_date: null,
        next_session_time: null,
        schedules: []
      };
      map.set(s.student_id, entry);
    }

    entry.schedules.push(s);
    entry.total_count += 1;
    if (s.status === 'Completed') entry.completed_count += 1;
    if (s.status === 'Scheduled') entry.scheduled_count += 1;
    if (s.approval_status === 'Pending') {
      entry.pending_approval_count += 1;
      entry.pending_ids.push(s.id);
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  for (const summary of map.values()) {
    const sorted = [...summary.schedules].sort((a, b) =>
      `${a.session_date} ${a.start_time}`.localeCompare(`${b.session_date} ${b.start_time}`)
    );
    const nextUpcoming =
      sorted.find((item) => item.status === 'Scheduled' && item.session_date >= todayStr) ??
      sorted.find((item) => item.status === 'Scheduled') ??
      sorted[0];

    if (nextUpcoming) {
      summary.next_session_date = nextUpcoming.session_date;
      summary.next_session_time = nextUpcoming.start_time.slice(0, 5);
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.student_name.localeCompare(b.student_name, 'ar')
  );
}

/**
 * Groups schedules into separate schedule tables (batch / overflow tables),
 * ordered with the NEWEST schedule table at the top, and sessions inside each table
 * ordered chronologically.
 */
export function groupSchedulesByBatch(schedules: ScheduleItem[]): ScheduleBatchGroup[] {
  const map = new Map<string, ScheduleBatchGroup>();

  for (const s of schedules) {
    const [yStr, mStr] = s.session_date.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || new Date().getMonth() + 1;
    const key = s.batch_id || `${year}-${month}-${s.is_overflow ? 'overflow' : 'main'}`;

    let group = map.get(key);
    if (!group) {
      const monthLabel = formatArabicMonth(month, year);
      group = {
        batch_id: key,
        title:
          s.batch_title ||
          (s.is_overflow ? `جدول حصص إضافية (${monthLabel})` : `جدول ${monthLabel}`),
        is_overflow: Boolean(s.is_overflow),
        batch_created_at: s.batch_created_at || s.created_at,
        month_label: monthLabel,
        month,
        year,
        active_count: 0,
        cancelled_count: 0,
        pending_ids: [],
        schedules: []
      };
      map.set(key, group);
    }

    group.schedules.push(s);
    if (s.status === 'Cancelled') {
      group.cancelled_count += 1;
    } else if (s.approval_status !== 'Rejected') {
      group.active_count += 1;
    }
    if (s.approval_status === 'Pending') {
      group.pending_ids.push(s.id);
    }
    if (s.batch_created_at && s.batch_created_at > group.batch_created_at) {
      group.batch_created_at = s.batch_created_at;
    }
  }

  const groups = Array.from(map.values());
  for (const g of groups) {
    g.schedules.sort((a, b) =>
      `${a.session_date} ${a.start_time}`.localeCompare(`${b.session_date} ${b.start_time}`)
    );
  }

  // Newest schedule table appears at the top
  groups.sort((a, b) => {
    const timeDiff =
      new Date(b.batch_created_at).getTime() - new Date(a.batch_created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    const maxA = Math.max(...a.schedules.map((s) => s.id));
    const maxB = Math.max(...b.schedules.map((s) => s.id));
    return maxB - maxA;
  });

  return groups;
}

export function getStudentScheduleHeaderSummary(
  schedules: ScheduleItem[],
  batches: ScheduleBatchGroup[],
  preferredPeriod?: { month: number; year: number }
): StudentScheduleHeaderSummary {
  const now = new Date();
  const targetMonth = preferredPeriod?.month ?? batches[0]?.month ?? now.getMonth() + 1;
  const targetYear = preferredPeriod?.year ?? batches[0]?.year ?? now.getFullYear();

  const currentTable =
    batches.find((b) => !b.is_overflow && b.schedules.some((s) => s.status === 'Scheduled')) ??
    batches.find((b) => b.schedules.some((s) => s.status === 'Scheduled')) ??
    batches[0];

  const monthRows = schedules.filter((s) => {
    const [y, m] = s.session_date.split('-').map(Number);
    return y === targetYear && m === targetMonth && !s.is_overflow && s.approval_status !== 'Rejected';
  });

  const activeInMonth = monthRows.filter((s) => s.status !== 'Cancelled').length;
  const cancelledInMonth = monthRows.filter((s) => s.status === 'Cancelled').length;

  return {
    total_tables: batches.length,
    total_sessions: schedules.length,
    current_schedule_title: currentTable ? currentTable.title : 'لا يوجد جدول نشط حالياً',
    active_month_label: formatArabicMonth(targetMonth, targetYear),
    active_in_current_month: activeInMonth,
    cancelled_in_current_month: cancelledInMonth
  };
}
