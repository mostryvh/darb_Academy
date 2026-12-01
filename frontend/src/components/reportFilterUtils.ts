import { ReportItem, StudentRecord, UserSummary } from '../api/types';

export function matchesSearch(
  query: string,
  ...values: Array<string | null | undefined>
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return values.some((v) => typeof v === 'string' && v.toLowerCase().includes(q));
}

export function matchesStudentFilters(
  student: StudentRecord,
  params: {
    search: string;
    teacherId?: string;
    circleSystemId: string;
    teacher?: UserSummary | null;
  }
): boolean {
  if (params.teacherId && params.teacherId !== 'ALL' && student.teacher_id !== params.teacherId) {
    return false;
  }

  if (params.circleSystemId && params.circleSystemId !== 'ALL') {
    if (student.circle_system_id !== Number(params.circleSystemId)) {
      return false;
    }
  }

  return matchesSearch(
    params.search,
    student.full_name,
    student.phone,
    student.email,
    student.guardian_phone,
    student.teacher_name,
    params.teacher?.full_name,
    params.teacher?.phone,
    params.teacher?.email
  );
}

export function matchesReportFilters(
  report: ReportItem,
  params: {
    search: string;
    teacherId: string;
    circleSystemId: string;
    studentsById?: Map<string, StudentRecord>;
    teachersById?: Map<string, UserSummary>;
  }
): boolean {
  const reportTeacherId =
    report.type === 'Teacher_Eval' ? report.target_user_id : report.author_id;

  if (params.teacherId && params.teacherId !== 'ALL' && reportTeacherId !== params.teacherId) {
    return false;
  }

  const targetStudent = params.studentsById?.get(report.target_user_id);
  const reportCircleId =
    report.target_circle_system_id ?? targetStudent?.circle_system_id ?? null;

  if (params.circleSystemId && params.circleSystemId !== 'ALL') {
    if (reportCircleId !== Number(params.circleSystemId)) {
      return false;
    }
  }

  const teacher = params.teachersById?.get(reportTeacherId);

  return matchesSearch(
    params.search,
    report.author_name,
    report.author_phone,
    report.author_email,
    report.target_user_name,
    report.target_user_phone,
    report.target_user_email,
    targetStudent?.guardian_phone,
    targetStudent?.phone,
    targetStudent?.email,
    teacher?.full_name,
    teacher?.phone,
    teacher?.email
  );
}
