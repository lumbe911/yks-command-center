import { useCallback, useEffect, useState } from 'react';
import { get, post, patch, put, del, todayStr } from '../../api';
import { Modal, useConfirm, useToast } from '../../ui';
import { Plus, Trash2, Bell, Copy, CalendarClock, Check, BookmarkPlus } from 'lucide-react';
import { Bar, BigButton, EmptyBox, Panel, tInput } from './ui';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../../components/Attachments';

export default function TeacherAssignments() {
  const [items, setItems] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [due, setDue] = useState(todayStr());
  const [groupId, setGroupId] = useState('');
  const [attachment, setAttachment] = useState<AttachmentDraft>({});
  const [materials, setMaterials] = useState<any[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [grades, setGrades] = useState<Record<string, { grade: string; feedback: string }>>({});
  const [dueEdit, setDueEdit] = useState<Record<string, string>>({});
  const [copyFor, setCopyFor] = useState<any | null>(null);
  const [copyTargets, setCopyTargets] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const [as, gs, ms] = await Promise.all([get('/assignments'), get('/groups'), get('/teacher/materials')]);
    setItems(as); setGroups(gs); setMaterials(ms);
    setGroupId((prev) => prev || gs[0]?.id || '');
  }, []);
  useEffect(() => { load().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const run = async (fn: () => Promise<any>, msg?: string) => {
    setBusy(true);
    try { await fn(); if (msg) toast.push({ type: 'success', message: msg }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const create = () => run(async () => {
    if (!title.trim() || !groupId) return;
    await post(`/groups/${groupId}/assignments`, { title: title.trim(), description: description.trim() || null, due_at: due || null, ...(materialId ? { material_id: materialId } : attachment) });
    setTitle(''); setDescription(''); setAttachment({}); setMaterialId('');
  }, 'Ödev oluşturuldu ve sınıfa verildi');

  const setSub = (sub: any, body: any) => run(() => patch('/submissions/' + sub.id, body), 'Ödev durumu güncellendi');
  const saveGrade = (sub: any) => {
    const g = grades[sub.id] || { grade: sub.grade == null ? '' : String(sub.grade), feedback: sub.feedback || '' };
    return run(() => patch('/submissions/' + sub.id, {
      grade: g.grade === '' ? null : Number(g.grade),
      feedback: g.feedback.trim() || null,
    }), 'Not ve geri bildirim kaydedildi');
  };
  const saveDue = (a: any) => run(() => put('/assignments/' + a.id, { due_at: dueEdit[a.id] || null }), 'Son teslim tarihi güncellendi');
  const remind = (a: any) => run(() => post(`/teacher/assignments/${a.id}/remind`, {}), 'Bekleyen öğrencilere sınıfta hatırlatma paylaşıldı');
  const copy = async () => {
    if (!copyFor || !copyTargets.length) return;
    await run(() => post(`/teacher/assignments/${copyFor.id}/copy`, { group_ids: copyTargets }), `${copyTargets.length} sınıfa kopyalandı`);
    setCopyFor(null); setCopyTargets([]);
  };
  const remove = (a: any) => confirm(`"${a.title}" ödevi silinsin mi?`, 'Teslim kayıtları da silinir.', async () => {
    try { await del('/assignments/' + a.id); toast.push({ type: 'success', message: 'Ödev silindi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  return <div className='space-y-6'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Ödevler</h1>
      <p className='mt-1 text-base text-slate-600'>Ödev verin, teslimleri değerlendirin ve öğrencilerin durumunu görün.</p></div>

    <Panel title='Yeni Ödev Ver' description='Sınıfı seçin, ödevi yazın ve teslim tarihini belirleyin.'>
      <div className='grid gap-4 md:grid-cols-2'>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Sınıf</span>
          <select className={tInput} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {groups.length === 0 && <option value=''>Önce sınıf oluşturun</option>}
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select></label>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Ödev başlığı</span>
          <input className={tInput} value={title} onChange={(e) => setTitle(e.target.value)} placeholder='Örn. Türev konu testi' /></label>
        <label className='block md:col-span-2'><span className='mb-2 block text-sm font-semibold text-slate-900'>Açıklama (isteğe bağlı)</span>
          <textarea rows={2} className={tInput} value={description} onChange={(e) => setDescription(e.target.value)} placeholder='Öğrencilere iletmek istediğiniz not' /></label>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Son teslim tarihi</span>
          <input type='date' className={tInput} value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <div className='md:col-span-2'><AttachmentField value={attachment} onChange={(v) => { setAttachment(v); setMaterialId(''); }}
          materials={materials} materialId={materialId} onMaterialChange={(mid) => { setMaterialId(mid); setAttachment({}); }} /></div>
      </div>
      <div className='mt-5'><BigButton primary onClick={create} disabled={busy || !title.trim() || !groupId} icon={<Plus size={19} />}>Ödevi Oluştur ve Sınıfa Ver</BigButton></div>
    </Panel>

    <Panel title='Verilen Ödevler' description={`${items.length} ödev`} action={<div className='flex flex-wrap gap-2'>
      {([['all', 'Tümü'], ['pending', 'Teslim Bekleyenler'], ['done', 'Tamamlananlar']] as const).map(([k, label]) =>
        <BigButton key={k} onClick={() => setFilter(k)} className={filter === k ? '!bg-[#2563EB] !text-white' : ''}>{label}</BigButton>)}
    </div>}>
      {items.length === 0 ? <EmptyBox title='Henüz ödev verilmemiş' help='Yukarıdaki formu doldurarak ilk ödevinizi oluşturabilirsiniz.' /> :
        <div className='space-y-4'>
          {items.map((a: any) => {
            const allSubs: any[] = a.submissions || [];
            const done = allSubs.filter((s) => s.status === 'done' || s.status === 'late').length;
            const pending = allSubs.filter((s) => s.status === 'assigned' || s.status === 'accepted').length;
            if (filter === 'pending' && pending === 0) return null;
            if (filter === 'done' && done === 0) return null;
            const subs = filter === 'pending' ? allSubs.filter((s) => s.status === 'assigned' || s.status === 'accepted')
              : filter === 'done' ? allSubs.filter((s) => s.status === 'done' || s.status === 'late') : allSubs;
            const isOpen = !!open[a.id] || filter !== 'all';
            return <div key={a.id} className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-5'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div>
                  <h3 className='text-[17px] font-bold text-slate-900'>{a.title}</h3>
                  <p className='mt-1 text-sm text-slate-600'>{groups.find((g) => g.id === a.group_id)?.name || 'Sınıf'}{a.due_at ? ` • Son teslim: ${a.due_at}` : ''} • {done}/{allSubs.length} öğrenci tamamladı{pending ? `, ${pending} bekliyor` : ''}</p>
                  <AttachmentChip attachment={a.attachment} />
                </div>
                <div className='flex flex-wrap gap-2'>
                  <BigButton onClick={() => setOpen({ ...open, [a.id]: !isOpen })}>{isOpen ? 'Öğrencileri Gizle' : 'Öğrenci Durumlarını Gör'}</BigButton>
                  {pending > 0 && <BigButton onClick={() => remind(a)} disabled={busy} icon={<Bell size={16} />}>Bekleyenlere Hatırlat</BigButton>}
                  <BigButton onClick={() => { setCopyFor(a); setCopyTargets([]); }} icon={<Copy size={16} />}>Sınıfa Kopyala</BigButton>
                  <BigButton onClick={() => run(() => post('/teacher/assignment-templates', { from_assignment_id: a.id }), 'Ödev şablona kaydedildi')} icon={<BookmarkPlus size={16} />}>Şablona Kaydet</BigButton>
                  <BigButton danger onClick={() => remove(a)} icon={<Trash2 size={16} />}>Ödevi Sil</BigButton>
                </div>
              </div>
              <div className='mt-4'><Bar value={a.stats?.pct ?? 0} label='Tamamlanma oranı' /></div>
              {isOpen && <div className='mt-4 space-y-2 border-t border-border pt-4'>
                {a.description && <p className='mb-2 text-sm text-slate-600'>{a.description}</p>}
                <div className='flex flex-wrap items-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3'>
                  <span className='text-sm font-semibold text-slate-900'>Son teslimi değiştir:</span>
                  <input type='date' className={tInput + ' !w-auto !py-2'} value={dueEdit[a.id] ?? a.due_at ?? ''} onChange={(e) => setDueEdit({ ...dueEdit, [a.id]: e.target.value })} />
                  <BigButton onClick={() => saveDue(a)} disabled={busy} icon={<CalendarClock size={16} />}>Kaydet</BigButton>
                </div>
                {subs.length === 0 ? <p className='text-sm text-muted'>Bu filtrede öğrenci yok.</p> : subs.map((s: any) => {
                  const g = grades[s.id] || { grade: s.grade == null ? '' : String(s.grade), feedback: s.feedback || '' };
                  return <div key={s.id} className='space-y-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3'>
                    <div className='flex flex-wrap items-center gap-3'>
                      <span className='min-w-0 flex-1 text-[15px] font-semibold text-slate-900'>{s.student_name}</span>
                      <span className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${s.status === 'done' || s.status === 'late' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {s.status === 'done' ? 'Tamamlandı' : s.status === 'late' ? 'Geç tamamlandı' : s.status === 'accepted' ? 'Kabul edildi' : 'Bekliyor'}
                      </span>
                      {s.status === 'accepted' && <BigButton primary onClick={() => setSub(s, { status: 'done' })}>Tamamlandı İşaretle</BigButton>}
                    </div>
                    <div className='flex flex-wrap items-center gap-2'>
                      <input type='number' min={0} max={100} placeholder='Puan' className={tInput + ' !w-28 !py-2'}
                        value={g.grade} onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, grade: e.target.value } })} />
                      <input placeholder='Geri bildirim yazın...' className={tInput + ' !w-auto min-w-[220px] flex-1 !py-2'}
                        value={g.feedback} onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, feedback: e.target.value } })} />
                      <BigButton onClick={() => saveGrade(s)} disabled={busy} icon={<Check size={16} />}>Notu Kaydet</BigButton>
                    </div>
                  </div>;
                })}
              </div>}
            </div>;
          })}
        </div>}
    </Panel>

    <Modal open={!!copyFor} title='Ödevi Sınıflara Kopyala' onClose={() => setCopyFor(null)}>
      <p className='text-[15px] text-slate-600'>"{copyFor?.title}" ödevi seçili sınıflara aynı ekle birlikte kopyalanır.</p>
      <div className='mt-4 space-y-2'>
        {groups.filter((g) => g.id !== copyFor?.group_id).map((g) => <label key={g.id} className='flex min-h-[44px] items-center gap-3 rounded-xl border border-border bg-[#EFF6FF] px-4 text-[15px] text-slate-900'>
          <input type='checkbox' className='h-5 w-5 accent-[#2563EB]' checked={copyTargets.includes(g.id)}
            onChange={(e) => setCopyTargets(e.target.checked ? [...copyTargets, g.id] : copyTargets.filter((x) => x !== g.id))} />
          {g.name}
        </label>)}
        {groups.length <= 1 && <p className='text-sm text-muted'>Kopyalanacak başka sınıf yok.</p>}
      </div>
      <div className='mt-6 flex justify-end gap-3'>
        <BigButton onClick={() => setCopyFor(null)}>Vazgeç</BigButton>
        <BigButton primary onClick={copy} disabled={!copyTargets.length || busy} icon={<Copy size={17} />}>Seçili Sınıflara Kopyala</BigButton>
      </div>
    </Modal>
  </div>;
}
