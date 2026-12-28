import { queryAll, queryOne } from "./db";
import { addDayStr, localDateStr } from "./dates";

type PlanMode = "today" | "week";

export interface PlanInput {
  mode: PlanMode;
  date?: string; // YYYY-MM-DD start
  focusSubjects?: string[];
  maxMinutes?: number;
  includeVideos?: boolean;
  includeReviews?: boolean;
  note?: string;
}

function todayStr() { return localDateStr(); }
function addDays(ds: string, n: number) { return addDayStr(ds, n); }
function dayName(ds: string) { return ["Paz","Pzt","Sal","Çar","Per","Cum","Cmt"][new Date(ds+"T00:00:00").getDay()]; }

export function analyzeSystem(userId: string) {
  const today = todayStr();
  const insights: Array<{type: "warning"|"info"|"success"|"action"; title: string; detail: string; action?: any}> = [];

  // Overdue videos
  const overdueVideos = queryAll(`
    SELECT v.id, v.title, v.planned_date, c.name as camp_name, c.subject
    FROM camp_videos v JOIN camps c ON c.id=v.camp_id
    WHERE v.watched=0 AND v.planned_date IS NOT NULL AND v.planned_date < ? AND c.owner_id=?
    ORDER BY v.planned_date ASC LIMIT 20`, [today, userId]);
  if (overdueVideos.length > 0) {
    insights.push({
      type: "warning",
      title: `${overdueVideos.length} gecikmiş video`,
      detail: `Planlanan tarihi geçen izlenmemiş videolar var: ${overdueVideos.slice(0,3).map((v:any)=>v.title).join(", ")}${overdueVideos.length>3?"...":""}`,
      action: { kind: "navigate", to: "/videos", filter: "overdue" }
    });
  }

  // Unscheduled videos in active camps
  const unscheduled = queryAll(`
    SELECT v.id, v.title, c.name as camp_name FROM camp_videos v
    JOIN camps c ON c.id=v.camp_id
    WHERE v.watched=0 AND (v.planned_date IS NULL OR v.planned_date='') AND c.status='active' AND c.owner_id=?
    LIMIT 20`, [userId]);
  if (unscheduled.length > 0) {
    insights.push({
      type: "action",
      title: `${unscheduled.length} videonun tarihi yok`,
      detail: "Aktif kamplarda planlanmamış videolar var. Planlayarak takibini kolaylaştırabilirsin.",
      action: { kind: "navigate", to: "/videos" }
    });
  }

  // Camps without target end
  const campsNoEnd = queryAll("SELECT id,name,subject FROM camps WHERE status='active' AND (target_end_date IS NULL OR target_end_date='') AND owner_id=?", [userId]);
  if (campsNoEnd.length > 0) {
    insights.push({
      type: "info",
      title: `${campsNoEnd.length} kampın hedef tarihi yok`,
      detail: `Hedef bitiş tarihi belirlenmemiş: ${campsNoEnd.map((c:any)=>c.name).join(", ")}.`,
      action: { kind: "navigate", to: "/camps" }
    });
  }

  // Overdue tasks
  const overdueTasks = queryAll("SELECT id,title,date FROM tasks WHERE status='pending' AND date IS NOT NULL AND date < ? AND owner_id=? ORDER BY date ASC LIMIT 20", [today, userId]);
  if (overdueTasks.length > 0) {
    insights.push({
      type: "warning",
      title: `${overdueTasks.length} gecikmiş görev`,
      detail: `Tamamlanmamış görevler birikmiş: ${overdueTasks.slice(0,3).map((t:any)=>t.title).join(", ")}${overdueTasks.length>3?"...":""}`,
      action: { kind: "navigate", to: "/tasks" }
    });
  }

  // Empty days in next 7 days
  const emptyDays: string[] = [];
  for (let i=0;i<7;i++){
    const ds = addDays(today,i);
    const c = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND owner_id=?", [ds, userId])?.c || 0);
    if (c === 0) emptyDays.push(`${dayName(ds)} (${ds.slice(5)})`);
  }
  if (emptyDays.length >= 3) {
    insights.push({
      type: "info",
      title: `${emptyDays.length} gün boş görünüyor`,
      detail: `Önümüzdeki 7 günde programı olmayan günler: ${emptyDays.slice(0,4).join(", ")}.`,
      action: { kind: "suggest_plan", mode: "week" }
    });
  }

  // Overloaded day today
  const todayMinutes = queryAll("SELECT estimated_minutes FROM tasks WHERE date=? AND status!='skipped' AND owner_id=?", [today, userId])
    .reduce((a:number,r:any)=>a+Number(r.estimated_minutes||0),0);
  if (todayMinutes > 360) {
    insights.push({
      type: "warning",
      title: "Bugün yoğun görünüyor",
      detail: `Bugün için planlanan tahmini süre ${Math.round(todayMinutes/60*10)/10} saat. Görevleri dengelemek isteyebilirsin.`,
      action: { kind: "suggest_plan", mode: "today" }
    });
  }

  // Camp behind schedule
  const activeCamps = queryAll("SELECT * FROM camps WHERE status='active' AND owner_id=?", [userId]);
  for (const c of activeCamps) {
    if (!c.target_end_date) continue;
    const total = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=?", [c.id])?.c || 0);
    const done = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=? AND watched=1", [c.id])?.c || 0);
    const remaining = total - done;
    if (remaining <= 0 || total === 0) continue;
    const daysLeft = Math.max(1, Math.ceil((new Date(c.target_end_date+"T00:00:00").getTime() - new Date(today+"T00:00:00").getTime()) / 86400000));
    const neededPerDay = remaining / daysLeft;
    if (daysLeft < 0) {
      insights.push({ type:"warning", title:`${c.name} hedef tarihi geçti`, detail:`${remaining} video kaldı ve hedef tarih geçmiş. Yeni bir plan önerisi oluşturabilirim.`, action:{kind:"suggest_plan", mode:"week", campId:c.id} });
    } else if (neededPerDay > 3) {
      insights.push({ type:"warning", title:`${c.name} geride kalma riski`, detail:`Hedefe yetişmek için günde ortalama ${neededPerDay.toFixed(1)} video gerekiyor (${remaining} video / ${daysLeft} gün).`, action:{kind:"suggest_plan", mode:"week", campId:c.id} });
    }
  }

  // Topics needing repeat
  const repeatTopics = queryAll(`
    SELECT t.name, s.name as subject FROM topics t
    JOIN subjects s ON s.id=t.subject_id
    JOIN topic_progress p ON p.topic_id=t.id AND p.user_id=?
    WHERE p.status='repeat' AND COALESCE(t.archived,0)=0 LIMIT 10`, [userId]);
  if (repeatTopics.length > 0) {
    insights.push({
      type:"action",
      title:`${repeatTopics.length} konu tekrar bekliyor`,
      detail:`Tekrar edilmesi işaretlenen konular: ${repeatTopics.slice(0,4).map((t:any)=>t.subject + " - " + t.name).join(", ")}.`,
      action:{kind:"suggest_plan", mode:"week"}
    });
  }

  // Positive
  const todayTotal = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND owner_id=?", [today, userId])?.c || 0);
  const todayDone = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE date=? AND status='done' AND owner_id=?", [today, userId])?.c || 0);
  if (todayTotal > 0 && todayDone === todayTotal) {
    insights.push({ type:"success", title:"Bugünün görevleri tamam!", detail:"Bugün planladığın tüm görevleri bitirdin. Harika ilerleme." });
  }

  // No data at all
  const anyTask = Number(queryOne("SELECT COUNT(*) as c FROM tasks WHERE owner_id=?", [userId])?.c || 0);
  const anyCamp = Number(queryOne("SELECT COUNT(*) as c FROM camps WHERE owner_id=?", [userId])?.c || 0);
  if (anyTask === 0 && anyCamp === 0) {
    insights.push({ type:"info", title:"Başlamak için bir kamp veya görev ekle", detail:"Kamp ekleyip videolarını tanımlayabilir, ardından günlük program oluşturabilirsin. İstersen sana örnek bir plan önerebilirim.", action:{kind:"suggest_plan", mode:"week"} });
  }

  return { today, insights, counts: { overdueVideos: overdueVideos.length, overdueTasks: overdueTasks.length, unscheduledVideos: unscheduled.length } };
}

function minutesOf(t: string | null | undefined): number {
  if (!t) return 0;
  const [h, m] = String(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function hhmm(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function settingsMap(userId: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of queryAll("SELECT key,value FROM settings WHERE owner_id=?", [userId])) out[row.key] = String(row.value);
  return out;
}

function daysBetween(from: string, to: string): number {
  return Math.round((new Date(to + "T00:00:00").getTime() - new Date(from + "T00:00:00").getTime()) / 86400000);
}

interface CampUrgency { id: string; name: string; subject: string; remaining: number; daysLeft: number; perDay: number; score: number; reason: string; }

function campUrgencies(date: string, userId: string): CampUrgency[] {
  const camps = queryAll("SELECT * FROM camps WHERE status='active' AND owner_id=? ORDER BY created_at", [userId]);
  const list: CampUrgency[] = [];
  for (const c of camps) {
    const total = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=?", [c.id])?.c || 0);
    const done = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=? AND watched=1", [c.id])?.c || 0);
    const remaining = total - done;
    if (total === 0 || remaining <= 0) continue;
    const daysLeft = c.target_end_date ? daysBetween(date, c.target_end_date) : 30;
    const effectiveDays = Math.max(1, daysLeft);
    const perDay = remaining / effectiveDays;
    const overdue = daysLeft < 0;
    list.push({
      id: c.id, name: c.name, subject: c.subject, remaining, daysLeft, perDay,
      score: overdue ? 100 : perDay,
      reason: overdue
        ? `${c.name}: hedef tarihi geçti (${remaining} video kaldı)`
        : c.target_end_date
          ? `${c.name}: hedefe ${daysLeft} gün kaldı, ${remaining} video → günde ~${perDay.toFixed(1)}`
          : `${c.name}: hedef tarihi yok, ${remaining} video kaldı`,
    });
  }
  return list.sort((a, b) => b.score - a.score);
}

export function generatePlanSuggestion(input: PlanInput, userId: string) {
  const start = input.date || todayStr();
  const dayCount = input.mode === "week" ? 7 : 1;
  const settings = settingsMap(userId);
  const dailyGoal = Number(settings.daily_goal_minutes || 0) || 180;
  const maxMinutes = Math.max(45, input.maxMinutes ?? dailyGoal);
  const includeVideos = input.includeVideos !== false;
  const includeReviews = input.includeReviews !== false;
  const focus = (input.focusSubjects || []).map((s) => s.toLowerCase());
  const today = todayStr();

  const videoRows = queryAll(`
    SELECT v.*, c.name as camp_name, c.subject as camp_subject, c.color as camp_color
    FROM camp_videos v JOIN camps c ON c.id=v.camp_id
    WHERE v.watched=0 AND c.status='active' AND c.owner_id=?
    ORDER BY CASE v.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
             CASE WHEN v.planned_date IS NULL THEN 1 ELSE 0 END,
             v.planned_date ASC, v.order_index ASC
  `, [userId]);

  const repeatTopics = queryAll(`
    SELECT t.id, t.name, s.name as subject, s.exam_type FROM topics t
    JOIN subjects s ON s.id=t.subject_id
    JOIN topic_progress p ON p.topic_id=t.id AND p.user_id=?
    WHERE p.status='repeat' AND COALESCE(t.archived,0)=0 ORDER BY s.exam_type, s.name
  `, [userId]);
  const reviewTopics = queryAll(`
    SELECT t.id, t.name, s.name as subject FROM topics t
    JOIN subjects s ON s.id=t.subject_id
    JOIN topic_progress p ON p.topic_id=t.id AND p.user_id=?
    WHERE p.review_required=1 AND p.review_done=0 AND COALESCE(t.archived,0)=0 ORDER BY s.name
  `, [userId]);
  const pendingTasks = queryAll(`
    SELECT * FROM tasks WHERE status='pending' AND (date IS NULL OR date='') AND owner_id=?
    ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, created_at ASC
  `, [userId]);

  const plan: any[] = [];
  const usedVideoIds = new Set<string>();
  let repeatIdx = 0;
  let reviewIdx = 0;
  let pendingIdx = 0;

  for (let i = 0; i < dayCount; i++) {
    const date = addDays(start, i);
    const dow = new Date(date + "T00:00:00").getDay();
    const isWeekend = dow === 0 || dow === 6;
    const school = queryAll("SELECT * FROM timetable WHERE day_of_week=? AND owner_id=? ORDER BY start_time", [dow, userId]);
    const schoolMinutes = school.reduce((a: number, l: any) => a + Math.max(0, minutesOf(l.end_time) - minutesOf(l.start_time)), 0);
    const schoolEnd = school.length ? school.map((l: any) => l.end_time).sort().slice(-1)[0] : null;
    const schoolStart = school.length ? school.map((l: any) => l.start_time).sort()[0] : null;

    const startMinute = school.length
      ? Math.min(23 * 60 - 45, minutesOf(schoolEnd) + 45)
      : (isWeekend ? 10 * 60 : 17 * 60);
    const window = Math.max(45, 23 * 60 - startMinute);
    let budget = Math.min(maxMinutes + (isWeekend ? 30 : 0), window, 480);
    if (schoolMinutes >= 300) budget = Math.round(budget * 0.85);

    let cursor = startMinute;
    let used = 0;
    const items: any[] = [];
    const subjectCount: Record<string, number> = {};
    const campVideoCount: Record<string, number> = {};
    const reasons: string[] = [];
    if (school.length) reasons.push(`Okul ${schoolStart}–${schoolEnd} (${Math.round(schoolMinutes / 60 * 10) / 10} saat); çalışma ${hhmm(startMinute)} sonrası başlıyor.`);
    else if (!isWeekend) reasons.push("Okul programı girilmemiş; hafta içi 17:00 varsayıldı.");
    if (schoolMinutes >= 300) reasons.push("Yoğun okul günü olduğu için günlük hedef %15 azaltıldı.");

    function canAdd(subj: string | null, mins: number) {
      if (used + mins > budget + 20) return false;
      if (cursor + mins > 23 * 60) return false;
      if (subj) {
        const c = subjectCount[subj] || 0;
        if (c >= 3 && !focus.includes(subj.toLowerCase())) return false;
      }
      return true;
    }
    function addItem(item: any) {
      const withTime = { ...item, suggested_start_time: hhmm(cursor), suggested_date: date };
      items.push(withTime);
      used += Number(item.estimated_minutes || 0);
      cursor += Number(item.estimated_minutes || 0) + 10;
      if (item.subject) subjectCount[item.subject] = (subjectCount[item.subject] || 0) + 1;
    }

    // 1) Tarihlenmemiş bekleyen görevler
    let addedPending = 0;
    while (pendingIdx < pendingTasks.length && addedPending < 2) {
      const t = pendingTasks[pendingIdx];
      const mins = Number(t.estimated_minutes) || 45;
      const subj = t.subject || "Genel";
      if (!canAdd(subj, mins)) { pendingIdx++; continue; }
      addItem({ kind: "task", title: t.title, subject: t.subject, task_type: t.task_type || "general", priority: t.priority || "medium", estimated_minutes: mins, source_task_id: t.id, reason: "Tarihsiz bekleyen göreve program verildi" });
      pendingIdx++; addedPending++;
    }

    // 2) Kamplardan videolar: bitiş tarihine göre acil olan önce, kamplar arasında dengeli
    if (includeVideos) {
      const urgencies = campUrgencies(date, userId);
      const byCamp: Record<string, any[]> = {};
      for (const v of videoRows) {
        if (usedVideoIds.has(v.id)) continue;
        (byCamp[v.camp_id] ||= []).push(v);
      }
      const maxV = isWeekend ? 3 : 2;
      const perCampLimit = isWeekend ? 2 : 1;
      let addedV = 0;
      let guard = 0;
      const queue = urgencies.map((u) => u.id);
      // Odak dersleri öne al (tamamen dışlamadan)
      queue.sort((a, b) => {
        const ua = urgencies.find((u) => u.id === a)!;
        const ub = urgencies.find((u) => u.id === b)!;
        const fa = focus.length && focus.some((f) => ua.subject.toLowerCase().includes(f)) ? 1 : 0;
        const fb = focus.length && focus.some((f) => ub.subject.toLowerCase().includes(f)) ? 1 : 0;
        return fb - fa || ub.score - ua.score;
      });
      while (addedV < maxV && guard++ < 200) {
        let progressed = false;
        for (const campId of queue) {
          if (addedV >= maxV) break;
          if ((campVideoCount[campId] || 0) >= perCampLimit) continue;
          const u = urgencies.find((x) => x.id === campId)!;
          const next = (byCamp[campId] || []).find((v) => !usedVideoIds.has(v.id));
          if (!next) continue;
          const mins = Math.max(25, Math.min(90, Number(next.duration_minutes) || 40));
          if (!canAdd(u.subject, mins)) continue;
          usedVideoIds.add(next.id);
          campVideoCount[campId] = (campVideoCount[campId] || 0) + 1;
          addItem({
            kind: "video", title: `${next.camp_name}: ${next.title}`, subject: u.subject, task_type: "video",
            priority: next.priority || "medium", estimated_minutes: mins,
            source_video_id: next.id, source_camp_id: next.camp_id,
            reason: u.reason,
          });
          addedV++; progressed = true;
        }
        if (!progressed) break;
      }
    }

    // 3) Tekrar kriteri bekleyen konular
    if (includeReviews && reviewIdx < reviewTopics.length && used < budget) {
      const rt = reviewTopics[reviewIdx++];
      const mins = 30;
      if (canAdd(rt.subject, mins)) addItem({ kind: "review", title: `Tekrar: ${rt.subject} - ${rt.name}`, subject: rt.subject, task_type: "review", priority: "high", estimated_minutes: mins, source_topic_id: rt.id, reason: "Tekrar kriteri tamamlanmadı" });
    }

    // 4) Soru / tekrar bloğu
    if (includeReviews && used < budget - 20) {
      const subjPick = focus[0] ? focus[0] : (Object.keys(subjectCount)[0] || "Matematik");
      const subjName = subjPick.charAt(0).toLocaleUpperCase("tr-TR") + subjPick.slice(1);
      if (i % 2 === 0) addItem({ kind: "review", title: `${subjName} konu tekrarı`, subject: subjName, task_type: "review", priority: "medium", estimated_minutes: 30, reason: "Pekiştirme için tekrar bloğu" });
      else addItem({ kind: "question", title: `${subjName} soru çözümü (30-40 soru)`, subject: subjName, task_type: "question", priority: "medium", estimated_minutes: 45, reason: "Uygulama için soru çözümü" });
    }

    // 5) 'Tekrar edilmeli' konular
    if (includeReviews && repeatIdx < repeatTopics.length && (i % 2 === 1 || dayCount === 1)) {
      const rt = repeatTopics[repeatIdx++];
      const mins = 30;
      if (canAdd(rt.subject, mins)) addItem({ kind: "repeat", title: `Tekrar: ${rt.subject} - ${rt.name}`, subject: rt.subject, task_type: "review", priority: "high", estimated_minutes: mins, source_topic_id: rt.id, reason: "'Tekrar edilmeli' işaretli konu" });
    }

    plan.push({ date, dayName: dayName(date), isWeekend, totalMinutes: used, items, context: { schoolStart, schoolEnd, schoolMinutes, startTime: hhmm(startMinute), budget, windowMinutes: window, reasons } });
  }

  const summary = buildPlanSummary(plan, input, { dailyGoal, maxMinutes, focus }, userId);
  return { ok: true, mode: input.mode, start, days: dayCount, summary, plan, note: input.note || null, generatedAt: new Date().toISOString() };
}

function buildPlanSummary(plan: any[], input: PlanInput, ctx: { dailyGoal?: number; maxMinutes?: number; focus?: string[] } | undefined, userId: string) {
  const totalItems = plan.reduce((a, p) => a + p.items.length, 0);
  const totalMinutes = plan.reduce((a, p) => a + p.totalMinutes, 0);
  const subjects = Array.from(new Set(plan.flatMap((p) => p.items.map((i: any) => i.subject).filter(Boolean))));
  const videos = plan.reduce((a, p) => a + p.items.filter((i: any) => i.kind === "video").length, 0);
  const urgencies = campUrgencies(plan[0]?.date || todayStr(), userId).slice(0, 3).map((u) => u.reason);
  const schoolNote = plan[0]?.context?.schoolMinutes ? ` Okul ${Math.round(plan[0].context.schoolMinutes / 60 * 10) / 10} saat; çalışma ${plan[0].context.startTime} sonrası.` : "";
  return {
    totalItems,
    totalMinutes,
    totalHours: Math.round(totalMinutes / 60 * 10) / 10,
    subjectCount: subjects.length,
    subjects,
    videoCount: videos,
    assumptions: {
      dailyGoal: ctx?.dailyGoal ?? null,
      maxMinutes: ctx?.maxMinutes ?? null,
      focusSubjects: ctx?.focus ?? [],
      startTime: plan[0]?.context?.startTime ?? null,
      schoolMinutesToday: plan[0]?.context?.schoolMinutes ?? 0,
      perDayBudget: plan.map((p) => ({ date: p.date, budget: p.context?.budget ?? null, planned: p.totalMinutes })),
    },
    campDeadlines: urgencies,
    text: `${plan.length} günlük plan: ${totalItems} görev, yaklaşık ${Math.round(totalMinutes / 60 * 10) / 10} saat. ${videos} kamp videosu yerleştirildi.${schoolNote}`,
  };
}

export function dailyGuidance(userId: string, dateInput?: string) {
  const date = dateInput || todayStr();
  const dow = new Date(date + "T00:00:00").getDay();
  const school = queryAll("SELECT * FROM timetable WHERE day_of_week=? AND owner_id=? ORDER BY start_time", [dow, userId]);
  const schoolMinutes = school.reduce((a: number, l: any) => a + Math.max(0, minutesOf(l.end_time) - minutesOf(l.start_time)), 0);
  const schoolEnd = school.length ? school.map((l: any) => l.end_time).sort().slice(-1)[0] : null;
  const isWeekend = dow === 0 || dow === 6;
  const studyStart = schoolEnd ? hhmm(minutesOf(schoolEnd) + 45) : (isWeekend ? "10:00" : "17:00");
  const plan = generatePlanSuggestion({ mode: "today", date, includeVideos: true, includeReviews: true }, userId);
  const analysis = analyzeSystem(userId);

  const ranked: any[] = [];
  for (const u of campUrgencies(date, userId).slice(0, 2)) {
    ranked.push({ score: 90 + Math.min(9, Math.round(u.perDay)), title: `${u.name} kampı`, detail: u.reason, action: { kind: "command", message: "Bugünkü planımı oluştur" } });
  }
  if (analysis.counts.overdueTasks > 0) ranked.push({ score: 85, title: `${analysis.counts.overdueTasks} gecikmiş görev`, detail: "Önce en eski görevleri kapatmak haftayı rahatlatır.", action: { kind: "command", message: "Bugün yapamadığım görevleri yarına dağıt" } });
  if (analysis.counts.overdueVideos > 0) ranked.push({ score: 80, title: `${analysis.counts.overdueVideos} gecikmiş video`, detail: "İzlenmeyen kamp videoları birikmiş.", action: { kind: "command", message: "Geciken videoları bul" } });
  const reviewCount = Number(queryOne("SELECT COUNT(*) as c FROM topic_progress p JOIN topics t ON t.id=p.topic_id WHERE p.user_id=? AND p.review_required=1 AND p.review_done=0 AND COALESCE(t.archived,0)=0", [userId])?.c || 0);
  if (reviewCount > 0) ranked.push({ score: 70, title: `${reviewCount} konu tekrar bekliyor`, detail: "Tekrar kriteri tamamlanmayan konular var.", action: { kind: "command", message: "Bu haftaki programımı daha dengeli yap" } });
  if (school.length) ranked.push({ score: 60, title: `Okul ${schoolEnd}'da bitiyor`, detail: `${Math.round(schoolMinutes / 60 * 10) / 10} saat ders var; çalışma ${studyStart} sonrası öneriliyor.`, action: { kind: "navigate", to: "/timetable" } });

  ranked.sort((a, b) => b.score - a.score);
  const suggestions = ranked.slice(0, 4).map((r, i) => ({ rank: i + 1, ...r }));
  const message = school.length
    ? `Bugün okul ${school[0].start_time}–${schoolEnd}. Çalışmaya ${studyStart} sonrası başlamanı öneririm. En önemli iş: ${suggestions[0]?.title || "kısa bir tekrar"}.`
    : `Bugün okul yok. ${studyStart} itibarıyla başlayabilirsin. En önemli iş: ${suggestions[0]?.title || "kısa bir tekrar"}.`;

  return {
    date,
    message,
    school: { lessons: school, start: school[0]?.start_time || null, end: schoolEnd, minutes: schoolMinutes },
    studyStart,
    availableMinutes: plan.plan[0]?.context?.windowMinutes ?? null,
    suggestions,
    plan,
  };
}

// ---------- Natural language command (rule-based, modular) ----------
export async function interpretCommand(message: string, userId: string) {
  const text = (message || "").trim();
  const lower = text.toLowerCase();
  const today = todayStr();

  // Try optional LLM if configured (modular hook)
  if (process.env.OPENAI_API_KEY) {
    try {
      const llm = await interpretWithLLM(text);
      if (llm) return llm;
    } catch (e) {
      // fall back to rules
      console.warn("LLM yorumlama başarısız, kural tabanlına düşülüyor:", (e as any)?.message);
    }
  }

  // RULES (Turkish)
  // 0) Günlük rehberlik
  if (/bugün ne çalış|ne yapmalıyım|günlük öneri|bugün ne yapsam/.test(lower)) {
    const guidance = dailyGuidance(userId, today);
    return { kind: "analysis", message: guidance.message, guidance };
  }

  // 0.1) Daha fazla çalış
  if (/(daha (fazla|çok)|ekstra|artır|çoğalt).*(çalış)|çalışmayı artır|daha çok çalış/.test(lower)) {
    const current = Number(settingsMap(userId).daily_goal_minutes || 180);
    const next = Math.min(480, current + 60);
    const plan = generatePlanSuggestion({ mode: "today", date: today, maxMinutes: next, includeVideos: true, includeReviews: true, note: text }, userId);
    return {
      kind: "plan_suggestion",
      message: `Günlük hedefini ${current} → ${next} dakikaya çıkaracak bir plan hazırladım. Planı onaylarsan görevler programa eklenir; hedefi kalıcı artırmak için ayrıca onay isteyeceğim.`,
      plan,
      proposal: { action: "increase_daily_goal", minutes: next, previous: current, count: next - current },
    };
  }

  // 0.2) Ek ders / konu
  if (/(ek|ilave|extra|bir de|ayrıca).*(ders|konu)|şu derse de|şu dersi de/.test(lower)) {
    const subjects = extractSubjects(lower);
    const plan = generatePlanSuggestion({ mode: "today", date: today, focusSubjects: subjects, includeVideos: true, includeReviews: true, note: text }, userId);
    return {
      kind: "plan_suggestion",
      message: subjects.length
        ? `${subjects.join(", ")} odaklı ek çalışma planı hazırladım. Onaylarsan programa eklenir.`
        : "Dengeli bir ek çalışma planı hazırladım. Hangi derse odaklanmak istediğini yazarsan planı daraltırım.",
      plan,
      suggestions: subjects.length ? [] : ["Matematik", "Türkçe", "Fizik", "Biyoloji"].map((s, i) => ({ rank: i + 1, title: `${s} için ek plan`, detail: `${s} odaklı kısa bir çalışma bloğu`, action: { kind: "command", message: `${s} için ek ders çalış` } })),
    };
  }

  // 0.3) Boş zaman değerlendirme
  if (/(boş|serbest|ekstra).*(zaman|vakit)|zamanım var|vaktim var/.test(lower)) {
    const plan = generatePlanSuggestion({ mode: "today", date: today, maxMinutes: 90, includeVideos: true, includeReviews: true, note: text }, userId);
    return { kind: "plan_suggestion", message: "Boş zamanın için 90 dakikalık, en öncelikli işleri toplayan kısa bir plan hazırladım. Onaylarsan eklerim.", plan };
  }

  // 1) Plan oluştur
  if (/(plan|program).*(oluştur|hazırla|yap|kur|öner)|bugünkü plan|haftalık plan|bugün ne çalış/.test(lower)) {
    const mode: PlanMode = /(hafta|haftalık|7 gün)/.test(lower) ? "week" : "today";
    // detect subject focus
    const subjects = extractSubjects(lower);
    const plan = generatePlanSuggestion({ mode, date: today, focusSubjects: subjects, includeVideos: true, includeReviews: true, note: text }, userId);
    return { kind: "plan_suggestion", message: `İşte ${mode === "week" ? "haftalık" : "bugünkü"} için önerilen plan. Onaylarsan uygulanabilir.`, plan };
  }

  // 2) Geciken videolar
  if (/(gecik|kaçır|izlemediğim|kalmış).*(video)|geciken videolar/.test(lower)) {
    const rows = queryAll(`
      SELECT v.id, v.title, v.planned_date, c.name as camp_name, c.subject
      FROM camp_videos v JOIN camps c ON c.id=v.camp_id
      WHERE v.watched=0 AND v.planned_date IS NOT NULL AND v.planned_date < ? AND c.owner_id=?
      ORDER BY v.planned_date ASC LIMIT 30`, [today, userId]);
    return { kind: "list", message: rows.length ? `${rows.length} gecikmiş video bulundu.` : "Gecikmiş video görünmüyor.", items: rows, itemType: "video" };
  }

  // 3) Bugün izlenecek videolar
  if (/bugün.*(video|izle)|izlenecek videolar/.test(lower)) {
    const rows = queryAll(`
      SELECT v.id, v.title, v.planned_date, c.name as camp_name FROM camp_videos v JOIN camps c ON c.id=v.camp_id
      WHERE v.watched=0 AND v.planned_date=? AND c.owner_id=? ORDER BY v.order_index`, [today, userId]);
    return { kind:"list", message: rows.length ? `Bugün için ${rows.length} video planlanmış.` : "Bugün için planlanmış video yok.", items: rows, itemType:"video" };
  }

  // 4) Bugün yapılmayanları yarına taşı
  if (/(bugün|bugünkü).*(yapamad|tamamlanmad|kalan).*(yarın|ertesi|taşı|aktar)/.test(lower) || /yarına (taşı|aktar|dağıt)/.test(lower)) {
    const from = today;
    const to = addDays(today,1);
    const rows = queryAll("SELECT id,title FROM tasks WHERE date=? AND status='pending' AND owner_id=?", [from, userId]);
    return {
      kind: "proposal",
      message: rows.length ? `Bugünden ${rows.length} tamamlanmamış görev yarına taşınabilir.` : "Bugün için taşınacak tamamlanmamış görev yok.",
      proposal: { action: "move_incomplete_tasks", from_date: from, to_date: to, count: rows.length, items: rows }
    };
  }

  // 5) Eksikleri göster / analiz
  if (/(eksik|analiz|durum|özet|neler kaldı|neredeyim)/.test(lower)) {
    const analysis = analyzeSystem(userId);
    return { kind: "analysis", message: "Sistem analizi hazır.", analysis };
  }

  // 6) Kamp hedefi / X günde bitir
  const finishMatch = lower.match(/(\d+)\s*günde?\s*bit(ir|irmek|meli)/);
  if (finishMatch) {
    const days = Number(finishMatch[1]);
    const camps = queryAll("SELECT * FROM camps WHERE status='active' AND owner_id=?", [userId]);
    const subject = extractSubjects(lower)[0];
    const camp = subject ? camps.find((c:any)=> (c.subject||"").toLowerCase().includes(subject.toLowerCase()) || (c.name||"").toLowerCase().includes(subject.toLowerCase())) : camps[0];
    if (!camp) return { kind:"message", message:"Aktif kamp bulunamadı. Önce bir kamp oluştur." };
    const total = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=?", [camp.id])?.c || 0);
    const done = Number(queryOne("SELECT COUNT(*) as c FROM camp_videos WHERE camp_id=? AND watched=1", [camp.id])?.c || 0);
    const remaining = Math.max(0, total - done);
    const perDay = days > 0 ? Math.ceil(remaining / days) : remaining;
    const target = addDays(today, days);
    return {
      kind: "proposal",
      message: `${camp.name} için ${remaining} video kaldı. ${days} günde bitirmek için günde yaklaşık ${perDay} video gerekir. Hedef tarihi ${target} olarak güncelleyebilirim.`,
      proposal: { action: "set_camp_target", camp_id: camp.id, camp_name: camp.name, target_end_date: target, per_day: perDay, remaining }
    };
  }

  // 7) Görev ekle (basit)
  if (/(görev ekle|ekle|hatırlat)/.test(lower) && /(yarın|bugün|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)/.test(lower)) {
    const when = lower.includes("yarın") ? addDays(today,1) : today;
    const subj = extractSubjects(lower)[0];
    const title = text.replace(/^(lütfen\s+)?/i, "").slice(0,120);
    return {
      kind: "proposal",
      message: `Şu görevi ekleyebilirim: "${title}" (${when}${subj ? ", " + subj : ""}). Onaylıyor musun?`,
      proposal: { action: "create_task", task: { title: subj ? `${capitalize(subj)} çalışması` : title, subject: subj?capitalize(subj):null, date: when, task_type: guessTaskType(lower), priority:"medium" } }
    };
  }

  // 8) Programı dengele
  if (/(denge|yoğun|sıkış|hafiflet)/.test(lower)) {
    const plan = generatePlanSuggestion({ mode: "week", date: today, includeVideos: true, includeReviews: true, note: text, maxMinutes: 180 }, userId);
    return { kind:"plan_suggestion", message:"Daha dengeli (günde ~3 saat) bir haftalık plan önerisi hazırladım. İnceleyip onaylayabilirsin.", plan };
  }

  // Default fallback
  const analysis = analyzeSystem(userId);
  return {
    kind: "message",
    message: "İsteğini tam anlayamadım ama mevcut durumuna göre yardımcı olabilirim. Şunlardan birini deneyebilirsin: 'Bugünkü planımı oluştur', 'Geciken videoları göster', 'Bu haftayı dengele', 'Bugün kalan görevleri yarına taşı'.",
    analysisSummary: { overdueVideos: analysis.counts.overdueVideos, overdueTasks: analysis.counts.overdueTasks, unscheduledVideos: analysis.counts.unscheduledVideos }
  };
}

function extractSubjects(lower: string): string[] {
  const map: Record<string,string> = {
    "matematik":"Matematik","türkçe":"Türkçe","turkce":"Türkçe","geometri":"Geometri","fizik":"Fizik","kimya":"Kimya","biyoloji":"Biyoloji",
    "tarih":"Tarih","coğrafya":"Coğrafya","cografya":"Coğrafya","felsefe":"Felsefe","paragraf":"Türkçe","problemler":"Matematik","ayt matematik":"AYT Matematik"
  };
  const found: string[] = [];
  for (const [k,v] of Object.entries(map)) if (lower.includes(k)) found.push(v);
  return Array.from(new Set(found));
}
function guessTaskType(lower: string): string {
  if (lower.includes("video") || lower.includes("izle")) return "video";
  if (lower.includes("soru") || lower.includes("test") || lower.includes("çöz")) return "question";
  if (lower.includes("deneme")) return "exam";
  if (lower.includes("tekrar")) return "review";
  if (lower.includes("analiz")) return "analysis";
  return "general";
}
function capitalize(s: string){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }

// Optional LLM hook (only used if OPENAI_API_KEY exists). Keeps platform functional without it.
async function interpretWithLLM(_message: string): Promise<any | null> {
  // Intentionally minimal: do not call external API without explicit key + safe parsing.
  // This is a placeholder for future integration. The rule-based system above is the default.
  // To enable: set OPENAI_API_KEY and extend this function to call your provider.
  return null;
}
