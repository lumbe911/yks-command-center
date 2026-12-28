import { useEffect, useRef, useState } from 'react';
import { del, get, patch, post, put } from '../../api';
import { Modal, useToast } from '../../ui';
import { BigButton, Panel, tInput } from './ui';
import { Lock, Unlock, Pin, Trash2, Paperclip, X } from 'lucide-react';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../../components/Attachments';

export default function TeacherChat({ detail, onReload }: { detail: any; onReload: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<AttachmentDraft>({});
  const [materials, setMaterials] = useState<any[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [showAttach, setShowAttach] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonOpen, setReasonOpen] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const chat = detail?.chat || {};
  const posts: any[] = [...(detail?.posts || [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const gid = detail?.group?.id;

  useEffect(() => { if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [posts.length, gid]);
  useEffect(() => { get('/teacher/materials').then(setMaterials).catch(() => {}); }, []);

  const run = async (fn: () => Promise<any>, msg?: string) => {
    try { await fn(); if (msg) toast.push({ type: 'success', message: msg }); await onReload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };
  const hasAttach = !!(attachment.attachment_file || attachment.attachment_url || materialId);
  const send = () => {
    if (!text.trim() && !hasAttach) return;
    const content = text.trim();
    const payload = { content, ...(materialId ? { material_id: materialId } : attachment) };
    setText(''); setAttachment({}); setMaterialId(''); setShowAttach(false);
    run(() => post(`/groups/${gid}/posts`, payload), hasAttach ? 'PDF / bağlantı sınıfa gönderildi' : undefined);
  };
  const closeChat = () => run(async () => {
    await put(`/groups/${gid}`, { chat_enabled: false, chat_closed_reason: reason.trim() });
    setReasonOpen(false); setReason('');
  }, 'Öğrenciler için sohbet kapatıldı');
  const openChat = () => run(() => put(`/groups/${gid}`, { chat_enabled: true }), 'Sohbet yeniden açıldı');
  const toggleStudentPosts = (v: boolean) => run(() => put(`/groups/${gid}`, { allow_student_posts: v }), v ? 'Öğrenci yazması açıldı' : 'Öğrenci yazması kapatıldı');
  const togglePin = (p: any) => run(() => patch(`/posts/${p.id}/pin`, { pinned: !p.pinned }));
  const remove = (p: any) => run(() => del(`/posts/${p.id}`), 'Mesaj silindi');

  return <Panel title='Sınıf Sohbeti' description='Sınıfla mesajlaş, duyuru yap veya sohbeti kapat.' action={<div className='flex flex-wrap gap-2'>
    <BigButton onClick={() => toggleStudentPosts(!chat.allowStudentPosts)}>
      {chat.allowStudentPosts ? 'Öğrenci Yazmasını Kapat' : 'Öğrenci Yazmasını Aç'}
    </BigButton>
    {chat.enabled ? <BigButton onClick={() => { setReason(''); setReasonOpen(true); }} icon={<Lock size={17} />}>Sohbeti Kapat</BigButton>
      : <BigButton primary onClick={openChat} icon={<Unlock size={17} />}>Sohbeti Yeniden Aç</BigButton>}
  </div>}>
    {chat.enabled === false && <div className='mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[15px] text-amber-900'>
      <p className='font-semibold'>Sohbet öğrencilere kapalı</p>
      <p className='mt-1'>Neden: {chat.closedReason || 'Öğretmen tarafından kapatıldı'}. Eski mesajlar görünmeye devam eder; siz mesaj yazmaya devam edebilirsiniz.</p>
    </div>}

    <div ref={scroll} className='max-h-80 space-y-2 overflow-y-auto pr-1'>
      {posts.length === 0 ? <p className='py-8 text-center text-[15px] text-muted'>Henüz mesaj yok. Aşağıya ilk mesajını yazabilirsin.</p> : posts.map((p) => <div key={p.id} className={`rounded-xl border p-4 ${Number(p.pinned) === 1 ? 'border-[#93C5FD] bg-[#DBEAFE]' : 'border-border bg-[#F8FAFF]'}`}>
        <div className='flex flex-wrap items-center gap-2 text-sm text-slate-600'>
          <span className='font-semibold text-slate-900'>{p.author_name}</span>
          <span className='rounded-full bg-[#DBEAFE] px-2 py-0.5 text-xs text-[#1D4ED8]'>{p.author_role === 'teacher' ? 'Öğretmen' : 'Öğrenci'}</span>
          {Number(p.pinned) === 1 && <span className='text-xs font-semibold text-[#1D4ED8]'>• Sabitlenmiş</span>}
          <span className='ml-auto text-xs text-muted'>{new Date(p.created_at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        {p.content && <p className='mt-2 whitespace-pre-wrap text-[15px] text-slate-900'>{p.content}</p>}
        <AttachmentChip attachment={p.attachment} />
        <div className='mt-3 flex flex-wrap gap-2'>
          <button onClick={() => togglePin(p)} className='inline-flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-sm font-medium text-[#1D4ED8] hover:bg-[#DBEAFE]'>
            <Pin size={14} /> {Number(p.pinned) === 1 ? 'Sabitlemeyi Kaldır' : 'Mesajı Sabitle'}
          </button>
          <button onClick={() => remove(p)} className='inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-[#EFF6FF] px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50'>
            <Trash2 size={14} /> Mesajı Sil
          </button>
        </div>
      </div>)}
    </div>

    {showAttach && <div className='mt-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4'>
      <div className='mb-2 flex items-center justify-between'>
        <p className='text-sm font-semibold text-slate-900'>Sınıfa PDF veya bağlantı gönder</p>
        <button onClick={() => { setShowAttach(false); setAttachment({}); }} className='text-muted hover:text-slate-900'><X size={16} /></button>
      </div>
      <AttachmentField value={attachment} onChange={(v) => { setAttachment(v); setMaterialId(''); }}
        materials={materials} materialId={materialId} onMaterialChange={(mid) => { setMaterialId(mid); setAttachment({}); }} />
    </div>}
    <div className='mt-4 flex flex-col gap-3 sm:flex-row'>
      <button type='button' onClick={() => setShowAttach((v) => !v)} title='PDF veya bağlantı ekle'
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-[15px] font-semibold ${hasAttach || showAttach ? 'border-[#2563EB] bg-[#DBEAFE] text-[#1D4ED8]' : 'border-border bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'}`}>
        <Paperclip size={18} /> {hasAttach ? 'Ek Eklendi' : 'PDF / Link Ekle'}
      </button>
      <input className={tInput + ' flex-1'} placeholder='Sınıfa mesaj yazın...' value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
      <BigButton primary onClick={send} disabled={!text.trim() && !hasAttach}>Mesajı Gönder</BigButton>
    </div>

    <Modal open={reasonOpen} title='Sohbeti Kapat' onClose={() => setReasonOpen(false)}>
      <p className='text-[15px] leading-relaxed text-slate-600'>Öğrenciler yeni mesaj yazamaz; geçmiş mesajları okumaya devam eder. Siz mesaj yazabilirsiniz.</p>
      <label className='mt-4 block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Kapatılma nedeni (öğrencilere gösterilir)</span>
        <textarea rows={2} className={tInput} value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Örn. Sınav haftası sessiz çalışma' autoFocus /></label>
      <div className='mt-6 flex justify-end gap-3'>
        <BigButton onClick={() => setReasonOpen(false)}>Vazgeç</BigButton>
        <BigButton primary onClick={closeChat} icon={<Lock size={17} />}>Sohbeti Kapat</BigButton>
      </div>
    </Modal>
  </Panel>;
}
