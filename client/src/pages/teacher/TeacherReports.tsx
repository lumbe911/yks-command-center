import { useCallback, useEffect, useState } from 'react';
import { get, downloadFile } from '../../api';
import { useToast } from '../../ui';
import { FileSpreadsheet, Download, Printer, Users, ClipboardList, TrendingUp, BookOpen, Layers } from 'lucide-react';
import { BigButton, EmptyBox, Panel, tInput } from './ui';

const EXPORTS = [
  { key: 'students', label: 'Öğrenci Performans Özeti', desc: 'Deneme netleri, değişim, konu ve kamp ilerlemesi', icon: Users },
  { key: 'assignments', label: 'Ödev Durum Raporu', desc: 'Tamamlanan / bekleyen ödevler ve ortalama puanlar', icon: ClipboardList },
  { key: 'trend', label: 'Deneme Ortalaması Eğrisi', desc: 'Sınıf bazında deneme net ortalamaları', icon: TrendingUp },
  { key: 'subjects', label: 'Ders Bazında Ortalama', desc: 'Son denemelere göre ders ortalamaları', icon: BookOpen },
];

export default function TeacherReports() {
  const [groups, setGroups] = useState<any[]>([]);
  const [groupId, setGroupId] = useState('');
  const [analytics, setAnalytics] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [busy, setBusy] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    const [ov, an] = await Promise.all([get('/teacher/overview'), get('/teacher/analytics' + (groupId ? `?group_id=${groupId}` : ''))]);
    setGroups(ov.groups || []);
    setAnalytics(an);
    const gid = groupId || an.group_id || ov.groups?.[0]?.id;
    if (gid) {
      const cls = await get(`/teacher/classes/${gid}/students`);
      setStudents(cls.students || []);
    } else setStudents([]);
  }, [groupId]);

  useEffect(() => { load().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const exportCsv = async (type: string) => {
    setBusy(type);
    try {
      const suffix = type === 'all' ? 'tam-rapor' : type;
      const qs = new URLSearchParams({ type, ...(groupId ? { group_id: groupId } : {}) });
      await downloadFile(`/teacher/reports?${qs}`, `yks-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.push({ type: 'success', message: 'Rapor CSV olarak indirildi' });
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(''); }
  };

  const groupName = groups.find((g) => g.id === (groupId || analytics?.group_id))?.name || 'Tüm Sınıflar';

  return <div className='space-y-6'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Raporlar ve Dışa Aktarma</h1>
      <p className='mt-1 text-base text-slate-600'>Sınıf verilerinizi tek tıkla Excel uyumlu CSV olarak indirin veya yazdırılabilir rapor hazırlayın.</p></div>

    <Panel title='Rapor Kapsamı' description='Tek sınıf veya tüm sınıflar için rapor oluşturabilirsiniz.'>
      <label className='block max-w-lg'><span className='mb-2 block text-sm font-semibold text-slate-900'>Sınıf seçimi</span>
        <select className={tInput} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value=''>Tüm Sınıflarım</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select></label>
      <div className='mt-5 flex flex-wrap gap-3'>
        <BigButton primary onClick={() => exportCsv('all')} disabled={!!busy} icon={<Download size={18} />}>
          {busy === 'all' ? 'Hazırlanıyor...' : 'Tek Tıkla Tam Rapor İndir (CSV)'}
        </BigButton>
        <BigButton onClick={() => window.print()} icon={<Printer size={18} />}>Yazdır / PDF Kaydet</BigButton>
      </div>
    </Panel>

    <Panel title='Bölüm Bazında İndir' description='İhtiyacınız olan bölümü ayrı CSV dosyası olarak alın.'>
      <div className='grid gap-3 md:grid-cols-2'>
        {EXPORTS.map((x) => <div key={x.key} className='flex items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4'>
          <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]'><x.icon size={20} /></span>
          <div className='min-w-0 flex-1'>
            <h3 className='text-[16px] font-bold text-slate-900'>{x.label}</h3>
            <p className='mt-0.5 text-sm text-muted'>{x.desc}</p>
          </div>
          <BigButton onClick={() => exportCsv(x.key)} disabled={!!busy} icon={<FileSpreadsheet size={16} />}>
            {busy === x.key ? '...' : 'İndir'}
          </BigButton>
        </div>)}
      </div>
    </Panel>

    <Panel title='Yazdırılabilir Sınıf Özeti' description={`${groupName} · gerçek öğrenci verileri`}>
      {!analytics || (analytics.summary?.students ?? students.length) === 0 ?
        <EmptyBox title='Henüz raporlanacak veri yok' help='Öğrenciler sınıfa katıldığında ve deneme/ödev verileri girildiğinde rapor otomatik oluşur.' /> :
        <div className='space-y-5'>
          <div className='flex flex-wrap gap-3 text-sm'>
            <span className='rounded-lg bg-[#DBEAFE] px-3 py-1.5 font-semibold text-[#1D4ED8]'>Öğrenci: {analytics.summary?.students ?? students.length}</span>
            <span className='rounded-lg bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#1E40AF]'>Deneme Kaydı: {analytics.summary?.exam_entries ?? 0}</span>
            <span className='rounded-lg bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#1E40AF]'>Ortalama Net: {analytics.summary?.avg_net ?? '—'}</span>
            <span className='rounded-lg bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#1E40AF]'>Ortalama Değişim: {analytics.summary?.avg_delta != null ? (analytics.summary.avg_delta >= 0 ? '+' : '') + analytics.summary.avg_delta : '—'}</span>
          </div>
          {students.length > 0 && <div className='overflow-x-auto rounded-xl border border-[#BFDBFE] bg-[#F8FAFF]'>
            <table className='w-full min-w-[640px] text-left text-sm'>
              <thead className='bg-[#DBEAFE] text-slate-900'><tr>
                <th className='px-4 py-3 font-semibold'>Öğrenci</th><th className='px-4 py-3 font-semibold'>Son TYT Neti</th>
                <th className='px-4 py-3 font-semibold'>Son AYT Neti</th><th className='px-4 py-3 font-semibold'>TYT Konu</th>
                <th className='px-4 py-3 font-semibold'>TYT Kamp</th><th className='px-4 py-3 font-semibold'>Son Deneme</th>
              </tr></thead>
              <tbody>{students.map((s) => <tr key={s.id} className='border-t border-[#BFDBFE]'>
                <td className='px-4 py-3 font-medium text-slate-900'>{s.name}</td>
                <td className='px-4 py-3 tabular-nums'>{s.last_tyt_net ?? '—'}</td>
                <td className='px-4 py-3 tabular-nums'>{s.last_ayt_net ?? '—'}</td>
                <td className='px-4 py-3 tabular-nums'>%{s.tyt_progress}</td>
                <td className='px-4 py-3 tabular-nums'>%{s.tyt_camp}</td>
                <td className='px-4 py-3 tabular-nums'>{s.last_exam_date || '—'}</td>
              </tr>)}</tbody>
            </table>
          </div>}
          {analytics.trend?.length > 0 && <div>
            <h3 className='mb-2 flex items-center gap-2 text-base font-bold text-slate-900'><Layers size={17} /> Deneme Ortalamaları</h3>
            <div className='flex flex-wrap gap-2'>
              {analytics.trend.slice(-8).map((t: any) => <span key={t.key} className='rounded-lg border border-[#BFDBFE] bg-[#F8FAFF] px-3 py-1.5 text-sm text-slate-800'>
                {t.name} <b className='text-[#1D4ED8]'>{t.avg_net} net</b> <span className='text-muted'>({t.count} öğrenci)</span>
              </span>)}
            </div>
          </div>}
        </div>}
    </Panel>
  </div>;
}
