// Müfredat yükseltme motoru.
// Resmî MEB/ÖSYM kapsamından derlenen sürümlü veri kümesini mevcut veritabanına
// eklemeli (idempotent) biçimde uygular. Kullanıcı ilerlemesi asla silinmez.
import {
  addNotice, execute, id, legacyTopicKey, normalizeKey, nowIso, queryAll, queryOne, transaction,
} from "./db";
import { CURRICULUM, CURRICULUM_SOURCE, CURRICULUM_VERSION } from "./curriculum-data";

export interface CurriculumUpgradeResult {
  applied: boolean;
  version: string;
  previousVersion: string | null;
  createdSubjects: number;
  createdUnits: number;
  matchedTopics: number;
  createdTopics: number;
  createdSubtopics: number;
  archivedTopics: number;
  preservedLegacyTopics: number;
  warnings: string[];
}

function metaGet(key: string): string | null {
  const row = queryOne("SELECT value FROM curriculum_meta WHERE key=?", [key]);
  return row ? String(row.value) : null;
}

function metaSet(key: string, value: string) {
  execute("INSERT INTO curriculum_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, value]);
}

function unitThemeKey(name: string): string {
  return normalizeKey(String(name || "").replace(/^\d+(?:-\d+)?\.\s*Sınıf\s*[–-]\s*/i, ""));
}

function hasProgress(topic: any): boolean {
  return String(topic.status || "not_started") !== "not_started"
    || !!topic.completed_at
    || !!topic.notes
    || Number(topic.questions_done || 0) > 0
    || Number(topic.review_done || 0) === 1
    || Number(topic.auto_complete || 0) === 1;
}

function findSubject(def: { examType: string; name: string; aliases?: string[] }): any | undefined {
  const names = [def.name, ...(def.aliases || [])].map(normalizeKey);
  const rows = queryAll("SELECT * FROM subjects WHERE exam_type=?", [def.examType]);
  return rows.find((r: any) => names.includes(normalizeKey(r.name)));
}

function findTopicForDef(subjectId: string, def: { name: string; legacyNames?: string[] }, used: Set<string>): any | undefined {
  const names = new Set([def.name, ...(def.legacyNames || [])].map(normalizeKey));
  const rows = queryAll("SELECT * FROM topics WHERE subject_id=? AND COALESCE(archived,0)=0 ORDER BY order_index", [subjectId]);
  const byName = rows.filter((r: any) => names.has(normalizeKey(r.name)) && !used.has(r.id));
  if (byName.length) return byName[0];
  // Eski sürümde isim biraz farklı yazılmış olabilir: legacy_key son parçası üzerinden dene.
  const byLegacy = rows.filter((r: any) => {
    if (used.has(r.id) || !r.legacy_key) return false;
    const tail = String(r.legacy_key).split("|").slice(-1)[0];
    return names.has(tail);
  });
  return byLegacy[0];
}

export function applyCurriculumUpgrade(opts: { dryRun?: boolean } = {}): CurriculumUpgradeResult {
  const previousVersion = metaGet("version");
  const result: CurriculumUpgradeResult = {
    applied: false, version: CURRICULUM_VERSION, previousVersion,
    createdSubjects: 0, createdUnits: 0, matchedTopics: 0, createdTopics: 0,
    createdSubtopics: 0, archivedTopics: 0, preservedLegacyTopics: 0, warnings: [],
  };
  if (previousVersion === CURRICULUM_VERSION) return result;

  const usedTopicIds = new Set<string>();
  const managedSubjectIds = new Set<string>();

  try {
  transaction(() => {
    for (const subDef of CURRICULUM) {
      let subject = findSubject(subDef);
      if (!subject) {
        const sid = id("sub");
        const max = queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM subjects WHERE exam_type=?", [subDef.examType])?.m ?? -1;
        execute("INSERT INTO subjects(id,exam_type,name,color,order_index,grade_level,curriculum_version) VALUES(?,?,?,?,?,?,?)",
          [sid, subDef.examType, subDef.name, subDef.color, Number(max) + 1, subDef.gradeLevel || null, CURRICULUM_VERSION]);
        subject = queryOne("SELECT * FROM subjects WHERE id=?", [sid]);
        result.createdSubjects++;
      } else {
        execute("UPDATE subjects SET curriculum_version=?, grade_level=COALESCE(grade_level,?) WHERE id=?",
          [CURRICULUM_VERSION, subDef.gradeLevel || null, subject.id]);
      }
      managedSubjectIds.add(subject.id);

      let unitOrder = 0;
      for (const unitDef of subDef.units) {
        let unit = queryOne("SELECT * FROM units WHERE subject_id=? AND lower(name)=lower(?) ORDER BY order_index LIMIT 1",
          [subject.id, unitDef.name]);
        if (!unit) {
          const uid = id("unit");
          const now = nowIso();
          execute("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
            [uid, subject.id, unitDef.name, unitDef.grade || null, unitDef.examType ?? null, unitOrder, null, now, now]);
          unit = queryOne("SELECT * FROM units WHERE id=?", [uid]);
          result.createdUnits++;
        } else {
          execute("UPDATE units SET grade=COALESCE(?,grade), exam_type=COALESCE(?,exam_type), order_index=?, updated_at=? WHERE id=?",
            [unitDef.grade || null, unitDef.examType ?? null, unitOrder, nowIso(), unit.id]);
        }
        unitOrder++;

        let topicOrder = 0;
        for (const topicDef of unitDef.topics) {
          const existing = findTopicForDef(subject.id, topicDef, usedTopicIds);
          let topicId: string;
          if (existing) {
            usedTopicIds.add(existing.id);
            topicId = existing.id;
            // Yalnızca müfredat alanlarını güncelle; durum, not ve kriterler korunur.
            execute("UPDATE topics SET unit_id=?, grade=?, exam_type=?, order_index=?, updated_at=? WHERE id=?",
              [unit.id, topicDef.grade || unitDef.grade || null,
                topicDef.examType === "BOTH" ? subject.exam_type : (topicDef.examType || unitDef.examType || subject.exam_type),
                topicOrder, nowIso(), existing.id]);
            result.matchedTopics++;
          } else {
            topicId = id("top");
            const exam = topicDef.examType === "BOTH" ? subject.exam_type : (topicDef.examType || unitDef.examType || subject.exam_type);
            execute(`INSERT INTO topics(id,subject_id,name,status,order_index,notes,updated_at,unit_id,grade,exam_type,legacy_key,status_source)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
              [topicId, subject.id, topicDef.name, "not_started", topicOrder, null, nowIso(), unit.id,
                topicDef.grade || unitDef.grade || null, exam,
                legacyTopicKey(subject.exam_type, subject.name, topicDef.name), "manual"]);
            usedTopicIds.add(topicId);
            result.createdTopics++;
          }
          for (const [idx, subName] of (topicDef.subtopics || []).entries()) {
            const exists = queryOne("SELECT id FROM subtopics WHERE topic_id=? AND lower(name)=lower(?)", [topicId, subName]);
            if (!exists) {
              execute("INSERT INTO subtopics(id,topic_id,name,order_index,notes,updated_at) VALUES(?,?,?,?,?,?)",
                [id("subtopic"), topicId, subName, idx, null, nowIso()]);
              result.createdSubtopics++;
            }
          }
          topicOrder++;
        }
      }
    }

    // Eşleşmeyen eski konular: ilerleme yoksa arşivle, varsa koru ve bildir.
    const unmatched: Array<{ id: string; subject: string; name: string; status: string; preserved: boolean }> = [];
    for (const sid of managedSubjectIds) {
      const rows = queryAll("SELECT * FROM topics WHERE subject_id=? AND COALESCE(archived,0)=0", [sid]);
      const units = queryAll("SELECT * FROM units WHERE subject_id=?", [sid]);
      for (const row of rows) {
        if (usedTopicIds.has(row.id)) continue;
        // İkinci şans: eski konu adı bir ünitenin tema adıyla aynıysa konuyu o ünitede koru.
        const theme = unitThemeKey(row.name);
        const unit = theme ? units.find((u: any) => unitThemeKey(u.name) === theme) : null;
        const dup = unit ? queryOne("SELECT id FROM topics WHERE unit_id=? AND lower(name)=lower(?)", [unit.id, row.name]) : null;
        if (unit && !dup) {
          const nextOrder = Number(queryOne("SELECT COALESCE(MAX(order_index),-1) as m FROM topics WHERE unit_id=?", [unit.id])?.m ?? -1) + 1;
          execute("UPDATE topics SET unit_id=?, grade=COALESCE(grade,?), exam_type=COALESCE(exam_type,?), order_index=?, updated_at=? WHERE id=?",
            [unit.id, unit.grade || null, unit.exam_type || null, nextOrder, nowIso(), row.id]);
          usedTopicIds.add(row.id);
          result.matchedTopics++;
          continue;
        }
        const preserved = hasProgress(row);
        if (preserved) {
          result.preservedLegacyTopics++;
        } else {
          execute("UPDATE topics SET archived=1, updated_at=? WHERE id=?", [nowIso(), row.id]);
          result.archivedTopics++;
        }
        unmatched.push({
          id: row.id,
          subject: queryOne("SELECT name FROM subjects WHERE id=?", [sid])?.name || sid,
          name: row.name,
          status: row.status,
          preserved,
        });
      }
    }
    if (unmatched.length) {
      addNotice("curriculum", `${unmatched.length} eski konu resmî müfredatla eşleşmedi.`, JSON.stringify(unmatched));
    }
    addNotice("curriculum", `Müfredat ${CURRICULUM_VERSION} sürümüne güncellendi: ${result.matchedTopics} konu eşleşti, ${result.createdTopics} yeni konu eklendi, ${result.archivedTopics} eski konu arşivlendi.`, CURRICULUM_SOURCE);

    metaSet("version", CURRICULUM_VERSION);
    metaSet("source", CURRICULUM_SOURCE);
    metaSet("applied_at", nowIso());
    metaSet("last_result", JSON.stringify(result));
    result.applied = true;
    if (opts.dryRun) {
      const stop: any = new Error("dry-run");
      stop.__dryRun = true;
      throw stop;
    }
  });
  } catch (e: any) {
    if (e && e.__dryRun) {
      result.applied = false;
      return result;
    }
    throw e;
  }

  return result;
}
