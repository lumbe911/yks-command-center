// Öğretmen paneli için salt-okunur akademik veri yardımcıları.
// Tüm veriler öğrencinin kendi hesabından girdiği exams / camps / topic_progress kayıtlarından okunur.
import { queryAll, queryOne } from "./db";
import { topicView } from "./progress";

export function isApprovedTeacher(user: any): boolean {
  return !!user && Number(user.is_local) !== 1 && user.role === "teacher" && user.teacher_status !== "pending";
}

export function teacherGroups(teacherId: string): any[] {
  return queryAll(`SELECT g.* FROM groups g JOIN group_members m ON m.group_id=g.id
    WHERE m.user_id=? AND m.role='teacher' ORDER BY g.created_at DESC`, [teacherId]);
}

export function teacherGroup(teacherId: string, groupId: string): any | undefined {
  return queryOne(`SELECT g.* FROM groups g JOIN group_members m ON m.group_id=g.id
    WHERE g.id=? AND m.user_id=? AND m.role='teacher'`, [groupId, teacherId]);
}

export function teacherStudent(teacherId: string, studentId: string): any | undefined {
  return queryOne(`SELECT u.id,u.name,u.username,u.email,u.avatar_color,u.role
    FROM users u JOIN group_members m ON m.user_id=u.id
    JOIN group_members tm ON tm.group_id=m.group_id
    WHERE u.id=? AND tm.user_id=? AND tm.role='teacher' AND m.role='student' LIMIT 1`, [studentId, teacherId]);
}

function examRows(userId: string) {
  const exams = queryAll("SELECT * FROM exams WHERE owner_id=? ORDER BY date DESC, created_at DESC", [userId]);
  const scores = queryAll("SELECT sc.* FROM exam_scores sc JOIN exams e ON e.id=sc.exam_id WHERE e.owner_id=?", [userId]);
  const byExam: Record<string, any[]> = {};
  for (const s of scores) (byExam[s.exam_id] ||= []).push(s);
  return exams.map((e) => {
    const sc = byExam[e.id] || [];
    const total = sc.reduce((a: number, x: any) => a + Number(x.net || 0), 0);
    return { ...e, scores: sc, total_net: Math.round(total * 100) / 100 };
  });
}

export function academicSnapshot(userId: string) {
  const subjects = queryAll("SELECT * FROM subjects ORDER BY exam_type, order_index");
  const topics = queryAll("SELECT * FROM topics WHERE COALESCE(archived,0)=0").map((t) => topicView(t, userId));
  const bySub: Record<string, any[]> = {};
  for (const t of topics) (bySub[t.subject_id] ||= []).push(t);

  const subjectProgress = subjects.map((s) => {
    const ts = bySub[s.id] || [];
    const completed = ts.filter((x: any) => x.effective_status === "completed").length;
    return {
      id: s.id, name: s.name, exam_type: s.exam_type, color: s.color,
      total: ts.length, completed, percent: ts.length ? Math.round((completed / ts.length) * 100) : 0,
    };
  });

  const byExam = (examType: string) => {
    const list = subjectProgress.filter((s) => s.exam_type === examType);
    const total = list.reduce((a, s) => a + s.total, 0);
    const completed = list.reduce((a, s) => a + s.completed, 0);
    return { total, completed, remaining: total - completed, percent: total ? Math.round((completed / total) * 100) : 0 };
  };

  const camps = queryAll("SELECT * FROM camps WHERE owner_id=? ORDER BY created_at DESC", [userId]).map((c) => {
    const row = queryOne("SELECT COUNT(*) as total, COALESCE(SUM(watched),0) as watched FROM camp_videos WHERE camp_id=?", [c.id]);
    const total = Number(row?.total || 0);
    const watched = Number(row?.watched || 0);
    return { ...c, total_videos: total, completed_videos: watched, progress: total ? Math.round((watched / total) * 100) : 0 };
  });

  const campByExam = (examType: string) => {
    const list = camps.filter((c) => c.exam_type === examType);
    const total = list.reduce((a, c) => a + c.total_videos, 0);
    const watched = list.reduce((a, c) => a + c.completed_videos, 0);
    return { percent: total ? Math.round((watched / total) * 100) : 0, total_videos: total, completed_videos: watched, camp_count: list.length };
  };

  const exams = examRows(userId);
  const lastByExam = (examType: string) => exams.find((e) => e.exam_type === examType)?.total_net ?? null;

  const recentActivity = queryAll(`
    SELECT * FROM (
      SELECT 'task' as kind, t.id as id, t.title as title, COALESCE(t.subject,'') as subtitle, COALESCE(t.updated_at,'') as at
        FROM tasks t WHERE t.owner_id=?
      UNION ALL
      SELECT 'video', v.id, v.title, c.name || CASE WHEN v.watched=1 THEN ' • izlendi' ELSE '' END, COALESCE(v.watched_at, v.updated_at)
        FROM camp_videos v JOIN camps c ON c.id=v.camp_id WHERE c.owner_id=?
      UNION ALL
      SELECT 'topic', t.id, t.name, s.name || ' • ' || p.status, p.updated_at
        FROM topic_progress p JOIN topics t ON t.id=p.topic_id JOIN subjects s ON s.id=t.subject_id
        WHERE p.user_id=? AND (p.status<>'not_started' OR p.questions_done>0 OR p.review_done=1)
      UNION ALL
      SELECT 'exam', e.id, e.name, e.exam_type, e.created_at FROM exams e WHERE e.owner_id=?
    ) ORDER BY at DESC LIMIT 10`, [userId, userId, userId, userId]);

  return {
    tyt: { ...byExam("TYT"), camp: campByExam("TYT"), last_net: lastByExam("TYT") },
    ayt: { ...byExam("AYT"), camp: campByExam("AYT"), last_net: lastByExam("AYT") },
    subjectProgress,
    camps,
    exams,
    recentActivity,
  };
}

export function studentAssignments(studentId: string) {
  return queryAll(`SELECT s.*, a.title, a.description, a.due_at, a.priority, a.group_id, g.name as group_name
    FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id
    JOIN groups g ON g.id=a.group_id WHERE s.student_id=? ORDER BY a.created_at DESC`, [studentId]);
}
