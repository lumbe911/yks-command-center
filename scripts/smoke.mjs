// YKS Command Center — API / DB smoke testi
// Kullanım: sunucu çalışırken `npm run test:smoke` (veya `node scripts/smoke.mjs`)
// Test kendi kayıtlarını oluşturur ve sonunda siler; mevcut verileri değiştirmez.

const base = process.env.API_BASE || 'http://localhost:4000/api';
const stamp = Date.now().toString(36);
const ok = [];
const fail = [];
const created = { camps: [], tasks: [], exams: [], subjects: [], timetable: [], files: [] };

async function JStatus(path, method = 'GET', body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  return { status: res.status, data };
}

async function J(path, method = 'GET', body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 200)}`);
  return data;
}

async function JT(path, method = 'GET', body, token) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  return { status: res.status, data };
}
function T(name, cond) { (cond ? ok : fail).push(name); }
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

// Hata olsa bile test verilerini temizle.
async function cleanup() {
  for (const id of new Set(created.tasks)) { try { await J(`/tasks/${id}`, 'DELETE'); } catch {} }
  for (const id of created.exams) { try { await J(`/exams/${id}`, 'DELETE'); } catch {} }
  for (const id of created.camps) { try { await J(`/camps/${id}`, 'DELETE'); } catch {} }
  for (const id of created.timetable) { try { await J(`/timetable/${id}`, 'DELETE'); } catch {} }
  for (const id of created.files) { try { await J(`/schedule-files/${id}`, 'DELETE'); } catch {} }
  for (const id of created.subjects) { try { await J(`/subjects/${id}`, 'DELETE'); } catch {} }
}

try {
  const health = await J('/health');
  T('sunucu sağlıklı', health.ok === true);

  const subjects0 = await J('/subjects');
  T('varsayılan dersler yüklendi', subjects0.length > 0);
  T('varsayılan konular yüklendi', subjects0.reduce((a, s) => a + s.topics.length, 0) > 0);
  const dash0 = await J('/dashboard');
  T('günlük hedef özeti döndü', dash0.dailyGoal && typeof dash0.dailyGoal.minutes === 'number' && typeof dash0.dailyGoal.done === 'number');

  // Ders + konu CRUD
  const subject = await J('/subjects', 'POST', { exam_type: 'TYT', name: `Smoke Ders ${stamp}`, color: '#8b7cf6' });
  created.subjects.push(subject.id);
  const topic = await J('/topics', 'POST', { subject_id: subject.id, name: 'Smoke Konu' });
  const topicUpdated = await J(`/topics/${topic.id}`, 'PATCH', { status: 'completed' });
  T('konu durumu güncellendi', topicUpdated.status === 'completed');
  const subjects1 = await J('/subjects');
  const foundSubject = subjects1.find((s) => s.id === subject.id);
  T('yeni ders konularıyla listelendi', foundSubject && foundSubject.topics.length === 1 && foundSubject.progress === 100);

  // Kamp + video + ilerleme
  const before = await J('/dashboard');
  const camp = await J('/camps', 'POST', {
    name: `Smoke Kamp ${stamp}`, subject: 'Matematik', exam_type: 'TYT',
    description: 'Otomatik test kaydı', start_date: day(-1), target_end_date: day(30), status: 'active', color: '#8b7cf6',
  });
  created.camps.push(camp.id);
  T('kamp oluşturuldu', !!camp.id && camp.progress === 0);

  const videoToday = await J(`/camps/${camp.id}/videos`, 'POST', {
    title: 'Smoke Video (bugün)', youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    duration_minutes: 40, planned_date: day(0), priority: 'high',
  });
  const videoLate = await J(`/camps/${camp.id}/videos`, 'POST', {
    title: 'Smoke Video (gecikmiş)', duration_minutes: 30, planned_date: day(-3), priority: 'medium',
  });
  T('kamp videoları oluşturuldu', !!videoToday.id && !!videoLate.id);

  const afterCreate = await J('/dashboard');
  T('bugünkü video sayısı arttı', afterCreate.todayVideoCount === before.todayVideoCount + 1);
  T('gecikmiş video uyarısı arttı', afterCreate.alerts.overdueVideoCount === before.alerts.overdueVideoCount + 1);

  const toggled = await J(`/videos/${videoToday.id}/toggle`, 'PATCH');
  T('video izlendi olarak işaretlendi', toggled.watched === 1);
  const campDetail = await J(`/camps/${camp.id}`);
  T('kamp ilerlemesi videodan hesaplandı', campDetail.total_videos === 2 && campDetail.completed_videos === 1 && campDetail.progress === 50);


  const afterVideo = await J('/dashboard');
  T('izlenen video bugünlük listeden çıktı', afterVideo.todayVideoCount === before.todayVideoCount);
  T('gecikmiş video uyarısı korundu', afterVideo.alerts.overdueVideoCount === before.alerts.overdueVideoCount + 1);
  T('aktif kamp sayısı arttı', afterVideo.activeCampCount === before.activeCampCount + 1);
  const auto = await J(`/camps/${camp.id}/auto-schedule`, 'POST', { videos_per_day: 1, start_date: day(0), only_unplanned: false });
  T('kamp videoları günlere dağıtıldı', auto.updated === 1 && auto.days.length === 1);

  // Toplu tarih değişikliği gerçek veriye dokunmasın: izole test hesabıyla çalıştır.
  const bringLogin = await JStatus('/auth/login', 'POST', { username: 'smoke_bring_user', password: 'smoke1234' });
  const bringAuth = bringLogin.status === 200 ? bringLogin.data
    : await J('/auth/register', 'POST', { name: 'Smoke Buton Kullanıcısı', username: 'smoke_bring_user', password: 'smoke1234', role: 'student' });
  const bt = bringAuth.token;
  const bringCamp = await JT('/camps', 'POST', { name: `Smoke Buton Kampı ${stamp}`, subject: 'Matematik', exam_type: 'TYT' }, bt);
  const bringVideo = await JT(`/camps/${bringCamp.data.id}/videos`, 'POST', { title: 'Smoke Video (bugüne alınacak)', duration_minutes: 20, planned_date: day(-2) }, bt);
  const brought = await JT('/videos/overdue-to-today', 'POST', {}, bt);
  T('gecikmiş videolar tek tıkla bugüne alındı', brought.status === 200 && brought.data.updated === 1 && brought.data.date === day(0));
  T('gecikmiş video kalmadı', (await JT('/videos?overdue=1', 'GET', undefined, bt)).data.some((v) => v.id === bringVideo.data.id) === false);
  T('bugüne alınan video bugünkü listede', (await JT('/videos?planned_date=' + day(0), 'GET', undefined, bt)).data.some((v) => v.id === bringVideo.data.id));
  await JT(`/camps/${bringCamp.data.id}`, 'DELETE', undefined, bt);
  await JT('/auth/logout', 'POST', undefined, bt);

  // Görevler, tamamlama, sıralama ve yarına aktarma
  const taskDone = await J('/tasks', 'POST', { title: `Smoke Görev A ${stamp}`, subject: 'Matematik', date: day(0), start_time: '17:00', estimated_minutes: 60, task_type: 'question', priority: 'high' });
  const taskPending = await J('/tasks', 'POST', { title: `Smoke Görev B ${stamp}`, subject: 'Türkçe', date: day(0), start_time: '18:00', estimated_minutes: 40, task_type: 'review', priority: 'medium' });
  created.tasks.push(taskDone.id, taskPending.id);
  const doneUpdate = await J(`/tasks/${taskDone.id}`, 'PUT', { status: 'done' });
  T('görev tamamlandı', doneUpdate.status === 'done' && !!doneUpdate.completed_at);

  const afterTasks = await J('/dashboard');
  T('günlük görev sayısı arttı', afterTasks.todayStats.total === before.todayStats.total + 2);
  T('günlük tamamlanan arttı', afterTasks.todayStats.done === before.todayStats.done + 1);

  const reordered = await J('/tasks/reorder', 'POST', { items: [
    { id: taskDone.id, date: day(0), start_time: '19:00', order_index: 10 },
    { id: taskPending.id, date: day(0), start_time: '17:30', order_index: 5 },
  ] });
  T('sıralama endpointi çalıştı', reordered.ok === true);
  const tasksAfterReorder = await J(`/tasks?date=${day(0)}`);
  const r1 = tasksAfterReorder.find((t) => t.id === taskDone.id);
  const r2 = tasksAfterReorder.find((t) => t.id === taskPending.id);
  T('sıralama veritabanına yazıldı', r1 && r2 && r1.order_index === 10 && r2.order_index === 5 && r1.start_time === '19:00');

  // Yarına aktarma, kullanıcı verisine dokunmamak için gelecek bir tarihte test edilir
  const future = day(60);
  const carryA = await J('/tasks', 'POST', { title: `Smoke Taşıma A ${stamp}`, date: future, start_time: '09:00' });
  const carryB = await J('/tasks', 'POST', { title: `Smoke Taşıma B ${stamp}`, date: future, start_time: '10:00', status: undefined });
  created.tasks.push(carryA.id, carryB.id);
  await J(`/tasks/${carryB.id}`, 'PUT', { status: 'done' });
  const moved = await J('/tasks/move-incomplete', 'POST', { from_date: future, to_date: day(61) });
  const movedTask = (await J(`/tasks?date=${day(61)}`)).find((t) => t.id === carryA.id);
  const keptTask = (await J(`/tasks?date=${future}`)).find((t) => t.id === carryB.id);
  T('tamamlanmayan görev ertesi güne taşındı', moved.moved >= 1 && movedTask && movedTask.id === carryA.id);
  T('tamamlanan görev taşınmadı', !!keptTask && keptTask.id === carryB.id);
  created.tasks.push(carryA.id, carryB.id);

  // Deneme ve netler
  const exam = await J('/exams', 'POST', {
    exam_type: 'TYT', name: `Smoke Deneme ${stamp}`, date: day(-1), notes: 'Otomatik test',
    scores: [{ subject: 'Türkçe', net: 30 }, { subject: 'Matematik', net: 25.5 }],
  });
  created.exams.push(exam.id);
  T('deneme toplam neti hesaplandı', exam.total_net === 55.5);
  const examUpdated = await J(`/exams/${exam.id}`, 'PUT', { scores: [{ subject: 'Türkçe', net: 32 }, { subject: 'Matematik', net: 25.5 }] });
  T('deneme netleri güncellendi', examUpdated.total_net === 57.5 && examUpdated.scores.length === 2);

  // Ayarlar (orijinal değeri geri yazılır)
  const settings0 = await J('/settings');
  await J('/settings', 'PUT', { smoke_test: stamp });
  const settings1 = await J('/settings');
  T('ayar kaydedildi', settings1.smoke_test === stamp);
  await J('/settings', 'PUT', { smoke_test: settings0.smoke_test ?? '' });

  // YouTube durumu ve geçersiz bağlantı (ağ gerektirmeyen doğrulama)
  const ytStatus = await J('/youtube/status');
  T('YouTube durumu raporlandı', typeof ytStatus.configured === 'boolean' && typeof ytStatus.message === 'string');
  const badImport = await JStatus('/camps', 'POST', { name: `Smoke YT ${stamp}`, subject: 'Matematik', exam_type: 'TYT', youtube_url: 'https://example.com/video' });
  T('geçersiz YouTube bağlantısı reddedildi', badImport.status === 422);

  // Okul ders programı
  const tt = await J('/timetable', 'POST', { day_of_week: 3, start_time: '08:00', end_time: '08:40', subject: 'Smoke Ders', room: 'Z1' });
  created.timetable.push(tt.id);
  const ttConflict = await JStatus('/timetable', 'POST', { day_of_week: 3, start_time: '08:20', end_time: '09:00', subject: 'Çakışma' });
  T('ders programı çakışması reddedildi', ttConflict.status === 400);
  const week = await J('/timetable/week');
  T('haftalık ders programı döndü', week.days.length === 7 && week.days.find((d) => d.day_of_week === 3).lessons.some((l) => l.id === tt.id));
  const ttUpdated = await J(`/timetable/${tt.id}`, 'PUT', { room: 'Z2' });
  T('ders saati güncellendi', ttUpdated.room === 'Z2');
  const bulk = await J('/timetable/bulk', 'POST', { lessons: [
    { day_of_week: 4, start_time: '09:00', end_time: '09:40', subject: 'Toplu A' },
    { day_of_week: 4, start_time: '09:20', end_time: '10:00', subject: 'Toplu B' },
  ] });
  T('toplu ders ekleme kısmi hatayı yönetti', bulk.created.length === 1 && bulk.errors.length === 1);
  for (const l of bulk.created) created.timetable.push(l.id);

  // Program dosyası eki (yalnızca saklanır)
  const sfContent = Buffer.from('smoke').toString('base64');
  const sf = await J('/schedule-files', 'POST', { name: 'smoke.txt', mime_type: 'text/plain', content: sfContent, size: 5 });
  created.files.push(sf.id);
  const sfFull = await J(`/schedule-files/${sf.id}`);
  T('program dosyası eki kaydedildi', sfFull.content === sfContent);

  // Performans özeti
  const perf = await J('/performance');
  T('performans özeti hesaplandı', Array.isArray(perf.days) && perf.summary && typeof perf.summary.carryOver?.count === 'number');

  // Sınıf / Ödev (yerel mod, online hazır)
  const group = await J('/groups', 'POST', { name: `Smoke Grup ${stamp}`, description: 'test' });
  T('grup oluşturuldu', !!group.id && !!group.join_code);
  const member = await J(`/groups/${group.id}/members`, 'POST', { name: `Smoke Öğrenci ${stamp}` });
  const assignment = await J(`/groups/${group.id}/assignments`, 'POST', { title: `Smoke Ödev ${stamp}`, due_at: day(5), target_minutes: 25 });
  T('ödev teslim kayıtlarıyla oluştu', assignment.submissions.length === 1 && assignment.submissions[0].student_id === member.id);
  const accepted = await J(`/assignments/${assignment.id}/accept`, 'POST', { student_id: member.id });
  T('ödev kabul edildi', accepted.submissions[0].status === 'accepted');
  const assignmentTask = (await J('/tasks')).find((t) => t.assignment_submission_id === accepted.submissions[0].id);
  T('ödev için programa görev eklendi', !!assignmentTask);
  await J(`/tasks/${assignmentTask.id}`, 'PUT', { status: 'done' });
  const groupDetail = await J(`/groups/${group.id}`);
  T('görev tamamlanınca ödev teslimi tamamlandı', groupDetail.assignments[0].submissions[0].status === 'done');
  const classroomStatus = await J('/classroom/status');
  T('online hazırlık durumu raporlandı', classroomStatus.mode === 'local' && classroomStatus.onlineEnabled === false);
  await J(`/groups/${group.id}`, 'DELETE');
  created.tasks.push(assignmentTask.id);

  // Grup sohbeti: üyelik, rol, sabitleme, kapatma ve ayrı öğrenci yazması ayarı
  const teacherAuth = await J('/auth/login', 'POST', { username: 'demo_ogretmen', password: 'demo1234' });
  const student1Auth = await J('/auth/login', 'POST', { username: 'demo_ogrenci', password: 'demo1234' });
  const s2Login = await JStatus('/auth/login', 'POST', { username: 'smoke_chat_student', password: 'smoke1234' });
  const student2Auth = s2Login.status === 200 ? s2Login.data
    : await J('/auth/register', 'POST', { name: 'Smoke Sohbet Öğrencisi', username: 'smoke_chat_student', password: 'smoke1234', role: 'student' });
  const tTok = teacherAuth.token, s1Tok = student1Auth.token, s2Tok = student2Auth.token;
  const chatGroup = await JT('/groups', 'POST', { name: `Smoke Sohbet ${stamp}` }, tTok);
  T('öğretmen yeni grup açtı (sohbet varsayılan açık)', chatGroup.status === 200 && chatGroup.data.chat_enabled === 1);
  const cgid = chatGroup.data.id;
  T('öğrenci davet koduyla gruba katıldı', (await JT('/groups/join', 'POST', { join_code: chatGroup.data.join_code }, s1Tok)).status === 200);
  T('öğrenci sınıf oluşturamaz', (await JT('/groups', 'POST', { name: 'Yetkisiz Sınıf' }, s1Tok)).status === 403);
  T('öğrenci öğretmen öğrenci listesine erişemez', (await JT('/classroom/students', 'GET', undefined, s1Tok)).status === 403);
  T('öğrenci ödev listesi yalnızca kendi kayıtları', (await JT('/assignments', 'GET', undefined, s1Tok)).data.every((x) => x.student_id === student1Auth.user.id));
  T('üye olmayan öğrenci grup detayına erişemez', (await JT(`/groups/${cgid}`, 'GET', undefined, s2Tok)).status === 403);
  T('üye olmayan öğrenci sohbet geçmişini okuyamaz', (await JT(`/groups/${cgid}/posts`, 'GET', undefined, s2Tok)).status === 403);
  T('üye olmayan öğrenci mesaj gönderemez', (await JT(`/groups/${cgid}/posts`, 'POST', { content: 'yetkisiz' }, s2Tok)).status === 403);

  const msgStudent = await JT(`/groups/${cgid}/posts`, 'POST', { content: 'Merhaba öğretmen' }, s1Tok);
  const msgStudent2 = await JT(`/groups/${cgid}/posts`, 'POST', { content: 'Bugün türev çalışacağım' }, s1Tok);
  const msgTeacher = await JT(`/groups/${cgid}/posts`, 'POST', { content: 'Duyuru: deneme cuma' }, tTok);
  T('öğrenci ve öğretmen sohbete mesaj gönderdi', msgStudent.status === 200 && msgTeacher.status === 200);
  T('öğretmen grubun tüm mesajlarını görür', (await JT(`/groups/${cgid}/posts`, 'GET', undefined, tTok)).data.length === 3);
  T('öğrenci mesaj sabitleyemez', (await JT(`/posts/${msgStudent.data.id}/pin`, 'PATCH', { pinned: true }, s1Tok)).status === 403);
  const pinned = await JT(`/posts/${msgStudent.data.id}/pin`, 'PATCH', { pinned: true }, tTok);
  T('öğretmen mesaj sabitledi', pinned.status === 200 && pinned.data.pinned === 1);
  T('öğrenci başkasının mesajını silemez', (await JT(`/posts/${msgTeacher.data.id}`, 'DELETE', undefined, s1Tok)).status === 403);
  T('öğrenci yalnızca kendi mesajını silebilir', (await JT(`/posts/${msgStudent2.data.id}`, 'DELETE', undefined, s1Tok)).status === 200);

  const closed = await JT(`/groups/${cgid}`, 'PUT', { chat_enabled: false, chat_closed_reason: 'Sınav hazırlığı' }, tTok);
  T('öğretmen sohbeti nedeniyle kapattı', closed.status === 200 && closed.data.chat_enabled === 0 && closed.data.chat_closed_reason === 'Sınav hazırlığı');
  const closedDetail = await JT(`/groups/${cgid}`, 'GET', undefined, s1Tok);
  T('kapatılma nedeni ve eski mesajlar öğrenciye görünür', closedDetail.data.chat.enabled === false && closedDetail.data.chat.blockedMessage.includes('Sınav hazırlığı') && closedDetail.data.posts.length === 2);
  T('sohbet kapalıyken öğrenci mesaj gönderemez', (await JT(`/groups/${cgid}/posts`, 'POST', { content: 'kapalıyken' }, s1Tok)).status === 403);
  T('sohbet kapalıyken öğretmen mesaj gönderebilir', (await JT(`/groups/${cgid}/posts`, 'POST', { content: 'Kapalıyken duyuru' }, tTok)).status === 200);
  const reopened = await JT(`/groups/${cgid}`, 'PUT', { chat_enabled: true }, tTok);
  T('sohbet yeniden açılınca neden temizlendi', reopened.data.chat_enabled === 1 && reopened.data.chat_closed_reason === null);
  await JT(`/groups/${cgid}`, 'PUT', { allow_student_posts: false }, tTok);
  T('öğrenci yazması ayrı ayarla kapatıldı', (await JT(`/groups/${cgid}/posts`, 'POST', { content: 'yazma kapalı' }, s1Tok)).status === 403);
  T('öğrenci yazması kapalıyken öğretmen yazabilir', (await JT(`/groups/${cgid}/posts`, 'POST', { content: 'açıklama' }, tTok)).status === 200);
  const persisted = await JT(`/groups/${cgid}`, 'GET', undefined, s1Tok);
  T('sohbet ayarları veritabanında kalıcı', persisted.data.chat.enabled === true && persisted.data.chat.allowStudentPosts === false);

  const chatAsg = await JT(`/groups/${cgid}/assignments`, 'POST', { title: `Smoke Rol Ödev ${stamp}` }, tTok);
  T('öğretmen ödev oluşturabildi', chatAsg.status === 200);
  const ownSub = chatAsg.data.submissions.find((s) => s.student_id === student1Auth.user.id);
  T('öğrenci kendi teslimine not veremez', (await JT(`/submissions/${ownSub.id}`, 'PATCH', { grade: 100 }, s1Tok)).status === 403);
  T('öğrenci teslimi tamamlayabilir', (await JT(`/submissions/${ownSub.id}`, 'PATCH', { status: 'done' }, s1Tok)).status === 200);
  const studentDetail = await JT(`/groups/${cgid}`, 'GET', undefined, s1Tok);
  T('öğrenci grup detayında yalnızca kendi teslimini görür', studentDetail.data.assignments[0].submissions.length === 1 && studentDetail.data.assignments[0].submissions[0].student_id === student1Auth.user.id);
  T('öğretmen kendi sınıfının ödevlerini görür', (await JT('/assignments', 'GET', undefined, tTok)).data.some((a) => a.group_id === cgid));
  await JT(`/groups/${cgid}`, 'DELETE', undefined, tTok);
  await JT('/auth/logout', 'POST', undefined, tTok);
  await JT('/auth/logout', 'POST', undefined, s1Tok);
  await JT('/auth/logout', 'POST', undefined, s2Tok);

  // Öğretmen paneli: yalnızca öğretmen erişimi, gerçek öğrenci verileri ve gizlilik
  const loginOrCreate = async (username, name, role) => {
    const r = await JStatus('/auth/login', 'POST', { username, password: 'smoke1234' });
    return r.status === 200 ? r.data : await J('/auth/register', 'POST', { name, username, password: 'smoke1234', role });
  };
  const teachAuth = await loginOrCreate('smoke_teacher_panel', 'Smoke Öğretmen', 'teacher');
  if (teachAuth.user.teacher_status === 'pending') await J(`/admin/teachers/${teachAuth.user.id}/approve`, 'POST', {});
  const stA = await loginOrCreate('smoke_panel_student_a', 'Smoke Öğrenci A', 'student');
  const stB = await loginOrCreate('smoke_panel_student_b', 'Smoke Öğrenci B', 'student');
  const pTok = teachAuth.token, aTok = stA.token, bTok = stB.token;
  const pGroup = await JT('/groups', 'POST', { name: `Smoke Panel Sınıfı ${stamp}` }, pTok);
  const pgid = pGroup.data.id;
  await JT('/groups/join', 'POST', { join_code: pGroup.data.join_code }, aTok);
  const pExam = await JT('/exams', 'POST', { exam_type: 'TYT', name: `Smoke Panel Deneme ${stamp}`, date: day(0), scores: [{ subject: 'Matematik', net: 18.5 }, { subject: 'Türkçe', net: 22 }] }, aTok);
  const pCamp = await JT('/camps', 'POST', { name: `Smoke Panel Kamp ${stamp}`, subject: 'Matematik', exam_type: 'TYT' }, aTok);
  const pVideo = await JT(`/camps/${pCamp.data.id}/videos`, 'POST', { title: 'Smoke Panel Video', planned_date: day(0) }, aTok);
  await JT(`/videos/${pVideo.data.id}/toggle`, 'PATCH', {}, aTok);

  const pOverview = await JT('/teacher/overview', 'GET', undefined, pTok);
  T('öğretmen paneli özeti açıldı', pOverview.status === 200 && pOverview.data.summary.classes >= 1 && pOverview.data.summary.students >= 1 && pOverview.data.classes.some((c) => c.id === pgid));
  T('öğretmen öğrencinin girdiği denemeyi otomatik görür', pOverview.data.recentExams.some((e) => e.id === pExam.data.id) && pOverview.data.summary.last_exam_avg === 40.5);
  const pStudents = await JT(`/teacher/classes/${pgid}/students`, 'GET', undefined, pTok);
  T('sınıf listesinde gerçek TYT neti ve kamp ilerlemesi gelir',
    pStudents.status === 200 && pStudents.data.students[0].last_tyt_net === 40.5 && pStudents.data.students[0].tyt_camp === 100);
  const pProfile = await JT(`/teacher/students/${stA.user.id}`, 'GET', undefined, pTok);
  T('öğrenci akademik profilinde deneme ve kamp verileri var', pProfile.status === 200 && pProfile.data.exams.length >= 1 && pProfile.data.camps.length >= 1);
  T('öğretmen yetkisiz sınıftaki öğrenciyi göremez', (await JT('/teacher/overview', 'GET', undefined, aTok)).status === 403);
  T('yetkisiz öğrenci profiline erişilemez', (await JT(`/teacher/students/${stB.user.id}`, 'GET', undefined, pTok)).status === 403);
  T('öğretmen paneli oturumsuz açılamaz', (await JT('/teacher/overview')).status === 403);
  const pAnn = await JT('/teacher/announcements', 'POST', { group_id: pgid, content: `Smoke Duyuru ${stamp}`, pinned: true }, pTok);
  T('öğretmen sınıfa duyuru paylaşabilir', pAnn.status === 200 && (await JT('/teacher/announcements', 'GET', undefined, pTok)).data.posts.some((p) => p.id === pAnn.data.id));

  // Madde 5: sınıf performans trendi ve karşılaştırma
  const pExam2 = await JT('/exams', 'POST', { exam_type: 'TYT', name: `Smoke Panel Deneme 2 ${stamp}`, date: day(0), scores: [{ subject: 'Matematik', net: 25 }, { subject: 'Türkçe', net: 30 }] }, aTok);
  const an = await JT(`/teacher/analytics?group_id=${pgid}`, 'GET', undefined, pTok);
  T('sınıf performans eğrisi ve karşılaştırması açılır',
    an.status === 200 && an.data.trend.some((t) => t.name === pExam.data.name && t.avg_net === 40.5) &&
    an.data.trend.some((t) => t.name === pExam2.data.name && t.avg_net === 55) &&
    an.data.subjects.some((x) => x.subject === 'Matematik' && x.avg_net === 25) &&
    an.data.students[0].exam_count >= 2 && an.data.students[0].delta === 14.5);
  T('performans analizine öğrenci erişemez', (await JT('/teacher/analytics', 'GET', undefined, aTok)).status === 403);

  // Madde 6: materyal kütüphanesi ve yeniden kullanım
  const tinyPdfB64 = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64');
  const tinyPdf = 'data:application/pdf;base64,' + tinyPdfB64;
  const mat = await JT('/teacher/materials', 'POST', { title: `Smoke Materyal ${stamp}`, attachment_name: 'materyal.pdf', attachment_file: tinyPdf }, pTok);
  T('öğretmen kütüphaneye PDF ekleyebilir', mat.status === 200 && mat.data.attachment?.kind === 'pdf');
  const matDl = await fetch(`http://localhost:4000${mat.data.attachment.url}`, { headers: { Authorization: 'Bearer ' + pTok } });
  T('kütüphane PDFi öğretmene açılır', matDl.status === 200 && (await matDl.arrayBuffer()).byteLength > 5);
  T('öğrenci kütüphane PDFine erişemez', (await fetch(`http://localhost:4000${mat.data.attachment.url}`, { headers: { Authorization: 'Bearer ' + aTok } })).status === 403);
  const matAsg = await JT(`/groups/${pgid}/assignments`, 'POST', { title: `Smoke Materyal Ödev ${stamp}`, material_id: mat.data.id }, pTok);
  T('kütüphaneden ödeve PDF seçilebilir', matAsg.status === 200 && matAsg.data.attachment?.kind === 'pdf' && matAsg.data.attachment_file !== null);
  const matPost = await JT(`/groups/${pgid}/posts`, 'POST', { content: 'Kütüphaneden', material_id: mat.data.id }, pTok);
  T('kütüphaneden sohbete PDF gönderilebilir', matPost.status === 200 && matPost.data.attachment?.kind === 'pdf');
  T('öğrenci kütüphaneden materyal seçemez', (await JT(`/groups/${pgid}/posts`, 'POST', { content: 'deneme', material_id: mat.data.id }, aTok)).status === 403);
  await JT(`/posts/${matPost.data.id}`, 'DELETE', undefined, pTok);
  await JT(`/assignments/${matAsg.data.id}`, 'DELETE', undefined, pTok);
  await JT(`/teacher/materials/${mat.data.id}`, 'DELETE', undefined, pTok);
  T('materyal silindiğinde liste boşalır', !(await JT('/teacher/materials', 'GET', undefined, pTok)).data.some((x) => x.id === mat.data.id));

  // Madde 8: toplu / planlı iletişim
  const pGroupMsg = await JT('/groups', 'POST', { name: `Smoke Plan Sınıfı ${stamp}` }, pTok);
  const planFuture = new Date(Date.now() + 3600_000).toISOString();
  const schedPlan = await JT('/teacher/scheduled', 'POST', { group_ids: [pgid, pGroupMsg.data.id], content: `Smoke Planlı ${stamp}`, send_at: planFuture, pinned: true }, pTok);
  T('öğretmen birden fazla sınıfa planlı duyuru oluşturabilir', schedPlan.status === 200 && schedPlan.data.status === 'pending' && schedPlan.data.group_ids.length === 2);
  T('planlı duyuru zamanı gelmeden sınıfa düşmez', !(await JT('/teacher/announcements', 'GET', undefined, pTok)).data.posts.some((p) => p.content === `Smoke Planlı ${stamp}`));
  T('öğrenci planlı duyuru oluşturamaz', (await JT('/teacher/scheduled', 'POST', { group_ids: [pgid], content: 'x', send_at: planFuture }, aTok)).status === 403);
  const sendNow = await JT(`/teacher/scheduled/${schedPlan.data.id}/send-now`, 'POST', {}, pTok);
  T('planlı duyuru şimdi gönderilebilir', sendNow.status === 200 && sendNow.data.status === 'sent');
  const annPosts = (await JT('/teacher/announcements', 'GET', undefined, pTok)).data.posts;
  T('toplu duyuru seçilen her iki sınıfa da paylaşılır',
    annPosts.filter((p) => p.content === `Smoke Planlı ${stamp}`).length === 2);
  for (const p of annPosts.filter((x) => x.content === `Smoke Planlı ${stamp}`)) await JT(`/posts/${p.id}`, 'DELETE', undefined, pTok);
  await JT(`/teacher/scheduled/${schedPlan.data.id}`, 'DELETE', undefined, pTok);
  const planFuture2 = new Date(Date.now() + 3600_000).toISOString();
  const cancelPlan = await JT('/teacher/scheduled', 'POST', { group_ids: [pgid], content: `Smoke İptal ${stamp}`, send_at: planFuture2 }, pTok);
  await JT(`/teacher/scheduled/${cancelPlan.data.id}`, 'DELETE', undefined, pTok);
  T('planlı duyuru iptal edilebilir', !(await JT('/teacher/scheduled', 'GET', undefined, pTok)).data.some((s) => s.id === cancelPlan.data.id));
  await JT(`/groups/${pGroupMsg.data.id}`, 'DELETE', undefined, pTok);

  // Madde 9: tek tıkla rapor / CSV dışa aktarma
  const rep = await fetch(`${base}/teacher/reports?group_id=${pgid}`, { headers: { Authorization: 'Bearer ' + pTok } });
  const repText = await rep.text();
  T('öğretmen tek tıkla tam sınıf raporunu CSV indirebilir',
    rep.status === 200 && rep.headers.get('content-type')?.includes('text/csv') && repText.includes('ÖĞRENCİ PERFORMANS ÖZETİ') &&
    repText.includes('ÖDEV DURUMU') && repText.includes('SINIF DENEME ORTALAMASI EĞRİSİ') && repText.includes('DERS BAZINDA ORTALAMA NET') &&
    repText.includes(stA.user.name));
  const repStu = await fetch(`${base}/teacher/reports?type=students&group_id=${pgid}`, { headers: { Authorization: 'Bearer ' + aTok } });
  T('öğrenci öğretmen raporuna erişemez', repStu.status === 403);
  T('geçersiz rapor türü reddedilir', (await fetch(`${base}/teacher/reports?type=bogus`, { headers: { Authorization: 'Bearer ' + pTok } })).status === 400);

  // Madde 10: tekrarlayan ödev şablonu
  const tplGroup2 = await JT('/groups', 'POST', { name: `Smoke Şablon Sınıfı ${stamp}` }, pTok);
  const tpl = await JT('/teacher/assignment-templates', 'POST', {
    title: `Smoke Şablon ${stamp}`, description: 'Haftalık tekrar', target_minutes: 45, priority: 'high',
    attachment_name: 'sablon.pdf', attachment_file: tinyPdf,
  }, pTok);
  T('öğretmen PDF ekli ödev şablonu oluşturabilir', tpl.status === 200 && tpl.data.attachment?.kind === 'pdf');
  T('öğrenci şablon oluşturamaz', (await JT('/teacher/assignment-templates', 'POST', { title: 'x' }, aTok)).status === 403);
  T('şablon PDFi yalnızca öğretmene açılır',
    (await fetch(`http://localhost:4000${tpl.data.attachment.url}`, { headers: { Authorization: 'Bearer ' + pTok } })).status === 200 &&
    (await fetch(`http://localhost:4000${tpl.data.attachment.url}`, { headers: { Authorization: 'Bearer ' + aTok } })).status === 403);
  const tplAssign = await JT(`/teacher/assignment-templates/${tpl.data.id}/assign`, 'POST', { group_ids: [pgid, tplGroup2.data.id] }, pTok);
  T('şablon birden fazla sınıfa ödev olarak atanabilir', tplAssign.status === 200 && tplAssign.data.created.length === 2);
  const tplAsgDetail = await JT('/assignments', 'GET', undefined, pTok);
  const createdTplAsgs = tplAsgDetail.data.filter((x) => tplAssign.data.created.includes(x.id));
  T('şablondan oluşan ödevlerde başlık, açıklama ve PDF kopyası vardır',
    createdTplAsgs.length === 2 && createdTplAsgs.every((x) => x.title === `Smoke Şablon ${stamp}` && x.description === 'Haftalık tekrar' && x.attachment?.kind === 'pdf') &&
    new Set(createdTplAsgs.map((x) => x.attachment_file)).size === 2);
  const tplUpd = await JT(`/teacher/assignment-templates/${tpl.data.id}`, 'PUT', { title: `Smoke Şablon Güncel ${stamp}`, priority: 'low' }, pTok);
  T('şablon güncellenebilir', tplUpd.status === 200 && tplUpd.data.title === `Smoke Şablon Güncel ${stamp}`);
  await JT(`/teacher/assignment-templates/${tpl.data.id}`, 'DELETE', undefined, pTok);
  T('şablon silinince liste boşalır', !(await JT('/teacher/assignment-templates', 'GET', undefined, pTok)).data.some((x) => x.id === tpl.data.id));
  for (const aid of tplAssign.data.created) await JT(`/assignments/${aid}`, 'DELETE', undefined, pTok);
  await JT(`/groups/${tplGroup2.data.id}`, 'DELETE', undefined, pTok);

  // Madde 11: günlük özet bildirimi
  const dig = await JT('/teacher/daily-digest', 'GET', undefined, pTok);
  T('öğretmen günlük özeti gerçek verilerden alabilir',
    dig.status === 200 && dig.data.date === day(0) && dig.data.summary.classes >= 1 && dig.data.summary.students >= 1 &&
    Array.isArray(dig.data.items) && dig.data.items.length > 0);
  T('günlük özet geçmişe kaydedilir', (await JT('/teacher/daily-digest/history', 'GET', undefined, pTok)).data.some((d) => d.date === day(0)));
  T('öğrenci günlük özete erişemez', (await JT('/teacher/daily-digest', 'GET', undefined, aTok)).status === 403);
  T('oturumsuz günlük özet açılamaz', (await JT('/teacher/daily-digest')).status === 403);
  const digRead = await JT('/teacher/daily-digest/read', 'POST', {}, pTok);
  T('günlük özet okundu işaretlenebilir', digRead.status === 200 && (await JT('/teacher/daily-digest', 'GET', undefined, pTok)).data.unread === false);

  // PDF ve bağlantı ekleri: ödev + sınıf sohbeti
  const pAsgPdf = await JT(`/groups/${pgid}/assignments`, 'POST', { title: `Smoke PDF Ödev ${stamp}`, attachment_name: 'calisma-kagidi.pdf', attachment_file: tinyPdf }, pTok);
  T('öğretmen ödeve PDF ekleyebilir', pAsgPdf.status === 200 && pAsgPdf.data.attachment?.kind === 'pdf');
  const pdfRes = await fetch(`${base}/attachments/assignment/${pAsgPdf.data.id}`, { headers: { Authorization: 'Bearer ' + aTok } });
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  T('öğrenci ödev PDFini açıp indirebilir', pdfRes.status === 200 && pdfRes.headers.get('content-type')?.includes('application/pdf') && pdfBuf.subarray(0, 5).toString() === '%PDF-');
  T('gruba üye olmayan öğrenci PDFi açamaz', (await fetch(`${base}/attachments/assignment/${pAsgPdf.data.id}`, { headers: { Authorization: 'Bearer ' + bTok } })).status === 403);
  T('PDF olmayan dosya reddedilir', (await JT(`/groups/${pgid}/assignments`, 'POST', { title: 'Geçersiz', attachment_file: 'data:application/pdf;base64,' + Buffer.from('MERHABA').toString('base64') }, pTok)).status === 400);
  const pAsgLink = await JT(`/groups/${pgid}/assignments`, 'POST', { title: `Smoke Link Ödev ${stamp}`, attachment_url: 'https://example.com/odev.pdf' }, pTok);
  T('öğretmen ödeve bağlantı ekleyebilir', pAsgLink.status === 200 && pAsgLink.data.attachment?.kind === 'link');
  const studentAsgs = await JT('/assignments?student_id=' + stA.user.id, 'GET', undefined, aTok);
  T('öğrenci ödevlerinde PDF ve bağlantı görünür',
    studentAsgs.data.some((x) => x.assignment_id === pAsgPdf.data.id && x.attachment?.kind === 'pdf' && x.attachment.url === `/api/attachments/assignment/${pAsgPdf.data.id}`) &&
    studentAsgs.data.some((x) => x.assignment_id === pAsgLink.data.id && x.attachment?.url === 'https://example.com/odev.pdf'));
  const pPostPdf = await JT(`/groups/${pgid}/posts`, 'POST', { content: 'PDF dosyası', attachment_name: 'duyuru.pdf', attachment_file: tinyPdf }, pTok);
  T('öğretmen grup sohbetine PDF atabilir', pPostPdf.status === 200 && pPostPdf.data.attachment?.kind === 'pdf');
  T('öğrenci grup sohbetindeki PDFi görebilir', (await JT(`/groups/${pgid}/posts`, 'GET', undefined, aTok)).data.some((p) => p.id === pPostPdf.data.id && p.attachment?.kind === 'pdf'));
  T('öğrenci gruba PDF yükleyemez', (await JT(`/groups/${pgid}/posts`, 'POST', { content: 'deneme', attachment_file: tinyPdf }, aTok)).status === 403);
  await JT(`/posts/${pPostPdf.data.id}`, 'DELETE', undefined, pTok);
  T('silinen mesajın PDF indirmesi kapanır', (await fetch(`${base}/attachments/post/${pPostPdf.data.id}`, { headers: { Authorization: 'Bearer ' + aTok } })).status === 404);

  // Madde 3: not/geri bildirim, süre uzatma, hatırlatma, sınıfa kopyalama
  const subPdf = pAsgPdf.data.submissions.find((s) => s.student_id === stA.user.id);
  const graded = await JT(`/submissions/${subPdf.id}`, 'PATCH', { grade: 92, feedback: 'Eksik soruları tekrar çöz' }, pTok);
  T('öğretmen teslime puan ve geri bildirim yazabilir', graded.status === 200 && graded.data.grade === 92 && graded.data.feedback.includes('Eksik'));
  const dueNew = day(3);
  const extended = await JT(`/assignments/${pAsgPdf.data.id}`, 'PUT', { due_at: dueNew }, pTok);
  T('öğretmen ödev son teslim tarihini değiştirebilir', extended.status === 200 && extended.data.due_at === dueNew);
  const remind = await JT(`/teacher/assignments/${pAsgPdf.data.id}/remind`, 'POST', {}, pTok);
  T('bekleyenlere sınıfta hatırlatma paylaşılabilir', remind.status === 200 && remind.data.pinned === 1 && remind.data.content.includes('Hatırlatma'));
  const pGroup2 = await JT('/groups', 'POST', { name: `Smoke Kopya Sınıfı ${stamp}` }, pTok);
  const copied = await JT(`/teacher/assignments/${pAsgPdf.data.id}/copy`, 'POST', { group_ids: [pGroup2.data.id] }, pTok);
  T('ödev PDF ekiyle başka sınıfa kopyalanabilir', copied.status === 200 && copied.data.created.length === 1);
  const copyDetail = await JT(`/groups/${pGroup2.data.id}`, 'GET', undefined, pTok);
  T('kopyalanan ödevin PDF eki ayrı dosya olarak açılır',
    copyDetail.data.assignments[0]?.attachment?.kind === 'pdf' &&
    (await fetch(`http://localhost:4000${copyDetail.data.assignments[0].attachment.url}`, { headers: { Authorization: 'Bearer ' + pTok } })).status === 200);
  await JT(`/groups/${pGroup2.data.id}`, 'DELETE', undefined, pTok);
  await JT(`/exams/${pExam2.data.id}`, 'DELETE', undefined, aTok);
  await JT(`/exams/${pExam.data.id}`, 'DELETE', undefined, aTok);
  await JT(`/groups/${pgid}`, 'DELETE', undefined, pTok);
  await JT(`/camps/${pCamp.data.id}`, 'DELETE', undefined, aTok);
  await JT('/auth/logout', 'POST', undefined, pTok);
  await JT('/auth/logout', 'POST', undefined, aTok);
  await JT('/auth/logout', 'POST', undefined, bTok);

  // Konu kriterleri: video izlenince konu tamamlanır
  const syncTopic = await J('/topics', 'POST', { subject_id: subject.id, name: 'Smoke Sync Konu' });
  await J(`/topics/${syncTopic.id}`, 'PATCH', { auto_complete: true, video_required: true });
  const syncVideo = await J(`/camps/${camp.id}/videos`, 'POST', { title: 'Smoke Sync Video', topic_id: syncTopic.id, duration_minutes: 10 });
  await J(`/videos/${syncVideo.id}/toggle`, 'PATCH');
  const syncAfter = (await J('/subjects')).find((s) => s.id === subject.id).topics.find((t) => t.id === syncTopic.id);
  T('video izlenince konu kriterleri tamamlandı', syncAfter.video_watched === 1 && syncAfter.video_total === 1 && syncAfter.status === 'completed');

  // Arşivleme ve geri yükleme
  const archTopic = await J('/topics', 'POST', { subject_id: subject.id, name: 'Smoke Arşiv Konu' });
  await J(`/topics/${archTopic.id}`, 'PATCH', { archived: true });
  const withArch = await J('/subjects?include_archived=1');
  const archFound = withArch.find((s) => s.id === subject.id).archived_topics.find((t) => t.id === archTopic.id);
  T('arşivlenen konu listeleniyor', !!archFound);
  await J(`/topics/${archTopic.id}`, 'PATCH', { archived: false });
  const restored = (await J('/subjects')).find((s) => s.id === subject.id).topics.find((t) => t.id === archTopic.id);
  T('arşivden geri yükleme çalıştı', !!restored);

  // AI modular katmanı
  const insights = await J('/ai/insights');
  T('AI analizi çalıştı', Array.isArray(insights.insights));
  const plan = await J('/ai/plan', 'POST', { mode: 'today', focusSubjects: ['Matematik'], maxMinutes: 180 });
  T('AI plan önerisi üretildi', Array.isArray(plan.plan) && plan.plan.length === 1 && plan.plan[0].items.length > 0);
  const cmdList = await J('/ai/command', 'POST', { message: 'Geciken videoları bul' });
  T('AI doğal dil komutu: liste', cmdList.kind === 'list');
  const cmdPlan = await J('/ai/command', 'POST', { message: 'Bugünkü planımı oluştur' });
  T('AI doğal dil komutu: plan', cmdPlan.kind === 'plan_suggestion' && !!cmdPlan.plan);
  const cmdProposal = await J('/ai/command', 'POST', { message: 'Bugün kalan görevleri yarına aktar' });
  T('AI değişiklik önerisi (onaylı)', cmdProposal.kind === 'proposal' && cmdProposal.proposal.action === 'move_incomplete_tasks');
  const daily = await J('/ai/daily');
  T('AI günlük rehberlik üretildi', !!daily.plan && Array.isArray(daily.suggestions) && typeof daily.studyStart === 'string');
  const cmdMore = await J('/ai/command', 'POST', { message: 'Daha fazla çalışmak istiyorum' });
  T('AI komutu: daha fazla çalış', cmdMore.kind === 'plan_suggestion' && cmdMore.proposal?.action === 'increase_daily_goal');
  const cmdExtra = await J('/ai/command', 'POST', { message: 'Matematik için ek ders çalış' });
  T('AI komutu: ek ders', cmdExtra.kind === 'plan_suggestion');
  const cmdFree = await J('/ai/command', 'POST', { message: 'Bugün boş zamanım var' });
  T('AI komutu: boş zaman', cmdFree.kind === 'plan_suggestion');

  // Temizlik
  await cleanup();
  const final = await J('/dashboard');
  T('test verileri temizlendi', final.activeCampCount === before.activeCampCount && final.todayStats.total === before.todayStats.total);

  console.log(`\nYKS Command Center smoke testi\n  GEÇEN: ${ok.length}\n  BAŞARISIZ: ${fail.length}`);
  fail.forEach((n) => console.log('   - ' + n));
  process.exit(fail.length ? 1 : 0);
} catch (error) {
  await cleanup();
  console.error('\nSmoke testi hata verdi:', error instanceof Error ? error.message : error);
  console.log(`  GEÇEN: ${ok.length}\n  BAŞARISIZ: ${fail.length + 1}`);
  fail.forEach((n) => console.log('   - ' + n));
  process.exit(1);
}
