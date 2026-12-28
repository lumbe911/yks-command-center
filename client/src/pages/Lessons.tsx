import { useEffect, useMemo, useState } from 'react';
import {
  Plus, Trash2, BookOpen, ChevronDown, ChevronRight, CheckCircle2, Video, HelpCircle,
  Archive, ArchiveRestore, Bell, Layers, ListTree, Pencil,
} from 'lucide-react';
import { get, post, patch, del } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const statuses = [
  { key: 'not_started', label: 'Başlanmadı', tone: 'default' as const, color: '#64748b' },
  { key: 'in_progress', label: 'Çalışılıyor', tone: 'info' as const, color: '#5ea0ff' },
  { key: 'completed', label: 'Tamamlandı', tone: 'success' as const, color: '#34d399' },
  { key: 'repeat', label: 'Tekrar edilmeli', tone: 'warn' as const, color: '#fbbf24' },
];

const gradeLabel = (g?: string | null) => {
  if (!g) return null;
  if (g === '9-12') return '9-12. sınıf';
  if (g === '9-10') return '9-10. sınıf';
  if (g === '11-12') return '11-12. sınıf';
  return `${g}. sınıf`;
};

type ModalState =
  | { type: 'subject' }
  | { type: 'unit'; subjectId: string }
  | { type: 'topic'; subjectId: string; unitId?: string | null }
  | null;

export default function Lessons() {
  const [subjects, setSubjects] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [exam, setExam] = useState('TYT');
  const [modal, setModal] = useState<ModalState>(null);
  const [form, setForm] = useState<any>({ name: '', color: '#8b7cf6', grade: '' });
  // Tek-açık akordeon: aynı anda yalnızca bir ders açık kalır.
  const [openSubjectId, setOpenSubjectId] = useState<string | null>(null);
  const [openUnits, setOpenUnits] = useState<Record<string, boolean>>({});
  const [openTopics, setOpenTopics] = useState<Record<string, boolean>>({});
  const [showArchive, setShowArchive] = useState(false);
  const [subtopicName, setSubtopicName] = useState<Record<string, string>>({});
  const toast = useToast();
  const confirm = useConfirm();

  const load = () =>
    get('/subjects?include_archived=1').then(setSubjects).catch((e: any) => toast.push({ type: 'error', message: e.message }));
  const loadNotices = () => get('/notices').then(setNotices).catch(() => {});

  useEffect(() => { load(); loadNotices(); }, []);

  const shown = subjects.filter((s) => s.exam_type === exam);
  const total = shown.reduce((a, s) => a + s.topics.length, 0);
  const done = shown.reduce((a, s) => a + s.topics.filter((t: any) => t.effective_status === 'completed').length, 0);
  const archivedCount = useMemo(() => subjects.reduce((a, s) => a + (s.archived_topics?.length || 0), 0), [subjects]);

  const openModal = (m: ModalState) => {
    setModal(m);
    setForm({ name: '', color: '#8b7cf6', grade: '' });
  };

  const save = async () => {
    if (!form.name.trim()) return toast.push({ type: 'warning', message: 'Ad gerekli' });
    try {
      if (modal?.type === 'subject') {
        await post('/subjects', { name: form.name, color: form.color, exam_type: exam, grade_level: form.grade || undefined });
      } else if (modal?.type === 'unit') {
        await post('/units', { subject_id: modal.subjectId, name: form.name, grade: form.grade || null, exam_type: exam });
      } else if (modal?.type === 'topic') {
        await post('/topics', { subject_id: modal.subjectId, unit_id: modal.unitId || undefined, name: form.name, grade: form.grade || undefined });
      }
      toast.push({ type: 'success', message: 'Kaydedildi' });
      setModal(null);
      load();
    } catch (e: any) {
      toast.push({ type: 'error', message: e.message });
    }
  };

  const setStatus = async (t: any, status: string) => {
    try { await patch('/topics/' + t.id, { status }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const saveCriteria = async (t: any, criteria: any) => {
    try {
      await patch('/topics/' + t.id, criteria);
      toast.push({ type: 'success', message: 'Konu kriterleri güncellendi' });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const removeTopic = (t: any) => confirm(`"${t.name}" silinsin mi?`, 'Konuya bağlı videolar konu bağlantısını kaybeder; ilerleme kaydı silinir.', async () => {
    try { await del('/topics/' + t.id); toast.push({ type: 'success', message: 'Konu silindi' }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const removeSubject = (s: any) => confirm(`"${s.name}" dersi silinsin mi?`, 'Dersin tüm ünite, konu ve alt konuları silinir. Videolar korunur ancak konu bağlantısı kopar.', async () => {
    try { await del('/subjects/' + s.id); toast.push({ type: 'success', message: 'Ders silindi' }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const removeUnit = (u: any) => confirm(`"${u.name}" ünitesi silinsin mi?`, 'Ünite silinince içindeki konular "Genel" ünitesine taşınmaz; konular ders içinde ünitesiz kalır.', async () => {
    try { await del('/units/' + u.id); toast.push({ type: 'success', message: 'Ünite silindi' }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const restoreTopic = async (t: any) => {
    try { await patch('/topics/' + t.id, { archived: false }); toast.push({ type: 'success', message: `"${t.name}" geri yüklendi` }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const addSubtopic = async (t: any) => {
    const name = (subtopicName[t.id] || '').trim();
    if (!name) return;
    try {
      await post('/subtopics', { topic_id: t.id, name });
      setSubtopicName({ ...subtopicName, [t.id]: '' });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const removeSubtopic = async (st: any) => {
    try { await del('/subtopics/' + st.id); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const dismissNotice = async (n: any) => {
    try { await del('/notices/' + n.id); loadNotices(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-xs uppercase tracking-widest text-muted'>MEB / ÖSYM Müfredatı</p>
          <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Dersler ve Konular</h1>
          <p className='mt-1 max-w-2xl text-sm text-muted'>Ders → Ünite → Konu → Alt konu hiyerarşisi. Sınıf düzeyi ile TYT/AYT kapsamı ayrı alanlarda tutulur.</p>
        </div>
        <div className='flex gap-2'>
          <Btn variant='secondary' onClick={() => setShowArchive((v) => !v)}><Archive size={16}/> Arşiv {archivedCount > 0 && <span className='rounded bg-white/10 px-1.5 text-[10px]'>{archivedCount}</span>}</Btn>
          <Btn onClick={() => openModal({ type: 'subject' })}><Plus size={16}/> Yeni Ders</Btn>
        </div>
      </div>

      {notices.length > 0 && <div className='space-y-2'>
        {notices.slice(0, 3).map((n) => <div key={n.id} className='flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-500/5 px-4 py-3 text-xs text-amber-800'>
          <Bell size={15} className='mt-0.5 shrink-0'/>
          <div className='flex-1'><p>{n.message}</p><p className='mt-0.5 text-[10px] text-amber-600'>{new Date(n.created_at).toLocaleString('tr-TR')}</p></div>
          <button onClick={() => dismissNotice(n)} className='text-amber-600 hover:text-amber-900'>Kapat</button>
        </div>)}
      </div>}

      <div className='flex flex-wrap items-center gap-4'>
        <div className='inline-flex rounded-lg border border-border bg-panel p-1'>
          {['TYT', 'AYT'].map((x) => <button key={x} onClick={() => { setExam(x); setOpenSubjectId(null); }} className={`rounded-md px-4 py-1.5 text-xs ${exam === x ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}>{x}</button>)}
        </div>
        <div className='min-w-[220px] max-w-md flex-1'>
          <div className='mb-1 flex justify-between text-xs'><span className='text-muted'>{exam} genel ilerleme</span><span className='text-slate-900'>{done}/{total} konu</span></div>
          <Progress value={total ? (done / total) * 100 : 0}/>
        </div>
      </div>

      {shown.length === 0 ? <Card><Empty title='Ders bulunamadı' description={`${exam} için ilk dersini ekleyerek konu takibine başla.`} action={<Btn onClick={() => openModal({ type: 'subject' })}><Plus size={15}/> Ders Ekle</Btn>}/></Card> :
        <div className='grid gap-4 xl:grid-cols-2'>
          {shown.map((s) => {
            const sDone = s.topics.filter((t: any) => t.effective_status === 'completed').length;
            const sRepeat = s.topics.filter((t: any) => t.effective_status === 'repeat').length;
            const isOpen = openSubjectId === s.id;
            const unitCount = s.units?.length || 0;
            return <Card key={s.id} className='!p-0'>
              <div className='p-5'>
                <div className='flex items-center gap-3'>
                  <span className='flex h-9 w-9 items-center justify-center rounded-lg' style={{ background: s.color + '20', color: s.color }}><BookOpen size={17}/></span>
                  <div className='min-w-0 flex-1'>
                    <h3 className='truncate text-sm font-semibold text-slate-900'>{s.name}</h3>
                    <p className='text-[11px] text-muted'>{s.topics.length} konu • {unitCount} ünite • {sDone} tamamlandı {sRepeat ? `• ${sRepeat} tekrar` : ''}</p>
                  </div>
                  <div className='flex items-center gap-2'>
                    {s.grade_level && <Badge tone='info'>{s.grade_level}</Badge>}
                    <button onClick={() => setOpenSubjectId(isOpen ? null : s.id)} className='flex items-center gap-1 text-xs text-accent hover:underline'>{isOpen ? 'Daralt' : 'İncele'} {isOpen ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}</button>
                    <button onClick={() => removeSubject(s)} title='Dersi sil' className='text-muted hover:text-red-600'><Trash2 size={13}/></button>
                  </div>
                </div>
                <div className='mt-3'><Progress value={s.progress} color={s.color}/></div>
              </div>

              {isOpen && <div className='space-y-2 border-t border-border/70 bg-slate-50 p-4'>
                <div className='mb-1 flex items-center justify-between'>
                  <p className='flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-slate-500'><Layers size={12}/> Üniteler</p>
                  <button onClick={() => openModal({ type: 'unit', subjectId: s.id })} className='inline-flex items-center gap-1 text-xs text-accent hover:underline'><Plus size={12}/> Ünite</button>
                </div>
                {(s.units || []).map((u: any) => {
                  const uOpen = openUnits[u.id] ?? false;
                  return <div key={u.id} className='rounded-xl border border-border/60 bg-panel'>
                    <div className='flex flex-wrap items-center gap-2 px-3 py-2.5'>
                      <button onClick={() => setOpenUnits({ ...openUnits, [u.id]: !uOpen })} className='text-muted hover:text-slate-900'>{uOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button>
                      <span className='flex-1 text-xs font-medium text-slate-800'>{u.name}</span>
                      {u.grade && <Badge>{gradeLabel(u.grade)}</Badge>}
                      {u.exam_type && <Badge tone='accent'>{u.exam_type}</Badge>}
                      <span className='text-[10px] text-slate-500'>{u.topics.length} konu</span>
                      <button onClick={() => openModal({ type: 'topic', subjectId: s.id, unitId: u.id })} title='Konu ekle' className='text-muted hover:text-accent'><Plus size={13}/></button>
                      <button onClick={() => removeUnit(u)} title='Üniteyi sil' className='text-muted hover:text-red-600'><Trash2 size={12}/></button>
                    </div>
                    {uOpen && <div className='space-y-1.5 border-t border-border/50 p-2.5'>
                      {u.topics.length === 0 && <p className='py-2 text-center text-[11px] text-muted'>Bu ünitede konu yok.</p>}
                      {u.topics.map((t: any) => {
                        const st = statuses.find((x) => x.key === t.status) || statuses[0];
                        const tOpen = openTopics[t.id] ?? false;
                        return <div key={t.id} className='rounded-lg border border-border/50 bg-white'>
                          <div className='flex flex-wrap items-center gap-2 px-2.5 py-2'>
                            <span className='h-2 w-2 shrink-0 rounded-full' style={{ background: st.color }}/>
                            <button onClick={() => setOpenTopics({ ...openTopics, [t.id]: !tOpen })} className='flex min-w-0 flex-1 items-center gap-1 text-left text-xs text-slate-800 hover:text-slate-900'>
                              {tOpen ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
                              <span className={t.effective_status === 'completed' ? 'text-slate-500 line-through' : ''}>{t.name}</span>
                            </button>
                            {t.video_total > 0 && <Badge tone={t.video_watched >= t.video_total ? 'success' : 'default'}><Video size={10} className='mr-0.5'/>{t.video_watched}/{t.video_total} video</Badge>}
                            {t.criteria_met === 1 && <CheckCircle2 size={13} className='text-emerald-600'/>}
                            <select value={t.status} onChange={(e) => setStatus(t, e.target.value)} className='rounded-md border border-border bg-white px-1.5 py-1 text-[10px] text-slate-600 outline-none'>
                              {statuses.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                            </select>
                            <button onClick={() => removeTopic(t)} className='text-muted hover:text-red-600'><Trash2 size={12}/></button>
                          </div>
                          {tOpen && <TopicDetail key={t.id + String(t.updated_at)} t={t} onSave={saveCriteria} onAddSubtopic={addSubtopic} onRemoveSubtopic={removeSubtopic}
                            subtopicValue={subtopicName[t.id] || ''} onSubtopicChange={(v) => setSubtopicName({ ...subtopicName, [t.id]: v })}/>}
                        </div>;
                      })}
                      <button onClick={() => openModal({ type: 'topic', subjectId: s.id, unitId: u.id })} className='inline-flex items-center gap-1 pl-1 text-[11px] text-accent hover:underline'><Plus size={12}/> Konu Ekle</button>
                    </div>}
                  </div>;
                })}
                {unitCount === 0 && <p className='py-3 text-center text-xs text-muted'>Henüz ünite yok.</p>}
              </div>}
            </Card>;
          })}
        </div>}

      {showArchive && <Card title='Arşivlenen Konular' subtitle='Müfredat güncellemesiyle eşleşmeyen eski konular. İlerleme kaybolmaz; istediğin zaman geri yükleyebilirsin.'>
        {archivedCount === 0 ? <Empty title='Arşiv boş' description='Arşivlenmiş konu yok.'/> :
          <div className='max-h-[420px] space-y-2 overflow-y-auto'>
            {subjects.flatMap((s) => (s.archived_topics || []).map((t: any) => <div key={t.id} className='flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-white px-3 py-2'>
              <Archive size={13} className='text-slate-500'/>
              <span className='text-xs text-slate-600'>{t.name}</span>
              <Badge>{s.exam_type}</Badge>
              <span className='text-[10px] text-muted'>{s.name}</span>
              {t.status !== 'not_started' && <Badge tone='warn'>{statuses.find((x) => x.key === t.status)?.label || t.status}</Badge>}
              <button onClick={() => restoreTopic(t)} className='ml-auto inline-flex items-center gap-1 text-[11px] text-accent hover:underline'><ArchiveRestore size={12}/> Geri yükle</button>
            </div>))}
          </div>}
      </Card>}
    </div>

    <Modal open={!!modal} title={modal?.type === 'subject' ? 'Yeni Ders Ekle' : modal?.type === 'unit' ? 'Yeni Ünite Ekle' : 'Yeni Konu Ekle'} onClose={() => setModal(null)}>
      <div className='space-y-4'>
        <Field label={modal?.type === 'subject' ? 'Ders Adı' : modal?.type === 'unit' ? 'Ünite Adı' : 'Konu Adı'}>
          <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={modal?.type === 'subject' ? 'Matematik' : modal?.type === 'unit' ? '9. Sınıf – Sayılar' : 'Mantık'} autoFocus/>
        </Field>
        <Field label='Sınıf düzeyi (isteğe bağlı)' hint='Örn. 9, 10, 11, 12, 9-10, 11-12. YKS kapsamı ayrı alanda tutulur.'>
          <input className={inputCls} value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} placeholder='9-10'/>
        </Field>
        {modal?.type === 'subject' && <Field label='Vurgu Rengi'><input type='color' className='h-[42px] w-full rounded-lg border border-border bg-white p-1' value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })}/></Field>}
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setModal(null)}>Vazgeç</Btn><Btn onClick={save}>Kaydet</Btn></div>
    </Modal>
  </>;
}

function TopicDetail({ t, onSave, onAddSubtopic, onRemoveSubtopic, subtopicValue, onSubtopicChange }: {
  t: any; onSave: (t: any, c: any) => void; onAddSubtopic: (t: any) => void; onRemoveSubtopic: (st: any) => void;
  subtopicValue: string; onSubtopicChange: (v: string) => void;
}) {
  const [c, setC] = useState({
    video_required: !!t.video_required,
    auto_complete: !!t.auto_complete,
    question_target: Number(t.question_target || 0),
    questions_done: Number(t.questions_done || 0),
    review_required: !!t.review_required,
    review_done: !!t.review_done,
  });
  return <div className='space-y-3 border-t border-border/50 p-3'>
    <div className='flex flex-wrap gap-2 text-[10px]'>
      {t.grade && <Badge>{gradeLabel(t.grade)}</Badge>}
      {t.exam_type && <Badge tone='accent'>{t.exam_type}</Badge>}
      {t.video_total > 0 && <Badge tone='info'><Video size={10} className='mr-0.5'/>{t.video_watched}/{t.video_total} video izlendi</Badge>}
      <Badge tone={t.criteria_met ? 'success' : 'default'}>{t.criteria_met ? 'Kriterler tamam' : 'Kriterler eksik'}</Badge>
    </div>

    <div className='rounded-lg border border-border/50 bg-panel/60 p-2.5'>
      <p className='mb-2 flex items-center gap-1 text-[10px] uppercase tracking-widest text-slate-500'><HelpCircle size={11}/> Tamamlanma kriterleri</p>
      <div className='grid gap-2 sm:grid-cols-2'>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'><input type='checkbox' checked={c.video_required} onChange={(e) => setC({ ...c, video_required: e.target.checked })}/> Tüm videolar izlenmeli</label>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'><input type='checkbox' checked={c.auto_complete} onChange={(e) => setC({ ...c, auto_complete: e.target.checked })}/> Kriterlere göre otomatik tamamla</label>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'>Soru hedefi <input type='number' min={0} className='w-16 rounded border border-border bg-white px-1.5 py-1 text-[11px]' value={c.question_target} onChange={(e) => setC({ ...c, question_target: Math.max(0, Number(e.target.value)) })}/></label>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'>Çözülen <input type='number' min={0} className='w-16 rounded border border-border bg-white px-1.5 py-1 text-[11px]' value={c.questions_done} onChange={(e) => setC({ ...c, questions_done: Math.max(0, Number(e.target.value)) })}/></label>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'><input type='checkbox' checked={c.review_required} onChange={(e) => setC({ ...c, review_required: e.target.checked })}/> Tekrar gerekli</label>
        <label className='flex items-center gap-2 text-[11px] text-slate-600'><input type='checkbox' checked={c.review_done} onChange={(e) => setC({ ...c, review_done: e.target.checked })}/> Tekrar yapıldı</label>
      </div>
      <div className='mt-2 flex justify-end'><Btn size='sm' variant='secondary' onClick={() => onSave(t, c)}><Pencil size={12}/> Kriterleri Kaydet</Btn></div>
    </div>

    <div>
      <p className='mb-1.5 flex items-center gap-1 text-[10px] uppercase tracking-widest text-slate-500'><ListTree size={11}/> Alt konular</p>
      <div className='flex flex-wrap gap-1.5'>
        {(t.subtopics || []).map((st: any) => <span key={st.id} className='inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] text-slate-600'>{st.name}<button onClick={() => onRemoveSubtopic(st)} className='text-slate-500 hover:text-red-600'>×</button></span>)}
        {(t.subtopics || []).length === 0 && <span className='text-[10px] text-muted'>Alt konu yok.</span>}
      </div>
      <div className='mt-2 flex gap-2'>
        <input className='flex-1 rounded-md border border-border bg-white px-2 py-1 text-[11px] text-slate-800 outline-none focus:border-accent' placeholder='Yeni alt konu...' value={subtopicValue} onChange={(e) => onSubtopicChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onAddSubtopic(t); }}/>
        <button onClick={() => onAddSubtopic(t)} className='rounded-md border border-border px-2 text-[11px] text-slate-600 hover:bg-panel2'>Ekle</button>
      </div>
    </div>
  </div>;
}
