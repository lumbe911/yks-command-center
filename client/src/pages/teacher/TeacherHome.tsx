import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api';
import { School, Users, TrendingUp, ClipboardCheck, ClipboardList, Megaphone, ArrowRight, BookOpen, Bell } from 'lucide-react';
import { BigButton, BigStat, Bar, EmptyBox, Panel } from './ui';

const pct = (v: any) => v == null ? '—' : `%${v}`;
const net = (v: any) => v == null ? '—' : String(v);
const ago = (iso?: string) => {
  if (!iso) return '';
  const m = Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'Az önce';
  if (m < 60) return `${m} dakika önce`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} saat önce`;
  return `${Math.floor(h / 24)} gün önce`;
};

export default function TeacherHome() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { get('/teacher/overview').then(setD).catch((e: any) => setError(e.message)); }, []);

  if (error) return <Panel title='Bilgi alınamadı'><p className='text-base text-red-700'>{error}</p><div className='mt-4'><BigButton onClick={() => window.location.reload()}>Tekrar Dene</BigButton></div></Panel>;
  if (!d) return <p className='py-16 text-center text-base text-muted'>Bilgiler hazırlanıyor...</p>;

  const s = d.summary;
  const assignPct = s.assignment_count ? Math.round((s.assignment_done / (s.assignment_done + s.assignment_pending || 1)) * 100) : 0;

  return <div className='space-y-6'>
    <div>
      <h1 className='text-[28px] font-bold tracking-tight text-slate-900'>Merhaba, {d.teacher?.name || 'Öğretmen'}</h1>
      <p className='mt-1 text-base text-slate-600'>Öğrencilerinin durumunu bir bakışta gör.</p>
    </div>

    <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
      <BigStat icon={<School size={24} />} label='Toplam Sınıf' value={s.classes} sub='Yetkili olduğun sınıflar' />
      <BigStat icon={<Users size={24} />} label='Toplam Öğrenci' value={s.students} sub='Sınıflarındaki öğrenciler' />
      <BigStat icon={<TrendingUp size={24} />} label='Ortalama Kamp Tamamlama' value={s.tyt_camp_avg == null ? '—' : `TYT ${pct(s.tyt_camp_avg)}`}
        sub={s.ayt_camp_avg == null ? 'Henüz kamp verisi yok' : `AYT ${pct(s.ayt_camp_avg)}`} />
      <BigStat icon={<ClipboardCheck size={24} />} label='Son Deneme Net Ortalaması' value={net(s.last_exam_avg)}
        sub='Öğrencilerin son denemeleri' />
    </div>

    <div className='grid gap-5 lg:grid-cols-2'>
      <Panel title='Son Deneme Sonuçları' description='Öğrenciler kendi hesaplarından girdiği sonuçlar burada görünür.'
        action={<Link to='/teacher/classes' className='inline-flex items-center gap-1 text-sm font-semibold text-[#1D4ED8] hover:underline'>Öğrencilere Git <ArrowRight size={15} /></Link>}>
        {d.recentExams.length === 0 ? <EmptyBox title='Henüz deneme sonucu yok' help='Öğrenciler kendi hesaplarından deneme sonucu girdiğinde burada otomatik görünecek.' /> :
          <div className='space-y-2'>
            {d.recentExams.map((e: any) => <div key={e.id} className='flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-4 py-3'>
              <div className='min-w-0 flex-1'>
                <p className='text-[15px] font-semibold text-slate-900'>{e.student_name} <span className='font-normal text-muted'>• {e.group_name}</span></p>
                <p className='mt-0.5 text-sm text-slate-600'>{e.name} • {e.exam_type} • {e.date}</p>
              </div>
              <span className='rounded-xl bg-[#DBEAFE] px-3 py-1.5 text-base font-bold text-[#1D4ED8]'>{net(e.total_net)} net</span>
            </div>)}
          </div>}
      </Panel>

      <Panel title='Son Öğrenci Aktiviteleri' description='Öğrencilerin son çalışmaları'>
        {d.recentActivity.length === 0 ? <EmptyBox title='Henüz aktivite yok' help='Öğrenciler video izledikçe, görev tamamladıkça veya deneme girdikçe burada görünecek.' /> :
          <div className='space-y-2'>
            {d.recentActivity.map((a: any, i: number) => <div key={a.kind + a.id + i} className='rounded-xl border border-border px-4 py-3'>
              <p className='text-[15px] font-semibold text-slate-900'>{a.student_name} <span className='font-normal text-muted'>• {a.group_name}</span></p>
              <p className='mt-0.5 text-sm text-slate-600'>{a.title}{a.subtitle ? ` — ${a.subtitle}` : ''}</p>
              <p className='mt-1 text-xs text-muted'>{ago(a.at)}</p>
            </div>)}
          </div>}
      </Panel>
    </div>

    <div className='grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'>
      <Panel title='Verilen Ödevlerin Durumu'>
        <div className='grid grid-cols-3 gap-3 text-center'>
          <div className='rounded-xl bg-[#EFF6FF] p-4'><p className='text-2xl font-bold text-slate-900'>{s.assignment_count}</p><p className='mt-1 text-sm text-slate-600'>Toplam ödev</p></div>
          <div className='rounded-xl bg-emerald-50 p-4'><p className='text-2xl font-bold text-emerald-700'>{s.assignment_done}</p><p className='mt-1 text-sm text-slate-600'>Tamamlanan</p></div>
          <div className='rounded-xl bg-amber-50 p-4'><p className='text-2xl font-bold text-amber-700'>{s.assignment_pending}</p><p className='mt-1 text-sm text-slate-600'>Bekleyen</p></div>
        </div>
        <div className='mt-5'><Bar value={assignPct} label='Genel tamamlanma' /></div>
        <div className='mt-5'><Link to='/teacher/assignments'><BigButton primary icon={<ClipboardList size={18} />}>Ödevlere Git</BigButton></Link></div>
      </Panel>

      <Panel title='Hızlı İşlemler' description='Sık yaptığın işlemlere tek tıkla ulaş.'>
        <div className='flex flex-col gap-3'>
          <Link to='/teacher/assignments'><BigButton primary className='!w-full' icon={<BookOpen size={19} />}>Yeni Ödev Ver</BigButton></Link>
          <Link to='/teacher/announcements'><BigButton className='!w-full' icon={<Megaphone size={19} />}>Duyuru Paylaş</BigButton></Link>
          <Link to='/teacher/classes'><BigButton className='!w-full' icon={<Users size={19} />}>Sınıflarım ve Öğrencilerim</BigButton></Link>
          <Link to='/teacher/settings'><BigButton className='!w-full' icon={<Bell size={19} />}>Sınıf Sohbeti Ayarları</BigButton></Link>
        </div>
      </Panel>
    </div>
  </div>;
}
