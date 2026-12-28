import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2, Plus, ArrowRight, AlarmClock, Flame, BookOpen, Video, CalendarDays,
  Clock3, ClipboardCheck, ExternalLink, Target, Activity, Play,
} from 'lucide-react';
import { get, post, put, patch, fmtDate, fmtShort, todayStr } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const taskTypeLabel: Record<string, string> = { video: 'Video', question: 'Soru', review: 'Tekrar', exam: 'Deneme', analysis: 'Analiz', general: 'Genel' };
const toMinutes = (t?: string | null) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const endTime = (start: string, duration: number) => {
  const total = toMinutes(start)! + duration;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const activityMeta: Record<string, { icon: any; label: string; tone: string }> = {
  task: { icon: CheckCircle2, label: 'Görev', tone: 'text-emerald-600 bg-emerald-50' },
  video: { icon: Video, label: 'Video', tone: 'text-sky-600 bg-sky-50' },
  topic: { icon: BookOpen, label: 'Konu', tone: 'text-accent bg-accent/10' },
  exam: { icon: ClipboardCheck, label: 'Deneme', tone: 'text-amber-600 bg-amber-50' },
};

export default function Dashboard() {
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [quick, setQuick] = useState(false);
  const [quickForm, setQuickForm] = useState({ title: '', subject: '', date: todayStr(), start_time: '', estimated_minutes: 60, task_type: 'general', priority: 'medium' });
  const [now, setNow] = useState(() => new Date());
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [bringing, setBringing] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => { setLoading(true); get('/dashboard').then(setD).catch((e: any) => toast.push({ type: 'error', message: e.message })).finally(() => setLoading(false)); };
  useEffect(() => { load(); get('/settings').then(setSettings).catch(() => {}); }, []);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer); }, []);

  const bringOverdueVideos = async () => {
    setBringing(true);
    try {
      const r: any = await post('/videos/overdue-to-today', {});
      toast.push({ type: r.updated ? 'success' : 'info', message: r.message });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBringing(false); }
  };

  const toggleTask = async (t: any) => {
    try {
      await put('/tasks/' + t.id, { status: t.status === 'done' ? 'pending' : 'done' });
      toast.push({ type: 'success', message: t.status === 'done' ? 'Görev yeniden açıldı' : 'Görev tamamlandı' });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };
  const toggleVideo = async (v: any) => {
    try {
      await patch('/videos/' + v.id + '/toggle');
      toast.push({ type: 'success', message: v.watched ? 'Video izlenmedi olarak işaretlendi' : 'Video tamamlandı' });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };
  const saveQuick = async () => {
    if (!quickForm.title.trim()) return toast.push({ type: 'warning', message: 'Görev başlığı gerekli' });
    try {
      await post('/tasks', { ...quickForm, estimated_minutes: Number(quickForm.estimated_minutes) });
      toast.push({ type: 'success', message: 'Görev eklendi' });
      setQuick(false);
      setQuickForm({ title: '', subject: '', date: todayStr(), start_time: '', estimated_minutes: 60, task_type: 'general', priority: 'medium' });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  if (loading && !d) return <div className='p-8 text-muted'>Yükleniyor...</div>;
  if (!d) return <div className='p-8'>Bir hata oluştu.</div>;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const clock = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const phaseOf = (t: any) => {
    if (t.status === 'done') return 'done';
    const start = toMinutes(t.start_time);
    if (start == null) return 'unscheduled';
    const end = start + (Number(t.estimated_minutes) || 45);
    if (nowMin >= start && nowMin < end) return 'now';
    if (nowMin >= end) return 'past';
    return 'next';
  };
  const upNext = d.todayTasks.find((t: any) => t.status !== 'done' && (toMinutes(t.start_time) ?? Infinity) >= nowMin);
  const goal = d.dailyGoal;
  const goalMinutes = Number(goal?.minutes || 0);
  const goalDone = Number(goal?.done || 0);
  const goalRemaining = Math.max(0, goalMinutes - goalDone);
  const goalPct = goal?.pct ?? 0;
  const yksDate = settings.yks_date || '';
  const daysLeft = yksDate ? Math.max(0, Math.ceil((new Date(yksDate + 'T00:00:00').getTime() - new Date(d.today + 'T00:00:00').getTime()) / 86400000)) : null;
  const motivation = !goalMinutes
    ? 'Ayarlar’dan günlük hedefini belirle.'
    : goalPct >= 100
      ? 'Hedef tamam! Bugünü sağlam kapattın 🔥'
      : goalDone === 0
        ? `${goalMinutes} dakika seni bekliyor. İlk bloğu başlat!`
        : `${goalRemaining} dk kaldı • %${goalPct} tamamlandı, devam!`;
  const alerts = [
    d.alerts.overdueTaskCount ? { to: '/tasks', text: `${d.alerts.overdueTaskCount} gecikmiş görev`, tone: 'danger' } : null,
    d.alerts.overdueVideoCount ? { to: '/videos', text: `${d.alerts.overdueVideoCount} gecikmiş video`, tone: 'danger' } : null,
    d.alerts.incompleteTodayCount ? { to: '/program', text: `${d.alerts.incompleteTodayCount} görev bugün bitmedi`, tone: 'warn' } : null,
  ].filter(Boolean) as Array<{ to: string; text: string; tone: string }>;
  const examProgress = (exam: string) => {
    const list = (d.subjectProgress || []).filter((s: any) => s.exam_type === exam);
    const total = list.reduce((a: number, s: any) => a + s.total, 0);
    const done = list.reduce((a: number, s: any) => a + s.completed, 0);
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };
  const tyt = examProgress('TYT');
  const ayt = examProgress('AYT');
  const subjects = d.subjectProgress || [];

  const quickActions = [
    { label: 'Dersler', icon: BookOpen, to: '/lessons' },
    { label: 'Günlük Program', icon: CalendarDays, to: '/program' },
    { label: 'Deneme Takibi', icon: ClipboardCheck, to: '/exams' },
    { label: 'Video Takibi', icon: Video, to: '/videos' },
  ];

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-xs uppercase tracking-widest text-muted'>Akademik Merkez</p>
          <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Merhaba, {d.userName || 'hoş geldin'}</h1>
          <p className='mt-1 text-sm text-muted'>{fmtDate(d.today)} • Bugünün özeti ve planı</p>
        </div>
        <Btn onClick={() => setQuick(true)}><Plus size={16} /> Hızlı Görev Ekle</Btn>
      </div>

      {/* Günlük çalışma özeti */}
      <div className='grid gap-5 min-[900px]:grid-cols-[1.5fr_1fr]'>
        <div className='relative overflow-hidden rounded-2xl bg-accent p-6 text-white shadow-soft'>
          <div className='flex items-center gap-2 text-white/80'><Clock3 size={16} /><span className='text-sm font-medium'>YKS’ye Kalan Süre</span></div>
          <p className='mt-2 text-4xl font-semibold'>{daysLeft != null ? `${daysLeft} gün` : 'Tarih belirlenmedi'}</p>
          <p className='mt-1 text-xs text-white/70'>{daysLeft != null ? fmtDate(yksDate) : 'Ayarlar → YKS Sınav Tarihi alanından tarihini gir.'}</p>
          <Link to='/settings' className='mt-4 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs text-white transition hover:bg-white/25'>Tarihi {daysLeft != null ? 'değiştir' : 'belirle'} <ArrowRight size={12} /></Link>
          <Target size={130} className='pointer-events-none absolute -right-3 -top-1 text-white/10' />
        </div>
        <div className='rounded-2xl border border-border bg-panel p-6 shadow-soft'>
          <div className='flex items-center gap-2 text-muted'><Activity size={16} /><span className='text-sm font-medium'>Günlük Çalışma</span></div>
          <p className='mt-2 text-4xl font-semibold text-slate-900'>{goalDone} <span className='text-lg text-muted'>/ {goalMinutes || '—'} dk</span></p>
          <div className='mt-1 flex items-center justify-between gap-2'><Badge tone='accent'>%{goalPct}</Badge><span className='text-[11px] text-muted'>Kalan {goalRemaining} dk</span></div>
          <div className='mt-3'><Progress value={goalPct} height={8} color={goalPct >= 100 ? '#10b981' : undefined} /></div>
          <p className='mt-2 text-[11px] text-muted'>{motivation}</p>
          <p className='mt-2 flex items-center gap-1 text-[10px] text-muted'><Clock3 size={10} /> Şu an {clock}{upNext ? ` • sırada: ${upNext.title} (${upNext.start_time})` : ''}</p>
        </div>
      </div>

      {/* Hızlı erişim */}
      <div className='flex flex-wrap gap-3'>
        {quickActions.map((a: any) => {
          const Icon = a.icon;
          return <Link key={a.label} to={a.to} className='btn-3d flex h-[104px] w-[104px] flex-col items-start justify-center gap-1.5 rounded-2xl bg-accent p-3 text-left text-white transition-all'>
            <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white'><Icon size={17} /></span>
            <span className='text-[11px] font-semibold leading-tight'>{a.label}</span>
          </Link>;
        })}
      </div>

      {alerts.length > 0 && <div className='flex flex-wrap items-center gap-2'>
        {alerts.map((a) => <span key={a.text} className='inline-flex items-center gap-1.5'>
          <Link to={a.to} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition ${a.tone === 'danger' ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100' : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'}`}>
            <Flame size={12} /> {a.text} <ArrowRight size={11} />
          </Link>
          {a.to === '/videos' && d.alerts.overdueVideoCount > 0 && <button onClick={bringOverdueVideos} disabled={bringing}
            className='inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-[11px] font-medium text-accent transition hover:bg-accent/15 disabled:opacity-50'>
            <CalendarDays size={12} /> {bringing ? 'Alınıyor...' : 'Bugüne Al'}
          </button>}
        </span>)}
      </div>}

      <div className='grid gap-5 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]'>
        {/* Sol: bugünün görevleri + akademik ilerleme */}
        <div className='space-y-5'>
          <Card title='Bugünün Görevleri' subtitle={`${d.todayTasks.length} görev • ${d.todayStats.done} tamamlandı`} action={<div className='flex items-center gap-2'>
            <button onClick={() => setQuick(true)} className='inline-flex items-center gap-1 rounded-full bg-accent/10 px-3 py-1.5 text-[11px] font-medium text-accent transition hover:bg-accent/15'>Yeni Görev <Plus size={12} /></button>
            <Link to='/program' className='flex items-center gap-1 text-xs text-accent hover:underline'>Tümü <ArrowRight size={13} /></Link>
          </div>}>
            {d.todayTasks.length === 0 ? <Empty title='Bugün için görev yok' description='Günlük programına görev ekleyerek başlayabilirsin.' action={<Btn size='sm' onClick={() => setQuick(true)}><Plus size={14} /> Görev Ekle</Btn>} /> :
              <div className='space-y-2'>
                {d.todayTasks.map((t: any) => {
                  const phase = phaseOf(t);
                  return <div key={t.id} className={`flex items-start gap-3 rounded-xl border p-3 transition ${phase === 'now' ? 'border-accent/50 bg-accent/[0.04]' : phase === 'past' ? 'border-amber-200 bg-amber-50/50' : 'border-border bg-white'}`}>
                    <button onClick={() => toggleTask(t)} title='Tamamla' className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${t.status === 'done' ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600' : 'border-slate-300 text-transparent hover:border-accent'}`}><CheckCircle2 size={14} /></button>
                    <div className='min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className={`text-sm font-medium ${t.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{t.title}</span>
                        {phase === 'now' && <Badge tone='accent'>Şu an</Badge>}
                        {phase === 'past' && <Badge tone='warn'>Geçti</Badge>}
                        {phase === 'next' && t.start_time && <Badge tone='info'>Sırada</Badge>}
                      </div>
                      <div className='mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted'>
                        {t.start_time && <span className='flex items-center gap-1'><Clock3 size={12} />{t.start_time}{t.estimated_minutes ? `–${endTime(t.start_time, t.estimated_minutes)}` : ''}</span>}
                        {t.subject && <span>{t.subject}</span>}
                        <span>{taskTypeLabel[t.task_type] || t.task_type}</span>
                        {t.estimated_minutes ? <span>~{t.estimated_minutes} dk</span> : null}
                      </div>
                    </div>
                  </div>;
                })}
              </div>}
          </Card>

          <Card title='Akademik İlerleme' subtitle='TYT / AYT ve ders bazında'>
            <div className='grid gap-4 sm:grid-cols-2'>
              {[{ exam: 'TYT', data: tyt, color: '#0f766e' }, { exam: 'AYT', data: ayt, color: '#0369a1' }].map(({ exam, data, color }) => <div key={exam}>
                <div className='flex items-end justify-between'>
                  <span className='text-lg font-semibold text-slate-900'>{exam} <span className='text-sm text-muted'>%{data.pct}</span></span>
                  <span className='text-[11px] text-muted'>{data.done}/{data.total} konu</span>
                </div>
                <div className='mt-2'><Progress value={data.pct} height={6} color={color} /></div>
                <div className='mt-1.5 flex justify-between text-[10px] text-muted'><span>Tamamlanan {data.done}</span><span>Kalan {data.total - data.done}</span></div>
              </div>)}
            </div>
            <div className='mt-4 border-t border-border pt-3'>
              <p className='mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500'>Dersler</p>
              <div className='max-h-56 space-y-2 overflow-y-auto pr-1'>
                {subjects.map((s: any) => <div key={s.id}>
                  <div className='flex justify-between gap-2 text-[11px]'>
                    <span className='min-w-0 truncate text-slate-600'>{s.name} <span className='text-[9px] text-muted'>{s.exam_type}</span></span>
                    <span className='shrink-0 text-muted'>{s.completed}/{s.total}</span>
                  </div>
                  <Progress value={s.percent} height={4} color={s.color || undefined} />
                </div>)}
              </div>
            </div>
          </Card>
        </div>

        {/* Sağ: video devamı + son etkinlik */}
        <div className='space-y-5'>
          <Card title='Video Devamı' subtitle='İzlenmesi gereken kamp videoları' action={<Link to='/videos' className='flex items-center gap-1 text-xs text-accent hover:underline'>Merkez <ArrowRight size={13} /></Link>}>
            {d.todayVideos.length === 0 ? <Empty title='Planlanmış video yok' description='Kamp videolarına izleme tarihi verdiğinde burada görünür.' /> :
              <div className='space-y-2'>
                {d.todayVideos.map((v: any) => {
                  const thumb = v.thumbnail_url || (v.youtube_video_id ? `https://i.ytimg.com/vi/${v.youtube_video_id}/mqdefault.jpg` : null);
                  const camp = d.camps.find((c: any) => c.id === v.camp_id);
                  return <div key={v.id} className='rounded-xl border border-border bg-white p-2.5'>
                    <div className='flex items-start gap-2'>
                      {thumb && <a href={v.youtube_url || '#'} target='_blank' rel='noreferrer' className='relative block h-12 w-20 shrink-0 overflow-hidden rounded-md'>
                        <img src={thumb} alt='' loading='lazy' className='h-full w-full object-cover' onError={(e: any) => { e.currentTarget.style.display = 'none'; }} />
                        <span className='absolute inset-0 flex items-center justify-center bg-black/10'>
                          <span className='flex h-6 w-6 items-center justify-center rounded-full bg-white/85 text-accent'><Play size={10} fill='currentColor' /></span>
                        </span>
                      </a>}
                      <div className='min-w-0 flex-1'>
                        <p className='line-clamp-2 text-xs font-medium leading-snug text-slate-800'>{v.title}</p>
                        <p className='mt-0.5 truncate text-[10px] text-muted'>{v.camp_name}{v.duration_minutes ? ` • ${v.duration_minutes} dk` : ''}</p>
                        {camp && <p className='mt-0.5 text-[10px] text-slate-400'>Kamp: {camp.completed_videos}/{camp.total_videos} video • %{camp.progress}</p>}
                      </div>
                      <button onClick={() => toggleVideo(v)} title='İzlendi olarak işaretle' className='flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border text-slate-400 hover:border-emerald-500 hover:text-emerald-600'><CheckCircle2 size={13} /></button>
                    </div>
                    {v.youtube_url && <a href={v.youtube_url} target='_blank' rel='noreferrer' className='mt-1.5 inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-0.5 text-[10px] text-accent hover:bg-accent/5'>Devam et <ExternalLink size={9} /></a>}
                  </div>;
                })}
              </div>}
          </Card>

          <Card title='Son Etkinlik' subtitle='Son hareketler'>
            {!d.recentActivity?.length ? <p className='py-3 text-center text-[11px] text-muted'>Henüz etkinlik yok.</p> :
              <div className='space-y-1'>
                {d.recentActivity.map((a: any) => {
                  const meta = activityMeta[a.kind] || activityMeta.task;
                  const Icon = meta.icon;
                  return <div key={a.kind + a.id} className='flex items-start gap-2 rounded-lg px-1.5 py-1.5 hover:bg-panel2'>
                    <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${meta.tone}`}><Icon size={12} /></span>
                    <div className='min-w-0 flex-1'>
                      <p className='truncate text-[11px] text-slate-700'>{a.title}</p>
                      <p className='truncate text-[10px] text-muted'>{meta.label}{a.subtitle ? ` • ${String(a.subtitle).replace(/_/g, ' ')}` : ''}</p>
                    </div>
                    <span className='shrink-0 text-[9px] text-muted'>{a.at ? fmtShort(String(a.at).slice(0, 10)) : ''}</span>
                  </div>;
                })}
              </div>}
          </Card>

          {d.upcomingExams?.[0] && <Card title='Sıradaki Deneme' action={<Link to='/exams' className='text-xs text-accent hover:underline'>Denemeler</Link>}>
            <div className='flex items-center gap-3'>
              <span className='flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent'><AlarmClock size={18} /></span>
              <div className='min-w-0 flex-1'>
                <p className='truncate text-sm font-medium text-slate-800'>{d.upcomingExams[0].name}</p>
                <p className='text-[11px] text-muted'>{d.upcomingExams[0].exam_type} • {fmtShort(d.upcomingExams[0].date)}</p>
              </div>
              <Badge tone='accent'>{Math.max(0, Math.ceil((new Date(d.upcomingExams[0].date + 'T00:00:00').getTime() - new Date(d.today + 'T00:00:00').getTime()) / 86400000))} gün</Badge>
            </div>
          </Card>}
        </div>
      </div>
    </div>

    <Modal open={quick} title='Hızlı Görev Ekle' onClose={() => setQuick(false)}>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Görev Başlığı'><input className={inputCls} value={quickForm.title} onChange={(e) => setQuickForm({ ...quickForm, title: e.target.value })} placeholder='Örn. Matematik 100 soru çöz' autoFocus /></Field></div>
        <Field label='Ders'><input className={inputCls} value={quickForm.subject} onChange={(e) => setQuickForm({ ...quickForm, subject: e.target.value })} placeholder='Matematik' /></Field>
        <Field label='Tarih'><input type='date' className={inputCls} value={quickForm.date} onChange={(e) => setQuickForm({ ...quickForm, date: e.target.value })} /></Field>
        <Field label='Başlangıç Saati'><input type='time' className={inputCls} value={quickForm.start_time} onChange={(e) => setQuickForm({ ...quickForm, start_time: e.target.value })} /></Field>
        <Field label='Tahmini Süre (dk)'><input type='number' className={inputCls} value={quickForm.estimated_minutes} onChange={(e) => setQuickForm({ ...quickForm, estimated_minutes: Number(e.target.value) })} /></Field>
        <Field label='Görev Türü'><select className={inputCls} value={quickForm.task_type} onChange={(e) => setQuickForm({ ...quickForm, task_type: e.target.value })}>{Object.entries(taskTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label='Öncelik'><select className={inputCls} value={quickForm.priority} onChange={(e) => setQuickForm({ ...quickForm, priority: e.target.value })}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setQuick(false)}>Vazgeç</Btn><Btn onClick={saveQuick}>Görevi Kaydet</Btn></div>
    </Modal>
  </>;
}
