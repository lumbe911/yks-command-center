import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api';
import { useToast } from '../../ui';
import { TrendingUp, ClipboardCheck, BarChart3, AlertCircle, ArrowRight } from 'lucide-react';
import { Bar, BigStat, EmptyBox, Panel, tInput } from './ui';

export default function TeacherAnalytics() {
  const [data, setData] = useState<any>(null);
  const [group, setGroup] = useState('');
  const toast = useToast();
  const load = useCallback(async (gid: string) => {
    const r = await get('/teacher/analytics' + (gid ? '?group_id=' + encodeURIComponent(gid) : ''));
    setData(r);
    if (!gid && r.group_id) setGroup(r.group_id);
  }, []);
  useEffect(() => { load('').catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const net = (v: any) => v == null ? '—' : Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const delta = (v: any) => v == null ? '—' : `${v > 0 ? '+' : ''}${Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
  const s = data?.summary || {};

  return <div className='space-y-6'>
    <div className='flex flex-wrap items-end justify-between gap-4'>
      <div><h1 className='text-[28px] font-bold text-slate-900'>Performans Analizi</h1>
        <p className='mt-1 text-base text-slate-600'>Sınıfın deneme eğilimi, ders bazında güçlü/zayıf yönleri ve öğrenci gelişimi.</p></div>
      <label className='block min-w-[240px]'><span className='mb-2 block text-sm font-semibold text-slate-900'>Sınıf</span>
        <select className={tInput} value={group} onChange={(e) => { setGroup(e.target.value); load(e.target.value).catch((err: any) => toast.push({ type: 'error', message: err.message })); }}>
          {(data?.groups || []).map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select></label>
    </div>

    <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
      <BigStat icon={<ClipboardCheck size={24} />} label='Deneme Kaydı' value={s.exam_entries ?? 0} sub='Öğrencilerin girdiği denemeler' />
      <BigStat icon={<TrendingUp size={24} />} label='Ortalama Net' value={net(s.avg_net)} sub='Tüm denemelerin ortalaması' />
      <BigStat icon={<BarChart3 size={24} />} label='Ortalama Değişim' value={delta(s.avg_delta)} sub='İlk ve son deneme arası' />
      <BigStat icon={<AlertCircle size={24} />} label='En Zayıf Ders' value={s.weakest_subject?.subject || '—'} sub={s.weakest_subject ? `Ortalama ${net(s.weakest_subject.avg_net)} net` : 'Deneme verisi bekleniyor'} />
    </div>

    <Panel title='Sınıf Deneme Ortalaması Eğrisi' description='Aynı deneme adı ve tarihine giren öğrencilerin ortalama toplam neti.'>
      {(data?.trend || []).length === 0 ? <EmptyBox title='Henüz deneme verisi yok' help='Öğrenciler kendi hesaplarından deneme girdiğinde eğri otomatik oluşur.' /> :
        <div className='space-y-3'>
          {data.trend.map((t: any) => <div key={t.key} className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] px-4 py-3'>
            <div className='flex flex-wrap items-center justify-between gap-2 text-[15px]'>
              <span className='font-semibold text-slate-900'>{t.name} <span className='text-sm font-normal text-muted'>({t.exam_type} • {t.date})</span></span>
              <span className='font-bold text-[#1D4ED8]'>{net(t.avg_net)} net <span className='text-xs font-normal text-muted'>({t.count} öğrenci)</span></span>
            </div>
            <div className='mt-2'><Bar value={Math.min(100, Math.max(0, Number(t.avg_net)))} /></div>
          </div>)}
        </div>}
    </Panel>

    <div className='grid gap-6 xl:grid-cols-2'>
      <Panel title='Ders Bazında Ortalama Net' description='Son denemelerde ders bazında ortalama; en düşükten en yükseğe.'>
        {(data?.subjects || []).length === 0 ? <EmptyBox title='Ders neti yok' help='Öğrenciler deneme girerken ders bazında net eklediğinde burada görünür.' /> :
          <div className='space-y-3'>
            {data.subjects.map((x: any) => <div key={x.exam_type + x.subject}>
              <div className='flex items-center justify-between text-[15px]'>
                <span className='font-medium text-slate-900'>{x.subject} <span className='text-xs text-muted'>({x.exam_type})</span></span>
                <span className='font-semibold text-[#1D4ED8]'>{net(x.avg_net)} net</span>
              </div>
              <div className='mt-1'><Bar value={Math.min(100, Math.max(0, Number(x.avg_net)))} /></div>
            </div>)}
          </div>}
      </Panel>

      <Panel title='Öğrenci Sıralaması ve Gelişim' description='Son nete göre sıralı; ilk ve son deneme arasındaki fark.'>
        {(data?.students || []).length === 0 ? <EmptyBox title='Öğrenci yok' help='Bu sınıfa öğrenci ekleyin.' /> :
          <div className='space-y-2'>
            {data.students.map((st: any) => <Link key={st.id} to={`/teacher/students/${st.id}`}
              className='flex flex-wrap items-center gap-3 rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] px-4 py-3 transition hover:bg-[#DBEAFE]'>
              <span className='min-w-0 flex-1 text-[15px] font-semibold text-slate-900'>{st.name}</span>
              <span className='text-sm text-muted'>{st.exam_count} deneme</span>
              <span className='text-sm text-slate-700'>Son: <b>{net(st.last_net)}</b></span>
              {st.delta !== null && <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${st.delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{delta(st.delta)}</span>}
              <ArrowRight size={16} className='text-muted' />
            </Link>)}
          </div>}
      </Panel>
    </div>
  </div>;
}
