import { ScheduleItem } from '../api/types';

export interface StudentScheduleSummary {
  student_id: string;
  student_name: string;
  circle_system_name: string | null;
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

export function groupSchedulesByStudent(schedules: ScheduleItem[]): StudentScheduleSummary[] {
  const map = new Map<string, StudentScheduleSummary>();

  for (const s of schedules) {
    let entry = map.get(s.student_id);
    if (!entry) {
      entry = {
        student_id: s.student_id,
        student_name: s.student_name,
        circle_system_name: s.circle_system_name,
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
