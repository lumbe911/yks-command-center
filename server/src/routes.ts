import { Router } from "express";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { attachmentView, duplicateAttachmentFile, parseAttachment, removeAttachmentFile, safeLink, UPLOAD_DIR } from "./attachments";
import { queryAll, queryOne, execute, transaction, id, nowIso, legacyTopicKey } from "./db";
import { generatePlanSuggestion, analyzeSystem, interpretCommand, dailyGuidance } from "./ai";
import { importYouTube, youtubeStatus } from "./youtube";
import { matchTopicByTitle } from "./topic-match";
import { ensureProgress, refreshTopicStatus, topicView } from "./progress";
import { addDayStr, dayRangeIso, localDateStr } from "./dates";
import { currentUser, onlineReadiness, attachUser, createSession, hashPassword, verifyPassword, publicUser, bearerToken, tokenHash, appMode, isAdminUser, sessionUser } from "./auth";
import { isApprovedTeacher, teacherGroups, teacherGroup, teacherStudent, academicSnapshot, studentAssignments } from "./teacher";

export const router = Router();

// Her istekte Bearer oturum belirtecini çözer (yoksa yerel kullanıcı geçerli olur).
router.use(attachUser);

// Online modda oturumsuz hiçbir veri/ işlem uçuna izin verilmez; giriş/kayıt zorunlu.
const PUBLIC_ONLINE = new Set(["/auth/login", "/auth/register", "/auth/me", "/auth/logout", "/classroom/status"]);
router.use((req: any, res: any, next: any) => {
  if (appMode() === "online" && !req.user) {
    // PDF indirme bağlantıları oturum belirtecini query ile taşır (tarayıcı <a> etiketi header gönderemez).
    const qtok = typeof req.query?.token === "string" ? req.query.token : null;
    if (qtok && req.path.startsWith("/attachments/")) req.user = sessionUser(qtok);
    if (!req.user && !PUBLIC_ONLINE.has(req.path)) return bad(res, "Giriş yapmalısın", 401);
  }
  next();
});

function ok(res: any, data: any) { return res.json(data); }
function bad(res: any, msg: string, code = 400) { return res.status(code).json({ error: msg }); }

// Etkin kullanıcı: oturum varsa hesap, yoksa cihazın yerel kullanıcısı.
function uid(req: any): string { return currentUser(req)?.id || "usr_local"; }

class HttpError extends Error {
  code: number;
  constructor(code: number, msg: string) { super(msg); this.code = code; }
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues.map(i => i.message).join(", ");
    throw new HttpError(400, msg);
  }
  return r.data;
}

const ah = (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch(next);

const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
function timeMinutes(t: string) { const [h, m] = t.split(":").map(Number); return h * 60 + m; }
function dayStr(d: Date) { return localDateStr(d); }

// ---------- BULK DELETE (settings) ----------
// Yalnızca istek sahibinin verisi silinir.
router.delete("/camps", ah((req: any, res: any) => {
  const owner = uid(req);
  transaction(() => {
    execute("DELETE FROM camp_videos WHERE camp_id IN (SELECT id FROM camps WHERE owner_id=?)", [owner]);
    execute("DELETE FROM camps WHERE owner_id=?", [owner]);
  });
  ok(res, { ok: true });
}));
router.delete("/tasks", ah((req: any, res: any) => { execute("DELETE FROM tasks WHERE owner_id=?", [uid(req)]); ok(res, { ok: true }); }));
router.delete("/exams", ah((req: any, res: any) => {
  const owner = uid(req);
  transaction(() => {
    execute("DELETE FROM exam_scores WHERE exam_id IN (SELECT id FROM exams WHERE owner_id=?)", [owner]);
    execute("DELETE FROM exams WHERE owner_id=?", [owner]);
  });
  ok(res, { ok: true });
}));
router.delete("/subjects", ah((req: any, res: any) => {
  if (req.user && !isAdminUser(req.user)) return bad(res, "Müfredatı silmek için yönetici olmalısın", 403);
  transaction(() => {
    execute("DELETE FROM subtopics");
    execute("DELETE FROM topics");
    execute("DELETE FROM units");
    execute("DELETE FROM subjects");
    execute("DELETE FROM topic_progress");
    // Sıfırdan başlanabilsin: müfredat sürümü bir sonraki açılışta yeniden uygulanır.
    execute("DELETE FROM curriculum_meta");
  });
  ok(res, { ok: true });
}));
router.delete("/notices", ah((_req: any, res: any) => { execute("DELETE FROM migration_notices"); ok(res, { ok: true }); }));
router.delete("/timetable", ah((req: any, res: any) => { execute("DELETE FROM timetable WHERE owner_id=?", [uid(req)]); ok(res, { ok: true }); }));
router.delete("/performance", ah((req: any, res: any) => { execute("DELETE FROM daily_performance WHERE owner_id=?", [uid(req)]); ok(res, { ok: true }); }));
router.delete("/schedule-files", ah((req: any, res: any) => { execute("DELETE FROM schedule_files WHERE owner_id=?", [uid(req)]); ok(res, { ok: true }); }));
router.delete("/settings", ah((req: any, res: any) => {
  execute("DELETE FROM settings WHERE owner_id=?", [uid(req)]);
  ok(res, { ok: true });
}));

// ---------- SETTINGS ----------
router.get("/settings", ah((req: any, res: any) => {
  const rows = queryAll("SELECT key, value FROM settings WHERE owner_id=?", [uid(req)]);
  const obj: Record<string, string> = {};
  for (const r of rows) obj[r.key] = r.value;
  ok(res, obj);
}));

router.put("/settings", ah((req: any, res: any) => {
  const body = parse(z.record(z.string(), z.string()), req.body || {});
  const secretKeys = Object.keys(body).filter((k) => /api[_-]?key|token|secret/i.test(k));
  if (secretKeys.length) throw new HttpError(400, "API anahtarları güvenlik için ayarlardan kaydedilemez. Sunucu ortam değişkenlerini kullan.");
  transaction(() => {
    for (const [k, v] of Object.entries(body)) {
      execute("INSERT INTO settings(owner_id,key,value) VALUES(?,?,?) ON CONFLICT(owner_id,key) DO UPDATE SET value=excluded.value", [uid(req), k, v]);
    }
  });
  ok(res, { ok: true });
}));

// ---------- MIGRATION NOTICES ----------
router.get("/notices", ah((_req: any, res: any) => {
  ok(res, queryAll("SELECT * FROM migration_notices ORDER BY created_at DESC"));
}));
router.delete("/notices/:id", ah((req: any, res: any) => {
  execute("DELETE FROM migration_notices WHERE id=?", [req.params.id]);
  ok(res, { ok: true });
}));

// ---------- CURRICULUM / SUBJECTS / TOPICS ----------
function subjectTree(subjectId: string, userId: string) {
  const units = queryAll("SELECT * FROM units WHERE subject_id=? ORDER BY order_index,name", [subjectId]);
  return units.map((u) => {
    const topics = queryAll("SELECT * FROM topics WHERE unit_id=? AND COALESCE(archived,0)=0 ORDER BY order_index,name", [u.id]).map((t) => topicView(t, userId));
    return {
      ...u,
      topics: topics.map((t) => ({
        ...t,
        subtopics: queryAll("SELECT * FROM subtopics WHERE topic_id=? ORDER BY order_index,name", [t.id]),
      })),
    };
  });
}

router.get("/subjects", ah((req: any, res: any) => {
  const includeArchived = req.query.include_archived === "1" || req.query.include_archived === "true";
  const userId = uid(req);
  const subjects = queryAll("SELECT * FROM subjects ORDER BY exam_type, order_index, name");
  const topics = queryAll("SELECT * FROM topics WHERE COALESCE(archived,0)=0 ORDER BY subject_id, order_index, name").map((t) => topicView(t, userId));
  const bySub: Record<string, any[]> = {};
  for (const t of topics) (bySub[t.subject_id] ||= []).push(t);
  const result = subjects.map(s => ({
    ...s,
    topics: bySub[s.id] || [],
    units: subjectTree(s.id, userId),
    archived_topics: includeArchived
      ? queryAll("SELECT * FROM topics WHERE subject_id=? AND archived=1 ORDER BY order_index, name", [s.id]).map((t) => topicView(t, userId))
      : undefined,
    progress: (() => {
      const ts = bySub[s.id] || [];
      if (ts.length === 0) return 0;
      const done = ts.filter(x => x.effective_status === "completed").length;
      return Math.round((done / ts.length) * 100);
    })(),
  }));
  ok(res, result);
}));

router.get("/curriculum", ah((req: any, res: any) => {
  const { exam_type, grade } = req.query as any;
  const conds: string[] = [];
  const params: any[] = [];
  if (exam_type) { conds.push("exam_type=?"); params.push(exam_type); }
  if (grade) { conds.push("(grade_level LIKE ? OR grade LIKE ?)"); params.push(`%${grade}%`, `%${grade}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const subjects = queryAll(`SELECT * FROM subjects ${where} ORDER BY exam_type, order_index, name`, params);
  const userId = uid(req);
  ok(res, subjects.map((s) => ({ ...s, units: subjectTree(s.id, userId) })));
}));

router.post("/subjects", ah((req: any, res: any) => {
  const b = parse(z.object({
    exam_type: z.enum(["TYT", "AYT"]),
    name: z.string().min(1),
    color: z.string().optional(),
    grade_level: z.string().optional().nullable(),
  }), req.body);
  const sid = id("sub");
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM subjects WHERE exam_type=?", [b.exam_type])?.m ?? -1;
  execute("INSERT INTO subjects(id,exam_type,name,color,order_index,grade_level,curriculum_version) VALUES(?,?,?,?,?,?,?)",
    [sid, b.exam_type, b.name, b.color || "#a78bfa", Number(max) + 1, b.grade_level || (b.exam_type === "AYT" ? "11-12" : "9-10"), "custom"]);
  const uid = id("unit");
  const now = nowIso();
  execute("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
    [uid, sid, "Genel", null, b.exam_type, 0, null, now, now]);
  ok(res, queryOne("SELECT * FROM subjects WHERE id=?", [sid]));
}));

router.delete("/subjects/:id", ah((req: any, res: any) => {
  if (!requireCurriculumAdmin(req, res)) return;
  transaction(() => {
    execute("DELETE FROM subtopics WHERE topic_id IN (SELECT id FROM topics WHERE subject_id=?)", [req.params.id]);
    execute("DELETE FROM topics WHERE subject_id=?", [req.params.id]);
    execute("DELETE FROM units WHERE subject_id=?", [req.params.id]);
    execute("DELETE FROM subjects WHERE id=?", [req.params.id]);
  });
  ok(res, { ok: true });
}));

router.post("/topics", ah((req: any, res: any) => {
  const b = parse(z.object({
    subject_id: z.string(),
    name: z.string().min(1),
    unit_id: z.string().optional().nullable(),
    grade: z.string().optional().nullable(),
    exam_type: z.enum(["TYT", "AYT"]).optional().nullable(),
  }), req.body);
  const sub = queryOne("SELECT * FROM subjects WHERE id=?", [b.subject_id]);
  if (!sub) return bad(res, "Ders bulunamadı", 404);
  let unitId = b.unit_id || null;
  if (unitId && !queryOne("SELECT id FROM units WHERE id=? AND subject_id=?", [unitId, b.subject_id])) return bad(res, "Ünite bu derse ait değil", 400);
  if (!unitId) {
    unitId = queryOne("SELECT id FROM units WHERE subject_id=? ORDER BY order_index LIMIT 1", [b.subject_id])?.id || null;
    if (!unitId) {
      unitId = id("unit");
      const now = nowIso();
      execute("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
        [unitId, b.subject_id, "Genel", null, sub.exam_type, 0, null, now, now]);
    }
  }
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM topics WHERE subject_id=?", [b.subject_id])?.m ?? -1;
  const tid = id("top");
  const exam = b.exam_type || sub.exam_type;
  const grade = b.grade || (exam === "AYT" ? "11-12" : "9-10");
  execute(`INSERT INTO topics(id,subject_id,name,status,order_index,notes,updated_at,unit_id,grade,exam_type,legacy_key,status_source)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    [tid, b.subject_id, b.name, "not_started", Number(max) + 1, null, nowIso(), unitId, grade, exam,
      legacyTopicKey(exam, sub.name, b.name), "manual"]);
  const userId = uid(req);
  ensureProgress(userId, tid);
  ok(res, topicView(queryOne("SELECT * FROM topics WHERE id=?", [tid]), userId));
}));

router.patch("/topics/:id", ah((req: any, res: any) => {
  const b = parse(z.object({
    status: z.enum(["not_started", "in_progress", "completed", "repeat"]).optional(),
    name: z.string().min(1).optional(),
    notes: z.string().nullable().optional(),
    unit_id: z.string().nullable().optional(),
    grade: z.string().nullable().optional(),
    exam_type: z.enum(["TYT", "AYT"]).nullable().optional(),
    auto_complete: z.boolean().optional(),
    video_required: z.boolean().optional(),
    question_target: z.number().int().nonnegative().optional(),
    questions_done: z.number().int().nonnegative().optional(),
    review_required: z.boolean().optional(),
    review_done: z.boolean().optional(),
    archived: z.boolean().optional(),
  }), req.body);
  const t = queryOne("SELECT * FROM topics WHERE id=?", [req.params.id]);
  if (!t) return bad(res, "Konu bulunamadı", 404);
  if (b.unit_id && !queryOne("SELECT id FROM units WHERE id=? AND subject_id=?", [b.unit_id, t.subject_id])) return bad(res, "Ünite bu derse ait değil", 400);
  const userId = uid(req);
  const p = ensureProgress(userId, t.id);

  // Müfredat alanları ortak, ilerleme alanları kullanıcıya özeldir.
  execute("UPDATE topics SET name=?, unit_id=?, grade=?, exam_type=?, archived=?, updated_at=? WHERE id=?",
    [b.name ?? t.name, b.unit_id === undefined ? t.unit_id : b.unit_id, b.grade === undefined ? t.grade : b.grade,
      b.exam_type === undefined ? t.exam_type : b.exam_type,
      b.archived === undefined ? Number(t.archived || 0) : (b.archived ? 1 : 0), nowIso(), t.id]);

  const status = b.status ?? p.status;
  const manual = b.status !== undefined;
  const autoComplete = b.auto_complete === undefined ? (manual ? false : Number(p.auto_complete || 0) === 1) : b.auto_complete;
  const fields: Record<string, any> = {
    status,
    status_source: manual ? "manual" : String(p.status_source || "manual"),
    auto_complete: autoComplete ? 1 : 0,
    video_required: b.video_required === undefined ? Number(p.video_required || 0) : (b.video_required ? 1 : 0),
    question_target: b.question_target ?? Number(p.question_target || 0),
    questions_done: b.questions_done ?? Number(p.questions_done || 0),
    review_required: b.review_required === undefined ? Number(p.review_required || 0) : (b.review_required ? 1 : 0),
    review_done: b.review_done === undefined ? Number(p.review_done || 0) : (b.review_done ? 1 : 0),
    notes: b.notes === undefined ? p.notes : b.notes,
    completed_at: status === "completed" ? (p.completed_at || nowIso()) : null,
    updated_at: nowIso(),
  };
  const keys = Object.keys(fields);
  execute(`UPDATE topic_progress SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`, [...keys.map((k) => fields[k]), p.id]);
  if (!manual && autoComplete) refreshTopicStatus(t.id, userId);
  ok(res, topicView(queryOne("SELECT * FROM topics WHERE id=?", [t.id]), userId));
}));

router.delete("/topics/:id", ah((req: any, res: any) => {
  if (!requireCurriculumAdmin(req, res)) return;
  transaction(() => {
    execute("DELETE FROM subtopics WHERE topic_id=?", [req.params.id]);
    execute("DELETE FROM topics WHERE id=?", [req.params.id]);
  });
  ok(res, { ok: true });
}));

router.get("/topics/:id/videos", ah((req: any, res: any) => {
  ok(res, queryAll(`SELECT v.*, c.name as camp_name FROM camp_videos v JOIN camps c ON c.id=v.camp_id WHERE v.topic_id=? AND c.owner_id=? ORDER BY v.order_index`, [req.params.id, uid(req)]));
}));

// ---------- UNITS / SUBTOPICS ----------
router.get("/units", ah((req: any, res: any) => {
  const subjectId = req.query.subject_id as string | undefined;
  ok(res, subjectId ? queryAll("SELECT * FROM units WHERE subject_id=? ORDER BY order_index,name", [subjectId]) : queryAll("SELECT * FROM units ORDER BY subject_id,order_index,name"));
}));

router.post("/units", ah((req: any, res: any) => {
  const b = parse(z.object({ subject_id: z.string(), name: z.string().min(1), grade: z.string().optional().nullable(), exam_type: z.enum(["TYT","AYT"]).optional().nullable() }), req.body);
  if (!queryOne("SELECT id FROM subjects WHERE id=?", [b.subject_id])) return bad(res, "Ders bulunamadı", 404);
  const sub = queryOne("SELECT exam_type FROM subjects WHERE id=?", [b.subject_id]);
  const uid = id("unit");
  const now = nowIso();
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM units WHERE subject_id=?", [b.subject_id])?.m ?? -1;
  execute("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
    [uid, b.subject_id, b.name, b.grade || null, b.exam_type || sub.exam_type, Number(max) + 1, null, now, now]);
  ok(res, queryOne("SELECT * FROM units WHERE id=?", [uid]));
}));

router.put("/units/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM units WHERE id=?", [req.params.id]);
  if (!existing) return bad(res, "Ünite bulunamadı", 404);
  const b = parse(z.object({ name: z.string().min(1).optional(), grade: z.string().nullable().optional(), exam_type: z.enum(["TYT","AYT"]).nullable().optional(), order_index: z.number().int().optional() }), req.body);
  const merged = { ...existing, ...b };
  execute("UPDATE units SET name=?,grade=?,exam_type=?,order_index=?,updated_at=? WHERE id=?",
    [merged.name, merged.grade ?? null, merged.exam_type ?? null, merged.order_index ?? existing.order_index, nowIso(), req.params.id]);
  ok(res, queryOne("SELECT * FROM units WHERE id=?", [req.params.id]));
}));

router.delete("/units/:id", ah((req: any, res: any) => {
  if (!requireCurriculumAdmin(req, res)) return;
  execute("DELETE FROM units WHERE id=?", [req.params.id]);
  ok(res, { ok: true });
}));

router.get("/subtopics", ah((req: any, res: any) => {
  const topicId = req.query.topic_id as string | undefined;
  ok(res, topicId ? queryAll("SELECT * FROM subtopics WHERE topic_id=? ORDER BY order_index,name", [topicId]) : queryAll("SELECT * FROM subtopics ORDER BY topic_id,order_index,name"));
}));

router.post("/subtopics", ah((req: any, res: any) => {
  const b = parse(z.object({ topic_id: z.string(), name: z.string().min(1) }), req.body);
  if (!queryOne("SELECT id FROM topics WHERE id=?", [b.topic_id])) return bad(res, "Konu bulunamadı", 404);
  const sid = id("subtopic");
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM subtopics WHERE topic_id=?", [b.topic_id])?.m ?? -1;
  execute("INSERT INTO subtopics(id,topic_id,name,order_index,notes,updated_at) VALUES(?,?,?,?,?,?)", [sid, b.topic_id, b.name, Number(max) + 1, null, nowIso()]);
  ok(res, queryOne("SELECT * FROM subtopics WHERE id=?", [sid]));
}));

router.patch("/subtopics/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM subtopics WHERE id=?", [req.params.id]);
  if (!existing) return bad(res, "Alt konu bulunamadı", 404);
  const b = parse(z.object({ name: z.string().min(1).optional(), notes: z.string().nullable().optional(), order_index: z.number().int().optional() }), req.body);
  execute("UPDATE subtopics SET name=?,notes=?,order_index=?,updated_at=? WHERE id=?",
    [b.name ?? existing.name, b.notes === undefined ? existing.notes : b.notes, b.order_index ?? existing.order_index, nowIso(), req.params.id]);
  ok(res, queryOne("SELECT * FROM subtopics WHERE id=?", [req.params.id]));
}));

router.delete("/subtopics/:id", ah((req: any, res: any) => {
  if (!requireCurriculumAdmin(req, res)) return;
  execute("DELETE FROM subtopics WHERE id=?", [req.params.id]);
  ok(res, { ok: true });
}));

// ---------- YOUTUBE ----------
router.get("/youtube/status", ah((_req: any, res: any) => { ok(res, youtubeStatus()); }));

router.post("/youtube/preview", ah(async (req: any, res: any) => {
  const b = parse(z.object({ url: z.string().min(1) }), req.body);
  try {
    ok(res, await importYouTube(b.url));
  } catch (e) {
    return bad(res, e instanceof Error ? e.message : "Bağlantı içe aktarılamadı", 422);
  }
}));

// ---------- CAMPS ----------
function campWithStats(c: any) {
  const videos = queryAll(`SELECT v.*, t.name as topic_name FROM camp_videos v LEFT JOIN topics t ON t.id=v.topic_id WHERE v.camp_id=? ORDER BY v.order_index, v.created_at`, [c.id]);
  const total = videos.length;
  const done = videos.filter((v: any) => Number(v.watched) === 1).length;
  const progress = total === 0 ? 0 : Math.round((done / total) * 100);
  const cover = videos.find((v: any) => v.thumbnail_url || v.youtube_video_id);
  return {
    ...c,
    total_videos: total,
    completed_videos: done,
    progress,
    cover_thumbnail_url: cover ? (cover.thumbnail_url || `https://i.ytimg.com/vi/${cover.youtube_video_id}/mqdefault.jpg`) : null,
    cover_video_title: cover?.title || null,
    cover_video_id: cover?.youtube_video_id || null,
    videos,
  };
}

function resolveSubjectId(name: string, examType: string): string | null {
  const exact = queryOne("SELECT id FROM subjects WHERE name=? AND exam_type=? ORDER BY order_index LIMIT 1", [name, examType]);
  if (exact) return exact.id;
  const partial = queryOne("SELECT id FROM subjects WHERE exam_type=? AND (name LIKE ? OR ? LIKE '%'||name||'%') ORDER BY order_index LIMIT 1", [examType, `%${name}%`, name]);
  return partial?.id || null;
}

function insertImportedVideo(camp: any, video: any, opts: { topic_id?: string | null; planned_date?: string | null; priority?: string; startOrder: number }) {
  let topicId = opts.topic_id || null;
  let confidence: number | null = null;
  let reason = "Kullanıcı seçimi";
  if (!topicId) {
    const match = matchTopicByTitle(video.title, camp.subject, camp.exam_type);
    if (match) {
      topicId = match.topic_id;
      confidence = match.confidence;
      reason = match.reason;
      // Eşleşen konuyu kamp sahibinin video ilerlemesine aç; mevcut durum korunur.
      const owner = camp.owner_id || "usr_local";
      ensureProgress(owner, topicId);
      execute("UPDATE topic_progress SET auto_complete=1, status_source='auto' WHERE user_id=? AND topic_id=?", [owner, topicId]);
    }
  }
  const vid = id("vid");
  const now = nowIso();
  execute(`INSERT INTO camp_videos(id,camp_id,title,youtube_url,youtube_video_id,thumbnail_url,duration_minutes,watched,planned_date,priority,topic_id,order_index,notes,created_at,updated_at,import_source,topic_confidence,topic_manual)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [vid, camp.id, video.title, video.youtube_url || null, video.youtube_video_id || null, video.thumbnail_url || null,
      video.duration_minutes ?? null, 0, opts.planned_date || null, opts.priority || "medium", topicId,
      opts.startOrder, reason, now, now, "youtube", confidence, topicId && opts.topic_id ? 1 : 0]);
  return queryOne("SELECT * FROM camp_videos WHERE id=?", [vid]);
}

// Sahiplik kontrolü: her hesap yalnızca kendi kamp/videolarına erişir.
function ownedCamp(req: any, res: any, campId: string): any | null {
  const camp = queryOne("SELECT * FROM camps WHERE id=?", [campId]);
  if (!camp) { bad(res, "Kamp bulunamadı", 404); return null; }
  if (String(camp.owner_id || "") !== uid(req)) { bad(res, "Bu kampa erişimin yok", 403); return null; }
  return camp;
}

function ownedVideo(req: any, res: any, videoId: string): any | null {
  const video = queryOne("SELECT * FROM camp_videos WHERE id=?", [videoId]);
  if (!video) { bad(res, "Video bulunamadı", 404); return null; }
  const camp = queryOne("SELECT * FROM camps WHERE id=?", [video.camp_id]);
  if (!camp || String(camp.owner_id || "") !== uid(req)) { bad(res, "Bu videoya erişimin yok", 403); return null; }
  return video;
}

router.get("/camps", ah((req: any, res: any) => {
  const camps = queryAll("SELECT * FROM camps WHERE owner_id=? ORDER BY created_at DESC", [uid(req)]);
  ok(res, camps.map(c => {
    const v = campWithStats(c);
    const { videos, ...rest } = v;
    return rest;
  }));
}));

router.post("/camps", ah(async (req: any, res: any) => {
  const b = parse(z.object({
    name: z.string().min(1),
    subject: z.string().min(1),
    subject_id: z.string().optional().nullable(),
    exam_type: z.enum(["TYT", "AYT"]).default("TYT"),
    description: z.string().optional().nullable(),
    start_date: z.string().optional().nullable(),
    target_end_date: z.string().optional().nullable(),
    status: z.enum(["active", "paused", "completed", "archived"]).default("active"),
    color: z.string().optional().nullable(),
    youtube_url: z.string().optional().nullable(),
  }), req.body);

  let imported: any = null;
  if (b.youtube_url) {
    try { imported = await importYouTube(b.youtube_url); }
    catch (e) { return bad(res, `Video içe aktarılamadı: ${e instanceof Error ? e.message : e}`, 422); }
  }

  const cid = id("camp");
  const now = nowIso();
  const inserted: any[] = [];
  transaction(() => {
    const subjectId = b.subject_id || resolveSubjectId(b.subject, b.exam_type || "TYT");
    execute(`INSERT INTO camps(id,name,subject,exam_type,description,start_date,target_end_date,status,color,created_at,updated_at,subject_id,owner_id)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [cid, b.name, b.subject, b.exam_type, b.description || null, b.start_date || null, b.target_end_date || null,
        b.status, b.color || null, now, now, subjectId, uid(req)]);
    const camp = queryOne("SELECT * FROM camps WHERE id=?", [cid]);
    if (imported) {
      for (const v of imported.videos) inserted.push(insertImportedVideo(camp, v, { startOrder: v.order_index }));
    }
  });
  const camp = campWithStats(queryOne("SELECT * FROM camps WHERE id=?", [cid]));
  ok(res, {
    ...camp,
    import: imported ? {
      source: imported.source,
      kind: imported.kind,
      playlist_title: imported.playlist_title || null,
      warnings: imported.warnings,
      imported: inserted.length,
      total_found: imported.videos.length,
    } : null,
  });
}));

router.get("/camps/:id", ah((req: any, res: any) => {
  const c = ownedCamp(req, res, req.params.id);
  if (!c) return;
  ok(res, campWithStats(c));
}));

router.put("/camps/:id", ah((req: any, res: any) => {
  const existing = ownedCamp(req, res, req.params.id);
  if (!existing) return;
  const b = parse(z.object({
    name: z.string().min(1).optional(),
    subject: z.string().min(1).optional(),
    subject_id: z.string().optional().nullable(),
    exam_type: z.enum(["TYT", "AYT"]).optional(),
    description: z.string().optional().nullable(),
    start_date: z.string().optional().nullable(),
    target_end_date: z.string().optional().nullable(),
    status: z.enum(["active", "paused", "completed", "archived"]).optional(),
    color: z.string().optional().nullable(),
  }), req.body);
  const merged = { ...existing, ...b, updated_at: nowIso() };
  const subjectId = b.subject_id === undefined ? existing.subject_id : b.subject_id;
  execute(`UPDATE camps SET name=?,subject=?,exam_type=?,description=?,start_date=?,target_end_date=?,status=?,color=?,updated_at=?,subject_id=? WHERE id=?`,
    [merged.name, merged.subject, merged.exam_type, merged.description ?? null, merged.start_date ?? null, merged.target_end_date ?? null,
      merged.status, merged.color ?? null, merged.updated_at, subjectId, req.params.id]);
  ok(res, campWithStats(queryOne("SELECT * FROM camps WHERE id=?", [req.params.id])));
}));

router.delete("/camps/:id", ah((req: any, res: any) => {
  if (!ownedCamp(req, res, req.params.id)) return;
  execute("DELETE FROM camps WHERE id=?", [req.params.id]);
  ok(res, { ok: true });
}));

// ---------- CAMP VIDEOS ----------
router.post("/camps/:id/videos", ah((req: any, res: any) => {
  const camp = ownedCamp(req, res, req.params.id);
  if (!camp) return;
  const b = parse(z.object({
    title: z.string().min(1),
    youtube_url: z.string().optional().nullable(),
    duration_minutes: z.number().int().nonnegative().optional().nullable(),
    planned_date: z.string().optional().nullable(),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
    topic_id: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
  }), req.body);
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM camp_videos WHERE camp_id=?", [req.params.id])?.m ?? -1;
  const match = b.topic_id ? null : matchTopicByTitle(b.title, camp.subject, camp.exam_type);
  if (match) {
    ensureProgress(camp.owner_id || uid(req), match.topic_id);
    execute("UPDATE topic_progress SET auto_complete=1, status_source='auto' WHERE user_id=? AND topic_id=?", [camp.owner_id || uid(req), match.topic_id]);
  }
  const vid = id("vid");
  const now = nowIso();
  const youtubeId = (b.youtube_url || "").match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/)?.[1] || null;
  execute(`INSERT INTO camp_videos(id,camp_id,title,youtube_url,youtube_video_id,thumbnail_url,duration_minutes,watched,planned_date,priority,topic_id,order_index,notes,created_at,updated_at,import_source,topic_confidence,topic_manual)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [vid, req.params.id, b.title, b.youtube_url || null, youtubeId, youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg` : null,
      b.duration_minutes ?? null, 0, b.planned_date || null, b.priority, b.topic_id || match?.topic_id || null, Number(max) + 1,
      match?.reason || null, now, now, "manual", match?.confidence ?? null, b.topic_id ? 1 : 0]);
  ok(res, queryOne("SELECT * FROM camp_videos WHERE id=?", [vid]));
}));

router.post("/camps/:id/videos/import", ah(async (req: any, res: any) => {
  const camp = ownedCamp(req, res, req.params.id);
  if (!camp) return;
  const b = parse(z.object({
    url: z.string().min(1),
    selected: z.array(z.string()).optional(),
    topic_id: z.string().optional().nullable(),
    planned_date: z.string().optional().nullable(),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
  }), req.body);
  let imported: any;
  try { imported = await importYouTube(b.url); }
  catch (e) { return bad(res, `Liste güncellenemedi: ${e instanceof Error ? e.message : e}`, 422); }

  if (b.topic_id && !queryOne("SELECT id FROM topics WHERE id=?", [b.topic_id])) return bad(res, "Seçilen konu bulunamadı", 404);
  const selected = b.selected && b.selected.length ? imported.videos.filter((v: any) => b.selected!.includes(v.youtube_video_id)) : imported.videos;
  const rows: any[] = [];
  let skipped = 0;
  transaction(() => {
    let order = Number(queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM camp_videos WHERE camp_id=?", [camp.id])?.m ?? -1) + 1;
    for (const v of selected) {
      const dup = queryOne("SELECT id FROM camp_videos WHERE camp_id=? AND (youtube_video_id=? OR youtube_url=?)", [camp.id, v.youtube_video_id, v.youtube_url]);
      if (dup) { skipped++; continue; }
      rows.push(insertImportedVideo(camp, v, { topic_id: b.topic_id, planned_date: b.planned_date, priority: b.priority, startOrder: order++ }));
    }
  });
  ok(res, {
    ok: true,
    imported: rows.length,
    skipped,
    source: imported.source,
    warnings: imported.warnings,
    videos: rows,
    message: rows.length
      ? `${rows.length} video içe aktarıldı${skipped ? `, ${skipped} yinelenen atlandı` : ""}.`
      : `Yeni video bulunamadı${skipped ? `; ${skipped} video zaten kamp içinde` : ""}.`,
  });
}));

// Kamp videolarını günlere dağıtır: günde N video, isteğe bağlı hafta sonu atlama.
// Elle tarih verme (PUT /videos/:id) aynen korunur.
router.post("/camps/:id/auto-schedule", ah((req: any, res: any) => {
  const camp = ownedCamp(req, res, req.params.id);
  if (!camp) return;
  const b = parse(z.object({
    videos_per_day: z.number().int().min(1).max(20).default(2),
    start_date: z.string().optional().nullable(),
    skip_weekends: z.boolean().default(false),
    only_unplanned: z.boolean().default(true),
  }), req.body || {});

  const perDay = Number(b.videos_per_day) || 2;
  const all = queryAll("SELECT * FROM camp_videos WHERE camp_id=? ORDER BY order_index, created_at", [camp.id]);
  const candidates = all.filter((v: any) => Number(v.watched) === 0 && (!b.only_unplanned || !v.planned_date));
  if (!candidates.length) {
    return ok(res, { updated: 0, days: [], last_date: null, message: "Dağıtılacak izlenmemiş video yok." });
  }

  let cursor = b.start_date || localDateStr();
  const days: Array<{ date: string; count: number }> = [];
  transaction(() => {
    let i = 0;
    let guard = 0;
    while (i < candidates.length && guard++ < 2000) {
      const dow = new Date(cursor + "T00:00:00").getDay();
      if (b.skip_weekends && (dow === 0 || dow === 6)) { cursor = addDayStr(cursor, 1); continue; }
      const slice = candidates.slice(i, i + perDay);
      for (const v of slice) execute("UPDATE camp_videos SET planned_date=?, updated_at=? WHERE id=?", [cursor, nowIso(), v.id]);
      days.push({ date: cursor, count: slice.length });
      i += slice.length;
      cursor = addDayStr(cursor, 1);
    }
  });
  ok(res, {
    updated: candidates.length, days, last_date: days[days.length - 1]?.date || null,
    message: `${candidates.length} video ${days.length} güne dağıtıldı.`,
  });
}));

// Gecikmiş (planlanan tarihi geçmiş, izlenmemiş) videoları tek tıkla bugüne alır.
// Videoya bağlı bekleyen görevlerin tarihini de aynı gün çeker.
router.post("/videos/overdue-to-today", ah((req: any, res: any) => {
  const owner = uid(req);
  const today = localDateStr();
  const rows = queryAll(`SELECT v.id, v.title
    FROM camp_videos v JOIN camps c ON c.id=v.camp_id
    WHERE c.owner_id=? AND v.watched=0 AND v.planned_date IS NOT NULL AND v.planned_date < ?
    ORDER BY v.planned_date ASC, v.order_index ASC`, [owner, today]);
  if (!rows.length) return ok(res, { updated: 0, date: today, message: "Gecikmiş video yok." });
  const now = nowIso();
  transaction(() => {
    for (const v of rows) {
      execute("UPDATE camp_videos SET planned_date=?, updated_at=? WHERE id=?", [today, now, v.id]);
      execute("UPDATE tasks SET date=?, updated_at=? WHERE source_video_id=? AND owner_id=? AND status='pending'", [today, now, v.id, owner]);
    }
  });
  ok(res, { updated: rows.length, date: today, message: `${rows.length} gecikmiş video bugüne alındı.` });
}));

router.put("/videos/:id", ah((req: any, res: any) => {
  const existing = ownedVideo(req, res, req.params.id);
  if (!existing) return;
  const b = parse(z.object({
    title: z.string().min(1).optional(),
    youtube_url: z.string().optional().nullable(),
    duration_minutes: z.number().int().nonnegative().optional().nullable(),
    planned_date: z.string().optional().nullable(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    topic_id: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    watched: z.boolean().optional(),
    order_index: z.number().int().optional(),
  }), req.body);
  const merged = { ...existing, ...b };
  const watched = b.watched === undefined ? existing.watched : (b.watched ? 1 : 0);
  const watchedAt = watched === 1 ? (existing.watched_at || nowIso()) : null;
  const topicChanged = b.topic_id !== undefined && b.topic_id !== existing.topic_id;
  transaction(() => {
    execute(`UPDATE camp_videos SET title=?,youtube_url=?,duration_minutes=?,planned_date=?,priority=?,topic_id=?,notes=?,watched=?,watched_at=?,order_index=?,updated_at=?,topic_manual=? WHERE id=?`,
      [merged.title, merged.youtube_url ?? null, merged.duration_minutes ?? null, merged.planned_date ?? null, merged.priority,
        merged.topic_id ?? null, merged.notes ?? null, watched, watchedAt, merged.order_index ?? existing.order_index, nowIso(),
        topicChanged ? 1 : existing.topic_manual, req.params.id]);
    if (watched !== Number(existing.watched)) refreshTopicStatus(existing.topic_id, uid(req));
    if (topicChanged) {
      refreshTopicStatus(existing.topic_id, uid(req));
      refreshTopicStatus(merged.topic_id, uid(req));
    }
  });
  ok(res, queryOne("SELECT * FROM camp_videos WHERE id=?", [req.params.id]));
}));

router.patch("/videos/:id/toggle", ah((req: any, res: any) => {
  const v = ownedVideo(req, res, req.params.id);
  if (!v) return;
  const next = Number(v.watched) === 1 ? 0 : 1;
  transaction(() => {
    execute("UPDATE camp_videos SET watched=?,watched_at=?,updated_at=? WHERE id=?", [next, next === 1 ? nowIso() : null, nowIso(), req.params.id]);
    refreshTopicStatus(v.topic_id, uid(req));
  });
  ok(res, queryOne("SELECT * FROM camp_videos WHERE id=?", [req.params.id]));
}));

router.post("/videos/:id/link-topic", ah((req: any, res: any) => {
  const v = ownedVideo(req, res, req.params.id);
  if (!v) return;
  const b = parse(z.object({ topic_id: z.string().nullable() }), req.body);
  if (b.topic_id && !queryOne("SELECT id FROM topics WHERE id=?", [b.topic_id])) return bad(res, "Konu bulunamadı", 404);
  transaction(() => {
    execute("UPDATE camp_videos SET topic_id=?,topic_manual=?,topic_confidence=NULL,updated_at=? WHERE id=?", [b.topic_id, b.topic_id ? 1 : 0, nowIso(), req.params.id]);
    refreshTopicStatus(v.topic_id, uid(req));
    refreshTopicStatus(b.topic_id, uid(req));
  });
  ok(res, queryOne("SELECT * FROM camp_videos WHERE id=?", [req.params.id]));
}));

router.delete("/videos/:id", ah((req: any, res: any) => {
  if (!ownedVideo(req, res, req.params.id)) return;
  execute("DELETE FROM camp_videos WHERE id=?", [req.params.id]);
  ok(res, { ok: true });
}));

router.get("/videos", ah((req: any, res: any) => {
  const { camp_id, subject, watched, planned_date, overdue, topic_id } = req.query as any;
  const conds: string[] = ["c.owner_id=?"];
  const params: any[] = [uid(req)];
  if (camp_id) { conds.push("v.camp_id=?"); params.push(camp_id); }
  if (watched === "1" || watched === "true") conds.push("v.watched=1");
  if (watched === "0" || watched === "false") conds.push("v.watched=0");
  if (planned_date) { conds.push("v.planned_date=?"); params.push(planned_date); }
  if (topic_id) { conds.push("v.topic_id=?"); params.push(topic_id); }
  if (subject) { conds.push("c.subject=?"); params.push(subject); }
  const today = localDateStr();
  if (overdue === "1" || overdue === "true") { conds.push("v.watched=0 AND v.planned_date IS NOT NULL AND v.planned_date < ?"); params.push(today); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = queryAll(`
    SELECT v.*, c.name as camp_name, c.subject as camp_subject, c.color as camp_color, t.name as topic_name
    FROM camp_videos v JOIN camps c ON c.id = v.camp_id
    LEFT JOIN topics t ON t.id=v.topic_id
    ${where}
    ORDER BY CASE WHEN v.planned_date IS NULL THEN 1 ELSE 0 END, v.planned_date, c.name, v.order_index
  `, params);
  ok(res, rows);
}));

// ---------- TASKS ----------
router.get("/tasks", ah((req: any, res: any) => {
  const { date, from, to, status, task_type } = req.query as any;
  const conds: string[] = ["owner_id=?"];
  const params: any[] = [uid(req)];
  if (date) { conds.push("date=?"); params.push(date); }
  if (from) { conds.push("date>=?"); params.push(from); }
  if (to) { conds.push("date<=?"); params.push(to); }
  if (status) { conds.push("status=?"); params.push(status); }
  if (task_type) { conds.push("task_type=?"); params.push(task_type); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = queryAll(`SELECT * FROM tasks ${where} ORDER BY CASE WHEN date IS NULL THEN 1 ELSE 0 END, date, CASE WHEN start_time IS NULL THEN 1 ELSE 0 END, start_time, order_index, created_at`, params);
  ok(res, rows);
}));

router.post("/tasks", ah((req: any, res: any) => {
  const b = parse(z.object({
    title: z.string().min(1),
    subject: z.string().optional().nullable(),
    topic_id: z.string().optional().nullable(),
    camp_id: z.string().optional().nullable(),
    date: z.string().optional().nullable(),
    start_time: z.string().optional().nullable(),
    estimated_minutes: z.number().int().nonnegative().optional().nullable(),
    task_type: z.enum(["video", "question", "review", "exam", "analysis", "general"]).default("general"),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
    description: z.string().optional().nullable(),
    source_video_id: z.string().optional().nullable(),
    source_topic_id: z.string().optional().nullable(),
    source_plan_key: z.string().optional().nullable(),
  }), req.body);
  if (b.source_plan_key) {
    const dup = queryOne("SELECT id FROM tasks WHERE source_plan_key=? AND owner_id=?", [b.source_plan_key, uid(req)]);
    if (dup) return ok(res, queryOne("SELECT * FROM tasks WHERE id=?", [dup.id]));
  }
  const tid = id("task");
  const now = nowIso();
  const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM tasks WHERE date IS ? AND owner_id=?", [b.date || null, uid(req)])?.m ?? -1;
  execute(`INSERT INTO tasks(id,title,subject,topic_id,camp_id,date,start_time,estimated_minutes,task_type,priority,status,description,order_index,completed_at,created_at,updated_at,source_video_id,source_topic_id,source_plan_key,owner_id)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [tid, b.title, b.subject || null, b.topic_id || null, b.camp_id || null, b.date || null, b.start_time || null,
      b.estimated_minutes ?? null, b.task_type, b.priority, "pending", b.description || null, Number(max) + 1, null, now, now,
      b.source_video_id || null, b.source_topic_id || null, b.source_plan_key || null, uid(req)]);
  ok(res, queryOne("SELECT * FROM tasks WHERE id=?", [tid]));
}));

router.put("/tasks/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM tasks WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  if (!existing) return bad(res, "Görev bulunamadı", 404);
  const b = parse(z.object({
    title: z.string().min(1).optional(),
    subject: z.string().optional().nullable(),
    topic_id: z.string().optional().nullable(),
    camp_id: z.string().optional().nullable(),
    date: z.string().optional().nullable(),
    start_time: z.string().optional().nullable(),
    estimated_minutes: z.number().int().nonnegative().optional().nullable(),
    task_type: z.enum(["video", "question", "review", "exam", "analysis", "general"]).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    status: z.enum(["pending", "done", "skipped"]).optional(),
    description: z.string().optional().nullable(),
    order_index: z.number().int().optional(),
  }), req.body);
  const merged = { ...existing, ...b };
  const status = b.status ?? existing.status;
  const completed_at = status === "done" ? (existing.completed_at || nowIso()) : null;
  execute(`UPDATE tasks SET title=?,subject=?,topic_id=?,camp_id=?,date=?,start_time=?,estimated_minutes=?,task_type=?,priority=?,status=?,description=?,order_index=?,completed_at=?,updated_at=? WHERE id=?`,
    [merged.title, merged.subject ?? null, merged.topic_id ?? null, merged.camp_id ?? null, merged.date ?? null, merged.start_time ?? null,
      merged.estimated_minutes ?? null, merged.task_type, merged.priority, status, merged.description ?? null,
      merged.order_index ?? existing.order_index, completed_at, nowIso(), req.params.id]);
  if (existing.assignment_submission_id) {
    const finished = status === "done";
    execute("UPDATE assignment_submissions SET status=?, submitted_at=?, updated_at=? WHERE id=?",
      [finished ? "done" : "accepted", finished ? nowIso() : null, nowIso(), existing.assignment_submission_id]);
  }
  ok(res, queryOne("SELECT * FROM tasks WHERE id=?", [req.params.id]));
}));

router.delete("/tasks/:id", ah((req: any, res: any) => {
  const task = queryOne("SELECT * FROM tasks WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  if (!task) return bad(res, "Görev bulunamadı", 404);
  transaction(() => {
    execute("DELETE FROM tasks WHERE id=?", [req.params.id]);
    if (task?.assignment_submission_id) {
      execute("UPDATE assignment_submissions SET status='accepted', submitted_at=NULL, updated_at=? WHERE id=?", [nowIso(), task.assignment_submission_id]);
    }
  });
  ok(res, { ok: true });
}));

router.post("/tasks/reorder", ah((req: any, res: any) => {
  const b = parse(z.object({ items: z.array(z.object({ id: z.string(), order_index: z.number().int(), date: z.string().nullable().optional(), start_time: z.string().nullable().optional() })) }), req.body);
  transaction(() => {
    for (const it of b.items) {
      const existing = queryOne("SELECT id, date, start_time FROM tasks WHERE id=? AND owner_id=?", [it.id, uid(req)]);
      if (!existing) continue;
      const date = it.date === undefined ? existing.date : it.date;
      const st = it.start_time === undefined ? existing.start_time : it.start_time;
      execute("UPDATE tasks SET order_index=?, date=?, start_time=?, updated_at=? WHERE id=?", [it.order_index, date, st, nowIso(), it.id]);
    }
  });
  ok(res, { ok: true });
}));

router.post("/tasks/move-incomplete", ah((req: any, res: any) => {
  const b = parse(z.object({ from_date: z.string(), to_date: z.string() }), req.body);
  const rows = queryAll("SELECT id FROM tasks WHERE date=? AND status='pending' AND owner_id=?", [b.from_date, uid(req)]);
  transaction(() => {
    for (const r of rows) execute("UPDATE tasks SET date=?, updated_at=? WHERE id=?", [b.to_date, nowIso(), r.id]);
  });
  ok(res, { moved: rows.length });
}));

// ---------- EXAMS ----------
router.get("/exams", ah((req: any, res: any) => {
  const exams = queryAll("SELECT * FROM exams WHERE owner_id=? ORDER BY date DESC, created_at DESC", [uid(req)]);
  const scores = queryAll("SELECT * FROM exam_scores WHERE exam_id IN (SELECT id FROM exams WHERE owner_id=?)", [uid(req)]);
  const byExam: Record<string, any[]> = {};
  for (const s of scores) (byExam[s.exam_id] ||= []).push(s);
  ok(res, exams.map(e => {
    const sc = byExam[e.id] || [];
    const total = sc.reduce((a: number, x: any) => a + Number(x.net || 0), 0);
    return { ...e, scores: sc, total_net: Math.round(total * 100) / 100 };
  }));
}));

router.post("/exams", ah((req: any, res: any) => {
  const b = parse(z.object({
    exam_type: z.enum(["TYT", "AYT"]),
    name: z.string().min(1),
    date: z.string(),
    notes: z.string().optional().nullable(),
    scores: z.array(z.object({ subject: z.string(), net: z.number() })).default([]),
  }), req.body);
  const eid = id("exam");
  const now = nowIso();
  transaction(() => {
    execute("INSERT INTO exams(id,exam_type,name,date,notes,created_at,owner_id) VALUES(?,?,?,?,?,?,?)", [eid, b.exam_type, b.name, b.date, b.notes || null, now, uid(req)]);
    for (const s of b.scores!) execute("INSERT INTO exam_scores(id,exam_id,subject,net) VALUES(?,?,?,?)", [id("sc"), eid, s.subject, s.net]);
  });
  const exam = queryOne("SELECT * FROM exams WHERE id=?", [eid]);
  const scores = queryAll("SELECT * FROM exam_scores WHERE exam_id=?", [eid]);
  ok(res, { ...exam, scores, total_net: scores.reduce((a: any, x: any) => a + Number(x.net || 0), 0) });
}));

router.put("/exams/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM exams WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  if (!existing) return bad(res, "Deneme bulunamadı", 404);
  const b = parse(z.object({
    exam_type: z.enum(["TYT", "AYT"]).optional(),
    name: z.string().min(1).optional(),
    date: z.string().optional(),
    notes: z.string().optional().nullable(),
    scores: z.array(z.object({ subject: z.string(), net: z.number() })).optional(),
  }), req.body);
  transaction(() => {
    const merged = { ...existing, ...b };
    execute("UPDATE exams SET exam_type=?, name=?, date=?, notes=? WHERE id=?", [merged.exam_type, merged.name, merged.date, merged.notes ?? null, req.params.id]);
    if (b.scores !== undefined) {
      execute("DELETE FROM exam_scores WHERE exam_id=?", [req.params.id]);
      for (const s of b.scores!) execute("INSERT INTO exam_scores(id,exam_id,subject,net) VALUES(?,?,?,?)", [id("sc"), req.params.id, s.subject, s.net]);
    }
  });
  const exam = queryOne("SELECT * FROM exams WHERE id=?", [req.params.id]);
  const scores = queryAll("SELECT * FROM exam_scores WHERE exam_id=?", [req.params.id]);
  ok(res, { ...exam, scores, total_net: scores.reduce((a: any, x: any) => a + Number(x.net || 0), 0) });
}));

router.delete("/exams/:id", ah((req: any, res: any) => {
  execute("DELETE FROM exams WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  ok(res, { ok: true });
}));

// ---------- AUTH ----------
router.post("/auth/register", ah((req: any, res: any) => {
  const b = parse(z.object({
    name: z.string().min(1),
    username: z.string().min(3).max(32),
    password: z.string().min(6),
    role: z.enum(["student", "teacher"]).default("student"),
    email: z.string().email().optional().nullable(),
  }), req.body);
  if (!/^[a-zA-Z0-9_.-]+$/.test(b.username)) return bad(res, "Kullanıcı adı harf, rakam, nokta, tire ve alt çizgi içerebilir", 400);
  if (queryOne("SELECT id FROM users WHERE lower(username)=lower(?)", [b.username])) return bad(res, "Bu kullanıcı adı zaten alınmış", 409);
  const uid = id("usr");
  const now = nowIso();
  execute("INSERT INTO users(id,name,email,role,avatar_color,is_local,created_at,updated_at,username,password_hash,teacher_status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    [uid, b.name, b.email || null, b.role, "#8b7cf6", 0, now, now, b.username, hashPassword(b.password), b.role === "teacher" ? "pending" : null]);
  const session = createSession(uid);
  ok(res, { user: publicUser(queryOne("SELECT * FROM users WHERE id=?", [uid])), ...session });
}));

router.post("/auth/login", ah((req: any, res: any) => {
  const b = parse(z.object({ username: z.string().min(1), password: z.string().min(1) }), req.body);
  const user = queryOne("SELECT * FROM users WHERE lower(username)=lower(?)", [b.username]);
  if (!user || !verifyPassword(b.password, user.password_hash)) return bad(res, "Kullanıcı adı veya şifre hatalı", 401);
  execute("UPDATE users SET last_login_at=? WHERE id=?", [nowIso(), user.id]);
  const session = createSession(user.id);
  ok(res, { user: publicUser(queryOne("SELECT * FROM users WHERE id=?", [user.id])), ...session });
}));

router.post("/auth/logout", ah((req: any, res: any) => {
  const token = bearerToken(req);
  if (token) execute("DELETE FROM sessions WHERE token_hash=?", [tokenHash(token)]);
  ok(res, { ok: true });
}));

router.get("/auth/me", ah((req: any, res: any) => {
  res.setHeader("Cache-Control", "private, no-store");
  ok(res, { user: publicUser(currentUser(req)), authenticated: !!req.user, mode: appMode(), local: appMode() === "local" && !req.user, isAdmin: isAdmin(req) });
}));

router.post("/auth/password", ah((req: any, res: any) => {
  if (!req.user) return bad(res, "Şifre değiştirmek için giriş yapmalısın", 401);
  const b = parse(z.object({ current_password: z.string().min(1), new_password: z.string().min(6) }), req.body);
  const user = queryOne("SELECT * FROM users WHERE id=?", [req.user.id]);
  if (!verifyPassword(b.current_password, user.password_hash)) return bad(res, "Mevcut şifre hatalı", 400);
  execute("UPDATE users SET password_hash=?, updated_at=? WHERE id=?", [hashPassword(b.new_password), nowIso(), user.id]);
  const token = bearerToken(req);
  if (token) execute("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", [user.id, tokenHash(token)]);
  ok(res, { ok: true });
}));

// ---------- ADMIN ----------
router.get("/admin/overview", ah((req: any, res: any) => {
  if (!isAdmin(req)) return bad(res, "Yönetici yetkisi gerekli", 403);
  const users = queryAll("SELECT id,name,username,email,role,teacher_status,is_local,created_at,last_login_at FROM users ORDER BY created_at");
  const groups = queryAll("SELECT * FROM groups ORDER BY created_at DESC").map((g) => ({
    ...g,
    owner_name: queryOne("SELECT name FROM users WHERE id=?", [g.owner_id])?.name || null,
    member_count: Number(queryOne("SELECT COUNT(*) as c FROM group_members WHERE group_id=?", [g.id])?.c || 0),
    assignment_count: Number(queryOne("SELECT COUNT(*) as c FROM assignments WHERE group_id=?", [g.id])?.c || 0),
    post_count: Number(queryOne("SELECT COUNT(*) as c FROM group_posts WHERE group_id=?", [g.id])?.c || 0),
  }));
  const pendingTeachers = users.filter((u: any) => u.role === "teacher" && u.teacher_status === "pending");
  ok(res, {
    mode: appMode(),
    isAdmin: true,
    currentUser: publicUser(currentUser(req)),
    pendingTeachers,
    users,
    groups,
    stats: {
      users: users.length,
      students: users.filter((u: any) => u.role === "student").length,
      teachers: users.filter((u: any) => u.role === "teacher" && u.teacher_status === "approved").length,
      pendingTeachers: pendingTeachers.length,
      admins: users.filter((u: any) => u.role === "admin" || Number(u.is_local) === 1).length,
      groups: groups.length,
      assignments: Number(queryOne("SELECT COUNT(*) as c FROM assignments")?.c || 0),
    },
  });
}));

router.post("/admin/teachers/:id/approve", ah((req: any, res: any) => {
  if (!isAdmin(req)) return bad(res, "Yönetici yetkisi gerekli", 403);
  const target = queryOne("SELECT * FROM users WHERE id=?", [req.params.id]);
  if (!target) return bad(res, "Kullanıcı bulunamadı", 404);
  execute("UPDATE users SET role='teacher', teacher_status='approved', updated_at=? WHERE id=?", [nowIso(), target.id]);
  ok(res, publicUser(queryOne("SELECT * FROM users WHERE id=?", [target.id])));
}));

router.post("/admin/teachers/:id/reject", ah((req: any, res: any) => {
  if (!isAdmin(req)) return bad(res, "Yönetici yetkisi gerekli", 403);
  const target = queryOne("SELECT * FROM users WHERE id=?", [req.params.id]);
  if (!target) return bad(res, "Kullanıcı bulunamadı", 404);
  execute("UPDATE users SET role='student', teacher_status='rejected', updated_at=? WHERE id=?", [nowIso(), target.id]);
  ok(res, publicUser(queryOne("SELECT * FROM users WHERE id=?", [target.id])));
}));

router.post("/admin/users/:id/role", ah((req: any, res: any) => {
  if (!isAdmin(req)) return bad(res, "Yönetici yetkisi gerekli", 403);
  const target = queryOne("SELECT * FROM users WHERE id=?", [req.params.id]);
  if (!target) return bad(res, "Kullanıcı bulunamadı", 404);
  const b = parse(z.object({ role: z.enum(["student", "teacher", "admin"]) }), req.body);
  if (Number(target.is_local) === 1 && b.role !== "admin") return bad(res, "Yerel cihaz sahibinin yönetici yetkisi kaldırılamaz", 400);
  execute("UPDATE users SET role=?, teacher_status=?, updated_at=? WHERE id=?",
    [b.role, b.role === "teacher" ? "approved" : null, nowIso(), target.id]);
  ok(res, publicUser(queryOne("SELECT * FROM users WHERE id=?", [target.id])));
}));

// ---------- TEACHER PANELİ (yalnızca onaylı öğretmen rolü) ----------
function requireTeacher(req: any, res: any): any | null {
  const me = req.user;
  if (!isApprovedTeacher(me)) { bad(res, "Öğretmen yetkisi gerekli", 403); return null; }
  return me;
}

function avgNum(values: number[]): number | null {
  const valid = values.filter((v) => typeof v === "number" && !Number.isNaN(v));
  return valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null;
}

router.get("/teacher/overview", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const groups = teacherGroups(me.id);
  const snapshots: Record<string, any> = {};
  const studentClass: Record<string, string> = {};
  const studentIds = new Set<string>();

  const classes = groups.map((g) => {
    const students = queryAll(`SELECT u.id,u.name,u.avatar_color FROM group_members m JOIN users u ON u.id=m.user_id
      WHERE m.group_id=? AND m.role='student' ORDER BY u.name`, [g.id]);
    const list = students.map((s) => {
      studentIds.add(s.id);
      studentClass[s.id] = g.name;
      const snap = snapshots[s.id] || academicSnapshot(s.id);
      snapshots[s.id] = snap;
      return { id: s.id, name: s.name, avatar_color: s.avatar_color, snap };
    });
    const latestExams = list.flatMap((s) => s.snap.exams.map((e: any) => ({ ...e, student_name: s.name })))
      .sort((a: any, b: any) => String(b.date).localeCompare(String(a.date)) || String(b.created_at).localeCompare(String(a.created_at)));
    const latestPerStudent = list.map((s) => s.snap.exams[0]?.total_net ?? null).filter((v: any) => v !== null);
    return {
      ...g,
      student_count: list.length,
      tyt_camp_avg: avgNum(list.map((s) => s.snap.tyt.camp.percent)),
      ayt_camp_avg: avgNum(list.map((s) => s.snap.ayt.camp.percent)),
      last_exam_avg: avgNum(latestPerStudent),
      latest_exam_date: latestExams[0]?.date || null,
    };
  });

  const allStudents = Array.from(studentIds);
  const recentExams = allStudents.flatMap((sid) => (snapshots[sid]?.exams || []).map((e: any) => ({
    id: e.id, name: e.name, exam_type: e.exam_type, date: e.date, total_net: e.total_net,
    student_id: sid, student_name: queryOne("SELECT name FROM users WHERE id=?", [sid])?.name || "Öğrenci",
    group_name: studentClass[sid] || "",
  }))).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);

  const recentActivity = allStudents.flatMap((sid) => (snapshots[sid]?.recentActivity || []).map((a: any) => ({
    ...a, student_id: sid,
    student_name: queryOne("SELECT name FROM users WHERE id=?", [sid])?.name || "Öğrenci",
    group_name: studentClass[sid] || "",
  }))).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);

  const assignments = queryAll(`SELECT a.* FROM assignments a JOIN group_members m ON m.group_id=a.group_id
    WHERE m.user_id=? AND m.role='teacher' ORDER BY a.created_at DESC`, [me.id]).map(assignmentView);
  const subs = assignments.flatMap((a: any) => a.submissions || []);

  ok(res, {
    teacher: publicUser(me),
    summary: {
      classes: groups.length,
      students: allStudents.length,
      tyt_camp_avg: avgNum(allStudents.map((sid) => snapshots[sid].tyt.camp.percent)),
      ayt_camp_avg: avgNum(allStudents.map((sid) => snapshots[sid].ayt.camp.percent)),
      last_exam_avg: avgNum(allStudents.map((sid) => snapshots[sid].exams[0]?.total_net ?? null)),
      assignment_count: assignments.length,
      assignment_done: subs.filter((s: any) => s.status === "done" || s.status === "late").length,
      assignment_pending: subs.filter((s: any) => s.status === "assigned" || s.status === "accepted").length,
    },
    classes,
    recentExams,
    recentActivity,
  });
}));

router.get("/teacher/classes/:id/students", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const group = teacherGroup(me.id, req.params.id);
  if (!group) return bad(res, "Bu sınıfa erişimin yok", 403);
  const rows = queryAll(`SELECT u.id,u.name,u.username,u.email,u.avatar_color FROM group_members m JOIN users u ON u.id=m.user_id
    WHERE m.group_id=? AND m.role='student' ORDER BY u.name`, [group.id]);
  const students = rows.map((s) => {
    const snap = academicSnapshot(s.id);
    return {
      ...s,
      tyt_progress: snap.tyt.percent,
      ayt_progress: snap.ayt.percent,
      tyt_camp: snap.tyt.camp.percent,
      ayt_camp: snap.ayt.camp.percent,
      last_tyt_net: snap.tyt.last_net,
      last_ayt_net: snap.ayt.last_net,
      last_exam_net: snap.exams[0]?.total_net ?? null,
      last_exam_date: snap.exams[0]?.date ?? null,
    };
  });
  ok(res, { group, students });
}));

router.get("/teacher/students/:id", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const student = teacherStudent(me.id, req.params.id);
  if (!student) return bad(res, "Bu öğrenciye erişimin yok", 403);
  const classes = queryAll(`SELECT g.id,g.name FROM groups g JOIN group_members sm ON sm.group_id=g.id
    JOIN group_members tm ON tm.group_id=g.id
    WHERE sm.user_id=? AND sm.role='student' AND tm.user_id=? AND tm.role='teacher'`, [student.id, me.id]);
  const snap = academicSnapshot(student.id);
  const asgs = studentAssignments(student.id);
  const done = asgs.filter((a) => a.status === "done" || a.status === "late").length;
  ok(res, {
    student,
    classes,
    ...snap,
    assignments: { total: asgs.length, done, pending: asgs.length - done, items: asgs },
  });
}));

router.get("/teacher/analytics", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const groups = teacherGroups(me.id);
  const requested = String(req.query.group_id || "");
  const group = requested ? teacherGroup(me.id, requested) : groups[0];
  if (requested && !group) return bad(res, "Bu sınıfa erişimin yok", 403);
  const students = group
    ? queryAll("SELECT u.id,u.name FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? AND m.role='student' ORDER BY u.name", [group.id])
    : queryAll(`SELECT DISTINCT u.id,u.name FROM group_members m JOIN users u ON u.id=m.user_id
        JOIN group_members tm ON tm.group_id=m.group_id WHERE tm.user_id=? AND tm.role='teacher' AND m.role='student' ORDER BY u.name`, [me.id]);
  const ids = students.map((s) => s.id);
  const exams = ids.length
    ? queryAll(`SELECT e.*, u.name as student_name FROM exams e JOIN users u ON u.id=e.owner_id
        WHERE e.owner_id IN (${ids.map(() => "?").join(",")}) ORDER BY e.date ASC, e.created_at ASC`, ids)
    : [];
  const allScores = exams.length
    ? queryAll(`SELECT sc.* FROM exam_scores sc JOIN exams e ON e.id=sc.exam_id
        WHERE e.owner_id IN (${ids.map(() => "?").join(",")})`, ids)
    : [];
  const byExam: Record<string, any[]> = {};
  for (const sc of allScores) (byExam[sc.exam_id] ||= []).push(sc);
  const rows = exams.map((e) => {
    const sc = byExam[e.id] || [];
    return { ...e, total_net: Math.round(sc.reduce((a, x) => a + Number(x.net || 0), 0) * 100) / 100, scores: sc };
  });

  // Aynı deneme adı/tarihine göre sınıf ortalaması eğrisi
  const byKey: Record<string, any[]> = {};
  for (const r of rows) {
    const key = `${r.exam_type}|${r.name}|${r.date}`;
    (byKey[key] ||= []).push(r);
  }
  const trend = Object.entries(byKey).map(([, list]) => ({
    key: `${list[0].exam_type}|${list[0].name}|${list[0].date}`,
    name: list[0].name, exam_type: list[0].exam_type, date: list[0].date,
    count: list.length,
    avg_net: Math.round((list.reduce((a, x) => a + x.total_net, 0) / list.length) * 100) / 100,
  })).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(-8);

  const studentRows = students.map((s) => {
    const mine = rows.filter((r) => r.owner_id === s.id);
    const first = mine[0]?.total_net ?? null;
    const last = mine[mine.length - 1]?.total_net ?? null;
    return {
      id: s.id, name: s.name, exam_count: mine.length,
      first_net: first, last_net: last, last_date: mine[mine.length - 1]?.date ?? null,
      delta: first != null && last != null ? Math.round((last - first) * 100) / 100 : null,
    };
  }).sort((a, b) => (b.last_net ?? -1) - (a.last_net ?? -1));

  // Ders bazında ortalama net (en son denemeler ağırlıklı)
  const latestByStudent: Record<string, string> = {};
  for (const r of rows) latestByStudent[r.owner_id] = r.id;
  const latestIds = new Set(Object.values(latestByStudent));
  const bySubject: Record<string, { subject: string; exam_type: string; sum: number; count: number }> = {};
  for (const sc of allScores) {
    if (!latestIds.has(sc.exam_id)) continue;
    const e = rows.find((r) => r.id === sc.exam_id);
    const key = `${e?.exam_type || "TYT"}|${sc.subject}`;
    const cur = bySubject[key] || { subject: sc.subject, exam_type: e?.exam_type || "TYT", sum: 0, count: 0 };
    cur.sum += Number(sc.net || 0); cur.count += 1;
    bySubject[key] = cur;
  }
  const subjects = Object.values(bySubject)
    .map((x) => ({ subject: x.subject, exam_type: x.exam_type, avg_net: Math.round((x.sum / x.count) * 100) / 100, count: x.count }))
    .sort((a, b) => a.avg_net - b.avg_net);

  const withDelta = studentRows.filter((s) => s.delta !== null);
  ok(res, {
    groups,
    group_id: group?.id || null,
    students: studentRows,
    trend,
    subjects,
    summary: {
      students: students.length,
      exam_entries: rows.length,
      avg_net: rows.length ? Math.round((rows.reduce((a, r) => a + r.total_net, 0) / rows.length) * 100) / 100 : null,
      avg_delta: withDelta.length ? Math.round((withDelta.reduce((a, s) => a + (s.delta || 0), 0) / withDelta.length) * 100) / 100 : null,
      top_mover: withDelta.length ? [...withDelta].sort((a, b) => (b.delta || 0) - (a.delta || 0))[0] : null,
      weakest_subject: subjects[0] || null,
    },
  });
}));

// Madde 11: öğretmen için günlük özet bildirimi (gerçek veriden üretilir).
function digestFor(me: any, ds: string) {
  const range = dayRangeIso(ds);
  const groups = teacherGroups(me.id);
  const gids = groups.map((g) => g.id);
  const inGroups = gids.length ? `(${gids.map(() => "?").join(",")})` : "(NULL)";
  const studentIds = gids.length
    ? queryAll(`SELECT DISTINCT u.id FROM group_members m JOIN users u ON u.id=m.user_id
        WHERE m.group_id IN ${inGroups} AND m.role='student'`, gids).map((s) => s.id)
    : [];
  const inStudents = studentIds.length ? `(${studentIds.map(() => "?").join(",")})` : "(NULL)";

  const pendingSubs = gids.length
    ? Number(queryOne(`SELECT COUNT(*) as c FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id
        WHERE a.group_id IN ${inGroups} AND s.status IN ('assigned','accepted')`, gids)?.c || 0) : 0;
  const completedToday = gids.length
    ? Number(queryOne(`SELECT COUNT(*) as c FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id
        WHERE a.group_id IN ${inGroups} AND s.status IN ('done','late')
          AND COALESCE(s.submitted_at, s.updated_at) >= ? AND COALESCE(s.submitted_at, s.updated_at) < ?`, [...gids, range.start, range.end])?.c || 0) : 0;
  const overdueAssignments = gids.length
    ? Number(queryOne(`SELECT COUNT(*) as c FROM assignments a WHERE a.group_id IN ${inGroups}
        AND a.due_at IS NOT NULL AND a.due_at < ?
        AND EXISTS (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id=a.id AND s.status IN ('assigned','accepted'))`,
      [...gids, ds])?.c || 0) : 0;
  const examsToday = studentIds.length
    ? queryAll(`SELECT e.id FROM exams e WHERE e.owner_id IN ${inStudents} AND e.date=?`, [...studentIds, ds]) : [];
  const todayScores = examsToday.length
    ? queryAll(`SELECT sc.net FROM exam_scores sc JOIN exams e ON e.id=sc.exam_id
        WHERE e.owner_id IN ${inStudents} AND e.date=?`, [...studentIds, ds]) : [];
  const avgNet = todayScores.length
    ? Math.round((todayScores.reduce((a, x) => a + Number(x.net || 0), 0) / todayScores.length) * 100) / 100 : null;
  const scheduledToday = Number(queryOne(`SELECT COUNT(*) as c FROM teacher_scheduled_messages
    WHERE owner_id=? AND status='pending' AND substr(send_at,1,10)=?`, [me.id, ds])?.c || 0);
  const newStudents = gids.length
    ? Number(queryOne(`SELECT COUNT(*) as c FROM group_members m JOIN users u ON u.id=m.user_id
        WHERE m.group_id IN ${inGroups} AND m.role='student'
          AND COALESCE(m.joined_at,'') >= ? AND COALESCE(m.joined_at,'') < ?`, [...gids, range.start, range.end])?.c || 0) : 0;

  const items: string[] = [];
  if (pendingSubs) items.push(`${pendingSubs} ödev teslimi bekleniyor`);
  if (completedToday) items.push(`Bugün ${completedToday} ödev teslim edildi`);
  if (overdueAssignments) items.push(`${overdueAssignments} ödevin son teslimi geçti ve bekleyen öğrenci var`);
  if (examsToday.length) items.push(`Öğrenciler bugün ${examsToday.length} deneme kaydı girdi${avgNet != null ? ` (ortalama ${avgNet} net)` : ''}`);
  if (scheduledToday) items.push(`Bugün ${scheduledToday} planlı duyuru gönderilecek`);
  if (newStudents) items.push(`Sınıflarınıza ${newStudents} yeni öğrenci katıldı`);
  if (!items.length) items.push('Bugün bekleyen özel bir durum yok; sınıflarınız düzenli görünüyor.');

  return {
    date: ds,
    summary: {
      classes: groups.length, students: studentIds.length, pending_subs: pendingSubs,
      completed_today: completedToday, overdue_assignments: overdueAssignments,
      exams_today: examsToday.length, avg_net: avgNet, scheduled_today: scheduledToday, new_students: newStudents,
    },
    items,
  };
}

router.get("/teacher/daily-digest", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  flushDueScheduledMessages();
  const ds = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || "")) ? String(req.query.date) : localDateStr();
  const data = digestFor(me, ds);
  execute("DELETE FROM teacher_daily_digest WHERE owner_id=? AND digest_date=?", [me.id, ds]);
  execute("INSERT INTO teacher_daily_digest(id,owner_id,digest_date,payload,created_at) VALUES(?,?,?,?,?)",
    [id("dig"), me.id, ds, JSON.stringify(data), nowIso()]);
  const unread = !me.digest_read_at || String(me.digest_read_at).slice(0, 10) < localDateStr();
  ok(res, { ...data, unread });
}));

router.get("/teacher/daily-digest/history", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const rows = queryAll("SELECT digest_date,payload FROM teacher_daily_digest WHERE owner_id=? ORDER BY digest_date DESC LIMIT 7", [me.id])
    .map((r) => JSON.parse(r.payload));
  ok(res, rows);
}));

router.post("/teacher/daily-digest/read", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  execute("UPDATE users SET digest_read_at=? WHERE id=?", [nowIso(), me.id]);
  ok(res, { ok: true });
}));

// Madde 10: tekrarlayan ödev şablonları.
function templateView(t: any) {
  let attachment = null;
  if (t.attachment_file) attachment = { kind: "pdf", name: t.attachment_name || "PDF dosyası", url: `/api/attachments/template/${t.id}` };
  else if (t.attachment_url) attachment = { kind: "link", name: t.attachment_name || t.attachment_url, url: t.attachment_url };
  return { ...t, attachment };
}

router.get("/teacher/assignment-templates", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const rows = queryAll("SELECT * FROM teacher_assignment_templates WHERE owner_id=? ORDER BY created_at DESC", [me.id]).map(templateView);
  ok(res, rows);
}));

router.post("/teacher/assignment-templates", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const fromId = req.body?.from_assignment_id ? String(req.body.from_assignment_id) : null;
  let title: string = '', description: any = null, dueAt: any = null, targetMinutes: any = null, priority: string = 'medium', at: any;
  if (fromId) {
    const a = queryOne("SELECT * FROM assignments WHERE id=?", [fromId]);
    if (!a || !teacherGroup(me.id, a.group_id)) return bad(res, "Ödev bulunamadı veya yetkin yok", 404);
    title = a.title; description = a.description; dueAt = a.due_at;
    targetMinutes = a.target_minutes; priority = a.priority;
    at = { attachment_name: a.attachment_name, attachment_file: duplicateAttachmentFile(a.attachment_file), attachment_url: a.attachment_url };
  } else {
    const b = parse(z.object({
      title: z.string().min(1).max(160),
      description: z.string().max(4000).optional(),
      due_at: z.string().nullable().optional(),
      target_minutes: z.number().int().min(1).max(600).nullable().optional(),
      priority: z.enum(["low", "medium", "high"]).default("medium"),
    }), req.body);
    try { at = resolveAttachment(req, res, req.body, true); }
    catch (e: any) { return bad(res, e.message, 400); }
    if (!at) return;
    title = b.title.trim(); description = b.description?.trim() || null;
    dueAt = b.due_at || null; targetMinutes = b.target_minutes ?? null; priority = b.priority || "medium";
  }
  if (!title) return bad(res, "Şablon başlığı gerekli");
  const tid = id("tmpl");
  const now = nowIso();
  execute(`INSERT INTO teacher_assignment_templates(id,owner_id,title,description,due_at,target_minutes,priority,
    attachment_name,attachment_file,attachment_url,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    [tid, me.id, title, description, dueAt, targetMinutes, priority, at.attachment_name, at.attachment_file, at.attachment_url, now, now]);
  ok(res, templateView(queryOne("SELECT * FROM teacher_assignment_templates WHERE id=?", [tid])));
}));

router.put("/teacher/assignment-templates/:id", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const t = queryOne("SELECT * FROM teacher_assignment_templates WHERE id=?", [req.params.id]);
  if (!t) return bad(res, "Şablon bulunamadı", 404);
  if (t.owner_id !== me.id) return bad(res, "Bu şablonu düzenleme yetkin yok", 403);
  const b = parse(z.object({
    title: z.string().min(1).max(160),
    description: z.string().max(4000).optional(),
    due_at: z.string().nullable().optional(),
    target_minutes: z.number().int().min(1).max(600).nullable().optional(),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
  }), req.body);
  let attachmentName = t.attachment_name, attachmentFile = t.attachment_file, attachmentUrl = t.attachment_url;
  if (req.body?.attachment_file || req.body?.attachment_url !== undefined || req.body?.material_id) {
    let at;
    try { at = resolveAttachment(req, res, req.body, true); }
    catch (e: any) { return bad(res, e.message, 400); }
    if (!at) return;
    attachmentName = at.attachment_name; attachmentFile = at.attachment_file; attachmentUrl = at.attachment_url;
    cleanupAttachmentFile(t.attachment_file);
  }
  execute(`UPDATE teacher_assignment_templates SET title=?,description=?,due_at=?,target_minutes=?,priority=?,
    attachment_name=?,attachment_file=?,attachment_url=?,updated_at=? WHERE id=?`,
    [b.title.trim(), b.description?.trim() || null, b.due_at || null, b.target_minutes ?? null, b.priority,
      attachmentName, attachmentFile, attachmentUrl, nowIso(), t.id]);
  ok(res, templateView(queryOne("SELECT * FROM teacher_assignment_templates WHERE id=?", [t.id])));
}));

router.delete("/teacher/assignment-templates/:id", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const t = queryOne("SELECT * FROM teacher_assignment_templates WHERE id=?", [req.params.id]);
  if (!t) return bad(res, "Şablon bulunamadı", 404);
  if (t.owner_id !== me.id) return bad(res, "Bu şablonu silme yetkin yok", 403);
  execute("DELETE FROM teacher_assignment_templates WHERE id=?", [t.id]);
  cleanupAttachmentFile(t.attachment_file);
  ok(res, { ok: true });
}));

router.post("/teacher/assignment-templates/:id/assign", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const t = queryOne("SELECT * FROM teacher_assignment_templates WHERE id=?", [req.params.id]);
  if (!t) return bad(res, "Şablon bulunamadı", 404);
  if (t.owner_id !== me.id) return bad(res, "Bu şablonu kullanma yetkin yok", 403);
  const b = parse(z.object({ group_ids: z.array(z.string().min(1)).min(1).max(50), due_at: z.string().nullable().optional() }), req.body || {});
  const targets = [...new Set(b.group_ids)].filter((gid) => !!teacherGroup(me.id, gid));
  if (!targets.length) return bad(res, "Hedef sınıf bulunamadı", 403);
  const created: string[] = [];
  for (const gid of targets) {
    const aid = id("asg");
    const now = nowIso();
    const file = duplicateAttachmentFile(t.attachment_file);
    transaction(() => {
      execute(`INSERT INTO assignments(id,group_id,teacher_id,title,description,due_at,target_minutes,priority,
        attachment_name,attachment_file,attachment_url,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [aid, gid, me.id, t.title, t.description, b.due_at === undefined ? t.due_at : b.due_at,
          t.target_minutes, t.priority, t.attachment_name, file, t.attachment_url, now, now]);
      for (const m of queryAll("SELECT user_id FROM group_members WHERE group_id=? AND role='student'", [gid])) {
        execute("INSERT INTO assignment_submissions(id,assignment_id,student_id,status,updated_at) VALUES(?,?,?,?,?)",
          [id("submission"), aid, m.user_id, "assigned", now]);
      }
    });
    created.push(aid);
  }
  ok(res, { created });
}));

// Madde 9: tek tıkla rapor / CSV dışa aktarma (Excel uyumlu, UTF-8 BOM + ';' ayırıcı).
function csvCell(v: any): string {
  const s = String(v ?? "");
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function csvRow(cells: any[]): string { return cells.map(csvCell).join(";"); }
function num(v: any): any { return v === null || v === undefined || v === "" ? "" : Number(v); }

router.get("/teacher/reports", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  flushDueScheduledMessages();
  const groups = teacherGroups(me.id);
  const requested = String(req.query.group_id || "");
  const targets = requested ? groups.filter((g) => g.id === requested) : groups;
  if (requested && !targets.length) return bad(res, "Bu sınıfa erişimin yok", 403);
  const type = String(req.query.type || "all");
  if (!["all", "students", "assignments", "trend", "subjects"].includes(type)) return bad(res, "Geçersiz rapor türü");

  const groupStudents: Record<string, any[]> = {};
  const snapCache: Record<string, any> = {};
  for (const g of targets) {
    groupStudents[g.id] = queryAll("SELECT u.id,u.name,u.username FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? AND m.role='student' ORDER BY u.name", [g.id]);
    for (const s of groupStudents[g.id]) if (!snapCache[s.id]) snapCache[s.id] = academicSnapshot(s.id);
  }
  const allStudentIds = [...new Set(Object.values(groupStudents).flat().map((s) => s.id))];
  const exams = allStudentIds.length
    ? queryAll(`SELECT e.*, u.name as student_name FROM exams e JOIN users u ON u.id=e.owner_id
        WHERE e.owner_id IN (${allStudentIds.map(() => "?").join(",")}) ORDER BY e.date ASC, e.created_at ASC`, allStudentIds)
    : [];
  const scores = exams.length
    ? queryAll(`SELECT sc.* FROM exam_scores sc JOIN exams e ON e.id=sc.exam_id
        WHERE e.owner_id IN (${allStudentIds.map(() => "?").join(",")})`, allStudentIds)
    : [];
  const byExam: Record<string, any[]> = {};
  for (const sc of scores) (byExam[sc.exam_id] ||= []).push(sc);
  const examRows = exams.map((e) => {
    const sc = byExam[e.id] || [];
    return { ...e, total_net: Math.round(sc.reduce((a, x) => a + Number(x.net || 0), 0) * 100) / 100, scores: sc };
  });
  const examByStudent: Record<string, any[]> = {};
  for (const e of examRows) (examByStudent[e.owner_id] ||= []).push(e);

  const lines: string[] = [];
  const section = (key: string, title: string, header: string[], rows: any[][]) => {
    if (type !== "all" && type !== key) return;
    lines.push(csvRow([title]), csvRow(header), ...rows.map(csvRow));
    if (type === "all" && rows.length) lines.push("");
  };

  section("students", "ÖĞRENCİ PERFORMANS ÖZETİ",
    ["Sınıf", "Öğrenci", "Kullanıcı Adı", "Deneme Sayısı", "İlk Net", "Son Net", "Değişim", "Son Deneme Tarihi", "TYT Konu %", "AYT Konu %", "TYT Kamp %", "AYT Kamp %"],
    targets.flatMap((g) => groupStudents[g.id].map((s) => {
      const mine = examByStudent[s.id] || [];
      const first = mine[0]?.total_net ?? null;
      const last = mine[mine.length - 1]?.total_net ?? null;
      const snap = snapCache[s.id];
      return [g.name, s.name, s.username, mine.length, num(first), num(last),
        num(first != null && last != null ? Math.round((last - first) * 100) / 100 : null),
        mine[mine.length - 1]?.date || "", snap.tyt.percent, snap.ayt.percent, snap.tyt.camp.percent, snap.ayt.camp.percent];
    })));

  section("assignments", "ÖDEV DURUMU",
    ["Sınıf", "Ödev", "Son Teslim", "Öncelik", "Öğrenci", "Tamamlanan", "Bekleyen", "Puanlanan", "Ortalama Puan"],
    targets.flatMap((g) => queryAll("SELECT * FROM assignments WHERE group_id=? ORDER BY created_at DESC", [g.id]).map((a) => {
      const subs = queryAll("SELECT * FROM assignment_submissions WHERE assignment_id=?", [a.id]);
      const done = subs.filter((s) => s.status === "done" || s.status === "late").length;
      const graded = subs.filter((s) => s.grade !== null && s.grade !== undefined);
      return [g.name, a.title, a.due_at || "", a.priority, subs.length, done, subs.length - done, graded.length,
        num(graded.length ? Math.round((graded.reduce((x, s) => x + Number(s.grade), 0) / graded.length) * 100) / 100 : null)];
    })));

  const studentGroup: Record<string, string> = {};
  for (const g of targets) for (const s of groupStudents[g.id]) studentGroup[s.id] = g.name;
  const trendMap: Record<string, { group: string; name: string; exam_type: string; date: string; sum: number; count: number }> = {};
  for (const e of examRows) {
    const key = `${studentGroup[e.owner_id] || ""}|${e.exam_type}|${e.name}|${e.date}`;
    const cur = trendMap[key] || { group: studentGroup[e.owner_id] || "", name: e.name, exam_type: e.exam_type, date: e.date, sum: 0, count: 0 };
    cur.sum += e.total_net; cur.count += 1;
    trendMap[key] = cur;
  }
  section("trend", "SINIF DENEME ORTALAMASI EĞRİSİ",
    ["Sınıf", "Deneme", "Tür", "Tarih", "Giren Öğrenci", "Ortalama Net"],
    Object.values(trendMap).sort((a, b) => a.group.localeCompare(b.group) || a.date.localeCompare(b.date))
      .map((x) => [x.group, x.name, x.exam_type, x.date, x.count, Math.round((x.sum / x.count) * 100) / 100]));

  const latestByStudent: Record<string, string> = {};
  for (const e of examRows) latestByStudent[e.owner_id] = e.id;
  const latestIds = new Set(Object.values(latestByStudent));
  const subjMap: Record<string, { group: string; exam_type: string; subject: string; sum: number; count: number }> = {};
  for (const sc of scores) {
    if (!latestIds.has(sc.exam_id)) continue;
    const e = examRows.find((x) => x.id === sc.exam_id);
    const group = studentGroup[e.owner_id] || "";
    const key = `${group}|${e.exam_type}|${sc.subject}`;
    const cur = subjMap[key] || { group, exam_type: e.exam_type, subject: sc.subject, sum: 0, count: 0 };
    cur.sum += Number(sc.net || 0); cur.count += 1;
    subjMap[key] = cur;
  }
  section("subjects", "DERS BAZINDA ORTALAMA NET (SON DENEMELER)",
    ["Sınıf", "Sınav Türü", "Ders", "Ortalama Net", "Öğrenci Sayısı"],
    Object.values(subjMap).sort((a, b) => a.group.localeCompare(b.group) || a.sum / a.count - b.sum / b.count)
      .map((x) => [x.group, x.exam_type, x.subject, Math.round((x.sum / x.count) * 100) / 100, x.count]));

  if (!lines.length) lines.push(csvRow(["Rapor verisi bulunamadı"]));
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="yks-rapor-${requested || "tum-siniflar"}-${date}.csv"`);
  res.setHeader("Cache-Control", "private, no-store");
  return res.send("\uFEFF" + lines.join("\r\n"));
}));

// Madde 8: planlı duyuruların zamanı geldiğinde sınıf sohbetlerine otomatik paylaşımı.
function scheduledView(row: any) {
  let attachment = null;
  if (row.attachment_file) attachment = { kind: "pdf", name: row.attachment_name || "PDF dosyası", url: `/api/attachments/scheduled/${row.id}` };
  else if (row.attachment_url) attachment = { kind: "link", name: row.attachment_name || row.attachment_url, url: row.attachment_url };
  return {
    id: row.id,
    group_ids: JSON.parse(row.group_ids),
    content: row.content,
    attachment,
    pinned: Number(row.pinned) === 1,
    send_at: row.send_at,
    sent_at: row.sent_at,
    status: row.status,
    created_at: row.created_at,
  };
}

function deliverScheduledMessage(row: any) {
  const groupIds: string[] = JSON.parse(row.group_ids);
  const now = nowIso();
  transaction(() => {
    for (const gid of groupIds) {
      const pid = id("post");
      const copyFile = duplicateAttachmentFile(row.attachment_file);
      execute(`INSERT INTO group_posts(id,group_id,user_id,content,pinned,pinned_at,attachment_name,attachment_file,attachment_url,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        [pid, gid, row.owner_id, row.content || "", row.pinned ? 1 : 0, row.pinned ? now : null,
          row.attachment_name, copyFile || (row.attachment_file ? row.attachment_file : null), row.attachment_url, now, now]);
    }
    execute("UPDATE teacher_scheduled_messages SET status='sent', sent_at=? WHERE id=?", [now, row.id]);
  });
  cleanupAttachmentFile(row.attachment_file);
}

export function flushDueScheduledMessages() {
  const due = queryAll("SELECT * FROM teacher_scheduled_messages WHERE status='pending' AND send_at<=? ORDER BY send_at ASC", [nowIso()]);
  for (const row of due) deliverScheduledMessage(row);
  return due.length;
}

router.get("/teacher/scheduled", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  flushDueScheduledMessages();
  const rows = queryAll("SELECT * FROM teacher_scheduled_messages WHERE owner_id=? ORDER BY created_at DESC", [me.id]).map(scheduledView);
  ok(res, rows);
}));

router.post("/teacher/scheduled", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  flushDueScheduledMessages();
  const b = parse(z.object({
    group_ids: z.array(z.string().min(1)).min(1).max(50),
    content: z.string().max(4000).optional(),
    send_at: z.string().min(1),
    pinned: z.boolean().default(true),
  }), req.body);
  const sendAt = new Date(b.send_at);
  if (Number.isNaN(sendAt.getTime())) return bad(res, "Geçersiz gönderim tarihi");
  const uniqueIds = [...new Set(b.group_ids)];
  if (uniqueIds.some((gid) => !teacherGroup(me.id, gid))) {
    return bad(res, "Seçilen sınıflardan birine duyuru paylaşma yetkin yok", 403);
  }
  let at;
  try { at = resolveAttachment(req, res, req.body, true); }
  catch (e: any) { return bad(res, e.message, 400); }
  if (!at) return;
  const content = String(b.content || "").trim();
  if (!content && !at.attachment_file && !at.attachment_url) return bad(res, "Duyuru metni veya PDF/bağlantı gerekli");
  const sid = id("sch");
  execute(`INSERT INTO teacher_scheduled_messages(id,owner_id,group_ids,content,attachment_name,attachment_file,attachment_url,pinned,send_at,status,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,'pending',?)`,
    [sid, me.id, JSON.stringify(uniqueIds), content, at.attachment_name, at.attachment_file, at.attachment_url, b.pinned ? 1 : 0, sendAt.toISOString(), nowIso()]);
  if (sendAt.getTime() <= Date.now()) flushDueScheduledMessages();
  const row = queryOne("SELECT * FROM teacher_scheduled_messages WHERE id=?", [sid]);
  ok(res, scheduledView(row));
}));

router.post("/teacher/scheduled/:id/send-now", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const row = queryOne("SELECT * FROM teacher_scheduled_messages WHERE id=?", [req.params.id]);
  if (!row) return bad(res, "Planlı duyuru bulunamadı", 404);
  if (row.owner_id !== me.id) return bad(res, "Bu duyuruyu gönderme yetkin yok", 403);
  if (row.status === 'pending') {
    execute("UPDATE teacher_scheduled_messages SET send_at=? WHERE id=?", [nowIso(), row.id]);
    flushDueScheduledMessages();
  }
  ok(res, scheduledView(queryOne("SELECT * FROM teacher_scheduled_messages WHERE id=?", [row.id])));
}));

router.delete("/teacher/scheduled/:id", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const row = queryOne("SELECT * FROM teacher_scheduled_messages WHERE id=?", [req.params.id]);
  if (!row) return bad(res, "Planlı duyuru bulunamadı", 404);
  if (row.owner_id !== me.id) return bad(res, "Bu duyuruyu silme yetkin yok", 403);
  execute("DELETE FROM teacher_scheduled_messages WHERE id=?", [row.id]);
  cleanupAttachmentFile(row.attachment_file);
  ok(res, { ok: true });
}));

router.get("/teacher/announcements", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  flushDueScheduledMessages();
  const groups = teacherGroups(me.id);
  const ids = groups.map((g) => g.id);
  const posts = ids.length
    ? queryAll(`SELECT p.*, u.name as author_name, u.role as author_role, u.avatar_color as author_color, g.name as group_name
        FROM group_posts p JOIN users u ON u.id=p.user_id JOIN groups g ON g.id=p.group_id
        WHERE p.group_id IN (${ids.map(() => "?").join(",")})
        ORDER BY p.pinned DESC, p.created_at DESC`, ids)
        .filter((p) => Number(p.pinned) === 1 || p.author_role === "teacher")
        .map((p) => ({ ...p, attachment: attachmentView(p, "post") }))
    : [];
  ok(res, { groups, posts });
}));

router.post("/teacher/announcements", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const b = parse(z.object({ group_id: z.string().min(1), content: z.string().max(4000).optional(), pinned: z.boolean().default(true) }), req.body);
  let at;
  try { at = resolveAttachment(req, res, req.body, true); }
  catch (e: any) { return bad(res, e.message, 400); }
  if (!at) return;
  const content = String(b.content || "").trim();
  if (!content && !at.attachment_file && !at.attachment_url) return bad(res, "Duyuru metni veya PDF/bağlantı gerekli");
  if (!teacherGroup(me.id, b.group_id)) {
    removeAttachmentFile(at.attachment_file);
    return bad(res, "Bu sınıfa duyuru paylaşma yetkin yok", 403);
  }
  const pid = id("post");
  const now = nowIso();
  execute(`INSERT INTO group_posts(id,group_id,user_id,content,pinned,pinned_at,attachment_name,attachment_file,attachment_url,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    [pid, b.group_id, me.id, content, b.pinned ? 1 : 0, b.pinned ? now : null,
      at.attachment_name, at.attachment_file, at.attachment_url, now, now]);
  const post = queryOne("SELECT * FROM group_posts WHERE id=?", [pid]);
  ok(res, { ...post, attachment: attachmentView(post, "post") });
}));

function cleanupAttachmentFile(file: string | null | undefined) {
  if (!file) return;
  const refs = Number(queryOne("SELECT COUNT(*) as c FROM assignments WHERE attachment_file=?", [file])?.c || 0)
    + Number(queryOne("SELECT COUNT(*) as c FROM group_posts WHERE attachment_file=?", [file])?.c || 0)
    + Number(queryOne("SELECT COUNT(*) as c FROM teacher_materials WHERE file=?", [file])?.c || 0)
    + Number(queryOne("SELECT COUNT(*) as c FROM teacher_scheduled_messages WHERE attachment_file=?", [file])?.c || 0)
    + Number(queryOne("SELECT COUNT(*) as c FROM teacher_assignment_templates WHERE attachment_file=?", [file])?.c || 0);
  if (refs === 0) removeAttachmentFile(file);
}

// Ödev/duyuru/sohbet ekleri doğrudan yüklenebilir veya öğretmenin materyal kütüphanesinden seçilebilir.
function resolveAttachment(req: any, res: any, body: any, allowPdf: boolean) {
  const materialId = body?.material_id ? String(body.material_id) : null;
  if (!materialId) return parseAttachment(body, allowPdf);
  if (!allowPdf) { bad(res, "PDF yükleme yetkin yok", 403); return null; }
  const me = requireTeacher(req, res);
  if (!me) return null;
  const m = queryOne("SELECT * FROM teacher_materials WHERE id=? AND owner_id=?", [materialId, me.id]);
  if (!m) { bad(res, "Materyal bulunamadı", 403); return null; }
  return {
    attachment_name: m.name || m.title,
    attachment_file: duplicateAttachmentFile(m.file),
    attachment_url: safeLink(m.url),
  };
}

router.get("/teacher/materials", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const rows = queryAll("SELECT * FROM teacher_materials WHERE owner_id=? ORDER BY created_at DESC", [me.id])
    .map((m) => ({ ...m, attachment: attachmentView(m, "material") }));
  ok(res, rows);
}));

router.post("/teacher/materials", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const title = String(req.body?.title || "").trim().slice(0, 160);
  let at;
  try { at = parseAttachment(req.body, true); }
  catch (e: any) { return bad(res, e.message, 400); }
  if (!title || (!at.attachment_file && !at.attachment_url)) return bad(res, "Başlık ve PDF/bağlantı gerekli");
  const mid = id("mat");
  execute("INSERT INTO teacher_materials(id,owner_id,title,name,file,url,created_at) VALUES(?,?,?,?,?,?,?)",
    [mid, me.id, title, at.attachment_name, at.attachment_file, at.attachment_url, nowIso()]);
  const m = queryOne("SELECT * FROM teacher_materials WHERE id=?", [mid]);
  ok(res, { ...m, attachment: attachmentView(m, "material") });
}));

router.delete("/teacher/materials/:id", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const m = queryOne("SELECT * FROM teacher_materials WHERE id=?", [req.params.id]);
  if (!m) return bad(res, "Materyal bulunamadı", 404);
  if (m.owner_id !== me.id) return bad(res, "Bu materyali silme yetkin yok", 403);
  execute("DELETE FROM teacher_materials WHERE id=?", [m.id]);
  cleanupAttachmentFile(m.file);
  ok(res, { ok: true });
}));

router.post("/teacher/assignments/:id/copy", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const a = queryOne("SELECT * FROM assignments WHERE id=?", [req.params.id]);
  if (!a || !teacherGroup(me.id, a.group_id)) return bad(res, "Ödev bulunamadı veya yetkin yok", 404);
  const b = parse(z.object({ group_ids: z.array(z.string()).min(1), due_at: z.string().nullable().optional() }), req.body || {});
  const targets = [...new Set(b.group_ids)].filter((gid) => !!teacherGroup(me.id, gid));
  if (!targets.length) return bad(res, "Hedef sınıf bulunamadı", 403);
  const created: string[] = [];
  for (const gid of targets) {
    const aid = id("asg");
    const now = nowIso();
    const file = duplicateAttachmentFile(a.attachment_file);
    transaction(() => {
      execute(`INSERT INTO assignments(id,group_id,teacher_id,title,description,due_at,topic_id,target_minutes,priority,
        attachment_name,attachment_file,attachment_url,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [aid, gid, me.id, a.title, a.description, b.due_at === undefined ? a.due_at : b.due_at,
          a.topic_id, a.target_minutes, a.priority, a.attachment_name, file, a.attachment_url, now, now]);
      for (const m of queryAll("SELECT user_id FROM group_members WHERE group_id=? AND role='student'", [gid])) {
        execute("INSERT INTO assignment_submissions(id,assignment_id,student_id,status,updated_at) VALUES(?,?,?,?,?)",
          [id("submission"), aid, m.user_id, "assigned", now]);
      }
    });
    created.push(aid);
  }
  ok(res, { created });
}));

router.post("/teacher/assignments/:id/remind", ah((req: any, res: any) => {
  const me = requireTeacher(req, res);
  if (!me) return;
  const a = queryOne("SELECT * FROM assignments WHERE id=?", [req.params.id]);
  if (!a || !teacherGroup(me.id, a.group_id)) return bad(res, "Ödev bulunamadı veya yetkin yok", 404);
  const pending = queryAll(`SELECT s.student_id, u.name as student_name FROM assignment_submissions s
    JOIN users u ON u.id=s.student_id WHERE s.assignment_id=? AND s.status IN ('assigned','accepted') ORDER BY u.name`, [a.id]);
  if (!pending.length) return bad(res, "Bekleyen öğrenci yok", 400);
  const pid = id("post");
  const now = nowIso();
  const content = `Hatırlatma: "${a.title}" ödevi${a.due_at ? ` (son teslim: ${a.due_at})` : ""} henüz tamamlanmadı. Bekleyenler: ${pending.map((p) => p.student_name).join(", ")}`;
  execute("INSERT INTO group_posts(id,group_id,user_id,content,pinned,pinned_at,created_at,updated_at) VALUES(?,?,?,?,1,?,?,?)",
    [pid, a.group_id, me.id, content, now, now, now]);
  ok(res, queryOne("SELECT * FROM group_posts WHERE id=?", [pid]));
}));

// ---------- CLASSROOM (hesaplar + yerel kullanıcı) ----------
function joinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!queryOne("SELECT id FROM groups WHERE join_code=?", [code])) return code;
  }
  return "GRP" + String(Date.now()).slice(-6);
}

function memberUser(input: { name: string; email?: string | null; color?: string | null; role?: string }) {
  const email = input.email?.trim() || null;
  let user = email ? queryOne("SELECT * FROM users WHERE lower(email)=lower(?) LIMIT 1", [email]) : undefined;
  if (!user) {
    const uid = id("usr");
    const now = nowIso();
    execute("INSERT INTO users(id,name,email,role,avatar_color,is_local,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
      [uid, input.name.trim(), email, input.role || "student", input.color || "#38bdf8", 0, now, now]);
    user = queryOne("SELECT * FROM users WHERE id=?", [uid]);
  }
  return user;
}

function submissionStats(subs: any[]) {
  const done = subs.filter((s) => s.status === "done").length;
  const accepted = subs.filter((s) => s.status === "accepted").length;
  const late = subs.filter((s) => s.status === "late").length;
  return { total: subs.length, done, accepted, late, assigned: subs.filter((s) => s.status === "assigned").length, pct: subs.length ? Math.round(((done + late) / subs.length) * 100) : 0 };
}

function assignmentView(a: any) {
  const subs = queryAll(`SELECT s.*, u.name as student_name, u.avatar_color as student_color
    FROM assignment_submissions s JOIN users u ON u.id=s.student_id
    WHERE s.assignment_id=? ORDER BY u.name`, [a.id]);
  const topic = a.topic_id
    ? queryOne("SELECT t.name, s.name as subject FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=?", [a.topic_id])
    : null;
  return { ...a, topic_name: topic?.name || null, subject: topic?.subject || null, attachment: attachmentView(a, "assignment"), submissions: subs, stats: submissionStats(subs) };
}

function groupMember(groupId: string, userId: string) {
  return queryOne("SELECT * FROM group_members WHERE group_id=? AND user_id=?", [groupId, userId]);
}

function isAdmin(req: any): boolean {
  return isAdminUser(currentUser(req));
}

// Ortak müfredatı silmek yönetici yetkisi ister; kişisel ilerleme herkese açıktır.
function requireCurriculumAdmin(req: any, res: any): boolean {
  if (req.user && !isAdminUser(req.user)) { bad(res, "Müfredatı silmek için yönetici olmalısın", 403); return false; }
  return true;
}

function canManageGroup(req: any, group: any): boolean {
  const me = currentUser(req);
  if (!me) return false;
  if (!req.user) return true; // yerel cihaz sahibi
  if (isAdminUser(me)) return true;
  if (group.owner_id === me.id) return true;
  return groupMember(group.id, me.id)?.role === "teacher";
}

function requireManageGroup(req: any, res: any, group: any): boolean {
  if (canManageGroup(req, group)) return true;
  bad(res, "Bu işlem için grup yöneticisi olmalısın", 403);
  return false;
}

// Grup sohbeti erişim katmanı: oturum açmış her kullanıcı için grup üyeliği zorunludur.
// Yerel cihaz sahibi (Bearer oturumu yok) tüm grupların yöneticisi sayılır.
function chatAccess(req: any, group: any) {
  const me = currentUser(req);
  if (!me) return null;
  if (req.user) {
    const membership = groupMember(group.id, me.id);
    if (!membership) return null;
    return {
      me,
      membership,
      isTeacher: membership.role === "teacher" || isAdminUser(me),
      canManage: canManageGroup(req, group),
    };
  }
  return { me, membership: { role: "teacher" }, isTeacher: true, canManage: true };
}

// Sohbet kurallarının tek kaynağı: hem API yanıtında hem mesaj isteklerinde kullanılır.
function chatView(req: any, group: any, access: any) {
  const enabled = Number(group.chat_enabled ?? 1) === 1;
  const allowStudentPosts = Number(group.allow_student_posts ?? 1) === 1;
  let blockedMessage: string | null = null;
  if (!access.isTeacher) {
    if (!enabled) {
      blockedMessage = group.chat_closed_reason
        ? `Sohbet kapatıldı: ${group.chat_closed_reason}`
        : "Bu grubun sohbeti öğretmen tarafından kapatıldı.";
    } else if (!allowStudentPosts) {
      blockedMessage = "Bu grupta öğrenci yazması öğretmen tarafından kapatıldı.";
    }
  }
  return {
    enabled,
    allowStudentPosts,
    closedReason: enabled ? null : (group.chat_closed_reason || null),
    isTeacher: access.isTeacher,
    canManage: access.canManage,
    canPost: !blockedMessage,
    blockedMessage,
  };
}

function postsView(groupId: string) {
  return queryAll(`SELECT p.*, u.name as author_name, u.avatar_color as author_color,
      CASE WHEN u.is_local=1 OR u.role='admin' THEN 'teacher' ELSE COALESCE(m.role, u.role) END as author_role
    FROM group_posts p JOIN users u ON u.id=p.user_id
    LEFT JOIN group_members m ON m.group_id=p.group_id AND m.user_id=p.user_id
    WHERE p.group_id=? ORDER BY p.pinned DESC, p.created_at ASC`, [groupId])
    .map((p) => ({ ...p, attachment: attachmentView(p, "post") }));
}

// PDF ekleri yalnızca o grubun üyeleri tarafından açılabilir.
router.get("/attachments/:kind/:id", ah((req: any, res: any) => {
  const kind = req.params.kind;
  if (kind !== "assignment" && kind !== "post" && kind !== "material" && kind !== "scheduled" && kind !== "template") return bad(res, "Geçersiz ek türü", 400);
  const table = kind === "assignment" ? "assignments" : kind === "material" ? "teacher_materials"
    : kind === "scheduled" ? "teacher_scheduled_messages" : kind === "template" ? "teacher_assignment_templates" : "group_posts";
  const row = queryOne(`SELECT * FROM ${table} WHERE id=?`, [req.params.id]);
  const fileField = kind === "material" ? "file" : "attachment_file";
  if (!row || !row[fileField]) return bad(res, "Dosya bulunamadı", 404);
  if (kind === "material" || kind === "scheduled" || kind === "template") {
    const me = requireTeacher(req, res);
    if (!me) return;
    if (row.owner_id !== me.id) return bad(res, "Bu dosyaya erişimin yok", 403);
  } else {
    const group = queryOne("SELECT * FROM groups WHERE id=?", [row.group_id]);
    if (!group) return bad(res, "Grup bulunamadı", 404);
    const access = kind === "assignment"
      ? (canManageGroup(req, group) || (currentUser(req) && groupMember(group.id, currentUser(req).id)))
      : chatAccess(req, group);
    if (!access) return bad(res, "Bu dosyaya erişimin yok", 403);
  }
  const file = path.basename(row[fileField]);
  const filePath = path.join(UPLOAD_DIR, file);
  if (!fs.existsSync(filePath)) return bad(res, "Dosya bulunamadı", 404);
  const name = String((kind === "material" ? row.name : row.attachment_name) || "odev.pdf").replace(/[\r\n"\\]/g, "_");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="odev.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.setHeader("Cache-Control", "private, no-store");
  return res.sendFile(filePath);
}));

router.get("/classroom/status", ah((req: any, res: any) => {
  ok(res, {
    ...onlineReadiness(),
    currentUser: currentUser(req),
    isAdmin: isAdmin(req),
    groups: Number(queryOne("SELECT COUNT(*) as c FROM groups")?.c || 0),
    assignments: Number(queryOne("SELECT COUNT(*) as c FROM assignments")?.c || 0),
  });
}));

router.get("/classroom/students", ah((req: any, res: any) => {
  if (req.user && req.user.role === "student" && !isAdminUser(req.user)) {
    return bad(res, "Bu liste yalnızca öğretmenler içindir", 403);
  }
  ok(res, queryAll(`SELECT DISTINCT u.* FROM users u JOIN group_members m ON m.user_id=u.id
    WHERE m.role='student' ORDER BY u.name`));
}));

router.get("/groups", ah((req: any, res: any) => {
  const me = currentUser(req);
  const rows = req.user
    ? queryAll("SELECT g.* FROM groups g JOIN group_members m ON m.group_id=g.id WHERE m.user_id=? ORDER BY g.created_at DESC", [me.id])
    : queryAll("SELECT * FROM groups ORDER BY created_at DESC");
  ok(res, rows.map((g) => ({
    ...g,
    member_count: Number(queryOne("SELECT COUNT(*) as c FROM group_members WHERE group_id=?", [g.id])?.c || 0),
    student_count: Number(queryOne("SELECT COUNT(*) as c FROM group_members WHERE group_id=? AND role='student'", [g.id])?.c || 0),
    assignment_count: Number(queryOne("SELECT COUNT(*) as c FROM assignments WHERE group_id=?", [g.id])?.c || 0),
  })));
}));

router.post("/groups", ah((req: any, res: any) => {
  const b = parse(z.object({ name: z.string().min(1), description: z.string().optional().nullable(), color: z.string().optional().nullable() }), req.body);
  const me = currentUser(req);
  if (!me) return bad(res, "Kullanıcı bulunamadı. Online modda oturum gerekir.", 401);
  if (me.role === "teacher" && me.teacher_status === "pending") {
    return bad(res, "Öğretmen hesabın yönetici onayı bekliyor. Onaylanınca grup açabilirsin.", 403);
  }
  if (me.role === "student" && !isAdminUser(me)) {
    return bad(res, "Sınıf oluşturma yetkin yok", 403);
  }
  const gid = id("grp");
  const now = nowIso();
  execute("INSERT INTO groups(id,name,description,owner_id,join_code,color,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
    [gid, b.name, b.description || null, me.id, joinCode(), b.color || "#8b7cf6", now, now]);
  const canTeach = Number(me.is_local) === 1 || me.role === "admin" || (me.role === "teacher" && me.teacher_status === "approved");
  const memberRole = canTeach ? "teacher" : "student";
  execute("INSERT INTO group_members(id,group_id,user_id,role,joined_at) VALUES(?,?,?,?,?)", [id("mem"), gid, me.id, memberRole, now]);
  ok(res, queryOne("SELECT * FROM groups WHERE id=?", [gid]));
}));

// Davet koduyla gruba katılma.
router.post("/groups/join", ah((req: any, res: any) => {
  const b = parse(z.object({ join_code: z.string().min(4) }), req.body);
  const me = currentUser(req);
  if (!me) return bad(res, "Kullanıcı bulunamadı", 401);
  const group = queryOne("SELECT * FROM groups WHERE upper(join_code)=upper(?)", [b.join_code.trim()]);
  if (!group) return bad(res, "Bu kodla grup bulunamadı", 404);
  if (groupMember(group.id, me.id)) return bad(res, "Zaten bu gruptasın", 409);
  const role = me.role === "teacher" ? "teacher" : "student";
  const now = nowIso();
  transaction(() => {
    execute("INSERT INTO group_members(id,group_id,user_id,role,joined_at) VALUES(?,?,?,?,?)", [id("mem"), group.id, me.id, role, now]);
    if (role === "student") {
      for (const a of queryAll("SELECT id FROM assignments WHERE group_id=?", [group.id])) {
        execute("INSERT OR IGNORE INTO assignment_submissions(id,assignment_id,student_id,status,updated_at) VALUES(?,?,?,?,?)",
          [id("submission"), a.id, me.id, "assigned", now]);
      }
    }
  });
  ok(res, group);
}));

router.get("/groups/:id", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  const access = chatAccess(req, group);
  if (!access) return bad(res, "Bu gruba erişimin yok", 403);
  const members = queryAll(`SELECT u.id,u.name,u.email,u.username,u.role as user_role,u.avatar_color,m.role as member_role,m.joined_at
    FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.role, u.name`, [group.id]);
  const assignments = queryAll("SELECT * FROM assignments WHERE group_id=? ORDER BY created_at DESC", [group.id]).map((a) => {
    const view = assignmentView(a);
    if (!access.isTeacher) {
      view.submissions = view.submissions.filter((s: any) => s.student_id === access.me.id);
      view.stats = submissionStats(view.submissions);
    }
    return view;
  });
  ok(res, {
    group,
    members,
    assignments,
    posts: postsView(group.id),
    chat: chatView(req, group, access),
    canManage: access.canManage,
    currentUserId: access.me.id,
  });
}));

// Grup sohbeti geçmişi: yalnızca grup üyeleri okuyabilir; kapatılsa da eski mesajlar görünür.
router.get("/groups/:id/posts", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  if (!chatAccess(req, group)) return bad(res, "Bu gruba erişimin yok", 403);
  ok(res, postsView(group.id));
}));

router.post("/groups/:id/posts", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  const access = chatAccess(req, group);
  if (!access) return bad(res, "Bu gruba erişimin yok", 403);
  const chat = chatView(req, group, access);
  if (!chat.canPost) return bad(res, chat.blockedMessage || "Mesaj gönderemezsin", 403);
  const b = parse(z.object({ content: z.string().max(4000).optional() }), req.body || {});
  let at;
  try { at = resolveAttachment(req, res, req.body, access.isTeacher); }
  catch (e: any) { return bad(res, e.message, 403); }
  if (!at) return;
  const content = String(b.content || "").trim();
  if (!content && !at.attachment_file && !at.attachment_url) return bad(res, "Mesaj yazın veya PDF/bağlantı ekleyin");
  const pid = id("post");
  const now = nowIso();
  execute(`INSERT INTO group_posts(id,group_id,user_id,content,attachment_name,attachment_file,attachment_url,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?)`,
    [pid, group.id, access.me.id, content, at.attachment_name, at.attachment_file, at.attachment_url, now, now]);
  const post = queryOne(`SELECT p.*, u.name as author_name, u.avatar_color as author_color,
      CASE WHEN u.is_local=1 OR u.role='admin' THEN 'teacher'
        ELSE COALESCE((SELECT m.role FROM group_members m WHERE m.group_id=p.group_id AND m.user_id=p.user_id), u.role) END as author_role
    FROM group_posts p JOIN users u ON u.id=p.user_id WHERE p.id=?`, [pid]);
  ok(res, { ...post, attachment: attachmentView(post, "post") });
}));

// Mesaj sabitleme: yalnızca öğretmen / grup yöneticisi.
router.patch("/posts/:id/pin", ah((req: any, res: any) => {
  const post = queryOne("SELECT * FROM group_posts WHERE id=?", [req.params.id]);
  if (!post) return bad(res, "Mesaj bulunamadı", 404);
  const group = queryOne("SELECT * FROM groups WHERE id=?", [post.group_id]);
  const access = chatAccess(req, group);
  if (!access) return bad(res, "Bu gruba erişimin yok", 403);
  if (!access.isTeacher) return bad(res, "Mesajı yalnızca öğretmen sabitleyebilir", 403);
  const b = parse(z.object({ pinned: z.boolean().optional() }), req.body || {});
  const pinned = b.pinned === undefined ? Number(post.pinned || 0) === 0 : b.pinned;
  execute("UPDATE group_posts SET pinned=?, pinned_at=? WHERE id=?", [pinned ? 1 : 0, pinned ? nowIso() : null, post.id]);
  ok(res, queryOne(`SELECT p.*, u.name as author_name, u.avatar_color as author_color,
      CASE WHEN u.is_local=1 OR u.role='admin' THEN 'teacher'
        ELSE COALESCE((SELECT m.role FROM group_members m WHERE m.group_id=p.group_id AND m.user_id=p.user_id), u.role) END as author_role
    FROM group_posts p JOIN users u ON u.id=p.user_id WHERE p.id=?`, [post.id]));
}));

router.delete("/posts/:id", ah((req: any, res: any) => {
  const post = queryOne("SELECT * FROM group_posts WHERE id=?", [req.params.id]);
  if (!post) return bad(res, "Mesaj bulunamadı", 404);
  const group = queryOne("SELECT * FROM groups WHERE id=?", [post.group_id]);
  const access = chatAccess(req, group);
  if (!access) return bad(res, "Bu gruba erişimin yok", 403);
  if (post.user_id !== access.me.id && !access.isTeacher) return bad(res, "Bu mesajı silme yetkin yok", 403);
  execute("DELETE FROM group_posts WHERE id=?", [post.id]);
  cleanupAttachmentFile(post.attachment_file);
  ok(res, { ok: true });
}));

router.put("/groups/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!existing) return bad(res, "Grup bulunamadı", 404);
  if (!requireManageGroup(req, res, existing)) return;
  const b = parse(z.object({
    name: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    color: z.string().nullable().optional(),
    allow_student_posts: z.boolean().optional(),
    chat_enabled: z.boolean().optional(),
    chat_closed_reason: z.string().max(300).nullable().optional(),
  }), req.body);
  const chatEnabled = b.chat_enabled === undefined ? Number(existing.chat_enabled ?? 1) === 1 : b.chat_enabled;
  const reason = chatEnabled ? null : (b.chat_closed_reason ?? existing.chat_closed_reason ?? null);
  execute(`UPDATE groups SET name=?,description=?,color=?,allow_student_posts=?,chat_enabled=?,chat_closed_reason=?,updated_at=? WHERE id=?`,
    [b.name ?? existing.name, b.description === undefined ? existing.description : b.description,
      b.color === undefined ? existing.color : b.color,
      b.allow_student_posts === undefined ? Number(existing.allow_student_posts ?? 1) : (b.allow_student_posts ? 1 : 0),
      chatEnabled ? 1 : 0, reason && String(reason).trim() ? String(reason).trim() : null,
      nowIso(), existing.id]);
  ok(res, queryOne("SELECT * FROM groups WHERE id=?", [existing.id]));
}));

router.delete("/groups/:id", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  if (!requireManageGroup(req, res, group)) return;
  transaction(() => {
    execute("UPDATE tasks SET assignment_submission_id=NULL WHERE assignment_submission_id IN (SELECT s.id FROM assignment_submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.group_id=?)", [req.params.id]);
    execute("DELETE FROM groups WHERE id=?", [req.params.id]);
  });
  ok(res, { ok: true });
}));

router.post("/groups/:id/members", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  if (!requireManageGroup(req, res, group)) return;
  const b = parse(z.object({ name: z.string().min(1), email: z.string().optional().nullable(), color: z.string().optional().nullable(), role: z.enum(["student", "teacher"]).default("student") }), req.body);
  const user = memberUser({ ...b, role: b.role });
  const exists = queryOne("SELECT id FROM group_members WHERE group_id=? AND user_id=?", [group.id, user.id]);
  if (exists) return bad(res, "Bu kişi zaten grupta", 409);
  execute("INSERT INTO group_members(id,group_id,user_id,role,joined_at) VALUES(?,?,?,?,?)", [id("mem"), group.id, user.id, b.role, nowIso()]);
  // Yeni öğrenciye mevcut ödevler de atanır.
  if (b.role === "student") {
    for (const a of queryAll("SELECT id FROM assignments WHERE group_id=?", [group.id])) {
      execute("INSERT OR IGNORE INTO assignment_submissions(id,assignment_id,student_id,status,updated_at) VALUES(?,?,?,?,?)",
        [id("submission"), a.id, user.id, "assigned", nowIso()]);
    }
  }
  ok(res, { ...user, member_role: b.role });
}));

router.delete("/groups/:id/members/:userId", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  if (!requireManageGroup(req, res, group)) return;
  const member = queryOne("SELECT * FROM group_members WHERE group_id=? AND user_id=?", [req.params.id, req.params.userId]);
  if (!member) return bad(res, "Üye bulunamadı", 404);
  transaction(() => {
    execute("UPDATE tasks SET assignment_submission_id=NULL WHERE assignment_submission_id IN (SELECT id FROM assignment_submissions WHERE student_id=? AND assignment_id IN (SELECT id FROM assignments WHERE group_id=?))", [req.params.userId, req.params.id]);
    execute("DELETE FROM group_members WHERE id=?", [member.id]);
    execute("DELETE FROM assignment_submissions WHERE student_id=? AND assignment_id IN (SELECT id FROM assignments WHERE group_id=?)", [req.params.userId, req.params.id]);
  });
  ok(res, { ok: true });
}));

router.post("/groups/:id/assignments", ah((req: any, res: any) => {
  const group = queryOne("SELECT * FROM groups WHERE id=?", [req.params.id]);
  if (!group) return bad(res, "Grup bulunamadı", 404);
  if (!requireManageGroup(req, res, group)) return;
  const me = currentUser(req);
  if (!me) return bad(res, "Kullanıcı bulunamadı", 401);
  const b = parse(z.object({
    title: z.string().min(1),
    description: z.string().optional().nullable(),
    due_at: z.string().optional().nullable(),
    topic_id: z.string().optional().nullable(),
    target_minutes: z.number().int().nonnegative().optional().nullable(),
    priority: z.enum(["low", "medium", "high"]).default("medium"),
  }), req.body);
  if (b.topic_id && !queryOne("SELECT id FROM topics WHERE id=?", [b.topic_id])) return bad(res, "Konu bulunamadı", 404);
  let at;
  try { at = resolveAttachment(req, res, req.body, true); }
  catch (e: any) { return bad(res, e.message, 400); }
  if (!at) return;
  const aid = id("asg");
  const now = nowIso();
  transaction(() => {
    execute(`INSERT INTO assignments(id,group_id,teacher_id,title,description,due_at,topic_id,target_minutes,priority,
      attachment_name,attachment_file,attachment_url,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [aid, group.id, me.id, b.title, b.description || null, b.due_at || null, b.topic_id || null, b.target_minutes ?? null, b.priority,
        at.attachment_name, at.attachment_file, at.attachment_url, now, now]);
    for (const m of queryAll("SELECT user_id FROM group_members WHERE group_id=? AND role='student'", [group.id])) {
      execute("INSERT INTO assignment_submissions(id,assignment_id,student_id,status,updated_at) VALUES(?,?,?,?,?)",
        [id("submission"), aid, m.user_id, "assigned", now]);
    }
  });
  ok(res, assignmentView(queryOne("SELECT * FROM assignments WHERE id=?", [aid])));
}));

router.put("/assignments/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM assignments WHERE id=?", [req.params.id]);
  if (!existing) return bad(res, "Ödev bulunamadı", 404);
  const group = queryOne("SELECT * FROM groups WHERE id=?", [existing.group_id]);
  if (!requireManageGroup(req, res, group)) return;
  const b = parse(z.object({
    title: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    due_at: z.string().nullable().optional(),
    topic_id: z.string().nullable().optional(),
    target_minutes: z.number().int().nonnegative().nullable().optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
  }), req.body);
  let attachmentName = existing.attachment_name ?? null;
  let attachmentFile = existing.attachment_file ?? null;
  let attachmentUrl = existing.attachment_url ?? null;
  if (req.body?.attachment_file || req.body?.attachment_url !== undefined || req.body?.material_id) {
    let at;
    try { at = resolveAttachment(req, res, req.body, true); }
    catch (e: any) { return bad(res, e.message, 400); }
    if (!at) return;
    attachmentName = at.attachment_name; attachmentFile = at.attachment_file; attachmentUrl = at.attachment_url;
    cleanupAttachmentFile(existing.attachment_file);
  }
  execute("UPDATE assignments SET title=?,description=?,due_at=?,topic_id=?,target_minutes=?,priority=?,attachment_name=?,attachment_file=?,attachment_url=?,updated_at=? WHERE id=?",
    [b.title ?? existing.title, b.description === undefined ? existing.description : b.description,
      b.due_at === undefined ? existing.due_at : b.due_at, b.topic_id === undefined ? existing.topic_id : b.topic_id,
      b.target_minutes === undefined ? existing.target_minutes : b.target_minutes, b.priority ?? existing.priority,
      attachmentName, attachmentFile, attachmentUrl, nowIso(), existing.id]);
  ok(res, assignmentView(queryOne("SELECT * FROM assignments WHERE id=?", [existing.id])));
}));

router.delete("/assignments/:id", ah((req: any, res: any) => {
  const assignment = queryOne("SELECT * FROM assignments WHERE id=?", [req.params.id]);
  if (!assignment) return bad(res, "Ödev bulunamadı", 404);
  const group = queryOne("SELECT * FROM groups WHERE id=?", [assignment.group_id]);
  if (!requireManageGroup(req, res, group)) return;
  transaction(() => {
    execute("UPDATE tasks SET assignment_submission_id=NULL WHERE assignment_submission_id IN (SELECT id FROM assignment_submissions WHERE assignment_id=?)", [req.params.id]);
    execute("DELETE FROM assignments WHERE id=?", [req.params.id]);
  });
  cleanupAttachmentFile(assignment.attachment_file);
  ok(res, { ok: true });
}));

router.get("/assignments", ah((req: any, res: any) => {
  const studentId = req.user?.role === "student" ? req.user.id : (req.query.student_id as string | undefined);
  if (studentId) {
    return ok(res, queryAll(`SELECT s.*, a.title, a.description, a.due_at, a.priority, a.target_minutes, a.group_id,
        a.attachment_name, a.attachment_file, a.attachment_url,
        g.name as group_name, t.name as topic_name
      FROM assignment_submissions s
      JOIN assignments a ON a.id=s.assignment_id
      JOIN groups g ON g.id=a.group_id
      LEFT JOIN topics t ON t.id=a.topic_id
      WHERE s.student_id=? ORDER BY CASE s.status WHEN 'assigned' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, a.due_at IS NULL, a.due_at, a.created_at DESC`, [studentId])
      .map((a) => ({ ...a, attachment: attachmentView({ ...a, id: a.assignment_id }, "assignment") })));
  }
  if (req.user) {
    return ok(res, queryAll(`SELECT a.* FROM assignments a JOIN group_members m ON m.group_id=a.group_id
      WHERE m.user_id=? AND m.role='teacher' ORDER BY a.created_at DESC`, [req.user.id]).map(assignmentView));
  }
  ok(res, queryAll("SELECT * FROM assignments ORDER BY created_at DESC").map(assignmentView));
}));

router.post("/assignments/:id/accept", ah((req: any, res: any) => {
  const a = queryOne("SELECT * FROM assignments WHERE id=?", [req.params.id]);
  if (!a) return bad(res, "Ödev bulunamadı", 404);
  const b = parse(z.object({ student_id: z.string().optional().nullable() }), req.body || {});
  const me = currentUser(req);
  // Giriş yapmış öğrenci yalnızca kendi ödevini kabul eder; yerel modda öğrenci seçilebilir.
  const studentId = req.user ? req.user.id : (b.student_id || me?.id);
  if (!studentId) return bad(res, "Öğrenci belirtilmedi", 400);
  const sub = queryOne("SELECT * FROM assignment_submissions WHERE assignment_id=? AND student_id=?", [a.id, studentId]);
  if (!sub) return bad(res, "Bu öğrenciye atanmış ödev bulunamadı", 404);
  if (sub.status === "done" || sub.status === "late") return bad(res, "Ödev zaten tamamlanmış", 400);
  const student = queryOne("SELECT * FROM users WHERE id=?", [studentId]);
  const topic = a.topic_id ? queryOne("SELECT t.name, s.name as subject FROM topics t JOIN subjects s ON s.id=t.subject_id WHERE t.id=?", [a.topic_id]) : null;
  transaction(() => {
    execute("UPDATE assignment_submissions SET status='accepted', updated_at=? WHERE id=?", [nowIso(), sub.id]);
    if (!queryOne("SELECT id FROM tasks WHERE assignment_submission_id=?", [sub.id])) {
      const tid = id("task");
      const now = nowIso();
      const date = a.due_at || localDateStr();
      // Giriş yapmış öğrencide görev ona aittir. Yerel demoda (oturum yok) yerel kullanıcının
      // programına düşer; böylece öğretmen simülasyonu tek ekranda görülebilir.
      const taskOwner = req.user ? req.user.id : uid(req);
      const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM tasks WHERE date IS ? AND owner_id = ?", [date, taskOwner])?.m ?? -1;
      execute(`INSERT INTO tasks(id,title,subject,topic_id,camp_id,date,start_time,estimated_minutes,task_type,priority,status,description,order_index,completed_at,created_at,updated_at,source_video_id,source_topic_id,source_plan_key,assignment_submission_id,owner_id)
               VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [tid, `Ödev: ${a.title} • ${student?.name || "Öğrenci"}`, topic?.subject || null, a.topic_id || null, null, date, null,
          Number(a.target_minutes) || 45, "general", a.priority || "medium", "pending", a.description || null, Number(max) + 1,
          null, now, now, null, a.topic_id || null, `assignment:${sub.id}`, sub.id, taskOwner]);
    }
  });
  ok(res, assignmentView(a));
}));

router.patch("/submissions/:id", ah((req: any, res: any) => {
  const sub = queryOne("SELECT * FROM assignment_submissions WHERE id=?", [req.params.id]);
  if (!sub) return bad(res, "Teslim bulunamadı", 404);
  const me = currentUser(req);
  if (!me) return bad(res, "Kullanıcı bulunamadı", 401);
  const asg = queryOne("SELECT group_id FROM assignments WHERE id=?", [sub.assignment_id]);
  const grp = asg ? queryOne("SELECT * FROM groups WHERE id=?", [asg.group_id]) : null;
  const teacher = grp ? canManageGroup(req, grp) : false;
  if (req.user) {
    if (req.user.id !== sub.student_id && !teacher) return bad(res, "Bu teslimi düzenleme yetkin yok", 403);
  }
  const b = parse(z.object({
    status: z.enum(["assigned", "accepted", "done", "late", "skipped"]).optional(),
    grade: z.number().nullable().optional(),
    feedback: z.string().nullable().optional(),
    content: z.string().nullable().optional(),
  }), req.body);
  if (!teacher) {
    if (b.grade !== undefined || b.feedback !== undefined || b.content !== undefined) {
      return bad(res, "Not ve geri bildirimi yalnızca öğretmen ekleyebilir", 403);
    }
    if (b.status && b.status !== "accepted" && b.status !== "done") {
      return bad(res, "Ödev durumunu yalnızca kabul et/tamamla olarak değiştirebilirsin", 403);
    }
  }
  const status = b.status ?? sub.status;
  const finished = status === "done" || status === "late";
  transaction(() => {
    execute("UPDATE assignment_submissions SET status=?,grade=?,feedback=?,content=?,submitted_at=?,updated_at=? WHERE id=?",
      [status, b.grade === undefined ? sub.grade : b.grade, b.feedback === undefined ? sub.feedback : b.feedback,
        b.content === undefined ? sub.content : b.content, finished ? (sub.submitted_at || nowIso()) : null, nowIso(), sub.id]);
    // Bağlı görev varsa durumunu aynı tut.
    const task = queryOne("SELECT id FROM tasks WHERE assignment_submission_id=?", [sub.id]);
    if (task) execute("UPDATE tasks SET status=?, completed_at=?, updated_at=? WHERE id=?",
      [finished ? "done" : "pending", finished ? (queryOne("SELECT completed_at FROM tasks WHERE id=?", [task.id])?.completed_at || nowIso()) : null, nowIso(), task.id]);
  });
  ok(res, queryOne("SELECT * FROM assignment_submissions WHERE id=?", [sub.id]));
}));

// ---------- SCHOOL TIMETABLE ----------
function timetableSubjectId(subject: string | null | undefined, examType: string | null | undefined) {
  if (!subject) return null;
  return resolveSubjectId(subject, examType || "TYT");
}

function validateTimetable(start: string, end: string, day: number, ignoreId?: string, owner?: string) {
  if (!timeRe.test(start) || !timeRe.test(end)) throw new HttpError(400, "Saatler HH:MM biçiminde olmalı");
  if (timeMinutes(end) <= timeMinutes(start)) throw new HttpError(400, "Ders bitiş saati başlangıçtan sonra olmalı");
  const rows = queryAll("SELECT id,start_time,end_time FROM timetable WHERE day_of_week=?" + (owner ? " AND owner_id=?" : ""), owner ? [day, owner] : [day]);
  for (const r of rows) {
    if (ignoreId && r.id === ignoreId) continue;
    if (timeMinutes(start) < timeMinutes(r.end_time) && timeMinutes(end) > timeMinutes(r.start_time)) {
      throw new HttpError(400, "Bu saatte zaten bir ders var");
    }
  }
}

router.get("/timetable/week", ah((req: any, res: any) => {
  const rows = queryAll("SELECT * FROM timetable WHERE owner_id=? ORDER BY day_of_week,start_time", [uid(req)]);
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day_of_week: d, lessons: rows.filter((r) => Number(r.day_of_week) === d) }));
  ok(res, { days, lessons: rows });
}));

router.get("/timetable", ah((req: any, res: any) => {
  const { day, exam_type, grade } = req.query as any;
  const conds: string[] = ["owner_id=?"];
  const params: any[] = [uid(req)];
  if (day !== undefined) { conds.push("day_of_week=?"); params.push(Number(day)); }
  if (exam_type) { conds.push("exam_type=?"); params.push(exam_type); }
  if (grade) { conds.push("(grade LIKE ? OR grade IS NULL)"); params.push(`%${grade}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  ok(res, queryAll(`SELECT * FROM timetable ${where} ORDER BY day_of_week,start_time`, params));
}));

const timetableLessonSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string(),
  end_time: z.string(),
  subject: z.string().optional().nullable(),
  subject_id: z.string().optional().nullable(),
  teacher: z.string().optional().nullable(),
  room: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  grade: z.string().optional().nullable(),
  exam_type: z.enum(["TYT", "AYT"]).optional().nullable(),
});

function insertTimetableLesson(b: any, owner: string) {
  validateTimetable(b.start_time, b.end_time, b.day_of_week, undefined, owner);
  const tid = id("tt");
  const now = nowIso();
  const subjectId = b.subject_id || timetableSubjectId(b.subject, b.exam_type);
  execute(`INSERT INTO timetable(id,day_of_week,start_time,end_time,subject,subject_id,teacher,room,notes,grade,exam_type,created_at,updated_at,owner_id)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [tid, b.day_of_week, b.start_time, b.end_time, b.subject || null, subjectId, b.teacher || null, b.room || null,
      b.notes || null, b.grade || null, b.exam_type || null, now, now, owner]);
  return queryOne("SELECT * FROM timetable WHERE id=?", [tid]);
}

router.post("/timetable", ah((req: any, res: any) => {
  const b = parse(timetableLessonSchema, req.body);
  ok(res, insertTimetableLesson(b, uid(req)));
}));

// Bir programda birden fazla dersi tek seferde ekleme. Hatalı satırlar diğerlerini engellemez.
router.post("/timetable/bulk", ah((req: any, res: any) => {
  const b = parse(z.object({ lessons: z.array(timetableLessonSchema).min(1).max(60) }), req.body);
  const created: any[] = [];
  const errors: Array<{ index: number; error: string; lesson: any }> = [];
  transaction(() => {
    b.lessons.forEach((item: any, index: number) => {
      try { created.push(insertTimetableLesson(item, uid(req))); }
      catch (e: any) { errors.push({ index, error: e?.message || "Eklenemedi", lesson: item }); }
    });
  });
  ok(res, {
    ok: true, created, errors,
    message: `${created.length} ders saati eklendi${errors.length ? `, ${errors.length} satır eklenemedi` : ""}.`,
  });
}));

router.put("/timetable/:id", ah((req: any, res: any) => {
  const existing = queryOne("SELECT * FROM timetable WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  if (!existing) return bad(res, "Ders saati bulunamadı", 404);
  const b = parse(z.object({
    day_of_week: z.number().int().min(0).max(6).optional(),
    start_time: z.string().optional(),
    end_time: z.string().optional(),
    subject: z.string().optional().nullable(),
    subject_id: z.string().optional().nullable(),
    teacher: z.string().optional().nullable(),
    room: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    grade: z.string().optional().nullable(),
    exam_type: z.enum(["TYT", "AYT"]).optional().nullable(),
  }), req.body);
  const merged = { ...existing, ...b };
  validateTimetable(merged.start_time, merged.end_time, Number(merged.day_of_week), req.params.id, uid(req));
  const subjectId = b.subject_id === undefined ? existing.subject_id : b.subject_id;
  execute(`UPDATE timetable SET day_of_week=?,start_time=?,end_time=?,subject=?,subject_id=?,teacher=?,room=?,notes=?,grade=?,exam_type=?,updated_at=? WHERE id=?`,
    [merged.day_of_week, merged.start_time, merged.end_time, merged.subject ?? null, subjectId, merged.teacher ?? null,
      merged.room ?? null, merged.notes ?? null, merged.grade ?? null, merged.exam_type ?? null, nowIso(), req.params.id]);
  ok(res, queryOne("SELECT * FROM timetable WHERE id=?", [req.params.id]));
}));

router.delete("/timetable/:id", ah((req: any, res: any) => {
  execute("DELETE FROM timetable WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  ok(res, { ok: true });
}));

// ---------- SCHEDULE FILES (görsel/PDF eki; otomatik OCR yapılmaz) ----------
router.get("/schedule-files", ah((req: any, res: any) => {
  ok(res, queryAll("SELECT id,name,mime_type,size,created_at FROM schedule_files WHERE owner_id=? ORDER BY created_at DESC", [uid(req)]));
}));

router.post("/schedule-files", ah((req: any, res: any) => {
  const b = parse(z.object({ name: z.string().min(1), mime_type: z.string().optional().nullable(), content: z.string().min(1), size: z.number().int().nonnegative().optional() }), req.body);
  const fid = id("file");
  execute("INSERT INTO schedule_files(id,name,mime_type,size,content,created_at,owner_id) VALUES(?,?,?,?,?,?,?)",
    [fid, b.name, b.mime_type || null, b.size ?? Math.round(b.content.length * 0.75), b.content, nowIso(), uid(req)]);
  ok(res, queryOne("SELECT id,name,mime_type,size,created_at FROM schedule_files WHERE id=?", [fid]));
}));

router.get("/schedule-files/:id", ah((req: any, res: any) => {
  const row = queryOne("SELECT * FROM schedule_files WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  if (!row) return bad(res, "Dosya bulunamadı", 404);
  ok(res, row);
}));

router.delete("/schedule-files/:id", ah((req: any, res: any) => {
  execute("DELETE FROM schedule_files WHERE id=? AND owner_id=?", [req.params.id, uid(req)]);
  ok(res, { ok: true });
}));

// ---------- DAILY PERFORMANCE ----------
function performanceDays(from: string, to: string, userId: string) {
  const days: any[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard++ < 400) {
    const total = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND owner_id=?", [cursor, userId])?.c || 0);
    const done = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND status='done' AND owner_id=?", [cursor, userId])?.c || 0);
    const minutesPlanned = Number(queryOne("SELECT COALESCE(SUM(estimated_minutes),0) as m FROM tasks WHERE date=? AND owner_id=?", [cursor, userId])?.m || 0);
    const minutesDone = Number(queryOne("SELECT COALESCE(SUM(estimated_minutes),0) as m FROM tasks WHERE date=? AND status='done' AND owner_id=?", [cursor, userId])?.m || 0);
    const range = dayRangeIso(cursor);
    const videoWhere = "FROM camp_videos v JOIN camps c ON c.id=v.camp_id WHERE v.watched=1 AND c.owner_id=? AND ((v.watched_at >= ? AND v.watched_at < ?) OR (v.watched_at IS NULL AND v.planned_date=?))";
    const videosWatched = Number(queryOne(`SELECT COUNT(*) as c ${videoWhere}`, [userId, range.start, range.end, cursor])?.c || 0);
    const videoMinutes = Number(queryOne(`SELECT COALESCE(SUM(v.duration_minutes),0) as m ${videoWhere}`, [userId, range.start, range.end, cursor])?.m || 0);
    const topicsCompleted = Number(queryOne("SELECT COUNT(*) as c FROM topic_progress WHERE user_id=? AND completed_at IS NOT NULL AND completed_at >= ? AND completed_at < ?", [userId, range.start, range.end])?.c || 0);
    const examNets = Number(queryOne("SELECT COALESCE(SUM(s.net),0) as n FROM exam_scores s JOIN exams e ON e.id=s.exam_id WHERE e.date=? AND e.owner_id=?", [cursor, userId])?.n || 0);
    const subjects = queryAll("SELECT DISTINCT subject FROM tasks WHERE date=? AND subject IS NOT NULL AND owner_id=?", [cursor, userId]).map((r) => r.subject);
    const user = queryOne("SELECT * FROM daily_performance WHERE date=? AND owner_id=?", [cursor, userId]);
    days.push({
      date: cursor,
      tasks: { total, done, pct: total === 0 ? 0 : Math.round((done / total) * 100) },
      minutesPlanned,
      minutesDone,
      videoMinutes,
      minutesTotal: minutesDone + videoMinutes,
      videosWatched,
      topicsCompleted,
      examNets: Math.round(examNets * 100) / 100,
      subjects,
      incomplete: queryAll("SELECT id,title,subject FROM tasks WHERE date=? AND status='pending' AND owner_id=?", [cursor, userId]),
      energy: user?.energy ?? null,
      focus_minutes: user?.focus_minutes ?? null,
      notes: user?.notes ?? null,
    });
    cursor = addDayStr(cursor, 1);
  }
  return days;
}

router.get("/performance", ah((req: any, res: any) => {
  const to = (req.query.to as string) || localDateStr();
  const from = (req.query.from as string) || addDayStr(to, -6);
  const days = performanceDays(from, to, uid(req));
  const avg = (key: string) => days.length ? Math.round(days.reduce((a: number, d: any) => a + Number(d[key] || 0), 0) / days.length) : 0;
  const today = localDateStr();
  const incompleteDays = days.filter((d) => d.incomplete.length > 0 && d.date < today);
  const carryTasks = incompleteDays.flatMap((d) => d.incomplete.map((t: any) => ({ ...t, date: d.date })));
  const oldestDate = incompleteDays[0]?.date || null;
  ok(res, {
    from, to, days,
    summary: {
      days: days.length,
      avgCompletion: avg("tasks.pct"),
      avgMinutesDone: avg("minutesDone"),
      avgVideos: avg("videosWatched"),
      totalTopicsCompleted: days.reduce((a: number, d: any) => a + d.topicsCompleted, 0),
      carryOver: {
        count: carryTasks.length,
        oldestDate,
        tasks: carryTasks,
        suggestion: carryTasks.length
          ? `${carryTasks.length} tamamlanmamış görev var; en eskisi ${oldestDate} tarihinde. Onaylarsan o günün görevlerini sonraki güne taşırım.`
          : "Devredilecek tamamlanmamış görev yok.",
      },
    },
  });
}));

router.post("/performance", ah((req: any, res: any) => {
  const b = parse(z.object({
    date: z.string(),
    energy: z.number().int().min(1).max(10).optional().nullable(),
    focus_minutes: z.number().int().nonnegative().optional().nullable(),
    notes: z.string().optional().nullable(),
  }), req.body);
  const owner = uid(req);
  const existing = queryOne("SELECT id FROM daily_performance WHERE date=? AND owner_id=?", [b.date, owner]);
  const pid = existing?.id || id("perf");
  const now = nowIso();
  if (existing) {
    execute("UPDATE daily_performance SET energy=?,focus_minutes=?,notes=?,updated_at=? WHERE id=?",
      [b.energy ?? null, b.focus_minutes ?? null, b.notes ?? null, now, pid]);
  } else {
    execute("INSERT INTO daily_performance(id,owner_id,date,energy,focus_minutes,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
      [pid, owner, b.date, b.energy ?? null, b.focus_minutes ?? null, b.notes ?? null, now, now]);
  }
  ok(res, performanceDays(b.date, b.date, owner)[0]);
}));

// ---------- DASHBOARD ----------
router.get("/dashboard", ah((req: any, res: any) => {
  const owner = uid(req);
  const today = (req.query.date as string) || localDateStr();
  const todayTasks = queryAll("SELECT * FROM tasks WHERE date=? AND owner_id=? ORDER BY CASE WHEN start_time IS NULL THEN 1 ELSE 0 END, start_time, order_index", [today, owner]);
  const todayDone = todayTasks.filter((t: any) => t.status === "done").length;
  const todayTotal = todayTasks.length;
  const todayPct = todayTotal === 0 ? 0 : Math.round((todayDone / todayTotal) * 100);

  const camps = queryAll("SELECT * FROM camps WHERE status='active' AND owner_id=? ORDER BY created_at DESC", [owner]);
  const campStats = camps.map(c => {
    const total = queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=?", [c.id])?.c || 0;
    const done = queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=? AND watched=1", [c.id])?.c || 0;
    return { ...c, total_videos: Number(total), completed_videos: Number(done), progress: Number(total) === 0 ? 0 : Math.round((Number(done) / Number(total)) * 100) };
  });

  const todayVideos = queryAll(`
    SELECT v.*, c.name as camp_name, c.subject as camp_subject, c.color as camp_color, t.name as topic_name
    FROM camp_videos v JOIN camps c ON c.id=v.camp_id
    LEFT JOIN topics t ON t.id=v.topic_id
    WHERE v.watched=0 AND v.planned_date=? AND c.owner_id=?
    ORDER BY v.order_index
  `, [today, owner]);

  const overdueVideos = queryAll(`
    SELECT v.*, c.name as camp_name, c.subject as camp_subject, c.color as camp_color, t.name as topic_name
    FROM camp_videos v JOIN camps c ON c.id=v.camp_id
    LEFT JOIN topics t ON t.id=v.topic_id
    WHERE v.watched=0 AND v.planned_date IS NOT NULL AND v.planned_date < ? AND c.owner_id=?
    ORDER BY v.planned_date ASC
  `, [today, owner]);

  const overdueTasks = queryAll("SELECT * FROM tasks WHERE status='pending' AND date IS NOT NULL AND date < ? AND owner_id=? ORDER BY date ASC", [today, owner]);
  const upcomingExams = queryAll("SELECT * FROM exams WHERE date >= ? AND owner_id=? ORDER BY date ASC LIMIT 5", [today, owner]);

  const days: any[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today + "T00:00:00");
    d.setDate(d.getDate() - i);
    const ds = dayStr(d);
    const total = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND owner_id=?", [ds, owner])?.c || 0);
    const done = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND status='done' AND owner_id=?", [ds, owner])?.c || 0);
    const watched = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos v JOIN camps c ON c.id=v.camp_id WHERE v.planned_date=? AND v.watched=1 AND c.owner_id=?", [ds, owner])?.c || 0);
    days.push({ date: ds, label: ds.slice(5), total, done, watched, pct: total === 0 ? 0 : Math.round((done / total) * 100) });
  }

  const subjects = queryAll("SELECT * FROM subjects ORDER BY exam_type, order_index");
  const topics = queryAll("SELECT * FROM topics WHERE COALESCE(archived,0)=0").map((t) => topicView(t, owner));
  const bySub: Record<string, any[]> = {};
  for (const t of topics) (bySub[t.subject_id] ||= []).push(t);
  const subjectProgress = subjects.map(s => {
    const ts = bySub[s.id] || [];
    const done = ts.filter(x => x.effective_status === "completed").length;
    return { id: s.id, name: s.name, exam_type: s.exam_type, color: s.color, total: ts.length, completed: done, percent: ts.length === 0 ? 0 : Math.round((done / ts.length) * 100) };
  });

  const totalTopics = topics.length;
  const doneTopics = topics.filter((t: any) => t.effective_status === "completed").length;
  const overallProgress = totalTopics === 0 ? 0 : Math.round((doneTopics / totalTopics) * 100);
  const todaySubjects = Array.from(new Set(todayTasks.map((t: any) => t.subject).filter(Boolean)));
  const incompleteTasks = todayTasks.filter((t: any) => t.status !== "done");
  const schoolToday = queryAll("SELECT * FROM timetable WHERE day_of_week=? AND owner_id=? ORDER BY start_time", [new Date(today + "T00:00:00").getDay(), owner]);

  const perf = performanceDays(today, today, owner)[0];
  const goalMinutes = Number(queryOne("SELECT value FROM settings WHERE key='daily_goal_minutes' AND owner_id=?", [owner])?.value || 0);
  const weeklyGoalHours = Number(queryOne("SELECT value FROM settings WHERE key='weekly_goal_hours' AND owner_id=?", [owner])?.value || 0);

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
    ) ORDER BY at DESC LIMIT 8`, [owner, owner, owner, owner]);

  ok(res, {
    today,
    userName: currentUser(req)?.name || "Kullanıcı",
    recentActivity,
    todayTasks,
    todayStats: { total: todayTotal, done: todayDone, pct: todayPct },
    activeCampCount: campStats.length,
    camps: campStats,
    todayVideos,
    todayVideoCount: todayVideos.length,
    overdueVideos,
    overdueTasks,
    upcomingExams,
    weekly: days,
    subjectProgress,
    overallProgress,
    todaySubjects,
    incompleteTasks,
    schoolToday,
    performance: perf,
    dailyGoal: {
      minutes: goalMinutes,
      done: perf.minutesTotal,
      taskMinutes: perf.minutesDone,
      videoMinutes: perf.videoMinutes,
      pct: goalMinutes > 0 ? Math.min(100, Math.round(perf.minutesTotal / goalMinutes * 100)) : null,
      weeklyGoalHours,
    },
    alerts: {
      overdueVideoCount: overdueVideos.length,
      overdueTaskCount: overdueTasks.length,
      incompleteTodayCount: incompleteTasks.length,
    },
  });
}));

// ---------- AI ----------
router.get("/ai/insights", ah((req: any, res: any) => {
  ok(res, analyzeSystem(uid(req)));
}));

router.get("/ai/daily", ah((req: any, res: any) => {
  ok(res, dailyGuidance(uid(req), (req.query.date as string) || undefined));
}));

router.post("/ai/plan", ah((req: any, res: any) => {
  const b = parse(z.object({
    mode: z.enum(["today", "week"]).default("today"),
    date: z.string().optional(),
    focusSubjects: z.array(z.string()).optional(),
    maxMinutes: z.number().int().optional(),
    includeVideos: z.boolean().optional(),
    includeReviews: z.boolean().optional(),
    note: z.string().optional(),
  }), req.body || {});
  ok(res, generatePlanSuggestion({ ...b, mode: b.mode ?? "today" }, uid(req)));
}));

router.post("/ai/command", ah(async (req: any, res: any) => {
  const b = parse(z.object({ message: z.string().min(1) }), req.body);
  const result = await interpretCommand(b.message, uid(req));
  ok(res, result);
}));

router.use((err: any, _req: any, res: any, _next: any) => {
  if (res.headersSent) return;
  if (err instanceof HttpError) return bad(res, err.message, err.code);
  console.error(err);
  return bad(res, err.message || "Sunucu hatası", 500);
});
