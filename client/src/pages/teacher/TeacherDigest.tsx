import { useCallback, useEffect, useState } from 'react';
import { get, post } from '../../api';
import { useToast } from '../../ui';
import { Bell, CheckCheck, CalendarDays, ClipboardList, TrendingUp, CalendarClock, Users, School, CheckCircle2 } from 'lucide-react';
import { BigButton, BigStat, EmptyBox, Panel, tInput } from './ui';

export default function TeacherDigest() {
  const [digest, setDigest] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(async (selected?: string) => {
    const [d, h] = await Promise.all([
      get('/teacher/daily-digest' + (selected ? `?date=${selected}` : '')),
      get('/teacher/daily-digest/history'),
    ]);
    setDigest(d); setHistory(h);
  }, []);

  useEffect(() => {
    load(date || undefined).catch((e: any) => toast.push({ type: 'error', message: e.message }));
  }, [date, load]);

  const markRead = async () => {
    setBusy(true);
    try {
      await post('/teacher/daily-digest/read', {});
      window.dispatchEvent(new Event('digest-read'));
      setDigest((prev: any) => prev ? { ...prev, unread: false } : prev);
      toast.push({ type: 'success', message: 'Günlük özet okundu olarak işaretlendi' });
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const s = digest?.summary || {};

  return <div className='space-y-6'>
    <div className='flex flex-wrap items-start justify-between gap-3'>
      <div><h1 className='text-[28px] font-bold text-slate-900'>Günlük Özet Bildirimi</h1>
        <p className='mt-1 text-base text-slate-600'>Sınıflarınızın bugünkü durumunu gerçek öğrenci verilerinden otomatik özetler.</p></div>
      {digest?.unread && <BigButton primary onClick={markRead} disabled={busy} icon={<CheckCheck size={17} />}>Okundu İşaretle</BigButton>}
    </div>

    <Panel title='Özet Tarihi' description='Geçmiş günlere ait kaydedilmiş özetleri inceleyebilirsiniz.'>
      <div className='flex flex-wrap items-center gap-3'>
        <label className='flex items-center gap-2 text-sm font-semibold text-slate-900'><CalendarDays size={17} /> Tarih
          <input type='date' className={tInput + ' !w-auto !py-2'} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {date && <BigButton onClick={() => setDate('')}>Bugüne Dön</BigButton>}
      </div>
    </Panel>

    {digest && <>
      <Panel title={`${new Date(digest.date + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} Özeti`}
        description={digest.unread ? 'Yeni özet · okunmadı' : 'Okundu'}>
        <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
          <BigStat label='Bekleyen Ödev Teslimi' value={s.pending_subs ?? 0} icon={<ClipboardList size={20} />} />
          <BigStat label='Bugün Teslim Edilen' value={s.completed_today ?? 0} icon={<CheckCircle2 size={20} />} />
          <BigStat label='Bugün Giren Deneme' value={s.exams_today ?? 0} sub={s.avg_net != null ? `Ortalama ${s.avg_net} net` : undefined} icon={<TrendingUp size={20} />} />
          <BigStat label='Planlı Duyuru' value={s.scheduled_today ?? 0} icon={<CalendarClock size={20} />} />
        </div>
        <div className='mt-4 grid gap-3 sm:grid-cols-3'>
          <div className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4 text-sm text-slate-800'><b>{s.classes ?? 0}</b> sınıf · <b>{s.students ?? 0}</b> öğrenci</div>
          <div className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4 text-sm text-slate-800'><b>{s.overdue_assignments ?? 0}</b> süresi geçmiş ödev</div>
          <div className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4 text-sm text-slate-800'><b>{s.new_students ?? 0}</b> yeni öğrenci</div>
        </div>
      </Panel>

      <Panel title='Dikkatinizi Çekenler' description='Bugün için öne çıkan durumlar'>
        {!digest.items?.length ? <EmptyBox title='Özet yok' help='Bugün için kayıt bulunamadı.' /> :
          <div className='space-y-2'>
            {digest.items.map((item: string, i: number) => <div key={i} className='flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4'>
              <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-[#1D4ED8]'><Bell size={16} /></span>
              <p className='text-[15px] font-medium text-slate-900'>{item}</p>
            </div>)}
          </div>}
      </Panel>
    </>}

    <Panel title='Son 7 Günün Özetleri' description='Kaydedilen günlük özet geçmişi'>
      {history.length === 0 ? <EmptyBox title='Geçmiş özet yok' help='Özetler görüntülendikçe burada arşivlenir.' /> :
        <div className='space-y-2'>
          {history.map((h) => <button key={h.date} onClick={() => setDate(h.date)}
            className={`flex w-full flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${date === h.date ? 'border-[#2563EB] bg-[#DBEAFE]' : 'border-[#BFDBFE] bg-[#F8FAFF] hover:bg-[#EFF6FF]'}`}>
            <span className='font-semibold text-[#1D4ED8]'>{new Date(h.date + 'T00:00:00').toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
            <span className='text-slate-700'>{h.items?.[0]}</span>
            <span className='ml-auto flex items-center gap-3 text-xs text-muted'>
              <span className='inline-flex items-center gap-1'><School size={13} /> {h.summary?.classes ?? 0}</span>
              <span className='inline-flex items-center gap-1'><Users size={13} /> {h.summary?.students ?? 0}</span>
            </span>
          </button>)}
        </div>}
    </Panel>
  </div>;
}
