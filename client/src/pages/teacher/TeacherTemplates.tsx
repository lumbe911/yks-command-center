import { useCallback, useEffect, useState } from 'react';
import { get, post, put, del } from '../../api';
import { useConfirm, useToast } from '../../ui';
import { Plus, Trash2, Send, Pencil, BookmarkCheck, X } from 'lucide-react';
import { BigButton, EmptyBox, Panel, tInput } from './ui';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../../components/Attachments';

export default function TeacherTemplates() {
  const [items, setItems] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [due, setDue] = useState('');
  const [minutes, setMinutes] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [attachment, setAttachment] = useState<AttachmentDraft>({});
  const [materialId, setMaterialId] = useState('');
  const [assignFor, setAssignFor] = useState<any | null>(null);
  const [assignTargets, setAssignTargets] = useState<string[]>([]);
  const [assignDue, setAssignDue] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const [ts, gs, ms] = await Promise.all([get('/teacher/assignment-templates'), get('/groups'), get('/teacher/materials')]);
    setItems(ts); setGroups(gs); setMaterials(ms);
  }, []);
  useEffect(() => { load().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const resetForm = () => {
    setEditing(null); setTitle(''); setDescription(''); setDue(''); setMinutes(''); setPriority('medium');
    setAttachment({}); setMaterialId('');
  };

  const startEdit = (t: any) => {
    setEditing(t.id); setTitle(t.title); setDescription(t.description || '');
    setDue(t.due_at ? String(t.due_at).slice(0, 10) : '');
    setMinutes(t.target_minutes ? String(t.target_minutes) : '');
    setPriority(t.priority || 'medium'); setAttachment({}); setMaterialId('');
  };

  const save = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const body = {
        title: title.trim(), description: description.trim() || null, due_at: due || null,
        target_minutes: minutes ? Number(minutes) : null, priority,
        ...(materialId ? { material_id: materialId } : attachment),
      };
      if (editing) await put(`/teacher/assignment-templates/${editing}`, body);
      else await post('/teacher/assignment-templates', body);
      toast.push({ type: 'success', message: editing ? 'Şablon güncellendi' : 'Şablon kaydedildi' });
      resetForm(); await load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const remove = (t: any) => confirm(`"${t.title}" şablonu silinsin mi?`, 'Daha önce bu şablonla verilen ödevler etkilenmez.', async () => {
    try { await del('/teacher/assignment-templates/' + t.id); toast.push({ type: 'success', message: 'Şablon silindi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const assign = async () => {
    if (!assignFor || !assignTargets.length) return;
    setBusy(true);
    try {
      await post(`/teacher/assignment-templates/${assignFor.id}/assign`, {
        group_ids: assignTargets, due_at: assignDue || null,
      });
      toast.push({ type: 'success', message: `Şablon ${assignTargets.length} sınıfa ödev olarak verildi` });
      setAssignFor(null); setAssignTargets([]); setAssignDue('');
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  return <div className='space-y-6'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Ödev Şablonları</h1>
      <p className='mt-1 text-base text-slate-600'>Her hafta tekrar eden ödevleri bir kez kaydedin, istediğiniz sınıflara tek tıkla verin.</p></div>

    <Panel title={editing ? 'Şablonu Düzenle' : 'Yeni Ödev Şablonu'} description='Başlık, açıklama, son teslim ve PDF/link ekini şablonda saklayın.'>
      <div className='grid gap-4 md:grid-cols-2'>
        <label className='block md:col-span-2'><span className='mb-2 block text-sm font-semibold text-slate-900'>Şablon adı / ödev başlığı</span>
          <input className={tInput} value={title} onChange={(e) => setTitle(e.target.value)} placeholder='Örn. Haftalık TYT Matematik Konu Testi' /></label>
        <label className='block md:col-span-2'><span className='mb-2 block text-sm font-semibold text-slate-900'>Açıklama (isteğe bağlı)</span>
          <textarea rows={2} className={tInput} value={description} onChange={(e) => setDescription(e.target.value)} placeholder='Öğrencilere iletilecek ortak not' /></label>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Varsayılan son teslim</span>
          <input type='date' className={tInput} value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Hedef süre (dakika)</span>
          <input type='number' min={1} max={600} className={tInput} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder='Örn. 45' /></label>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Öncelik</span>
          <select className={tInput} value={priority} onChange={(e) => setPriority(e.target.value as any)}>
            <option value='low'>Düşük</option><option value='medium'>Orta</option><option value='high'>Yüksek</option>
          </select></label>
        <div className='md:col-span-2'><AttachmentField value={attachment} onChange={(v) => { setAttachment(v); setMaterialId(''); }}
          materials={materials} materialId={materialId} onMaterialChange={(mid) => { setMaterialId(mid); setAttachment({}); }} /></div>
      </div>
      <div className='mt-5 flex flex-wrap gap-3'>
        <BigButton primary onClick={save} disabled={busy || !title.trim()} icon={editing ? <Pencil size={17} /> : <Plus size={18} />}>
          {editing ? 'Değişiklikleri Kaydet' : 'Şablonu Kaydet'}
        </BigButton>
        {editing && <BigButton onClick={resetForm} icon={<X size={16} />}>Düzenlemeyi İptal Et</BigButton>}
      </div>
    </Panel>

    <Panel title='Kayıtlı Şablonlar' description={`${items.length} şablon`}>
      {items.length === 0 ? <EmptyBox title='Henüz şablon yok' help='Yukarıdan şablon oluşturabilir veya Ödevler sayfasında bir ödevi "Şablona Kaydet" ile dönüştürebilirsiniz.' /> :
        <div className='space-y-3'>
          {items.map((t) => <div key={t.id} className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-5'>
            <div className='flex flex-wrap items-start gap-3'>
              <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]'><BookmarkCheck size={20} /></span>
              <div className='min-w-0 flex-1'>
                <h3 className='text-[17px] font-bold text-slate-900'>{t.title}</h3>
                <p className='mt-1 text-sm text-muted'>
                  {t.due_at ? `Varsayılan son teslim: ${String(t.due_at).slice(0, 10)}` : 'Son teslim belirtilmemiş'}
                  {t.target_minutes ? ` • ${t.target_minutes} dk` : ''}
                  {t.priority === 'high' ? ' • Yüksek öncelik' : t.priority === 'low' ? ' • Düşük öncelik' : ''}
                </p>
                {t.description && <p className='mt-2 whitespace-pre-wrap text-sm text-slate-700'>{t.description}</p>}
                <AttachmentChip attachment={t.attachment} />
              </div>
              <div className='flex flex-wrap gap-2'>
                <BigButton primary onClick={() => { setAssignFor(t); setAssignTargets([]); setAssignDue(''); }} icon={<Send size={16} />}>Sınıflara Ata</BigButton>
                <BigButton onClick={() => startEdit(t)} icon={<Pencil size={15} />}>Düzenle</BigButton>
                <BigButton danger onClick={() => remove(t)} icon={<Trash2 size={15} />}>Sil</BigButton>
              </div>
            </div>
          </div>)}
        </div>}
    </Panel>

    {assignFor && <div className='fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4'>
      <div className='w-full max-w-lg rounded-2xl border border-[#93C5FD] bg-[#DBEAFE] p-6 shadow-xl'>
        <div className='flex items-start justify-between gap-3'>
          <div><h2 className='text-lg font-bold text-slate-900'>Şablonu Sınıflara Ata</h2>
            <p className='mt-1 text-sm text-slate-700'>{assignFor.title}</p></div>
          <button onClick={() => setAssignFor(null)} className='text-slate-600 hover:text-slate-900'><X size={18} /></button>
        </div>
        <div className='mt-4'>
          <div className='mb-2 flex items-center gap-3'>
            <span className='text-sm font-semibold text-slate-900'>Hedef sınıflar</span>
            <button type='button' onClick={() => setAssignTargets(groups.map((g) => g.id))} className='text-xs font-semibold text-[#1D4ED8] hover:underline'>Tümünü Seç</button>
          </div>
          <div className='flex flex-wrap gap-2'>
            {groups.map((g) => <label key={g.id}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${assignTargets.includes(g.id) ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]' : 'border-[#CBD5E1] bg-white text-slate-700'}`}>
              <input type='checkbox' checked={assignTargets.includes(g.id)} onChange={() => setAssignTargets((p) => p.includes(g.id) ? p.filter((x) => x !== g.id) : [...p, g.id])} className='h-4 w-4 accent-[#2563EB]' />
              {g.name}
            </label>)}
          </div>
          <label className='mt-4 block'><span className='mb-1.5 block text-sm font-semibold text-slate-900'>Bu seferki son teslim (boşsa şablonun tarihi)</span>
            <input type='date' className={tInput} value={assignDue} onChange={(e) => setAssignDue(e.target.value)} /></label>
        </div>
        <div className='mt-5 flex flex-wrap gap-3'>
          <BigButton primary onClick={assign} disabled={busy || !assignTargets.length} icon={<Send size={16} />}>{assignTargets.length} Sınıfa Ödev Ver</BigButton>
          <BigButton onClick={() => setAssignFor(null)}>Vazgeç</BigButton>
        </div>
      </div>
    </div>}
  </div>;
}
