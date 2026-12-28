// YKS Command Center — isteğe bağlı demo veri yükleyici
// Kullanım: cd server && npm run seed
// Uygulama ilk açılışta BOŞ başlar; bu script yalnızca sen çalıştırırsan örnek kayıtlar ekler.
import { initDb, queryOne, execute, transaction, id, nowIso } from "./db";
import { addDayStr, localDateStr } from "./dates";

async function main() {
  await initDb();
  const has = Number(queryOne("SELECT COUNT(*) as c FROM camps")?.c || 0);
  if (has > 0) {
    console.log("Demo veri yüklenmedi: kamp kayıtları zaten var.");
    return;
  }
  const today = localDateStr();
  const d = (n: number) => addDayStr(today, n);
  transaction(() => {
    const camps = [
      { name: "TYT Matematik Kampı", subject: "Matematik", exam: "TYT", color: "#8b7cf6", end: d(60), videos: ["Temel Kavramlar", "Sayı Basamakları", "Bölme ve Bölünebilme", "EBOB-EKOK", "Rasyonel Sayılar"] },
      { name: "TYT Türkçe Kampı", subject: "Türkçe", exam: "TYT", color: "#60a5fa", end: d(45), videos: ["Sözcükte Anlam", "Cümlede Anlam", "Paragraf", "Dil Bilgisi"] },
      { name: "TYT Fizik Kampı", subject: "Fizik", exam: "TYT", color: "#f472b6", end: d(40), videos: ["Fizik Bilimine Giriş", "Madde ve Özellikleri", "Hareket ve Kuvvet"] },
    ];
    for (const c of camps) {
      const cid = id("camp");
      const now = nowIso();
      execute("INSERT INTO camps(id,name,subject,exam_type,description,start_date,target_end_date,status,color,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        [cid, c.name, c.subject, c.exam, "Örnek demo kampı", d(-5), c.end, "active", c.color, now, now]);
      c.videos.forEach((v, i) => {
        execute("INSERT INTO camp_videos(id,camp_id,title,youtube_url,duration_minutes,watched,planned_date,priority,topic_id,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
          [id("vid"), cid, v, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", 40, i === 0 ? 1 : 0, d(i), i === 0 ? "low" : "medium", null, i, null, now, now]);
      });
    }
    const tasks: any[] = [
      ["Matematik 100 soru çöz", "Matematik", "17:00", 60, 0, "question", "high"],
      ["Paragraf testi çöz", "Türkçe", "18:30", 40, 0, "question", "medium"],
      ["Fizik konu tekrarı", "Fizik", "20:00", 30, 0, "review", "medium"],
      ["Geçen denemenin yanlışlarını incele", "Matematik", "21:00", 25, 0, "analysis", "low"],
    ];
    for (const [title, subject, st, mins, day, type, prio] of tasks) {
      execute("INSERT INTO tasks(id,title,subject,topic_id,camp_id,date,start_time,estimated_minutes,task_type,priority,status,description,order_index,completed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [id("task"), title, subject, null, null, d(day), st, mins, type, prio, "pending", null, 0, null, nowIso(), nowIso()]);
    }
    execute("INSERT INTO exams(id,exam_type,name,date,notes,created_at) VALUES(?,?,?,?,?,?)", [id("exam"), "TYT", "Demo Deneme 1", d(-7), "Örnek kayıt", nowIso()]);
    const eid = queryOne("SELECT id FROM exams ORDER BY created_at DESC LIMIT 1")?.id;
    for (const [s, n] of [["Türkçe", 28], ["Sosyal", 22], ["Matematik", 24], ["Fen", 19]] as any[]) {
      execute("INSERT INTO exam_scores(id,exam_id,subject,net) VALUES(?,?,?,?)", [id("sc"), eid, s, n]);
    }
  });
  console.log("Demo veri yüklendi. Kaldırmak için Ayarlar > Tüm Verileri Sil.");
}

main().catch(e => { console.error(e); process.exit(1); });
