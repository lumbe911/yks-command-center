import { useEffect, useState } from 'react';
import { get, post, put } from '../../api';
import { Modal, useToast } from '../../ui';
import { Lock, Unlock } from 'lucide-react';
import { BigButton, Panel, tInput } from './ui';

export default function TeacherSettings() {
  const [me, setMe] = useState<any>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [gid, setGid] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [reason, setReason] = useState('');
  const [reasonOpen, setReasonOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const loadDetail = async (id: string) => { if (id) setDetail(await get('/groups/' + id)); else setDetail(null); };
  useEffect(() => {
    get('/auth/me').then((r: any) => setMe(r.user)).catch(() => {});
    get('/groups').then((gs: any[]) => { setGroups(gs); if (gs[0]) { setGid(gs[0].id); loadDetail(gs[0].id); } }).catch(() => {});
  }, []);

  const run = async (fn: () => Promise<any>, msg: string) => {
    setBusy(true);
    try { await fn(); toast.push({ type: 'success', message: msg }); await loadDetail(gid); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };
  const changePassword = async () => {
    setBusy(true);
    try {
      await post('/auth/password', { current_password: oldPw, new_password: newPw });
      setOldPw(''); setNewPw(''); toast.push({ type: 'success', message: 'Şifreniz güncellendi' });
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };
  const closeChat = () => run(() => put(`/groups/${gid}`, { chat_enabled: false, chat_closed_reason: reason.trim() }), 'Sınıf sohbeti öğrencilere kapatıldı').then(() => { setReasonOpen(false); setReason(''); });
  const openChat = () => run(() => put(`/groups/${gid}`, { chat_enabled: true }), 'Sınıf sohbeti yeniden açıldı');
  const toggleStudentPosts = (v: boolean) => run(() => put(`/groups/${gid}`, { allow_student_posts: v }), v ? 'Öğrenci yazması açıldı' : 'Öğrenci yazması kapatıldı');

  const chat = detail?.chat || {};
  return <div className='space-y-6 max-w-3xl'>
    <div><h1 className='text-[28px] font-bold text-slate-900'>Ayarlar</h1>
      <p className='mt-1 text-base text-slate-600'>Hesap bilgileriniz ve sınıf sohbeti ayarları.</p></div>

    <Panel title='Hesap Bilgilerim'>
      <p className='text-[17px] font-semibold text-slate-900'>{me?.name || 'Öğretmen'}</p>
      <p className='mt-1 text-sm text-slate-600'>Kullanıcı adı: {me?.username || '—'} • Rol: Öğretmen</p>
    </Panel>

    <Panel title='Şifremi Değiştir' description='Yeni şifreniz en az 6 karakter olmalıdır.'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <label><span className='mb-2 block text-sm font-semibold text-slate-900'>Mevcut şifre</span>
          <input type='password' className={tInput} value={oldPw} onChange={(e) => setOldPw(e.target.value)} /></label>
        <label><span className='mb-2 block text-sm font-semibold text-slate-900'>Yeni şifre</span>
          <input type='password' className={tInput} value={newPw} onChange={(e) => setNewPw(e.target.value)} /></label>
      </div>
      <div className='mt-5'><BigButton primary onClick={changePassword} disabled={busy || !oldPw || newPw.length < 6}>Şifreyi Güncelle</BigButton></div>
    </Panel>

    <Panel title='Sınıf Sohbeti Ayarları' description='Sınıf seçerek öğrencilerin yazma izinlerini yönetin.'>
      {groups.length === 0 ? <p className='text-[15px] text-muted'>Henüz sınıfınız yok.</p> : <>
        <label className='block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Sınıf</span>
          <select className={tInput} value={gid} onChange={(e) => { setGid(e.target.value); loadDetail(e.target.value); }}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select></label>
        {detail && <div className='mt-5 space-y-4 rounded-xl border border-border bg-[#F8FAFF] p-5'>
          <label className='flex flex-wrap items-center gap-3 text-[15px] text-slate-700'>
            <input type='checkbox' checked={!!chat.allowStudentPosts} onChange={(e) => toggleStudentPosts(e.target.checked)} className='h-5 w-5 accent-[#2563EB]' />
            Öğrencilerin sohbete mesaj yazmasına izin ver
          </label>
          <p className='text-sm text-muted'>Bu ayar sohbeti kapatmaktan farklıdır; yalnızca öğrencilerin yazmasını açıp kapatır.</p>
          {chat.enabled === false && <p className='rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900'>Sohbet öğrencilere kapatıldı. Neden: {chat.closedReason || 'Belirtilmedi'}</p>}
          <div className='flex flex-wrap gap-3'>
            {chat.enabled ? <BigButton onClick={() => { setReason(''); setReasonOpen(true); }} icon={<Lock size={17} />}>Sınıf Sohbetini Kapat</BigButton>
              : <BigButton primary onClick={openChat} icon={<Unlock size={17} />}>Sınıf Sohbetini Yeniden Aç</BigButton>}
          </div>
        </div>}
      </>}
    </Panel>

    <Modal open={reasonOpen} title='Sınıf Sohbetini Kapat' onClose={() => setReasonOpen(false)}>
      <p className='text-[15px] leading-relaxed text-slate-600'>Öğrenciler yeni mesaj yazamaz; eski mesajları okumaya devam eder. Siz mesaj yazabilirsiniz.</p>
      <label className='mt-4 block'><span className='mb-2 block text-sm font-semibold text-slate-900'>Kapatılma nedeni</span>
        <textarea rows={2} className={tInput} value={reason} onChange={(e) => setReason(e.target.value)} placeholder='Örn. Sınav haftası' autoFocus /></label>
      <div className='mt-6 flex justify-end gap-3'>
        <BigButton onClick={() => setReasonOpen(false)}>Vazgeç</BigButton>
        <BigButton primary onClick={closeChat}>Sohbeti Kapat</BigButton>
      </div>
    </Modal>
  </div>;
}
