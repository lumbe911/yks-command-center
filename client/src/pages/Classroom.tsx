import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Plus, Trash2, Pencil, Copy, GraduationCap, BookOpen, CalendarDays,
  CheckCircle2, ChevronDown, ChevronRight, Loader2, School, WifiOff, UserPlus, ArrowRight,
  MessageSquare, Send, Lock, Unlock, Pin, PinOff, LogIn, Clock3, Paperclip, X,
} from 'lucide-react';
import { get, post, put, patch, del, fmtShort, todayStr } from '../api';
import { AttachmentChip, AttachmentDraft, AttachmentField } from '../components/Attachments';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const statusLabel: Record<string, string> = { assigned: 'Atandı', accepted: 'Kabul edildi', done: 'Tamamlandı', late: 'Gecikti', skipped: 'Atlandı' };
const statusTone: Record<string, any> = { assigned: 'default', accepted: 'info', done: 'success', late: 'danger', skipped: 'warn' };

const emptyGroup = { name: '', description: '' };
const emptyAssignment = { title: '', description: '', due_at: todayStr(), topic_id: '', target_minutes: 45, priority: 'medium' };

export default function Classroom() {
  const [status, setStatus] = useState<any>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [studentId, setStudentId] = useState('');
  const [studentAssignments, setStudentAssignments] = useState<any[]>([]);
  const [tab, setTab] = useState<'groups' | 'assignments'>('groups');
  const [subjects, setSubjects] = useState<any[]>([]);
  const [groupModal, setGroupModal] = useState(false);
  const [groupForm, setGroupForm] = useState<any>(emptyGroup);
  const [editingGroup, setEditingGroup] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState<any>(emptyAssignment);
  const [assignAttachment, setAssignAttachment] = useState<AttachmentDraft>({});
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [postText, setPostText] = useState('');
  const [postAttachment, setPostAttachment] = useState<AttachmentDraft>({});
  const [showPostAttach, setShowPostAttach] = useState(false);
  const [chatReason, setChatReason] = useState('');
  const [chatReasonModal, setChatReasonModal] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [openAssignments, setOpenAssignments] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const loadGroups = () => get('/groups').then((g) => { setGroups(g); if (!selectedId && g[0]) setSelectedId(g[0].id); }).catch((e: any) => toast.push({ type: 'error', message: e.message }));
  const loadDetail = (gid: string | null) => gid ? get('/groups/' + gid).then(setDetail).catch((e: any) => toast.push({ type: 'error', message: e.message })) : Promise.resolve(setDetail(null));
  const loadStudents = () => get('/classroom/students').then((s) => { setStudents(s); if (!studentId && s[0]) setStudentId(s[0].id); }).catch(() => {});
  const loadStudentAssignments = (sid: string) => sid ? get('/assignments?student_id=' + sid).then(setStudentAssignments).catch((e: any) => toast.push({ type: 'error', message: e.message })) : Promise.resolve(setStudentAssignments([]));

  useEffect(() => {
    get('/classroom/status').then(setStatus).catch(() => {});
    get('/subjects').then(setSubjects).catch(() => {});
    loadGroups(); loadStudents();
  }, []);
  useEffect(() => { loadDetail(selectedId); }, [selectedId]);
  useEffect(() => { loadStudentAssignments(studentId); }, [studentId]);

  const reload = async () => { await loadGroups(); await loadDetail(selectedId); await loadStudents(); await loadStudentAssignments(studentId); };

  const me = status?.currentUser;
  const isLocalUser = !!me?.is_local;
  const pendingTeacher = me?.role === 'teacher' && me?.teacher_status === 'pending';
  useEffect(() => {
    if (me && !isLocalUser && me.role === 'student' && studentId !== me.id) setStudentId(me.id);
  }, [status]);

  const joinGroup = async () => {
    if (!joinCodeInput.trim()) return;
    try {
      const g: any = await post('/groups/join', { join_code: joinCodeInput.trim() });
      setJoinCodeInput('');
      setSelectedId(g.id);
      toast.push({ type: 'success', message: `${g.name} grubuna katıldın` });
      await reload();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const saveGroupSetting = async (body: any, successMessage: string) => {
    if (!selectedId) return;
    try {
      await put('/groups/' + selectedId, body);
      toast.push({ type: 'success', message: successMessage });
      await loadDetail(selectedId);
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const toggleStudentPosts = (value: boolean) =>
    saveGroupSetting({ allow_student_posts: value }, value ? 'Öğrenci yazması açıldı' : 'Öğrenci yazması kapatıldı');

  const openChat = () => saveGroupSetting({ chat_enabled: true }, 'Grup sohbeti yeniden açıldı');
  const closeChat = async () => {
    await saveGroupSetting({ chat_enabled: false, chat_closed_reason: chatReason.trim() }, 'Grup sohbeti öğrencilere kapatıldı');
    setChatReasonModal(false); setChatReason('');
  };

  const myMembership = detail?.members?.find((m: any) => m.id === me?.id);
  const myGroupRole = myMembership?.member_role || (me?.role === 'student' ? 'student' : 'teacher');
  const chat = detail?.chat || {
    enabled: Number(detail?.group?.chat_enabled ?? 1) === 1,
    allowStudentPosts: Number(detail?.group?.allow_student_posts ?? 1) === 1,
    closedReason: null,
    isTeacher: myGroupRole !== 'student',
    canManage: !!detail?.canManage,
    canPost: myGroupRole !== 'student',
    blockedMessage: myGroupRole === 'student' && Number(detail?.group?.allow_student_posts ?? 1) === 0
      ? 'Bu grupta öğrenci yazması öğretmen tarafından kapatıldı.' : null,
  };
  const studentPostingBlocked = !chat.canPost;

  const hasPostAttach = !!(postAttachment.attachment_file || postAttachment.attachment_url);
  const sendPost = async () => {
    if (!selectedId || (!postText.trim() && !hasPostAttach)) return;
    try {
      await post(`/groups/${selectedId}/posts`, { content: postText.trim(), ...postAttachment });
      setPostText(''); setPostAttachment({}); setShowPostAttach(false); await loadDetail(selectedId);
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const deletePost = async (p: any) => {
    try { await del('/posts/' + p.id); await loadDetail(selectedId); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const togglePin = async (p: any) => {
    try { await patch(`/posts/${p.id}/pin`, { pinned: !p.pinned }); await loadDetail(selectedId); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [detail?.posts?.length, selectedId]);

  const createGroup = async () => {
    if (!groupForm.name.trim()) return toast.push({ type: 'warning', message: 'Grup adı gerekli' });
    setBusy(true);
    try {
      if (editingGroup && selectedId) await put('/groups/' + selectedId, groupForm);
      else {
        const g: any = await post('/groups', groupForm);
        setSelectedId(g.id);
        toast.push({ type: 'success', message: `Grup oluşturuldu • davet kodu ${g.join_code}` });
      }
      setGroupModal(false); setGroupForm(emptyGroup); setEditingGroup(false);
      await reload();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const removeGroup = (g: any) => confirm(`"${g.name}" silinsin mi?`, 'Gruptaki ödevler ve teslim kayıtları da silinir; bağlı görevlerin bağlantısı kaldırılır.', async () => {
    try { await del('/groups/' + g.id); if (selectedId === g.id) setSelectedId(null); toast.push({ type: 'success', message: 'Grup silindi' }); await reload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const addMember = async () => {
    if (!selectedId || !memberName.trim()) return;
    setBusy(true);
    try {
      await post(`/groups/${selectedId}/members`, { name: memberName.trim(), email: memberEmail.trim() || null });
      toast.push({ type: 'success', message: 'Üye eklendi' });
      setMemberName(''); setMemberEmail('');
      await reload();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const removeMember = (m: any) => confirm(`"${m.name}" gruptan çıkarılsın mı?`, 'Bu öğrencinin gruptaki ödev teslim kayıtları da silinir.', async () => {
    try { await del(`/groups/${selectedId}/members/${m.id}`); toast.push({ type: 'success', message: 'Üye çıkarıldı' }); await reload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const createAssignment = async () => {
    if (!selectedId || !assignForm.title.trim()) return toast.push({ type: 'warning', message: 'Ödev başlığı gerekli' });
    setBusy(true);
    try {
      await post(`/groups/${selectedId}/assignments`, {
        ...assignForm,
        topic_id: assignForm.topic_id || null,
        due_at: assignForm.due_at || null,
        target_minutes: Number(assignForm.target_minutes) || null,
        ...assignAttachment,
      });
      toast.push({ type: 'success', message: 'Ödev verildi' });
      setAssignModal(false); setAssignForm(emptyAssignment); setAssignAttachment({});
      await reload();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  const removeAssignment = (a: any) => confirm(`"${a.title}" ödevi silinsin mi?`, 'Teslim kayıtları da silinir; oluşturulmuş görevlerin ödev bağlantısı kaldırılır.', async () => {
    try { await del('/assignments/' + a.id); toast.push({ type: 'success', message: 'Ödev silindi' }); await reload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const acceptAssignment = async (assignmentId: string, sid: string) => {
    try { await post(`/assignments/${assignmentId}/accept`, { student_id: sid }); toast.push({ type: 'success', message: 'Ödev kabul edildi ve programa görev olarak eklendi' }); await reload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const setSubmission = async (sub: any, body: any) => {
    try { await patch('/submissions/' + sub.id, body); toast.push({ type: 'success', message: 'Teslim durumu güncellendi' }); await reload(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const saveGrade = async (sub: any, grade: string, feedback: string) => {
    await setSubmission(sub, { grade: grade === '' ? null : Number(grade), feedback: feedback || null });
  };

  const copyCode = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast.push({ type: 'success', message: 'Davet kodu kopyalandı' }); }
    catch { toast.push({ type: 'info', message: `Davet kodu: ${code}` }); }
  };

  const topicGroups = useMemo(() => subjects.map((s) => ({ ...s })), [subjects]);
  const selectedGroup = groups.find((g) => g.id === selectedId);

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-xs uppercase tracking-widest text-muted'>Sınıf Yönetimi</p>
          <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Sınıf ve Ödevler</h1>
          <p className='mt-1 max-w-2xl text-sm text-muted'>Öğretmen grupları, ödevler ve teslim takibi. Şu an yerel mod: giriş yok, her şey bu cihazda.</p>
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          {me && !isLocalUser
            ? <Badge tone='success'>{me.role === 'teacher' ? 'Öğretmen' : 'Öğrenci'} • {me.name}</Badge>
            : <Badge tone='warn'><WifiOff size={11} className='mr-1' /> Yerel mod</Badge>}
          <Badge tone='info'>Hesaplar açık</Badge>
          {(!me || isLocalUser) && <Link to='/login' className='inline-flex items-center gap-1 rounded-md bg-accent/15 px-2 py-1 text-[11px] text-indigo-700 hover:bg-accent/25'><LogIn size={11} /> Giriş / Kayıt</Link>}
        </div>
      </div>

      <div className='grid gap-3 sm:grid-cols-3'>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Aktif kullanıcı</p><p className='mt-1 text-sm font-semibold text-slate-900'>{status?.currentUser?.name || 'Yerel Kullanıcı'}</p><p className='mt-0.5 text-[10px] text-muted'>Oturum katmanı online modda devreye girer</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Grup</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{status?.groups ?? groups.length}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Ödev</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{status?.assignments ?? '—'}</p></div>
      </div>

      {pendingTeacher && <div className='flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-500/5 px-4 py-3 text-xs text-amber-800'>
        <Clock3 size={14} /> Öğretmen başvurun yönetici onayı bekliyor. Onaylanınca öğretmen grupları açabilirsin.
      </div>}

      <div className='inline-flex rounded-lg border border-border bg-panel p-1'>
        <button onClick={() => setTab('groups')} className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs ${tab === 'groups' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}><School size={14} /> Gruplar</button>
        <button onClick={() => setTab('assignments')} className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs ${tab === 'assignments' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}><BookOpen size={14} /> Ödevlerim</button>
      </div>

      {tab === 'groups' ? <div className='grid gap-5 xl:grid-cols-[320px_1fr]'>
        <Card title='Gruplar' subtitle={`${groups.length} grup`} action={<Btn size='sm' onClick={() => { setGroupForm(emptyGroup); setEditingGroup(false); setGroupModal(true); }}><Plus size={14} /> Yeni</Btn>}>
          {groups.length === 0 ? <Empty title='Grup yok' description='İlk grubunu oluştur; öğrencileri davet koduyla ekle.' /> :
            <div className='space-y-2'>
              {groups.map((g) => <button key={g.id} onClick={() => setSelectedId(g.id)} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === g.id ? 'border-accent/60 bg-accent/[0.06]' : 'border-border/70 bg-slate-50 hover:border-accent/40'}`}>
                <div className='flex items-center gap-2'>
                  <span className='flex h-8 w-8 items-center justify-center rounded-lg' style={{ background: (g.color || '#8b7cf6') + '20', color: g.color || '#8b7cf6' }}><School size={15} /></span>
                  <span className='min-w-0 flex-1 truncate text-sm font-medium text-slate-900'>{g.name}</span>
                  {selectedId === g.id ? <ChevronDown size={14} className='text-muted' /> : <ChevronRight size={14} className='text-muted' />}
                </div>
                <div className='mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted'>
                  <span>{g.member_count} üye</span><span>{g.assignment_count} ödev</span><span className='font-mono text-accent'>{g.join_code}</span>
                  {Number(g.chat_enabled ?? 1) === 0 && <span className='rounded bg-red-50 px-1.5 py-0.5 text-[9px] font-medium text-red-700'>Sohbet kapalı</span>}
                </div>
              </button>)}
            </div>}
          <div className='mt-3 flex gap-2'>
            <input className={inputCls + ' !py-2'} placeholder='Davet kodu ile katıl' value={joinCodeInput} onChange={(e) => setJoinCodeInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') joinGroup(); }} />
            <Btn size='sm' variant='secondary' onClick={joinGroup}>Katıl</Btn>
          </div>
          <p className='mt-2 rounded-lg bg-slate-50 p-2 text-[10px] leading-relaxed text-muted'>Öğrenci ve öğretmen hesapları davet koduyla gruba katılır. Giriş yapılmadıysa yerel kullanıcı geçerlidir.</p>
        </Card>

        {selectedGroup ? <div className='space-y-4'>
          <Card title={selectedGroup.name} subtitle={selectedGroup.description || 'Grup detayı'}
            action={<div className='flex gap-1'>
              <button onClick={() => copyCode(selectedGroup.join_code)} className='inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-slate-600 hover:bg-panel2'><Copy size={11} /> {selectedGroup.join_code}</button>
              <button onClick={() => { setGroupForm({ name: selectedGroup.name, description: selectedGroup.description || '' }); setEditingGroup(true); setGroupModal(true); }} className='rounded-lg p-1.5 text-muted hover:bg-panel2 hover:text-slate-900' title='Düzenle'><Pencil size={14} /></button>
              <button onClick={() => removeGroup(selectedGroup)} className='rounded-lg p-1.5 text-muted hover:bg-red-500/10 hover:text-red-600' title='Sil'><Trash2 size={14} /></button>
            </div>}>
            <div className='flex flex-wrap gap-1.5'>
              {(detail?.members || []).map((m: any) => <span key={m.id} className='inline-flex items-center gap-1.5 rounded-full border border-border bg-slate-50 py-1 pl-1 pr-2 text-[11px] text-slate-600'>
                <span className='flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white' style={{ background: m.avatar_color || '#38bdf8' }}>{m.name.slice(0, 1)}</span>
                {m.name}
                <span className='text-[9px] text-muted'>{m.member_role === 'teacher' ? 'öğretmen' : 'öğrenci'}</span>
                {detail?.canManage && m.member_role !== 'teacher' && <button onClick={() => removeMember(m)} className='text-muted hover:text-red-600'>×</button>}
              </span>)}
              {(detail?.members || []).length === 0 && <span className='text-xs text-muted'>Üye yok.</span>}
            </div>
            {detail?.canManage && <div className='mt-3 flex flex-wrap gap-2'>
              <input className={inputCls + ' !w-auto flex-1 !py-2'} placeholder='Öğrenci adı' value={memberName} onChange={(e) => setMemberName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addMember(); }} />
              <input className={inputCls + ' !w-auto flex-1 !py-2'} placeholder='E-posta (isteğe bağlı)' value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} />
              <Btn size='sm' variant='secondary' onClick={addMember} disabled={busy}><UserPlus size={13} /> Ekle</Btn>
            </div>}
          </Card>

          <Card title='Ödevler' subtitle={`${detail?.assignments?.length || 0} ödev`} action={detail?.canManage ? <Btn size='sm' onClick={() => { setAssignForm(emptyAssignment); setAssignModal(true); }}><Plus size={14} /> Ödev Ver</Btn> : undefined}>
            {!detail?.assignments?.length ? <Empty title='Henüz ödev yok' description='Ödev verince gruptaki her öğrenciye teslim kaydı oluşur.' /> :
              <div className='space-y-2'>
                {detail.assignments.map((a: any) => {
                  const open = openAssignments[a.id] ?? false;
                  return <div key={a.id} className='rounded-xl border border-border/70 bg-slate-50'>
                    <div className='flex flex-wrap items-center gap-2 p-3'>
                      <button onClick={() => setOpenAssignments({ ...openAssignments, [a.id]: !open })} className='flex min-w-0 flex-1 items-center gap-1.5 text-left'>
                        {open ? <ChevronDown size={13} className='text-muted' /> : <ChevronRight size={13} className='text-muted' />}
                        <span className='truncate text-sm font-medium text-slate-900'>{a.title}</span>
                      </button>
                      {a.due_at && <Badge tone={a.due_at < todayStr() && a.stats.pct < 100 ? 'danger' : 'default'}><CalendarDays size={10} className='mr-0.5' />{fmtShort(a.due_at)}</Badge>}
                      {a.subject && <Badge tone='info'>{a.subject}</Badge>}
                      <Badge tone={a.stats.pct === 100 ? 'success' : a.stats.done ? 'warn' : 'default'}>{a.stats.done + a.stats.late}/{a.stats.total}</Badge>
                      {detail?.canManage && <button onClick={() => removeAssignment(a)} className='text-muted hover:text-red-600'><Trash2 size={13} /></button>}
                    </div>
                    <div className='px-3 pb-2'><Progress value={a.stats.pct} height={4} /></div>
                    {open && <div className='space-y-1.5 border-t border-border/50 p-3'>
                      {a.description && <p className='text-[11px] text-muted'>{a.description}</p>}
                      <AttachmentChip attachment={a.attachment} compact />
                      {a.topic_name && <p className='text-[11px] text-slate-400'>Konu: {a.topic_name}</p>}
                      {a.submissions.length === 0 ? <p className='text-[11px] text-muted'>Grupta öğrenci yok.</p> : a.submissions.map((s: any) => {
                        const canAct = detail?.canManage || s.student_id === me?.id;
                        return <div key={s.id} className='flex flex-wrap items-center gap-2 rounded-lg border border-border/50 bg-panel px-2.5 py-1.5'>
                          <span className='flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white' style={{ background: s.student_color || '#38bdf8' }}>{s.student_name.slice(0, 1)}</span>
                          <span className='text-xs text-slate-800'>{s.student_name}</span>
                          <Badge tone={statusTone[s.status]}>{statusLabel[s.status] || s.status}</Badge>
                          {s.grade != null && <Badge tone='accent'>{s.grade}</Badge>}
                          <div className='ml-auto flex flex-wrap gap-1'>
                            {canAct && s.status === 'assigned' && <button onClick={() => acceptAssignment(a.id, s.student_id)} className='rounded bg-accent/15 px-2 py-0.5 text-[10px] text-indigo-700 hover:bg-accent/25'>Kabul et</button>}
                            {canAct && s.status === 'accepted' && <button onClick={() => setSubmission(s, { status: 'done' })} className='rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-600 hover:bg-emerald-500/25'>Tamamla</button>}
                            {detail?.canManage && (s.status === 'done' || s.status === 'late') && <button onClick={() => setSubmission(s, { status: 'accepted' })} className='rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 hover:bg-slate-200'>Geri al</button>}
                            {detail?.canManage && (s.status === 'done' || s.status === 'late') && <GradeInline onSave={(g, f) => saveGrade(s, g, f)} grade={s.grade ?? ''} feedback={s.feedback ?? ''} />}
                          </div>
                        </div>;
                      })}
                    </div>}
                  </div>;
                })}
              </div>}
          </Card>

          <Card title='Grup Sohbeti' subtitle={`${(detail?.posts || []).length} mesaj • ${chat.enabled ? 'Açık' : 'Öğrencilere kapalı'}`}
            action={<div className='flex flex-wrap items-center gap-1.5'>
              <Badge tone={!chat.enabled ? 'danger' : chat.allowStudentPosts ? 'success' : 'warn'}>
                {!chat.enabled ? 'Sohbet kapalı' : chat.allowStudentPosts ? 'Yazma açık' : 'Öğrenci yazması kapalı'}
              </Badge>
              {detail?.canManage && (chat.enabled
                ? <Btn size='sm' variant='secondary' onClick={() => { setChatReason(''); setChatReasonModal(true); }}><Lock size={12} /> Sohbeti Kapat</Btn>
                : <Btn size='sm' variant='secondary' onClick={openChat}><Unlock size={12} /> Sohbeti Aç</Btn>)}
            </div>}>
            {detail?.canManage && <div className='mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-slate-50 px-3 py-2 text-[11px]'>
              <label className={`flex items-center gap-2 ${chat.allowStudentPosts ? 'text-slate-600' : 'text-amber-700'}`}>
                <input type='checkbox' checked={chat.allowStudentPosts} onChange={(e) => toggleStudentPosts(e.target.checked)} />
                {chat.allowStudentPosts ? <MessageSquare size={12} /> : <Lock size={12} />}
                Öğrenci mesajlaşması {chat.allowStudentPosts ? 'etkin' : 'devre dışı'}
              </label>
              <span className='text-[10px] text-muted'>Sohbeti kapatmadan bağımsız bir ayardır.</span>
            </div>}

            {!chat.enabled && <div className='mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800'>
              <Lock size={14} className='mt-0.5 shrink-0' />
              <div>
                <p className='font-medium'>Sohbet öğrencilere kapatıldı</p>
                <p className='mt-0.5 text-[11px] leading-relaxed'>{chat.closedReason || 'Öğretmen sohbeti geçici olarak kapattı.'} Eski mesajlar görüntülenmeye devam eder.{chat.isTeacher ? ' Sen mesaj göndermeye devam edebilirsin.' : ''}</p>
              </div>
            </div>}

            {(detail?.posts || []).some((p: any) => Number(p.pinned) === 1) && <div className='mb-3 space-y-1.5 rounded-xl border border-accent/25 bg-accent/[0.04] p-3'>
              <p className='flex items-center gap-1 text-[10px] font-semibold uppercase tracking-widest text-accent'><Pin size={11} /> Sabitlenen mesajlar</p>
              {(detail.posts || []).filter((p: any) => Number(p.pinned) === 1).map((p: any) => <div key={p.id} className='flex items-start gap-2 text-xs text-slate-800'>
                <span className='mt-0.5 shrink-0 font-medium text-accent'>{p.author_name}:</span>
                <span className='min-w-0 flex-1 whitespace-pre-wrap'>{p.content}<AttachmentChip attachment={p.attachment} compact /></span>
                {detail?.canManage && <button onClick={() => togglePin(p)} title='Sabitlemeyi kaldır' className='shrink-0 text-muted hover:text-accent'><PinOff size={12} /></button>}
              </div>)}
            </div>}

            <div ref={chatScrollRef} className='max-h-80 space-y-2 overflow-y-auto pr-1'>
              {(detail?.posts || []).length === 0 ? <p className='py-6 text-center text-[11px] text-muted'>Henüz mesaj yok. İlk mesajı sen yaz.</p> :
                [...detail.posts].sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at))).map((p: any) => <div key={p.id} className={`rounded-lg border px-3 py-2 ${Number(p.pinned) === 1 ? 'border-accent/30 bg-accent/[0.04]' : 'border-border/60 bg-slate-50'}`}>
                  <div className='flex flex-wrap items-center gap-2 text-[10px] text-muted'>
                    <span className='flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white' style={{ background: p.author_color || '#38bdf8' }}>{String(p.author_name || '?').slice(0, 1)}</span>
                    <span className='font-medium text-slate-600'>{p.author_name}</span>
                    <Badge tone={p.author_role === 'teacher' ? 'accent' : 'default'}>{p.author_role === 'teacher' ? 'öğretmen' : 'öğrenci'}</Badge>
                    {Number(p.pinned) === 1 && <Badge tone='info'><Pin size={9} className='mr-0.5' /> Sabit</Badge>}
                    <span>{new Date(p.created_at).toLocaleString('tr-TR')}</span>
                    <span className='ml-auto flex items-center gap-2'>
                      {chat.canManage && <button onClick={() => togglePin(p)} title={Number(p.pinned) === 1 ? 'Sabitlemeyi kaldır' : 'Mesajı sabitle'} className='text-muted hover:text-accent'>{Number(p.pinned) === 1 ? <PinOff size={11} /> : <Pin size={11} />}</button>}
                      {(p.user_id === me?.id || chat.isTeacher) && <button onClick={() => deletePost(p)} title='Mesajı sil' className='text-muted hover:text-red-600'><Trash2 size={11} /></button>}
                    </span>
                  </div>
                  {p.content && <p className='mt-1 whitespace-pre-wrap text-xs text-slate-800'>{p.content}</p>}
                  <AttachmentChip attachment={p.attachment} compact />
                </div>)}
            </div>

            <div className='mt-3'>
              {!chat.canPost && <p className='mb-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800'>
                <Lock size={12} className='mt-0.5 shrink-0' /> {chat.blockedMessage}
              </p>}
              {chat.isTeacher && showPostAttach && <div className='mb-2 rounded-lg border border-border bg-slate-50 p-2.5'>
                <div className='mb-2 flex items-center justify-between'>
                  <span className='text-[11px] font-semibold text-slate-700'>Gruba PDF veya bağlantı gönder</span>
                  <button onClick={() => { setShowPostAttach(false); setPostAttachment({}); }} className='text-muted hover:text-slate-900'><X size={13} /></button>
                </div>
                <AttachmentField compact value={postAttachment} onChange={setPostAttachment} />
              </div>}
              <div className='flex gap-2'>
                {chat.isTeacher && <Btn size='sm' variant='secondary' onClick={() => setShowPostAttach((v) => !v)} title='PDF veya bağlantı ekle'>
                  <Paperclip size={13} /> {hasPostAttach ? 'Ek var' : ''}
                </Btn>}
                <input className={inputCls + ' !py-2'} placeholder={!chat.canPost ? 'Mesaj gönderme kapalı' : 'Bir mesaj yaz...'} value={postText} disabled={!chat.canPost} onChange={(e) => setPostText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && chat.canPost) sendPost(); }} />
                <Btn size='sm' variant='secondary' onClick={sendPost} disabled={!chat.canPost || (!postText.trim() && !hasPostAttach)}><Send size={13} /> Gönder</Btn>
              </div>
              {chat.isTeacher && !chat.enabled && <p className='mt-1.5 text-[10px] text-muted'>Sohbet öğrencilere kapalı; öğretmen olarak mesaj göndermeye devam edebilirsin.</p>}
            </div>
          </Card>
        </div> : <Card><Empty title='Bir grup seç' description='Soldan grup seç veya yeni grup oluştur.' /></Card>}
      </div> : <div className='grid gap-5 xl:grid-cols-[320px_1fr]'>
        <Card title='Öğrenci' subtitle={me && !isLocalUser && me.role === 'student' ? 'Kendi ödevlerin' : 'Yerel demo: öğrenci seçerek görüntüle'}>
          {me && !isLocalUser && me.role === 'student'
            ? <p className='text-xs text-muted'>Giriş yapmış öğrenci hesabınla görüntülüyorsun: <span className='text-slate-800'>{me.name}</span></p>
            : <Field label='Kim olarak görüntüle?'>
              <select className={inputCls} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value=''>Öğrenci seç</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>}
          {students.length === 0 && <p className='mt-2 text-[11px] text-muted'>Önce Öğretmen görünümünden bir gruba öğrenci ekle.</p>}
          <p className='mt-3 rounded-lg bg-slate-50 p-2 text-[10px] leading-relaxed text-muted'>Hesabınla giriş yaptıysan ödevler kendi kimliğine göre listelenir. Yerel modda öğrenci seçici demo amaçlıdır.</p>
        </Card>
        <Card title='Ödevlerim' subtitle={`${studentAssignments.length} kayıt`}>
          {studentAssignments.length === 0 ? <Empty title='Ödev yok' description='Seçilen öğrenciye atanmış ödev bulunmuyor.' /> :
            <div className='space-y-2'>
              {studentAssignments.map((a: any) => <div key={a.id} className='rounded-xl border border-border/70 bg-slate-50 p-3'>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='text-sm font-medium text-slate-900'>{a.title}</span>
                  <Badge tone={statusTone[a.status]}>{statusLabel[a.status] || a.status}</Badge>
                  {a.group_name && <Badge>{a.group_name}</Badge>}
                  {a.due_at && <Badge tone={a.due_at < todayStr() && a.status !== 'done' ? 'danger' : 'default'}><CalendarDays size={10} className='mr-0.5' />{fmtShort(a.due_at)}</Badge>}
                  {a.topic_name && <Badge tone='info'>{a.topic_name}</Badge>}
                </div>
                {a.description && <p className='mt-1 text-[11px] text-muted'>{a.description}</p>}
                <AttachmentChip attachment={a.attachment} compact />
                <div className='mt-2 flex flex-wrap gap-2'>
                  {a.status === 'assigned' && <Btn size='sm' onClick={() => acceptAssignment(a.id, studentId)}><CheckCircle2 size={13} /> Kabul et ve programa ekle</Btn>}
                  {a.status === 'accepted' && <Btn size='sm' variant='secondary' onClick={() => setSubmission(a, { status: 'done' })}><CheckCircle2 size={13} /> Tamamlandı</Btn>}
                  {(a.status === 'done' || a.status === 'late') && <Link to='/program' className='inline-flex items-center gap-1 text-[11px] text-accent hover:underline'>İlgili görevi aç <ArrowRight size={11} /></Link>}
                </div>
              </div>)}
            </div>}
        </Card>
      </div>}
    </div>

    <Modal open={groupModal} title={editingGroup ? 'Grubu Düzenle' : 'Yeni Grup'} onClose={() => setGroupModal(false)}>
      <div className='space-y-4'>
        <Field label='Grup adı'><input className={inputCls} value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} placeholder='11-A Matematik' autoFocus /></Field>
        <Field label='Açıklama (isteğe bağlı)'><textarea rows={2} className={inputCls} value={groupForm.description} onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })} /></Field>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setGroupModal(false)}>Vazgeç</Btn><Btn onClick={createGroup} disabled={busy}>{busy ? <Loader2 size={14} className='animate-spin' /> : null} Kaydet</Btn></div>
    </Modal>

    <Modal open={chatReasonModal} title='Grup Sohbetini Kapat' onClose={() => setChatReasonModal(false)}>
      <p className='text-xs leading-relaxed text-muted'>Öğrenciler yeni mesaj gönderemez; geçmiş mesajları görmeye devam eder. Öğretmen mesaj göndermeye devam edebilir. Sohbeti istediğin zaman yeniden açabilirsin.</p>
      <div className='mt-4'>
        <Field label='Kapatılma nedeni' hint='Öğrenci ekranında gösterilir; boş bırakılırsa genel bir açıklama yazılır.'>
          <textarea rows={2} className={inputCls} value={chatReason} onChange={(e) => setChatReason(e.target.value)} placeholder='Örn. Sınav öncesi sessiz çalışma saatleri' autoFocus />
        </Field>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setChatReasonModal(false)}>Vazgeç</Btn><Btn onClick={closeChat}><Lock size={14} /> Sohbeti Kapat</Btn></div>
    </Modal>

    <Modal open={assignModal} title='Yeni Ödev' onClose={() => setAssignModal(false)} wide>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Ödev başlığı'><input className={inputCls} value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} placeholder='Türev çalışma kâğıdı' autoFocus /></Field></div>
        <div className='sm:col-span-2'><Field label='Açıklama (isteğe bağlı)'><textarea rows={2} className={inputCls} value={assignForm.description} onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })} /></Field></div>
        <Field label='Son teslim'><input type='date' className={inputCls} value={assignForm.due_at} onChange={(e) => setAssignForm({ ...assignForm, due_at: e.target.value })} /></Field>
        <Field label='Tahmini süre (dk)'><input type='number' className={inputCls} value={assignForm.target_minutes} onChange={(e) => setAssignForm({ ...assignForm, target_minutes: e.target.value })} /></Field>
        <Field label='Öncelik'><select className={inputCls} value={assignForm.priority} onChange={(e) => setAssignForm({ ...assignForm, priority: e.target.value })}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
        <Field label='İlgili konu (isteğe bağlı)'>
          <select className={inputCls} value={assignForm.topic_id} onChange={(e) => setAssignForm({ ...assignForm, topic_id: e.target.value })}>
            <option value=''>Konu seçilmedi</option>
            {topicGroups.map((s: any) => <optgroup key={s.id} label={`${s.exam_type} • ${s.name}`}>{s.topics.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
          </select>
        </Field>
        <div className='sm:col-span-2'><AttachmentField compact value={assignAttachment} onChange={setAssignAttachment} /></div>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setAssignModal(false)}>Vazgeç</Btn><Btn onClick={createAssignment} disabled={busy}>{busy ? <Loader2 size={14} className='animate-spin' /> : <BookOpen size={14} />} Ödevi Ver</Btn></div>
    </Modal>
  </>;
}

function GradeInline({ grade, feedback, onSave }: { grade: any; feedback: string; onSave: (g: string, f: string) => void }) {
  const [g, setG] = useState(String(grade ?? ''));
  const [f, setF] = useState(feedback || '');
  return <span className='flex items-center gap-1'>
    <input type='number' min={0} max={100} className='w-14 rounded border border-border bg-white px-1.5 py-0.5 text-[10px] text-slate-800' placeholder='Puan' value={g} onChange={(e) => setG(e.target.value)} />
    <input className='w-28 rounded border border-border bg-white px-1.5 py-0.5 text-[10px] text-slate-800' placeholder='Geri bildirim' value={f} onChange={(e) => setF(e.target.value)} />
    <button onClick={() => onSave(g, f)} className='rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 hover:bg-slate-200'>Notla</button>
  </span>;
}
