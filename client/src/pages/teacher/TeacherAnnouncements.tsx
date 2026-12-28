import { useCallback, useEffect, useState } from 'react';
import { get, post, del } from '../../api';
import { useConfirm, useToast } from '../../ui';
import { Megaphone, Trash2, Pin, CalendarClock, Send, CheckSquare } from 'lucide-react';
import { BigButton, EmptyBox, Panel, tInput } from './ui';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../../components/Attachments';

const groupLabel = (groups: any[], ids: string[]) => ids.map((gid) => groups.find((g) => g.id === gid)?.name).filter(Boolean).join(', ') || 'Sınıf';

export default function TeacherAnnouncements() {
  const [groups, setGroups] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [scheduled, setScheduled] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState('');
  const [attachment, setAttachment] = useState<AttachmentDraft>({});
  const [materials, setMaterials] = useState<any[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [pin, setPin] = useState(true);
  const [mode, setMode] = useState<'now' | 'later'>('now');
  const [sendAt, setSendAt] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const [r, ms, sc]: any[] = await Promise.all([get('/teacher/announcements'), get('/teacher/materials'), get('/teacher/scheduled')]);
    setGroups(r.groups || []); setPosts(r.posts || []); setMaterials(ms); setScheduled(sc || []);
    setSelected((prev) => prev.length ? prev : (r.groups?.[0]?.id ? [r.groups[0].id] : []));
  }, []);
  useEffect(() => { load().catch((e: any) => toast.push({ type: 'error', message: e.message })); }, [load]);

  const hasAttach = !!(attachment.attachment_file || attachment.attachment_url || materialId);
  const toggleGroup = (gid: string) => setSelected((prev) => prev.includes(gid) ? prev.filter((x) => x !== gid) : [...prev, gid]);

  const create = async () => {
    if ((!content.trim() && !hasAttach) || selected.length === 0) return;
    let sendAtIso: string | undefined;
    if (mode === 'later') {
      if (!sendAt || Number.isNaN(new Date(sendAt).getTime())) { toast.push({ type: 'error', message: 'Geçerli bir gönderim tarihi ve saati seçin' }); return; }
      sendAtIso = new Date(sendAt).toISOString();
    }
    setBusy(true);
    try {
      const extra = materialId ? { material_id: materialId } : attachment;
      if (mode === 'later') {
        await post('/teacher/scheduled', { group_ids: selected, content: content.trim(), send_at: sendAtIso, pinned: pin, ...extra });
        toast.push({ type: 'success', message: `Duyuru ${selected.length} sınıf için planlandı` });
      } else if (selected.length === 1) {
        await post('/teacher/announcements', { group_id: selected[0], content: content.trim(), pinned: pin, ...extra });
        toast.push({ type: 'success', message: 'Duyuru sınıfla paylaşıldı' });
      } else {
        await post('/teacher/scheduled', { group_ids: selected, content: content.trim(), send_at: new Date().toISOString(), pinned: pin, ...extra });
        toast.push({ type: 'success', message: `Duyuru ${selected.length} sınıfa toplu gönderildi` });
      }
      setContent(''); setAttachment({}); setMaterialId(''); setSendAt('');
      await load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const sendNow = async (s: any) => {
    try { await post(`/teacher/scheduled/${s.id}/send-now`, {}); toast.push({ type: 'success', message: 'Planlı duyuru şimdi paylaşıldı' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const removeScheduled = (s: any) => confirm('Planlanan duyuru iptal edilsin mi?', 'Henüz gönderilmediyse sınıflara paylaşılmaz.', async () => {
    try { await del('/teacher/scheduled/' + s.id); toast.push({ type: 'success', message: 'Planlı duyuru iptal edildi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const removePost = (p: any) => confirm('Bu duyuru silinsin mi?', 'Sınıf sohbetinden de kaldırılır.', async () => {
    try { await del('/posts/' + p.id); toast.push({ type: 'success', message: 'Duyuru silindi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  return <div className='space-y-6'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Duyurular</h1>
      <p className='mt-1 text-base text-slate-600'>Birden fazla sınıfa toplu duyuru gönderin veya istediğiniz tarih/saat için planlayın.</p></div>

    <Panel title='Yeni Duyuru Paylaş' description='Hedef sınıfları seçin, mesajınızı yazın ve hemen gönderin veya planlayın.'>
      <div>
        <div className='mb-2 flex flex-wrap items-center gap-3'>
          <span className='text-sm font-semibold text-slate-900'>Hedef sınıflar</span>
          <button type='button' onClick={() => setSelected(groups.map((g) => g.id))}
            className='inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]'>
            <CheckSquare size={13} /> Tümünü Seç
          </button>
          {selected.length > 0 && <button type='button' onClick={() => setSelected([])} className='text-xs font-medium text-slate-600 hover:underline'>Seçimi temizle</button>}
        </div>
        {groups.length === 0 ? <p className='text-sm text-muted'>Önce sınıf oluşturun.</p> :
          <div className='flex flex-wrap gap-2'>
            {groups.map((g) => <label key={g.id}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium ${selected.includes(g.id) ? 'border-[#93C5FD] bg-[#DBEAFE] text-[#1D4ED8]' : 'border-[#CBD5E1] bg-[#F8FAFF] text-slate-700'}`}>
              <input type='checkbox' checked={selected.includes(g.id)} onChange={() => toggleGroup(g.id)} className='h-4 w-4 accent-[#2563EB]' />
              {g.name}
            </label>)}
          </div>}
      </div>

      <label className='mt-4 block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Duyuru metni</span>
        <textarea rows={3} className={tInput} value={content} onChange={(e) => setContent(e.target.value)} placeholder='Örn. Yarınki deneme için 20:00’de buluşuyoruz.' /></label>

      <div className='mt-4'><AttachmentField value={attachment} onChange={(v) => { setAttachment(v); setMaterialId(''); }}
        materials={materials} materialId={materialId} onMaterialChange={(mid) => { setMaterialId(mid); setAttachment({}); }} /></div>

      <div className='mt-4 rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-4'>
        <div className='flex flex-wrap items-center gap-3'>
          <span className='text-sm font-semibold text-slate-900'>Gönderim zamanı</span>
          <button type='button' onClick={() => setMode('now')} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === 'now' ? 'bg-[#2563EB] text-white' : 'border border-[#CBD5E1] bg-white text-slate-700'}`}>Hemen Gönder</button>
          <button type='button' onClick={() => setMode('later')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === 'later' ? 'bg-[#2563EB] text-white' : 'border border-[#CBD5E1] bg-white text-slate-700'}`}><CalendarClock size={15} /> Tarih/Saat Planla</button>
        </div>
        {mode === 'later' && <label className='mt-3 block'><span className='mb-1.5 block text-xs font-semibold text-slate-700'>Gönderilecek tarih ve saat</span>
          <input type='datetime-local' className={tInput} value={sendAt} onChange={(e) => setSendAt(e.target.value)} /></label>}
      </div>

      <label className='mt-4 flex items-center gap-3 text-[15px] text-slate-700'>
        <input type='checkbox' checked={pin} onChange={(e) => setPin(e.target.checked)} className='h-5 w-5 accent-[#2563EB]' />
        Duyuruyu sınıf sohbetinde üste sabitle
      </label>
      <div className='mt-5'><BigButton primary onClick={create}
        disabled={busy || (!content.trim() && !hasAttach) || selected.length === 0 || (mode === 'later' && !sendAt)}
        icon={mode === 'later' ? <CalendarClock size={18} /> : <Megaphone size={18} />}>
        {mode === 'later' ? 'Duyuruyu Planla' : selected.length > 1 ? `${selected.length} Sınıfa Toplu Gönder` : 'Duyuruyu Paylaş'}
      </BigButton></div>
    </Panel>

    <Panel title='Planlanan Duyurular' description={`${scheduled.length} kayıt`}>
      {scheduled.length === 0 ? <EmptyBox title='Planlı duyuru yok' help='Yukarıdan tarih/saat seçerek gelecek bir duyuru planlayabilirsiniz.' /> :
        <div className='space-y-3'>
          {scheduled.map((s) => <div key={s.id} className='rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] p-5'>
            <div className='flex flex-wrap items-center gap-3 text-sm text-slate-600'>
              <span className={`rounded-lg px-3 py-1 font-semibold ${s.status === 'sent' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#EFF6FF] text-[#1E40AF]'}`}>
                {s.status === 'sent' ? 'Gönderildi' : 'Bekliyor'}
              </span>
              <span className='inline-flex items-center gap-1 font-semibold text-[#1D4ED8]'><CalendarClock size={14} />
                {new Date(s.send_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
              <span>{groupLabel(groups, s.group_ids)}</span>
              {s.status === 'pending' && <div className='ml-auto flex items-center gap-2'>
                <button onClick={() => sendNow(s)} className='inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#DBEAFE] px-3 py-1.5 text-sm font-medium text-[#1D4ED8] hover:bg-[#BFDBFE]'><Send size={14} /> Şimdi Gönder</button>
                <button onClick={() => removeScheduled(s)} className='inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50'><Trash2 size={14} /> İptal</button>
              </div>}
            </div>
            {s.content && <p className='mt-3 whitespace-pre-wrap text-[16px] text-slate-900'>{s.content}</p>}
            <AttachmentChip attachment={s.attachment} />
          </div>)}
        </div>}
    </Panel>

    <Panel title='Önceki Duyurular' description={`${posts.length} duyuru`}>
      {posts.length === 0 ? <EmptyBox title='Henüz duyuru paylaşılmadı' help='Yukarıdaki alanı kullanarak ilk duyurunuzu paylaşabilirsiniz.' /> :
        <div className='space-y-3'>
          {posts.map((p) => <div key={p.id} className='rounded-xl border border-border bg-[#F8FAFF] p-5'>
            <div className='flex flex-wrap items-center gap-3 text-sm text-slate-600'>
              <span className='rounded-lg bg-[#DBEAFE] px-3 py-1 font-semibold text-[#1D4ED8]'>{p.group_name}</span>
              {Number(p.pinned) === 1 && <span className='inline-flex items-center gap-1 font-semibold text-[#1D4ED8]'><Pin size={14} /> Sabitlenmiş</span>}
              <span>{new Date(p.created_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              <button onClick={() => removePost(p)} className='ml-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-[#EFF6FF] px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50'>
                <Trash2 size={14} /> Duyuruyu Sil
              </button>
            </div>
            {p.content && <p className='mt-3 whitespace-pre-wrap text-[16px] text-slate-900'>{p.content}</p>}
            <AttachmentChip attachment={p.attachment} />
          </div>)}
        </div>}
    </Panel>
  </div>;
}
