import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { get } from '../../api';
import { ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { BackButton, Bar, BigStat, EmptyBox, Panel } from './ui';

const pct = (v: any) => v == null ? '—' : `%${v}`;
const net = (v: any) => v == null ? '—' : String(v);

function NetChart({ exams, type }: { exams: any[]; type: string }) {
  const list = useMemo(() => exams.filter((e) => e.exam_type === type).slice().reverse(), [exams, type]);
  if (list.length === 0) return null;
  const max = Math.max(10, ...list.map((e) => Number(e.total_net || 0)));
  return <div className='mt-4 rounded-xl border border-border bg-[#F8FAFF] p-4'>
    <p className='mb-3 text-sm font-semibold text-slate-900'>{type} net gelişimi (eskiden yeniye)</p>
    <div className='flex flex-wrap items-end gap-4'>
      {list.map((e) => <div key={e.id} className='flex min-w-[64px] flex-col items-center gap-1'>
        <span className='text-sm font-bold tabular-nums text-[#1D4ED8]'>{net(e.total_net)}</span>
        <div className='flex h-28 w-10 items-end rounded-lg bg-border/70'>
          <div className='w-full rounded-lg bg-[#2563EB]' style={{ height: Math.round((Number(e.total_net || 0) / max) * 100) + '%' }} />
        </div>
        <span className='text-[11px] text-muted'>{String(e.date || '').slice(5)}</span>
      </div>)}
    </div>
  </div>;
}

export default function TeacherStudentProfile() {
  const { id } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { get('/teacher/students/' + id).then(setD).catch((e: any) => setError(e.message)); }, [id]);

  if (error) return <Panel title='Öğrenci bilgisi alınamadı'><p className='text-base text-red-700'>{error}</p><div className='mt-4'><BackButton onClick={() => nav('/teacher/classes')} /></div></Panel>;
  if (!d) return <p className='py-16 text-center text-base text-muted'>Öğrenci bilgileri hazırlanıyor...</p>;

  const { student, classes, tyt, ayt, subjectProgress, camps, exams, assignments } = d;
  const byType = (type: string) => exams.filter((e: any) => e.exam_type === type);

  return <div className='space-y-6'>
    <div>
      <BackButton onClick={() => nav('/teacher/classes')} label='Sınıflara Dön' />
      <h1 className='mt-4 text-[28px] font-bold text-slate-900'>{student.name}</h1>
      <p className='mt-1 text-base text-slate-600'>{(classes || []).map((c: any) => c.name).join(' • ') || 'Sınıf bilgisi yok'}</p>
    </div>

    {/* A) Genel Durum */}
    <Panel title='A) Genel Durum' description='Öğrencinin genel konu ilerlemesi'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <BigStat icon={<span className='text-lg font-bold'>TYT</span>} label='TYT Genel İlerlemesi' value={pct(tyt.percent)}
          sub={`${tyt.completed} / ${tyt.total} konu tamamlandı`} />
        <BigStat icon={<span className='text-lg font-bold'>AYT</span>} label='AYT Genel İlerlemesi' value={pct(ayt.percent)}
          sub={`${ayt.completed} / ${ayt.total} konu tamamlandı`} />
      </div>
    </Panel>

    {/* B) Kamp Takibi */}
    <Panel title='B) Kamp Takibi' description='Kamp videoları ve konu ilerlemeleri öğrencinin kendi çalışmasından güncellenir.'>
      <div className='grid gap-6 lg:grid-cols-2'>
        <div className='space-y-4'>
          <h3 className='text-base font-semibold text-slate-900'>TYT</h3>
          <Bar value={tyt.camp.percent} label='TYT kamp tamamlama' />
          <p className='text-sm text-slate-600'>Tamamlanan konu: <strong>{tyt.completed}</strong> • Kalan konu: <strong>{tyt.remaining}</strong></p>
          <p className='text-sm text-muted'>İzlenen kamp videosu: {tyt.camp.completed_videos} / {tyt.camp.total_videos}</p>
        </div>
        <div className='space-y-4'>
          <h3 className='text-base font-semibold text-slate-900'>AYT</h3>
          <Bar value={ayt.camp.percent} label='AYT kamp tamamlama' />
          <p className='text-sm text-slate-600'>Tamamlanan konu: <strong>{ayt.completed}</strong> • Kalan konu: <strong>{ayt.remaining}</strong></p>
          <p className='text-sm text-muted'>İzlenen kamp videosu: {ayt.camp.completed_videos} / {ayt.camp.total_videos}</p>
        </div>
      </div>

      <div className='mt-6 border-t border-border pt-5'>
        <h3 className='mb-3 text-base font-semibold text-slate-900'>Ders Bazında İlerleme</h3>
        {subjectProgress.length === 0 ? <p className='text-sm text-muted'>Ders verisi yok.</p> :
          <div className='grid gap-4 md:grid-cols-2'>{subjectProgress.map((s: any) => <Bar key={s.id} value={s.percent} label={`${s.exam_type} • ${s.name} (${s.completed}/${s.total})`} />)}</div>}
      </div>

      {camps.length > 0 && <div className='mt-6 border-t border-border pt-5'>
        <h3 className='mb-3 text-base font-semibold text-slate-900'>Kamp Bazında İlerleme</h3>
        <div className='grid gap-4 md:grid-cols-2'>{camps.map((c: any) => <Bar key={c.id} value={c.progress} label={`${c.exam_type} • ${c.name} (${c.completed_videos}/${c.total_videos} video)`} />)}</div>
      </div>}
    </Panel>

    {/* C) Deneme Sınavı Takibi */}
    <Panel title='C) Deneme Sınavı Takibi' description='Deneme sonuçlarını öğrenci kendi hesabından girer; burada otomatik görünür.'>
      {exams.length === 0 ? <EmptyBox title='Henüz girilmiş deneme yok' help='Öğrenci kendi hesabından deneme sonucu eklediğinde burada listelenecek ve gelişim grafiği oluşacak.' /> : <>
        <div className='grid gap-4 sm:grid-cols-2'>
          <BigStat icon={<span className='text-lg font-bold'>TYT</span>} label='Son TYT Neti' value={net(tyt.last_net)} sub={`${byType('TYT').length} deneme`} />
          <BigStat icon={<span className='text-lg font-bold'>AYT</span>} label='Son AYT Neti' value={net(ayt.last_net)} sub={`${byType('AYT').length} deneme`} />
        </div>
        <NetChart exams={exams} type='TYT' />
        <NetChart exams={exams} type='AYT' />
        <div className='mt-6 space-y-3'>
          <h3 className='text-base font-semibold text-slate-900'>Girdiği Denemeler</h3>
          {exams.map((e: any, idx: number) => {
            const prev = exams.find((x: any, i: number) => i > idx && x.exam_type === e.exam_type);
            const diff = prev == null ? null : Math.round((Number(e.total_net) - Number(prev.total_net)) * 10) / 10;
            return <div key={e.id} className='rounded-xl border border-border bg-[#F8FAFF] p-4'>
              <div className='flex flex-wrap items-center gap-3'>
                <div className='min-w-0 flex-1'>
                  <p className='text-[16px] font-semibold text-slate-900'>{e.name}</p>
                  <p className='text-sm text-slate-600'>{e.exam_type} • {e.date}</p>
                </div>
                <span className='rounded-xl bg-[#DBEAFE] px-4 py-2 text-lg font-bold text-[#1D4ED8]'>{net(e.total_net)} net</span>
                {diff != null && <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-semibold ${diff > 0 ? 'bg-emerald-50 text-emerald-700' : diff < 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                  {diff > 0 ? <ArrowUp size={15} /> : diff < 0 ? <ArrowDown size={15} /> : <Minus size={15} />}
                  {diff > 0 ? '+' : ''}{diff} (önceki denemeye göre)
                </span>}
              </div>
              {e.scores?.length > 0 && <div className='mt-3 flex flex-wrap gap-2'>
                {e.scores.map((sc: any) => <span key={sc.id} className='rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-sm text-slate-700'>{sc.subject}: <strong>{net(sc.net)}</strong></span>)}
              </div>}
            </div>;
          })}
        </div>
      </>}
    </Panel>

    {/* D) Ödev Takibi */}
    <Panel title='D) Ödev Takibi' description='Sınıflara verilen ödevlerin tamamlanma durumu'>
      <div className='grid grid-cols-3 gap-3 text-center'>
        <div className='rounded-xl bg-[#EFF6FF] p-4'><p className='text-2xl font-bold text-slate-900'>{assignments.total}</p><p className='mt-1 text-sm text-slate-600'>Verilen ödev</p></div>
        <div className='rounded-xl bg-emerald-50 p-4'><p className='text-2xl font-bold text-emerald-700'>{assignments.done}</p><p className='mt-1 text-sm text-slate-600'>Tamamlanan</p></div>
        <div className='rounded-xl bg-amber-50 p-4'><p className='text-2xl font-bold text-amber-700'>{assignments.pending}</p><p className='mt-1 text-sm text-slate-600'>Bekleyen</p></div>
      </div>
      {assignments.items.length === 0 ? <p className='mt-5 text-sm text-muted'>Bu öğrenciye henüz ödev verilmemiş.</p> :
        <div className='mt-5 space-y-2'>
          {assignments.items.map((a: any) => <div key={a.id} className='flex flex-wrap items-center gap-3 rounded-xl border border-border px-4 py-3'>
            <div className='min-w-0 flex-1'><p className='text-[15px] font-semibold text-slate-900'>{a.title}</p><p className='text-xs text-muted'>{a.group_name}{a.due_at ? ` • Son teslim: ${a.due_at}` : ''}</p></div>
            <span className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${a.status === 'done' || a.status === 'late' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {a.status === 'done' ? 'Tamamlandı' : a.status === 'late' ? 'Geç tamamlandı' : a.status === 'accepted' ? 'Kabul edildi' : 'Bekliyor'}
            </span>
          </div>)}
        </div>}
    </Panel>
  </div>;
}
