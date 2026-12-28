import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Home, School, ClipboardList, Megaphone, Settings, LogOut, Menu, X, Command, BarChart3, FolderOpen, FileSpreadsheet, BookmarkCheck, Bell } from 'lucide-react';
import { clearSession, getStoredUser, get, post } from '../../api';

const navGroups: Array<{ label: string; items: Array<{ to: string; label: string; icon: any; end?: boolean }> }> = [
  { label: 'Genel', items: [
    { to: '/teacher/home', label: 'Ana Sayfa', icon: Home, end: true },
    { to: '/teacher/daily-digest', label: 'Günlük Özet', icon: Bell },
  ] },
  { label: 'Akademik', items: [
    { to: '/teacher/classes', label: 'Sınıflarım', icon: School },
    { to: '/teacher/analytics', label: 'Performans Analizi', icon: BarChart3 },
    { to: '/teacher/materials', label: 'Materyaller', icon: FolderOpen },
    { to: '/teacher/reports', label: 'Raporlar', icon: FileSpreadsheet },
    { to: '/teacher/assignments', label: 'Ödevler', icon: ClipboardList },
    { to: '/teacher/templates', label: 'Ödev Şablonları', icon: BookmarkCheck },
    { to: '/teacher/announcements', label: 'Duyurular', icon: Megaphone },
  ] },
  { label: 'Sistem', items: [
    { to: '/teacher/settings', label: 'Ayarlar', icon: Settings },
  ] },
];

export default function TeacherShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(() => {
    if (window.innerWidth < 768) return false;
    try { const saved = localStorage.getItem('yks-sidebar'); if (saved !== null) return saved === '1'; } catch {}
    return true;
  });
  const [user, setUser] = useState<any>(getStoredUser());
  const [unreadDigest, setUnreadDigest] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { if (window.innerWidth >= 768) { try { localStorage.setItem('yks-sidebar', open ? '1' : '0'); } catch {} } }, [open]);
  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    window.addEventListener('auth-change', sync);
    return () => window.removeEventListener('auth-change', sync);
  }, []);
  useEffect(() => {
    get('/teacher/daily-digest').then((d: any) => setUnreadDigest(!!d.unread)).catch(() => {});
    const onRead = () => setUnreadDigest(false);
    window.addEventListener('digest-read', onRead);
    return () => window.removeEventListener('digest-read', onRead);
  }, []);
  useEffect(() => { if (loc.pathname.startsWith('/teacher/daily-digest')) setUnreadDigest(false); }, [loc.pathname]);
  const logout = async () => { try { await post('/auth/logout', {}); } catch {} clearSession(); nav('/'); };
  const handleNavigate = () => { if (window.innerWidth < 768) setOpen(false); };
  const initial = String(user?.name || '?').slice(0, 1).toLocaleUpperCase('tr-TR');

  return <div className='min-h-screen bg-bg text-slate-800'>
    {open && <div className='fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] md:hidden' onClick={() => setOpen(false)} />}
    <aside className={clsx('fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col transition-transform duration-200 print:hidden', open ? 'translate-x-0' : '-translate-x-full')}>
      <div className='m-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-[#0b1f3a] shadow-xl'>
        <div className='flex h-16 items-center gap-3 px-5'>
          <span className='flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white'><Command size={19} /></span>
          <div className='min-w-0'><p className='truncate text-sm font-semibold text-white'>YKS Command</p><p className='text-[10px] uppercase tracking-widest text-white/40'>Control Center</p></div>
          <button onClick={() => setOpen(false)} title='Menüyü kapat' className='ml-auto text-white/50 hover:text-white'><X size={18} /></button>
        </div>
        <nav className='flex-1 overflow-y-auto px-3 py-2'>
          {navGroups.map(group => <div key={group.label} className='mb-4'>
            <p className='mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/35'>{group.label}</p>
            <div className='space-y-0.5'>
              {group.items.map(n => {
                const Icon = n.icon;
                const active = n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to);
                return <NavLink key={n.to} to={n.to} onClick={handleNavigate}
                  className={clsx('group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition',
                    active ? 'bg-white/10 font-medium text-white' : 'text-slate-300/80 hover:bg-white/5 hover:text-white')}>
                  <Icon size={17} className={active ? 'text-white' : 'text-white/40 group-hover:text-white/70'} />
                  <span className='truncate'>{n.label}</span>
                </NavLink>;
              })}
            </div>
          </div>)}
        </nav>
        <div className='p-3'>
          <div className='rounded-2xl border border-white/10 bg-white/5 p-3'>
            <div className='flex items-center gap-2'>
              <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-bold text-white'>{initial}</span>
              <div className='min-w-0 flex-1'>
                <p className='truncate text-[11px] font-medium text-white'>{user?.name || 'Öğretmen'}</p>
                <p className='text-[9px] uppercase tracking-widest text-white/40'>Öğretmen • {user?.username || ''}</p>
              </div>
              <button onClick={logout} title='Çıkış yap' className='text-white/50 hover:text-red-300'><LogOut size={15} /></button>
            </div>
          </div>
        </div>
      </div>
    </aside>

    <div className={clsx('transition-[padding] duration-200 print:pl-0', open ? 'md:pl-[258px]' : 'md:pl-0')}>
      <header className='sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/90 px-4 backdrop-blur-md md:px-8 print:hidden'>
        <button onClick={() => setOpen((v) => !v)} title={open ? 'Menüyü kapat' : 'Menüyü aç'} className='text-muted hover:text-slate-900'><Menu size={21} /></button>
        <div className='min-w-0 sm:hidden'><p className='truncate text-sm font-medium text-slate-700'>Öğretmen Paneli</p></div>
        <div className='ml-auto flex items-center gap-3'>
          <span className='hidden text-xs text-muted md:block'>{new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <button onClick={() => nav('/teacher/daily-digest')} title='Günlük özet bildirimi'
            className='relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'>
            <Bell size={18} />
            {unreadDigest && <span className='absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#2563EB] text-[9px] font-bold text-white'>!</span>}
          </button>
          <span className='flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-white'>{initial}</span>
        </div>
      </header>
      <main className='mx-auto max-w-[1500px] px-4 py-6 md:px-8 md:py-7'>{children}</main>
    </div>
  </div>;
}
