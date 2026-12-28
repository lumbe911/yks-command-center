import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, GraduationCap, Users, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { get, post, setSession } from '../api';
import { Btn, Field, inputCls, useToast } from '../ui';

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ name: '', username: '', password: '', role: 'student', email: '' });
  const [busy, setBusy] = useState(false);
  const [localMode, setLocalMode] = useState(false);
  const toast = useToast();
  const nav = useNavigate();

  useEffect(() => { get('/auth/me').then((r: any) => setLocalMode(r.mode !== 'online')).catch(() => {}); }, []);

  const submit = async () => {
    if (!form.username.trim() || !form.password) return toast.push({ type: 'warning', message: 'Kullanıcı adı ve şifre gerekli' });
    if (mode === 'register' && !form.name.trim()) return toast.push({ type: 'warning', message: 'Ad soyad gerekli' });
    if (mode === 'register' && form.password.length < 6) return toast.push({ type: 'warning', message: 'Şifre en az 6 karakter olmalı' });
    setBusy(true);
    try {
      const r: any = mode === 'login'
        ? await post('/auth/login', { username: form.username.trim(), password: form.password })
        : await post('/auth/register', { name: form.name.trim(), username: form.username.trim(), password: form.password, role: form.role, email: form.email.trim() || null });
      setSession(r.token, r.user);
      toast.push({ type: 'success', message: `Hoş geldin ${r.user.name}` });
      nav('/classroom');
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };

  return <div className='flex min-h-[70vh] items-center justify-center animate-in'>
    <div className='w-full max-w-md rounded-2xl border border-border bg-panel p-6 shadow-soft'>
      <div className='mb-5 text-center'>
        <span className='mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-white shadow-sm'><ShieldCheck size={20} /></span>
        <h1 className='mt-3 text-xl font-semibold text-slate-900'>{mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}</h1>
        <p className='mt-1 text-xs text-muted'>Öğrenci veya öğretmen hesabıyla sınıf gruplarına eriş.</p>
      </div>

      <div className='mb-5 inline-flex w-full rounded-lg border border-border bg-panel2 p-1'>
        <button onClick={() => setMode('login')} className={`flex-1 rounded-md px-3 py-1.5 text-xs ${mode === 'login' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}>Giriş</button>
        <button onClick={() => setMode('register')} className={`flex-1 rounded-md px-3 py-1.5 text-xs ${mode === 'register' ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`}>Kayıt</button>
      </div>

      <div className='space-y-3'>
        {mode === 'register' && <>
          <Field label='Ad soyad'><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder='Ayşe Yılmaz' /></Field>
          <Field label='Rol'>
            <div className='grid grid-cols-2 gap-2'>
              <button onClick={() => setForm({ ...form, role: 'student' })} className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${form.role === 'student' ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted hover:text-slate-900'}`}><Users size={14} /> Öğrenci</button>
              <button onClick={() => setForm({ ...form, role: 'teacher' })} className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${form.role === 'teacher' ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted hover:text-slate-900'}`}><GraduationCap size={14} /> Öğretmen</button>
            </div>
          </Field>
          {form.role === 'teacher' && <p className='rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800'>Öğretmen hesapları yönetici onayından sonra grup açabilir. Onaya kadar giriş yapabilirsin.</p>}
          <Field label='E-posta (isteğe bağlı)'><input type='email' className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder='ornek@eposta.com' /></Field>
        </>}
        <Field label='Kullanıcı adı'><input className={inputCls} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder='ayse.yilmaz' autoComplete='username' /></Field>
        <Field label='Şifre'><input type='password' className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder='••••••' autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>
      </div>

      <Btn className='mt-5 w-full' onClick={submit} disabled={busy}>
        {busy ? <Loader2 size={15} className='animate-spin' /> : mode === 'login' ? <LogIn size={15} /> : <UserPlus size={15} />}
        {mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}
      </Btn>

      <div className='mt-4 flex items-center justify-between text-[11px] text-muted'>
        <Link to='/' className='inline-flex items-center gap-1 hover:text-slate-900'><ArrowLeft size={12} /> Ana sayfaya dön</Link>
        {localMode && <span>Giriş yapmadan yerel modda devam edebilirsin.</span>}
      </div>
    </div>
  </div>;
}
