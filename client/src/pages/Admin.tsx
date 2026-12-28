import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Users, School, ClipboardCheck, CheckCircle2, XCircle, Trash2,
  Loader2, MessageSquare, RefreshCw, GraduationCap, UserCog, Lock,
} from 'lucide-react';
import { get, post, del } from '../api';
import { Badge, Btn, Card, Empty, inputCls, useConfirm, useToast } from '../ui';

const roleTone: Record<string, any> = { admin: 'accent', teacher: 'info', student: 'default' };
const roleLabel: Record<string, string> = { admin: 'Yönetici', teacher: 'Öğretmen', student: 'Öğrenci' };
const teacherStatusLabel: Record<string, string> = { pending: 'Onay bekliyor', approved: 'Onaylı', rejected: 'Reddedildi' };
const teacherStatusTone: Record<string, any> = { pending: 'warn', approved: 'success', rejected: 'danger' };

export default function Admin() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'applications' | 'groups' | 'users'>('applications');
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => get('/admin/overview').then((d) => { setData(d); setError(''); }).catch((e: any) => setError(e.message));
  useEffect(() => { load(); }, []);

  const approve = async (u: any) => {
    setBusy(u.id);
    try { await post(`/admin/teachers/${u.id}/approve`, {}); toast.push({ type: 'success', message: `${u.name} öğretmen olarak onaylandı` }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(null); }
  };
  const reject = async (u: any) => {
    setBusy(u.id);
    try { await post(`/admin/teachers/${u.id}/reject`, {}); toast.push({ type: 'info', message: `${u.name} başvurusu reddedildi` }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(null); }
  };
  const setRole = async (u: any, role: string) => {
    setBusy(u.id);
    try { await post(`/admin/users/${u.id}/role`, { role }); toast.push({ type: 'success', message: `${u.name}: ${roleLabel[role]}` }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(null); }
  };
  const removeGroup = (g: any) => confirm(`"${g.name}" silinsin mi?`, 'Grup, ödevler, mesajlar ve teslim kayıtları silinir. Bağlı görevlerin ödev bağlantısı kaldırılır.', async () => {
    try { await del('/groups/' + g.id); toast.push({ type: 'success', message: 'Grup silindi' }); await load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  if (error) return <div className='space-y-4 animate-in'>
    <Card>
      <div className='flex flex-col items-center py-10 text-center'>
        <span className='flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-600'><Lock size={22} /></span>
        <h2 className='mt-3 text-lg font-semibold text-slate-900'>Yönetici yetkisi gerekli</h2>
        <p className='mt-1 max-w-md text-xs text-muted'>{error} Yerel modda giriş yapmadan açabilirsin; hesap kullanıyorsan yönetici rolü gerekir.</p>
        <div className='mt-4 flex gap-2'><Link to='/' className='rounded-lg border border-border px-3 py-2 text-xs text-slate-600 hover:bg-panel2'>Ana sayfa</Link><Link to='/login' className='rounded-lg bg-accent px-3 py-2 text-xs text-white hover:bg-accent/85'>Giriş yap</Link></div>
      </div>
    </Card>
  </div>;

  if (!data) return <div className='flex items-center gap-2 p-8 text-sm text-muted'><Loader2 size={16} className='animate-spin' /> Yükleniyor...</div>;

  const stats = [
    { label: 'Kullanıcı', value: data.stats.users, icon: <Users size={16} />, color: '#8b7cf6' },
    { label: 'Öğretmen', value: data.stats.teachers, icon: <GraduationCap size={16} />, color: '#5ea0ff' },
    { label: 'Bekleyen başvuru', value: data.stats.pendingTeachers, icon: <ClipboardCheck size={16} />, color: '#fbbf24' },
    { label: 'Grup', value: data.stats.groups, icon: <School size={16} />, color: '#34d399' },
  ];

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-xs uppercase tracking-widest text-muted'>Sistem Yönetimi</p>
          <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Yönetici Paneli</h1>
          <p className='mt-1 text-sm text-muted'>Öğretmen başvurularını onayla, grupları ve kullanıcı rolleri yönet.</p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge tone='accent'><ShieldCheck size={11} className='mr-1' /> {data.currentUser?.name || 'Yerel Kullanıcı'}</Badge>
          <Badge tone='info'>{data.mode === 'local' ? 'Yerel sunucu' : 'Online mod'}</Badge>
          <Btn size='sm' variant='secondary' onClick={load}><RefreshCw size={13} /> Yenile</Btn>
        </div>
      </div>

      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {stats.map((s) => <div key={s.label} className='flex items-center gap-3 rounded-2xl border border-border bg-panel p-4'>
          <span className='flex h-9 w-9 items-center justify-center rounded-lg' style={{ background: s.color + '20', color: s.color }}>{s.icon}</span>
          <div><p className='text-2xl font-semibold text-slate-900'>{s.value}</p><p className='text-[11px] text-muted'>{s.label}</p></div>
        </div>)}
      </div>

      <div className='inline-flex rounded-lg border border-border bg-panel p-1'>
        <button onClick={() => setTab('applications')} className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs ${tab === 'applications' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}><ClipboardCheck size={14} /> Başvurular {data.pendingTeachers.length > 0 && <span className='rounded bg-white/20 px-1 text-[10px]'>{data.pendingTeachers.length}</span>}</button>
        <button onClick={() => setTab('groups')} className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs ${tab === 'groups' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}><School size={14} /> Gruplar</button>
        <button onClick={() => setTab('users')} className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs ${tab === 'users' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}><UserCog size={14} /> Kullanıcılar</button>
      </div>

      {tab === 'applications' && <Card title='Öğretmen Başvuruları' subtitle='Onaylanmadan öğretmen yetkisi verilmez'>
        {data.pendingTeachers.length === 0 ? <Empty title='Bekleyen başvuru yok' description='Yeni öğretmen kayıtları burada onay bekler.' /> :
          <div className='space-y-2'>
            {data.pendingTeachers.map((u: any) => <div key={u.id} className='flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-500/[0.03] px-3 py-2.5'>
              <span className='flex h-8 w-8 items-center justify-center rounded-full bg-amber-500/15 text-[11px] font-bold text-amber-700'>{String(u.name || '?').slice(0, 1)}</span>
              <div className='min-w-0 flex-1'>
                <p className='text-sm font-medium text-slate-900'>{u.name}</p>
                <p className='text-[10px] text-muted'>{u.username}{u.email ? ` • ${u.email}` : ''} • {new Date(u.created_at).toLocaleDateString('tr-TR')}</p>
              </div>
              <Badge tone='warn'>Onay bekliyor</Badge>
              <Btn size='sm' variant='success' onClick={() => approve(u)} disabled={busy === u.id}>{busy === u.id ? <Loader2 size={12} className='animate-spin' /> : <CheckCircle2 size={13} />} Onayla</Btn>
              <Btn size='sm' variant='danger' onClick={() => reject(u)} disabled={busy === u.id}><XCircle size={13} /> Reddet</Btn>
            </div>)}
          </div>}
      </Card>}

      {tab === 'groups' && <Card title='Tüm Gruplar' subtitle={`${data.groups.length} grup`}>
        {data.groups.length === 0 ? <Empty title='Grup yok' description='Henüz hiç grup oluşturulmamış.' /> :
          <div className='space-y-2'>
            {data.groups.map((g: any) => <div key={g.id} className='flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-slate-50 px-3 py-2.5'>
              <span className='flex h-8 w-8 items-center justify-center rounded-lg' style={{ background: (g.color || '#8b7cf6') + '20', color: g.color || '#8b7cf6' }}><School size={15} /></span>
              <div className='min-w-0 flex-1'>
                <p className='truncate text-sm font-medium text-slate-900'>{g.name}</p>
                <p className='text-[10px] text-muted'>Kurucu: {g.owner_name || '—'} • kod <span className='font-mono text-accent'>{g.join_code}</span></p>
              </div>
              <span className='flex items-center gap-1 text-[10px] text-muted'><Users size={11} />{g.member_count}</span>
              <span className='flex items-center gap-1 text-[10px] text-muted'><ClipboardCheck size={11} />{g.assignment_count}</span>
              <span className='flex items-center gap-1 text-[10px] text-muted'><MessageSquare size={11} />{g.post_count}</span>
              <Badge tone={Number(g.allow_student_posts ?? 1) === 1 ? 'success' : 'warn'}>{Number(g.allow_student_posts ?? 1) === 1 ? 'yazma açık' : 'yazma kapalı'}</Badge>
              <button onClick={() => removeGroup(g)} className='text-muted hover:text-red-600' title='Grubu sil'><Trash2 size={14} /></button>
            </div>)}
          </div>}
      </Card>}

      {tab === 'users' && <Card title='Kullanıcılar' subtitle={`${data.users.length} hesap`}>
        <div className='space-y-2'>
          {data.users.map((u: any) => <div key={u.id} className='flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-slate-50 px-3 py-2.5'>
            <span className='flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold text-white' style={{ background: u.is_local ? '#8b7cf6' : '#38bdf8' }}>{String(u.name || '?').slice(0, 1)}</span>
            <div className='min-w-0 flex-1'>
              <p className='truncate text-sm font-medium text-slate-900'>{u.name} {u.is_local ? <span className='text-[10px] text-muted'>(bu cihaz)</span> : null}</p>
              <p className='text-[10px] text-muted'>@{u.username}{u.email ? ` • ${u.email}` : ''}{u.last_login_at ? ` • son giriş ${new Date(u.last_login_at).toLocaleDateString('tr-TR')}` : ''}</p>
            </div>
            <Badge tone={roleTone[u.role] || 'default'}>{roleLabel[u.role] || u.role}</Badge>
            {u.teacher_status && <Badge tone={teacherStatusTone[u.teacher_status] || 'default'}>{teacherStatusLabel[u.teacher_status] || u.teacher_status}</Badge>}
            <select className={inputCls + ' !w-auto !py-1.5 text-[11px]'} value={u.role} disabled={Number(u.is_local) === 1 || busy === u.id}
              onChange={(e) => setRole(u, e.target.value)}>
              <option value='student'>Öğrenci</option>
              <option value='teacher'>Öğretmen</option>
              <option value='admin'>Yönetici</option>
            </select>
          </div>)}
        </div>
      </Card>}
    </div>
  </>;
}
