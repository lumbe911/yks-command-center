import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { del, get, post } from '../../api';
import { Modal, useConfirm, useToast } from '../../ui';
import { Plus, Users, School, ArrowRight, ChevronRight, Trash2 } from 'lucide-react';
import { BackButton, Bar, BigButton, EmptyBox, Panel, tInput } from './ui';
import TeacherChat from './TeacherChat';

const num = (v: any) => v == null ? '—' : String(v);

export default function TeacherClasses() {
  const [classes, setClasses] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [groupDetail, setGroupDetail] = useState<any>(null);
  const [sort, setSort] = useState('name');
  const [newClass, setNewClass] = useState(false);
  const [className, setClassName] = useState('');
  const [classDesc, setClassDesc] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();

  const loadClasses = useCallback(async () => {
    const r: any = await get('/teacher/overview');
    setClasses(r.classes || []);
  }, []);

  const loadClass = useCallback(async (gid: string | null) => {
    if (!gid) { setStudents([]); setGroupDetail(null); return; }
    const [sr, gd] = await Promise.all([get(`/teacher/classes/${gid}/students`), get(`/groups/${gid}`)]);
    setStudents((sr as any).students || []);
    setGroupDetail(gd);
  }, []);

  useEffect(() => { loadClasses().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [loadClasses]);
  useEffect(() => { loadClass(selectedId).catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [selectedId, loadClass]);

  const selected = classes.find((c) => c.id === selectedId);
  const sorted = useMemo(() => {
    const list = [...students];
    if (sort === 'name') return list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'tr'));
    const key: Record<string, string> = { tyt: 'tyt_camp', ayt: 'ayt_camp', tyt_net: 'last_tyt_net', ayt_net: 'last_ayt_net' };
    return list.sort((a, b) => Number(b[key[sort]] ?? -1) - Number(a[key[sort]] ?? -1));
  }, [students, sort]);

  const run = async (fn: () => Promise<any>, msg?: string) => {
    setBusy(true);
    try { await fn(); if (msg) toast.push({ type: 'success', message: msg }); await loadClasses(); await loadClass(selectedId); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const createClass = async () => {
    if (!className.trim()) return;
    await run(async () => { await post('/groups', { name: className.trim(), description: classDesc.trim() || null }); setNewClass(false); setClassName(''); setClassDesc(''); }, 'Yeni sınıf oluşturuldu');
  };
  const addStudent = async () => {
    if (!memberName.trim() || !selectedId) return;
    await run(async () => { await post(`/groups/${selectedId}/members`, { name: memberName.trim(), email: memberEmail.trim() || null }); setMemberName(''); setMemberEmail(''); }, 'Öğrenci sınıfa eklendi');
  };
  const removeStudent = (s: any) => confirm(`"${s.name}" sınıftan çıkarılsın mı?`, 'Öğrencinin bu sınıftaki ödev kayıtları da silinir.', async () => {
    try { await del(`/groups/${selectedId}/members/${s.id}`); toast.push({ type: 'success', message: 'Öğrenci çıkarıldı' }); await loadClasses(); await loadClass(selectedId); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  return <>
    {confirm.node}
    <div className='space-y-6'>
      {selectedId ? <>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <BackButton onClick={() => setSelectedId(null)} label='Sınıflara Dön' />
            <h1 className='mt-4 text-[28px] font-bold text-slate-900'>{selected?.name || groupDetail?.group?.name || 'Sınıf'}</h1>
            <p className='mt-1 text-base text-slate-600'>{students.length} öğrenci • Öğrenci adına tıklayarak ayrıntıları görebilirsiniz.</p>
          </div>
        </div>

        <Panel title='Öğrenci Ekle' description='Davet koduyla katılmayan öğrencileri buradan ekleyebilirsiniz.'>
          <div className='flex flex-col gap-3 sm:flex-row'>
            <input className={tInput + ' flex-1'} placeholder='Öğrenci adı ve soyadı' value={memberName} onChange={(e) => setMemberName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addStudent(); }} />
            <input className={tInput + ' flex-1'} placeholder='E-posta (isteğe bağlı)' value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} />
            <BigButton primary onClick={addStudent} disabled={busy || !memberName.trim()} icon={<Plus size={18} />}>Öğrenciyi Ekle</BigButton>
          </div>
        </Panel>

        <Panel title='Öğrenci Listesi' description='TYT ve AYT ilerlemeleri ile son deneme netleri öğrencilerin kendi girdiği verilerden gelir.'
          action={<div className='flex flex-wrap items-center gap-3'>
            <label className='text-sm font-semibold text-slate-700'>Sırala:
              <select className={tInput + ' !py-2 !text-sm'} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value='name'>İsme göre</option>
                <option value='tyt'>TYT kamp ilerlemesi (yüksekten)</option>
                <option value='ayt'>AYT kamp ilerlemesi (yüksekten)</option>
                <option value='tyt_net'>Son TYT neti (yüksekten)</option>
                <option value='ayt_net'>Son AYT neti (yüksekten)</option>
              </select>
            </label>
          </div>}>
          {sorted.length === 0 ? <EmptyBox title='Sınıfta henüz öğrenci yok' help='Yukarıdaki “Öğrenciyi Ekle” alanından öğrenci ekleyebilir veya davet kodunu paylaşabilirsiniz.' /> :
            <div className='space-y-3'>
              {sorted.map((s) => <div key={s.id} className='rounded-xl border border-border bg-[#F8FAFF] p-4'>
                <div className='flex flex-wrap items-center gap-3'>
                  <button onClick={() => nav('/teacher/students/' + s.id)} className='flex min-w-0 flex-1 items-center gap-2 text-left'>
                    <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-base font-bold text-white'>{String(s.name || '?').slice(0, 1)}</span>
                    <span className='min-w-0'>
                      <span className='block text-[17px] font-semibold text-[#1D4ED8] hover:underline'>{s.name}</span>
                      <span className='block text-xs text-muted'>Ayrıntılı akademik profili açmak için adına tıklayın</span>
                    </span>
                    <ChevronRight size={20} className='text-muted' />
                  </button>
                  <button onClick={() => removeStudent(s)} className='inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-[#EFF6FF] px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50'>
                    <Trash2 size={15} /> Çıkar
                  </button>
                </div>
                <div className='mt-4 grid gap-4 md:grid-cols-2'>
                  <Bar value={s.tyt_camp} label='TYT kamp ilerlemesi' />
                  <Bar value={s.ayt_camp} label='AYT kamp ilerlemesi' />
                </div>
                <div className='mt-3 flex flex-wrap gap-3 text-sm text-slate-700'>
                  <span className='rounded-lg bg-[#EFF6FF] px-3 py-1.5 border border-border'>Son TYT neti: <strong className='text-slate-900'>{num(s.last_tyt_net)}</strong></span>
                  <span className='rounded-lg bg-[#EFF6FF] px-3 py-1.5 border border-border'>Son AYT neti: <strong className='text-slate-900'>{num(s.last_ayt_net)}</strong></span>
                </div>
              </div>)}
            </div>}
        </Panel>

        {groupDetail && <TeacherChat detail={groupDetail} onReload={() => loadClass(selectedId)} />}
      </> : <>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div>
            <h1 className='text-[28px] font-bold text-slate-900'>Sınıflarım</h1>
            <p className='mt-1 text-base text-slate-600'>Sınıf seçerek öğrencileri ve gelişimlerini görün.</p>
          </div>
          <BigButton primary icon={<Plus size={19} />} onClick={() => setNewClass(true)}>Yeni Sınıf Oluştur</BigButton>
        </div>

        {classes.length === 0 ? <EmptyBox title='Henüz sınıfınız yok' help='“Yeni Sınıf Oluştur” butonuna tıklayarak ilk sınıfınızı oluşturabilirsiniz.'
          action={<BigButton primary icon={<Plus size={18} />} onClick={() => setNewClass(true)}>Yeni Sınıf Oluştur</BigButton>} /> :
          <div className='grid gap-4 lg:grid-cols-2'>
            {classes.map((c) => <div key={c.id} className='rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-6 shadow-sm'>
              <div className='flex items-start gap-4'>
                <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]'><School size={24} /></span>
                <div className='min-w-0 flex-1'>
                  <h2 className='text-xl font-bold text-slate-900'>{c.name}</h2>
                  <p className='mt-1 flex items-center gap-1.5 text-sm text-slate-600'><Users size={15} /> {c.student_count} öğrenci</p>
                </div>
              </div>
              <div className='mt-5 space-y-3'>
                <Bar value={c.tyt_camp_avg} label='Ortalama TYT kamp tamamlama' />
                <Bar value={c.ayt_camp_avg} label='Ortalama AYT kamp tamamlama' />
              </div>
              <div className='mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3'>
                <span className='text-sm text-slate-700'>Son deneme net ortalaması: <strong className='text-lg text-slate-900'>{num(c.last_exam_avg)}</strong></span>
                <BigButton primary onClick={() => setSelectedId(c.id)}>Öğrencileri Gör <ArrowRight size={17} /></BigButton>
              </div>
            </div>)}
          </div>}
      </>}
    </div>

    <Modal open={newClass} title='Yeni Sınıf Oluştur' onClose={() => setNewClass(false)}>
      <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Sınıf adı</span>
        <input className={tInput} value={className} onChange={(e) => setClassName(e.target.value)} placeholder='Örn. 11-C Sınıfı' autoFocus /></label>
      <label className='mt-4 block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Açıklama (isteğe bağlı)</span>
        <textarea rows={2} className={tInput} value={classDesc} onChange={(e) => setClassDesc(e.target.value)} /></label>
      <div className='mt-6 flex justify-end gap-3'>
        <BigButton onClick={() => setNewClass(false)}>Vazgeç</BigButton>
        <BigButton primary onClick={createClass} disabled={busy || !className.trim()}>Sınıfı Oluştur</BigButton>
      </div>
    </Modal>
  </>;
}
