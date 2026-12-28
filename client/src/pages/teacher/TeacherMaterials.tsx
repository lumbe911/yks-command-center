import { useCallback, useEffect, useState } from 'react';
import { get, post, del } from '../../api';
import { useConfirm, useToast } from '../../ui';
import { Plus, Trash2, FolderOpen } from 'lucide-react';
import { BigButton, EmptyBox, Panel, tInput } from './ui';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../../components/Attachments';

export default function TeacherMaterials() {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [attachment, setAttachment] = useState<AttachmentDraft>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => setItems(await get('/teacher/materials')), []);
  useEffect(() => { load().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const create = async () => {
    if (!title.trim() || (!attachment.attachment_file && !attachment.attachment_url)) return;
    setBusy(true);
    try {
      await post('/teacher/materials', { title: title.trim(), ...attachment });
      setTitle(''); setAttachment({});
      toast.push({ type: 'success', message: 'Materyal kütüphaneye eklendi' });
      await load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const remove = (m: any) => confirm(`"${m.title}" materyali silinsin mi?`, 'Kütüphaneden kaldırılır; daha önce paylaşılan ödev/duyurular etkilenmez.', async () => {
    try { await del('/teacher/materials/' + m.id); toast.push({ type: 'success', message: 'Materyal silindi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  return <div className='space-y-6'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Materyal Kütüphanesi</h1>
      <p className='mt-1 text-base text-slate-600'>PDF ve bağlantılarınızı bir kez kaydedin; ödev, duyuru ve sohbetlerde yeniden kullanın.</p></div>

    <Panel title='Yeni Materyal Ekle' description='Bir başlık verin ve PDF yükleyin veya bağlantı ekleyin.'>
      <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Materyal adı</span>
        <input className={tInput} value={title} onChange={(e) => setTitle(e.target.value)} placeholder='Örn. Türev Konu Testi PDF' /></label>
      <div className='mt-4'><AttachmentField value={attachment} onChange={setAttachment} /></div>
      <div className='mt-5'><BigButton primary onClick={create} disabled={busy || !title.trim() || (!attachment.attachment_file && !attachment.attachment_url)} icon={<Plus size={19} />}>Kütüphaneye Kaydet</BigButton></div>
    </Panel>

    <Panel title='Kayıtlı Materyaller' description={`${items.length} materyal`}>
      {items.length === 0 ? <EmptyBox title='Kütüphane boş' help='Yukarıdan bir PDF veya bağlantı ekleyerek başlayabilirsiniz.' /> :
        <div className='space-y-3'>
          {items.map((m: any) => <div key={m.id} className='flex flex-wrap items-start gap-3 rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-5'>
            <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]'><FolderOpen size={20} /></span>
            <div className='min-w-0 flex-1'>
              <h3 className='text-[17px] font-bold text-slate-900'>{m.title}</h3>
              <p className='mt-1 text-sm text-muted'>{new Date(m.created_at).toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
              <AttachmentChip attachment={m.attachment} />
            </div>
            <BigButton danger onClick={() => remove(m)} icon={<Trash2 size={16} />}>Sil</BigButton>
          </div>)}
        </div>}
    </Panel>
  </div>;
}
