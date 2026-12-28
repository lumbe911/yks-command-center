import { useEffect, useMemo, useState } from 'react';
import {
  Activity, CheckCircle2, Clock3, Video, BookOpenCheck, AlertTriangle, Sparkles,
  ArrowRight, Loader2,
} from 'lucide-react';
import { get, post, addDays, todayStr } from '../api';
import { Badge, Btn, Card, Empty, Field, inputCls, useToast } from '../ui';

const ranges = [[7, '7 gün'], [14, '14 gün'], [30, '30 gün']] as const;

function shortDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function Performance() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const toast = useToast();

  const to = todayStr();
  const from = addDays(to, -(days - 1));

  const load = () => {
    setLoading(true);
    get(`/performance?from=${from}&to=${to}`).then(setData).catch((e: any) => toast.push({ type: 'error', message: e.message })).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [days]);

  const saveDay = async (d: any) => {
    const e = edits[d.date] || {};
    setSaving(d.date);
    try {
      await post('/performance', {
        date: d.date,
        energy: e.energy === undefined ? d.energy : (e.energy === '' ? null : Number(e.energy)),
        focus_minutes: e.focus_minutes === undefined ? d.focus_minutes : (e.focus_minutes === '' ? null : Number(e.focus_minutes)),
        notes: e.notes === undefined ? d.notes : e.notes,
      });
      toast.push({ type: 'success', message: `${shortDate(d.date)} kaydı güncellendi` });
      load();
    } catch (err: any) { toast.push({ type: 'error', message: err.message }); }
    finally { setSaving(null); }
  };

  const carryOver = data?.summary?.carryOver;
  const moveTasks = async () => {
    if (!carryOver?.oldestDate) return;
    try {
      const r: any = await post('/tasks/move-incomplete', { from_date: carryOver.oldestDate, to_date: addDays(carryOver.oldestDate, 1) });
      toast.push({ type: 'success', message: `${r.moved} görev onayla sonraki güne taşındı` });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const summary = data?.summary;
  const totals = useMemo(() => {
    const ds = data?.days || [];
    return {
      videos: ds.reduce((a: number, d: any) => a + d.videosWatched, 0),
      topics: ds.reduce((a: number, d: any) => a + d.topicsCompleted, 0),
      minutes: ds.reduce((a: number, d: any) => a + (d.minutesTotal ?? d.minutesDone), 0),
      incomplete: ds.reduce((a: number, d: any) => a + d.incomplete.length, 0),
    };
  }, [data]);

  return <div className='space-y-5 animate-in'>
    <div className='flex flex-wrap items-end justify-between gap-3'>
      <div>
        <p className='text-xs uppercase tracking-widest text-muted'>Günlük Takip</p>
        <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Performans</h1>
        <p className='mt-1 max-w-2xl text-sm text-muted'>Planlanan ve yapılan görevler, izlenen videolar, çalışılan dersler ve toplam süre. Tamamlanmayan görevler kaybolmaz.</p>
      </div>
      <div className='inline-flex rounded-lg border border-border bg-panel p-1'>
        {ranges.map(([d, l]) => <button key={d} onClick={() => setDays(d)} className={`rounded-md px-3 py-1.5 text-xs ${days === d ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}>{l}</button>)}
      </div>
    </div>

    {loading && !data ? <Card><div className='flex items-center gap-2 text-sm text-muted'><Loader2 size={16} className='animate-spin' /> Yükleniyor...</div></Card> : <>
      <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='flex items-center gap-1.5 text-xs text-muted'><Activity size={13} /> Ortalama tamamlama</p><p className='mt-1 text-2xl font-semibold text-slate-900'>%{summary?.avgCompletion ?? 0}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='flex items-center gap-1.5 text-xs text-muted'><Clock3 size={13} /> Toplam çalışma</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{Math.floor(totals.minutes / 60)}<span className='text-sm text-muted'> sa {totals.minutes % 60} dk</span></p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='flex items-center gap-1.5 text-xs text-muted'><Video size={13} /> İzlenen video</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{totals.videos}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='flex items-center gap-1.5 text-xs text-muted'><BookOpenCheck size={13} /> Tamamlanan konu</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{summary?.totalTopicsCompleted ?? 0}</p></div>
      </div>

      {carryOver?.count > 0 && <div className='rounded-2xl border border-indigo-200 bg-accent/5 p-4'>
        <div className='flex flex-wrap items-start gap-3'>
          <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-indigo-600'><Sparkles size={16} /></span>
          <div className='min-w-0 flex-1'>
            <p className='text-sm font-medium text-indigo-700'>AI devir önerisi</p>
            <p className='mt-0.5 text-xs text-muted'>{carryOver.suggestion}</p>
            {carryOver.tasks?.length > 0 && <div className='mt-2 flex flex-wrap gap-1.5'>{carryOver.tasks.slice(0, 6).map((t: any) => <Badge key={t.id} tone='warn'>{t.title}</Badge>)}{carryOver.tasks.length > 6 && <Badge>+{carryOver.tasks.length - 6}</Badge>}</div>}
          </div>
          <Btn size='sm' variant='secondary' onClick={moveTasks}><ArrowRight size={13} /> Onayla ve taşı</Btn>
        </div>
      </div>}

      {(data?.days || []).length === 0 ? <Card><Empty title='Kayıt yok' description='Bu aralıkta günlük veri bulunmuyor.' /></Card> :
        <div className='space-y-2'>
          {[...(data?.days || [])].reverse().map((d: any) => {
            const e = edits[d.date] || {};
            const isToday = d.date === todayStr();
            return <div key={d.date} className={`rounded-2xl border bg-panel p-4 ${isToday ? 'border-accent/50' : 'border-border'}`}>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='text-sm font-semibold text-slate-900'>{shortDate(d.date)}</span>
                {isToday && <Badge tone='accent'>Bugün</Badge>}
                <div className='ml-auto flex flex-wrap items-center gap-2 text-[11px] text-muted'>
                  <span className='flex items-center gap-1'><CheckCircle2 size={12} className='text-emerald-600' /> {d.tasks.done}/{d.tasks.total} görev</span>
                  <span className='flex items-center gap-1'><Clock3 size={12} /> {d.minutesTotal ?? d.minutesDone} dk</span>
                  <span className='flex items-center gap-1'><Video size={12} /> {d.videosWatched}</span>
                  {d.incomplete.length > 0 && <Badge tone='warn'><AlertTriangle size={10} className='mr-0.5' /> {d.incomplete.length} eksik</Badge>}
                </div>
              </div>
              <div className='mt-2 flex items-center gap-3'>
                <div className='h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100'><div className='h-full rounded-full bg-accent' style={{ width: `${d.tasks.pct}%` }} /></div>
                <span className='w-9 text-right text-[10px] text-muted'>%{d.tasks.pct}</span>
              </div>

              {(d.subjects.length > 0 || d.examNets > 0) && <div className='mt-2 flex flex-wrap gap-1.5'>
                {d.subjects.map((s: string) => <Badge key={s}>{s}</Badge>)}
                {d.examNets > 0 && <Badge tone='info'>Deneme neti: {d.examNets}</Badge>}
              </div>}

              {d.incomplete.length > 0 && <div className='mt-2 rounded-lg border border-amber-900/30 bg-amber-500/[0.03] px-3 py-2'>
                <p className='text-[10px] uppercase tracking-widest text-amber-700'>Tamamlanmayan görevler (silinmez)</p>
                <div className='mt-1 flex flex-wrap gap-1.5'>{d.incomplete.map((t: any) => <span key={t.id} className='rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600'>{t.title}{t.subject ? ` • ${t.subject}` : ''}</span>)}</div>
              </div>}

              <div className='mt-3 grid gap-2 border-t border-border/60 pt-3 sm:grid-cols-4'>
                <Field label='Enerji (1-10)'><input type='number' min={1} max={10} className={inputCls + ' !py-1.5'} value={e.energy ?? (d.energy ?? '')} onChange={(ev) => setEdits({ ...edits, [d.date]: { ...e, energy: ev.target.value } })} /></Field>
                <Field label='Odak (dk)'><input type='number' min={0} className={inputCls + ' !py-1.5'} value={e.focus_minutes ?? (d.focus_minutes ?? '')} onChange={(ev) => setEdits({ ...edits, [d.date]: { ...e, focus_minutes: ev.target.value } })} /></Field>
                <div className='sm:col-span-2'><Field label='Not'><input className={inputCls + ' !py-1.5'} value={e.notes ?? (d.notes ?? '')} onChange={(ev) => setEdits({ ...edits, [d.date]: { ...e, notes: ev.target.value } })} placeholder='Günün değerlendirmesi...' /></Field></div>
                <div className='flex justify-end sm:col-span-4'><Btn size='sm' variant='secondary' onClick={() => saveDay(d)} disabled={saving === d.date}>{saving === d.date ? <Loader2 size={12} className='animate-spin' /> : null} Kaydet</Btn></div>
              </div>
            </div>;
          })}
        </div>}
    </>}
  </div>;
}
