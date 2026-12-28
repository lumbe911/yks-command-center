import fs from "fs";
import path from "path";
import initSqlJs from "sql.js";

type SqlDb = any;
let db: SqlDb | null = null;
let initialized = false;
let inTx = false;

const DATA_DIR = path.resolve(__dirname, "..", "data");
const DB_FILE = path.join(DATA_DIR, "yks.db");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export async function initDb(): Promise<void> {
  if (initialized) return;
  ensureDataDir();
  const SQL = await initSqlJs();
  let buffer: Buffer | undefined;
  if (fs.existsSync(DB_FILE)) {
    buffer = fs.readFileSync(DB_FILE);
  }
  db = new SQL.Database(buffer);
  db.exec("PRAGMA foreign_keys = ON;");
  initialized = true;
  migrate();
  persist();
}

export function getDb(): SqlDb {
  if (!db || !initialized) throw new Error("DB not initialized");
  return db;
}

export function persist(): void {
  if (!db) return;
  ensureDataDir();
  const data = Buffer.from(db.export());
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, DB_FILE);
}

export function queryAll(sql: string, params: unknown[] = []): any[] {
  const stmt = getDb().prepare(sql);
  const rows: any[] = [];
  try {
    stmt.bind(params as any[]);
    while (stmt.step()) rows.push(stmt.getAsObject());
  } finally {
    stmt.free();
  }
  return rows;
}

export function queryOne(sql: string, params: unknown[] = []): any | undefined {
  const stmt = getDb().prepare(sql);
  try {
    stmt.bind(params as any[]);
    if (stmt.step()) return stmt.getAsObject();
    return undefined;
  } finally {
    stmt.free();
  }
}

export function execute(sql: string, params: unknown[] = []): void {
  getDb().prepare(sql).run(params as any[]);
  if (!inTx) persist();
}

export function transaction<T>(fn: () => T): T {
  const d = getDb();
  d.exec("BEGIN");
  inTx = true;
  try {
    const result = fn();
    d.exec("COMMIT");
    inTx = false;
    persist();
    return result;
  } catch (e) {
    inTx = false;
    try { d.exec("ROLLBACK"); } catch {}
    throw e;
  }
}

export function id(prefix = ""): string {
  const base = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  return prefix ? `${prefix}_${base}` : base;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function getSetting(key: string, fallback?: string): string | undefined {
  const row = queryOne("SELECT value FROM settings WHERE key=?", [key]);
  return row ? String(row.value) : fallback;
}

export function setSetting(key: string, value: string): void {
  execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, value]);
}

export function addNotice(type: string, message: string, details?: string): void {
  execute("INSERT INTO migration_notices(id,type,message,details,created_at) VALUES(?,?,?,?,?)",
    [id("note"), type, message, details ?? null, nowIso()]);
}

export function normalizeKey(value: string): string {
  return String(value || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function legacyTopicKey(examType: string, subjectName: string, topicName: string): string {
  return [normalizeKey(examType), normalizeKey(subjectName), normalizeKey(topicName)].join("|");
}

function ensureColumn(table: string, column: string, definition: string) {
  const cols = queryAll(`PRAGMA table_info('${table}')`).map((c: any) => String(c.name));
  if (!cols.includes(column)) getDb().exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function youtubeIdFromUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = String(raw).trim();
  let m = value.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (m) return m[1];
  m = value.match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

function migrate() {
  const d = getDb();
  transaction(() => {
    d.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        owner_id TEXT NOT NULL DEFAULT 'usr_local',
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        PRIMARY KEY (owner_id, key)
      );

      CREATE TABLE IF NOT EXISTS curriculum_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS migration_notices (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        message TEXT NOT NULL,
        details TEXT,
        resolved INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subjects (
        id TEXT PRIMARY KEY,
        exam_type TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT,
        order_index INTEGER NOT NULL DEFAULT 0,
        grade_level TEXT,
        curriculum_version TEXT
      );

      CREATE TABLE IF NOT EXISTS units (
        id TEXT PRIMARY KEY,
        subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        grade TEXT,
        exam_type TEXT,
        order_index INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS topics (
        id TEXT PRIMARY KEY,
        subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'not_started',
        order_index INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        updated_at TEXT NOT NULL,
        unit_id TEXT REFERENCES units(id) ON DELETE SET NULL,
        grade TEXT,
        exam_type TEXT,
        completed_at TEXT,
        status_source TEXT NOT NULL DEFAULT 'manual',
        auto_complete INTEGER NOT NULL DEFAULT 0,
        video_required INTEGER NOT NULL DEFAULT 1,
        question_target INTEGER NOT NULL DEFAULT 0,
        questions_done INTEGER NOT NULL DEFAULT 0,
        review_required INTEGER NOT NULL DEFAULT 0,
        review_done INTEGER NOT NULL DEFAULT 0,
        legacy_key TEXT,
        archived INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS subtopics (
        id TEXT PRIMARY KEY,
        topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        order_index INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS camps (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        subject TEXT NOT NULL,
        exam_type TEXT NOT NULL DEFAULT 'TYT',
        description TEXT,
        start_date TEXT,
        target_end_date TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        color TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        subject_id TEXT
      );

      CREATE TABLE IF NOT EXISTS camp_videos (
        id TEXT PRIMARY KEY,
        camp_id TEXT NOT NULL REFERENCES camps(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        youtube_url TEXT,
        duration_minutes INTEGER,
        watched INTEGER NOT NULL DEFAULT 0,
        planned_date TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
        order_index INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        youtube_video_id TEXT,
        thumbnail_url TEXT,
        watched_at TEXT,
        import_source TEXT,
        topic_confidence REAL,
        topic_manual INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT,
        topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
        camp_id TEXT REFERENCES camps(id) ON DELETE SET NULL,
        date TEXT,
        start_time TEXT,
        estimated_minutes INTEGER,
        task_type TEXT NOT NULL DEFAULT 'general',
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'pending',
        description TEXT,
        order_index INTEGER NOT NULL DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        source_video_id TEXT,
        source_topic_id TEXT,
        source_plan_key TEXT
      );

      CREATE TABLE IF NOT EXISTS timetable (
        id TEXT PRIMARY KEY,
        day_of_week INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        subject TEXT,
        subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL,
        teacher TEXT,
        room TEXT,
        notes TEXT,
        grade TEXT,
        exam_type TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_performance (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL DEFAULT 'usr_local',
        date TEXT NOT NULL,
        energy INTEGER,
        focus_minutes INTEGER,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(owner_id, date)
      );

      CREATE TABLE IF NOT EXISTS topic_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'not_started',
        status_source TEXT NOT NULL DEFAULT 'manual',
        auto_complete INTEGER NOT NULL DEFAULT 0,
        video_required INTEGER NOT NULL DEFAULT 1,
        question_target INTEGER NOT NULL DEFAULT 0,
        questions_done INTEGER NOT NULL DEFAULT 0,
        review_required INTEGER NOT NULL DEFAULT 0,
        review_done INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        completed_at TEXT,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS schedule_files (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mime_type TEXT,
        size INTEGER,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        role TEXT NOT NULL DEFAULT 'student',
        avatar_color TEXT,
        is_local INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        join_code TEXT UNIQUE,
        color TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS group_posts (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS group_members (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'student',
        joined_at TEXT NOT NULL,
        UNIQUE(group_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS assignments (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT,
        due_at TEXT,
        topic_id TEXT REFERENCES topics(id) ON DELETE SET NULL,
        target_minutes INTEGER,
        priority TEXT NOT NULL DEFAULT 'medium',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS teacher_materials (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        name TEXT,
        file TEXT,
        url TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS teacher_daily_digest (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        digest_date TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(owner_id, digest_date)
      );

      CREATE TABLE IF NOT EXISTS teacher_assignment_templates (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT,
        due_at TEXT,
        target_minutes INTEGER,
        priority TEXT NOT NULL DEFAULT 'medium',
        attachment_name TEXT,
        attachment_file TEXT,
        attachment_url TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS teacher_scheduled_messages (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        group_ids TEXT NOT NULL,
        content TEXT,
        attachment_name TEXT,
        attachment_file TEXT,
        attachment_url TEXT,
        pinned INTEGER NOT NULL DEFAULT 1,
        send_at TEXT NOT NULL,
        sent_at TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS assignment_submissions (
        id TEXT PRIMARY KEY,
        assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'assigned',
        content TEXT,
        grade REAL,
        feedback TEXT,
        submitted_at TEXT,
        updated_at TEXT NOT NULL,
        UNIQUE(assignment_id, student_id)
      );

      CREATE TABLE IF NOT EXISTS exams (
        id TEXT PRIMARY KEY,
        exam_type TEXT NOT NULL,
        name TEXT NOT NULL,
        date TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exam_scores (
        id TEXT PRIMARY KEY,
        exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
        subject TEXT NOT NULL,
        net REAL NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_videos_camp ON camp_videos(camp_id);
      CREATE INDEX IF NOT EXISTS idx_videos_planned ON camp_videos(planned_date);
      CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subject_id);
      CREATE INDEX IF NOT EXISTS idx_subtopics_topic ON subtopics(topic_id);
      CREATE INDEX IF NOT EXISTS idx_units_subject ON units(subject_id);
      CREATE INDEX IF NOT EXISTS idx_timetable_day ON timetable(day_of_week);
      CREATE INDEX IF NOT EXISTS idx_exams_date ON exams(date);
      CREATE INDEX IF NOT EXISTS idx_perf_date ON daily_performance(date);
    `);

    // Additive columns for databases created by earlier versions.
    ensureColumn("subjects", "grade_level", "TEXT");
    ensureColumn("subjects", "curriculum_version", "TEXT");
    ensureColumn("topics", "unit_id", "TEXT");
    ensureColumn("topics", "grade", "TEXT");
    ensureColumn("topics", "exam_type", "TEXT");
    ensureColumn("topics", "completed_at", "TEXT");
    ensureColumn("topics", "status_source", "TEXT NOT NULL DEFAULT 'manual'");
    ensureColumn("topics", "auto_complete", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("topics", "video_required", "INTEGER NOT NULL DEFAULT 1");
    ensureColumn("topics", "question_target", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("topics", "questions_done", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("topics", "review_required", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("topics", "review_done", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("topics", "legacy_key", "TEXT");
    ensureColumn("topics", "archived", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("camps", "subject_id", "TEXT");
    ensureColumn("camp_videos", "youtube_video_id", "TEXT");
    ensureColumn("camp_videos", "thumbnail_url", "TEXT");
    ensureColumn("camp_videos", "watched_at", "TEXT");
    ensureColumn("camp_videos", "import_source", "TEXT");
    ensureColumn("camp_videos", "topic_confidence", "REAL");
    ensureColumn("camp_videos", "topic_manual", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("tasks", "source_video_id", "TEXT");
    ensureColumn("tasks", "source_topic_id", "TEXT");
    ensureColumn("tasks", "source_plan_key", "TEXT");
    ensureColumn("tasks", "assignment_submission_id", "TEXT");
    ensureColumn("users", "username", "TEXT");
    ensureColumn("users", "password_hash", "TEXT");
    ensureColumn("users", "last_login_at", "TEXT");
    ensureColumn("users", "teacher_status", "TEXT");
    ensureColumn("users", "digest_read_at", "TEXT");
    ensureColumn("groups", "allow_student_posts", "INTEGER NOT NULL DEFAULT 1");
    ensureColumn("groups", "chat_enabled", "INTEGER NOT NULL DEFAULT 1");
    ensureColumn("groups", "chat_closed_reason", "TEXT");
    ensureColumn("group_posts", "pinned", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("group_posts", "pinned_at", "TEXT");
    ensureColumn("camps", "owner_id", "TEXT");
    ensureColumn("tasks", "owner_id", "TEXT");
    ensureColumn("timetable", "owner_id", "TEXT");
    ensureColumn("exams", "owner_id", "TEXT");
    ensureColumn("schedule_files", "owner_id", "TEXT");
    ensureColumn("assignments", "attachment_name", "TEXT");
    ensureColumn("assignments", "attachment_file", "TEXT");
    ensureColumn("assignments", "attachment_url", "TEXT");
    ensureColumn("group_posts", "attachment_name", "TEXT");
    ensureColumn("group_posts", "attachment_file", "TEXT");
    ensureColumn("group_posts", "attachment_url", "TEXT");

    // settings ve daily_performance eski sürümde tek kullanıcıya göre kurulmuştu.
    // Kullanıcı bazlı anahtar/tekil kısıt için tabloyu yeniden oluştur (veri korunur).
    if (!queryAll("PRAGMA table_info('settings')").map((c: any) => String(c.name)).includes("owner_id")) {
      d.exec(`
        CREATE TABLE settings_v2 (owner_id TEXT NOT NULL DEFAULT 'usr_local', key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(owner_id,key));
        INSERT INTO settings_v2(owner_id,key,value) SELECT 'usr_local',key,value FROM settings;
        DROP TABLE settings;
        ALTER TABLE settings_v2 RENAME TO settings;
      `);
    }
    if (!queryAll("PRAGMA table_info('daily_performance')").map((c: any) => String(c.name)).includes("owner_id")) {
      d.exec(`
        CREATE TABLE daily_performance_v2 (
          id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT 'usr_local', date TEXT NOT NULL,
          energy INTEGER, focus_minutes INTEGER, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
          UNIQUE(owner_id, date)
        );
        INSERT INTO daily_performance_v2(id,owner_id,date,energy,focus_minutes,notes,created_at,updated_at)
          SELECT id,'usr_local',date,energy,focus_minutes,notes,created_at,updated_at FROM daily_performance;
        DROP TABLE daily_performance;
        ALTER TABLE daily_performance_v2 RENAME TO daily_performance;
      `);
    }

    d.exec(`
      CREATE INDEX IF NOT EXISTS idx_videos_youtube ON camp_videos(youtube_video_id);
      CREATE INDEX IF NOT EXISTS idx_videos_topic ON camp_videos(topic_id);
      CREATE INDEX IF NOT EXISTS idx_topics_unit ON topics(unit_id);
      CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_group ON assignments(group_id);
      CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON assignment_submissions(assignment_id);
      CREATE INDEX IF NOT EXISTS idx_submissions_student ON assignment_submissions(student_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_assignment ON tasks(assignment_submission_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE username IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
      CREATE INDEX IF NOT EXISTS idx_group_posts_group ON group_posts(group_id);
      CREATE INDEX IF NOT EXISTS idx_topic_progress_user ON topic_progress(user_id);
      CREATE INDEX IF NOT EXISTS idx_topic_progress_topic ON topic_progress(topic_id);
      CREATE INDEX IF NOT EXISTS idx_teacher_materials_owner ON teacher_materials(owner_id);
      CREATE INDEX IF NOT EXISTS idx_teacher_sched_owner ON teacher_scheduled_messages(owner_id);
      CREATE INDEX IF NOT EXISTS idx_teacher_sched_due ON teacher_scheduled_messages(status, send_at);
      CREATE INDEX IF NOT EXISTS idx_teacher_templates_owner ON teacher_assignment_templates(owner_id);
      CREATE INDEX IF NOT EXISTS idx_teacher_digest_owner ON teacher_daily_digest(owner_id, digest_date);
    `);

    // Backfill compatible values without deleting or recreating existing rows.
    d.exec(`
      UPDATE topics SET exam_type=(SELECT s.exam_type FROM subjects s WHERE s.id=topics.subject_id)
        WHERE exam_type IS NULL OR exam_type='';
      UPDATE topics SET grade=CASE WHEN exam_type='AYT' THEN '11-12' ELSE '9-10' END
        WHERE grade IS NULL OR grade='';
      UPDATE topics SET status_source='manual' WHERE status_source IS NULL OR status_source='';
      UPDATE topics SET completed_at=updated_at WHERE status='completed' AND completed_at IS NULL;
      UPDATE topics SET archived=0 WHERE archived IS NULL;
      UPDATE camp_videos SET topic_manual=0 WHERE topic_manual IS NULL;
      UPDATE camp_videos SET watched_at=updated_at WHERE watched=1 AND watched_at IS NULL;
      UPDATE camps SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
      UPDATE tasks SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
      UPDATE timetable SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
      UPDATE exams SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
      UPDATE schedule_files SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
      UPDATE daily_performance SET owner_id='usr_local' WHERE owner_id IS NULL OR owner_id='';
    `);

    // Konu ilerlemesi kullanıcı bazlıdır. Eski tek kullanıcılı sütunlardan bir kez taşınır;
    // mevcut ilerleme kayıtları asla ezilmez (INSERT OR IGNORE).
    d.exec(`
      INSERT OR IGNORE INTO topic_progress(id,user_id,topic_id,status,status_source,auto_complete,video_required,question_target,questions_done,review_required,review_done,notes,completed_at,updated_at)
      SELECT 'tp_'||id,'usr_local',id,status,COALESCE(status_source,'manual'),COALESCE(auto_complete,0),
             COALESCE(video_required,1),COALESCE(question_target,0),COALESCE(questions_done,0),
             COALESCE(review_required,0),COALESCE(review_done,0),notes,completed_at,COALESCE(updated_at,'')
      FROM topics;
    `);

    for (const t of queryAll("SELECT t.id,t.exam_type,t.name,s.name as subject_name FROM topics t JOIN subjects s ON s.id=t.subject_id")) {
      if (!t.legacy_key) {
        execute("UPDATE topics SET legacy_key=? WHERE id=?", [legacyTopicKey(t.exam_type, t.subject_name, t.name), t.id]);
      }
    }

    for (const v of queryAll("SELECT id,youtube_url FROM camp_videos WHERE youtube_video_id IS NULL OR youtube_video_id=''")) {
      const vid = youtubeIdFromUrl(v.youtube_url);
      if (vid) execute("UPDATE camp_videos SET youtube_video_id=? WHERE id=?", [vid, v.id]);
    }

    for (const c of queryAll("SELECT id,name,exam_type FROM camps WHERE subject_id IS NULL OR subject_id=''")) {
      const sub = queryOne("SELECT id FROM subjects WHERE name=? AND exam_type=? ORDER BY order_index LIMIT 1", [c.name, c.exam_type])
        || queryOne("SELECT id FROM subjects WHERE exam_type=? AND name LIKE ? ORDER BY order_index LIMIT 1", [c.exam_type, `%${c.name}%`]);
      if (sub) execute("UPDATE camps SET subject_id=? WHERE id=?", [sub.id, c.id]);
    }

    // Every legacy topic needs a unit container before the curriculum upgrade runs.
    for (const s of queryAll("SELECT id FROM subjects")) {
      const unit = queryOne("SELECT id FROM units WHERE subject_id=? ORDER BY order_index LIMIT 1", [s.id]);
      let unitId = unit?.id;
      if (!unitId) {
        unitId = id("unit");
        const now = nowIso();
        d.prepare("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)")
          .run([unitId, s.id, "Genel", null, null, 0, null, now, now]);
      }
      execute("UPDATE topics SET unit_id=? WHERE subject_id=? AND (unit_id IS NULL OR unit_id='')", [unitId, s.id]);
    }

    // Onay sistemi öncesinde oluşturulmuş öğretmen hesapları onaylı sayılır.
    // Yeni öğretmen kayıtları 'pending' olarak açıldığı için bu güncelleme onları etkilemez.
    execute("UPDATE users SET teacher_status='approved' WHERE role='teacher' AND (teacher_status IS NULL OR teacher_status='')");

    // Yerel mod varsayılan kullanıcısı. Online modda bu kayıt yerine oturum kullanıcısı gelir.
    if (!queryOne("SELECT id FROM users WHERE is_local=1 LIMIT 1")) {
      const uNow = nowIso();
      execute("INSERT INTO users(id,name,email,role,avatar_color,is_local,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
        ["usr_local", "Yerel Kullanıcı", null, "owner", "#8b7cf6", 1, uNow, uNow]);
    }

    const version = queryOne("SELECT value FROM curriculum_meta WHERE key='version'");
    if (!version) execute("INSERT INTO curriculum_meta(key,value) VALUES('version','legacy-1')");

    const count = queryOne("SELECT COUNT(*) as c FROM subjects")?.c || 0;
    if (Number(count) === 0) seedDefaultSubjects();
  });
}

function seedDefaultSubjects() {
  const d = getDb();
  const now = nowIso();
  const subjects: Array<{exam: string; name: string; color: string; topics: string[]}> = [
    { exam: "TYT", name: "Türkçe", color: "#60a5fa", topics: ["Sözcükte Anlam","Cümlede Anlam","Paragraf","Dil Bilgisi","Yazım Kuralları","Noktalama İşaretleri","Anlatım Bozukluğu"] },
    { exam: "TYT", name: "Matematik", color: "#a78bfa", topics: ["Temel Kavramlar","Sayı Basamakları","Bölme-Bölünebilme","EBOB-EKOK","Rasyonel Sayılar","Basit Eşitsizlikler","Mutlak Değer","Üslü Sayılar","Köklü Sayılar","Çarpanlara Ayırma","Oran-Orantı","Denklem Çözme","Problemler","Kümeler","Fonksiyonlar","Permütasyon-Kombinasyon-Olasılık"] },
    { exam: "TYT", name: "Geometri", color: "#34d399", topics: ["Doğruda Açı","Üçgende Açı","Üçgende Benzerlik","Üçgende Alan","Dörtgenler","Çokgenler","Çember ve Daire","Katı Cisimler","Analitik Geometri"] },
    { exam: "TYT", name: "Fizik", color: "#f472b6", topics: ["Fizik Bilimine Giriş","Madde ve Özellikleri","Hareket ve Kuvvet","Enerji","Isı ve Sıcaklık","Elektrik","Optik"] },
    { exam: "TYT", name: "Kimya", color: "#fbbf24", topics: ["Kimya Bilimi","Atom ve Periyodik Sistem","Kimyasal Türler Arası Etkileşimler","Maddenin Halleri","Doğa ve Kimya","Kimyanın Temel Kanunları"] },
    { exam: "TYT", name: "Biyoloji", color: "#4ade80", topics: ["Yaşam Bilimi Biyoloji","Hücre","Canlılar Dünyası","Hücre Bölünmeleri","Kalıtım","Ekosistem"] },
    { exam: "TYT", name: "Tarih", color: "#fb923c", topics: ["Tarih ve Zaman","İlk ve Orta Çağlar","İslam Tarihi","Türk-İslam Devletleri","Osmanlı Tarihi","Kurtuluş Savaşı","Atatürk İlkeleri"] },
    { exam: "TYT", name: "Coğrafya", color: "#2dd4bf", topics: ["Doğa ve İnsan","Dünya'nın Şekli ve Hareketleri","İklim Bilgisi","Türkiye'nin Coğrafi Konumu","Yer Şekilleri","Nüfus ve Yerleşme"] },
    { exam: "TYT", name: "Felsefe", color: "#c084fc", topics: ["Felsefeye Giriş","Bilgi Felsefesi","Varlık Felsefesi","Ahlak Felsefesi","Din Kültürü Temelleri"] },
    { exam: "AYT", name: "AYT Matematik", color: "#818cf8", topics: ["Fonksiyonlar","Polinomlar","İkinci Dereceden Denklemler","Diziler","Trigonometri","Logaritma","Limit","Türev","İntegral"] },
    { exam: "AYT", name: "AYT Fizik", color: "#f472b6", topics: ["Vektörler","Kuvvet ve Hareket","Enerji","Momentum","Elektrik ve Manyetizma","Dalgalar","Modern Fizik"] },
    { exam: "AYT", name: "AYT Kimya", color: "#fbbf24", topics: ["Modern Atom Teorisi","Gazlar","Sıvı Çözeltiler","Kimyasal Tepkimelerde Enerji","Kimyasal Tepkimelerde Hız","Kimyasal Denge","Asit-Baz","Kimya ve Elektrik"] },
    { exam: "AYT", name: "AYT Biyoloji", color: "#4ade80", topics: ["Sinir Sistemi","Endokrin Sistem","Duyu Organları","Destek ve Hareket","Sindirim Sistemi","Dolaşım Sistemi","Solunum","Üriner Sistem","Üreme"] },
  ];
  const insertSub = d.prepare("INSERT INTO subjects(id,exam_type,name,color,order_index,grade_level,curriculum_version) VALUES(?,?,?,?,?,?,?)");
  const insertUnit = d.prepare("INSERT INTO units(id,subject_id,name,grade,exam_type,order_index,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)");
  const insertTopic = d.prepare("INSERT INTO topics(id,subject_id,name,status,order_index,notes,updated_at,unit_id,grade,exam_type,legacy_key,status_source) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
  let sIdx = 0;
  for (const s of subjects) {
    const sid = id("sub");
    const grade = s.exam === "AYT" ? "11-12" : "9-10";
    insertSub.run([sid, s.exam, s.name, s.color, sIdx++, grade, "legacy-1"]);
    const uid = id("unit");
    insertUnit.run([uid, sid, "Genel", grade, s.exam, 0, null, now, now]);
    let tIdx = 0;
    for (const t of s.topics) {
      insertTopic.run([id("top"), sid, t, "not_started", tIdx++, null, now, uid, grade, s.exam, legacyTopicKey(s.exam, s.name, t), "manual"]);
    }
  }
  insertSub.free();
  insertUnit.free();
  insertTopic.free();
}
