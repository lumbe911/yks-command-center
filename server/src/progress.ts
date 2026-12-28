import { execute, id, nowIso, queryOne } from "./db";

function defaults() {
  return {
    status: "not_started", status_source: "manual", auto_complete: 0, video_required: 1,
    question_target: 0, questions_done: 0, review_required: 0, review_done: 0,
    notes: null as string | null, completed_at: null as string | null,
  };
}

export function progressFor(userId: string, topicId: string): any | undefined {
  if (!userId || !topicId) return undefined;
  return queryOne("SELECT * FROM topic_progress WHERE user_id=? AND topic_id=?", [userId, topicId]);
}

export function ensureProgress(userId: string, topicId: string): any {
  const existing = progressFor(userId, topicId);
  if (existing) return existing;
  execute("INSERT INTO topic_progress(id,user_id,topic_id,updated_at) VALUES(?,?,?,?)", [id("tp"), userId, topicId, nowIso()]);
  return progressFor(userId, topicId);
}

export function topicVideoStats(topicId: string) {
  const row = queryOne("SELECT COUNT(*) as total, COALESCE(SUM(watched),0) as watched FROM camp_videos WHERE topic_id=?", [topicId]);
  return { total: Number(row?.total || 0), watched: Number(row?.watched || 0) };
}

export function topicView(topic: any, userId: string) {
  const p = progressFor(userId, topic.id) || { ...defaults(), topic_id: topic.id };
  const videos = topicVideoStats(topic.id);
  const questionTarget = Number(p.question_target || 0);
  const questionsDone = Number(p.questions_done || 0);
  const reviewRequired = Number(p.review_required || 0) === 1;
  const reviewDone = Number(p.review_done || 0) === 1;
  const videoOk = !Number(p.video_required || 0) || videos.total === 0 || videos.watched === videos.total;
  const questionOk = questionTarget <= 0 || questionsDone >= questionTarget;
  const reviewOk = !reviewRequired || reviewDone;
  const hasCriteria = videos.total > 0 || questionTarget > 0 || reviewRequired;
  const criteriaMet = hasCriteria && videoOk && questionOk && reviewOk;

  const parts: number[] = [];
  if (videos.total > 0) parts.push(videos.watched / videos.total);
  if (questionTarget > 0) parts.push(Math.min(1, questionsDone / questionTarget));
  if (reviewRequired) parts.push(reviewDone ? 1 : 0);
  const progress = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0;

  return {
    ...topic,
    status: p.status,
    status_source: p.status_source,
    auto_complete: Number(p.auto_complete || 0),
    video_required: Number(p.video_required || 0),
    question_target: questionTarget,
    questions_done: questionsDone,
    review_required: reviewRequired ? 1 : 0,
    review_done: reviewDone ? 1 : 0,
    notes: p.notes ?? null,
    completed_at: p.completed_at ?? null,
    video_total: videos.total,
    video_watched: videos.watched,
    criteria_met: criteriaMet ? 1 : 0,
    progress,
    effective_status: criteriaMet ? "completed" : p.status,
  };
}

export function refreshTopicStatus(topicId: string | null | undefined, userId: string | null | undefined): any | null {
  if (!topicId || !userId) return null;
  const topic = queryOne("SELECT * FROM topics WHERE id=?", [topicId]);
  if (!topic) return null;
  const p = progressFor(userId, topicId);
  if (!p) return null;
  if (Number(p.auto_complete || 0) !== 1) return p;
  if (p.status === "repeat") return p;

  const view = topicView(topic, userId);
  const anyActivity = view.video_watched > 0 || view.questions_done > 0 || view.review_done === 1;
  let next = String(p.status);
  if (view.criteria_met) next = "completed";
  else if (anyActivity) next = "in_progress";
  else if (next === "completed" || next === "in_progress") next = "not_started";

  if (next !== p.status) {
    const completedAt = next === "completed" ? (p.completed_at || nowIso()) : null;
    execute("UPDATE topic_progress SET status=?, completed_at=?, updated_at=? WHERE id=?", [next, completedAt, nowIso(), p.id]);
  }
  return progressFor(userId, topicId);
}
