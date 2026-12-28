import { normalizeKey, queryAll } from "./db";

export interface TopicMatch {
  topic_id: string;
  confidence: number;
  reason: string;
}

function tokens(value: string): string[] {
  return normalizeKey(value).split(" ").filter((t) => t.length > 1);
}

function cleanTitle(title: string, subjectName: string): string {
  let value = String(title || "");
  value = value.replace(/^\s*(?:TYT|AYT)\s*/i, "");
  const sub = normalizeKey(subjectName);
  if (sub) {
    const parts = sub.split(" ").filter(Boolean);
    for (const p of parts) value = value.replace(new RegExp(`\\b${p}\\b`, "gi"), " ");
  }
  return value
    .replace(/[\(\[].*?[\)\]]/g, " ")
    .replace(/\b(?:video|ders|bölüm|kısım|hafta|gun|gün)\b/gi, " ")
    .replace(/\d+/g, " ")
    .replace(/^\s*[-–—:|]+\s*/, "")
    .trim();
}

function subjectCandidates(subjectName: string, examType?: string | null) {
  const all = queryAll("SELECT id,name,exam_type FROM subjects ORDER BY exam_type,order_index");
  const target = normalizeKey(subjectName);
  const exact = all.filter((s) => normalizeKey(s.name) === target);
  if (exact.length) {
    const scoped = examType ? exact.filter((s) => s.exam_type === examType) : [];
    return scoped.length ? scoped : exact;
  }
  const partial = all.filter((s) => {
    const n = normalizeKey(s.name);
    return n.includes(target) || target.includes(n);
  });
  const scoped = examType ? partial.filter((s) => s.exam_type === examType) : [];
  return scoped.length ? scoped : partial;
}

export function matchTopicByTitle(title: string, subjectName: string, examType?: string | null): TopicMatch | null {
  const cleaned = cleanTitle(title, subjectName);
  const cleanedKey = normalizeKey(cleaned);
  const titleTokens = new Set(tokens(cleaned));
  if (!titleTokens.size) return null;

  const subjectIds = subjectCandidates(subjectName, examType).map((s) => s.id);
  if (!subjectIds.length) return null;
  const placeholders = subjectIds.map(() => "?").join(",");
  const rows = queryAll(`
    SELECT t.id,t.name,t.subject_id,u.name as unit_name,s.name as subject_name,s.exam_type
    FROM topics t JOIN subjects s ON s.id=t.subject_id
    LEFT JOIN units u ON u.id=t.unit_id
    WHERE t.subject_id IN (${placeholders}) AND COALESCE(t.archived,0)=0
  `, subjectIds);

  let best: TopicMatch | null = null;
  for (const row of rows) {
    const topicKey = normalizeKey(row.name);
    if (topicKey && topicKey === cleanedKey) return { topic_id: row.id, confidence: 1, reason: `Başlık "${row.name}" konusuyla birebir eşleşti` };

    const nameTokens = new Set(tokens(`${row.name} ${row.unit_name || ""}`));
    if (!nameTokens.size) continue;
    let overlap = 0;
    for (const t of titleTokens) if (nameTokens.has(t)) overlap++;
    const score = overlap / Math.max(titleTokens.size, nameTokens.size);
    if (score >= 0.45 && (!best || score > best.confidence)) {
      best = { topic_id: row.id, confidence: Math.round(score * 100) / 100, reason: `Başlık "${row.name}" konusuyla benzer (${Math.round(score * 100)}%)` };
    }
  }
  return best;
}
