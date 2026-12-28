import { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, CalendarDays, GraduationCap, Video, BookOpen, ListTodo,
  ClipboardCheck, BarChart3, Sparkles, Settings, Menu, X, Command, CalendarClock, Activity, Users,
  LogIn, LogOut, ShieldCheck, Search,
} from 'lucide-react';
import clsx from 'clsx';
import { getStoredUser, clearSession, getToken, post, get } from './api';
import { ToastProvider } from './ui';
import Dashboard from './pages/Dashboard';
import Program from './pages/Program';
import Camps from './pages/Camps';
import CampDetail from './pages/CampDetail';
import Videos from './pages/Videos';
import Lessons from './pages/Lessons';
import Todos from './pages/Todos';
import Exams from './pages/Exams';
import Stats from './pages/Stats';
import Assistant from './pages/Assistant';
import SettingsPage from './pages/Settings';
import Timetable from './pages/Timetable';
import Performance from './pages/Performance';
import Classroom from './pages/Classroom';
import Login from './pages/Login';
import Admin from './pages/Admin';
import TeacherShell from './pages/teacher/TeacherShell';
import TeacherAnalytics from './pages/teacher/TeacherAnalytics';
import TeacherMaterials from './pages/teacher/TeacherMaterials';
import TeacherReports from './pages/teacher/TeacherReports';
import TeacherTemplates from './pages/teacher/TeacherTemplates';
import TeacherDigest from './pages/teacher/TeacherDigest';
import TeacherHome from './pages/teacher/TeacherHome';
import TeacherClasses from './pages/teacher/TeacherClasses';
import TeacherStudentProfile from './pages/teacher/TeacherStudentProfile';
import TeacherAssignments from './pages/teacher/TeacherAssignments';
import TeacherAnnouncements from './pages/teacher/TeacherAnnouncements';
import TeacherSettings from './pages/teacher/TeacherSettings';

type NavItem = { to: string; label: string; icon: any; end?: boolean; adminOnly?: boolean; badge?: string };
const navGroups: Array<{ label: string; items: NavItem[] }> = [
  { label: 'Genel', items: [
    { to: '/', label: 'Genel Bakış', icon: LayoutDashboard, end: true },
  ] },
  { label: 'Akademik', items: [
    { to: '/program', label: 'Günlük Program', icon: CalendarDays },
    { to: '/timetable', label: 'Okul Programı', icon: CalendarClock },
    { to: '/lessons', label: 'Dersler ve Konular', icon: BookOpen },
    { to: '/videos', label: 'Video Takibi', icon: Video },
    { to: '/camps', label: 'Kamplar', icon: GraduationCap },
    { to: '/tasks', label: 'Yapılacaklar', icon: ListTodo },
  ] },
  { label: 'Performans', items: [
    { to: '/performance', label: 'Performans', icon: Activity },
    { to: '/exams', label: 'Deneme Takibi', icon: ClipboardCheck },
    { to: '/stats', label: 'İstatistikler', icon: BarChart3 },
  ] },
  { label: 'Diğer', items: [
    { to: '/classroom', label: 'Sınıf ve Ödevler', icon: Users },
    { to: '/assistant', label: 'Asistan', icon: Sparkles, badge: 'AI' },
  ] },
  { label: 'Sistem', items: [
    { to: '/admin', label: 'Yönetici', icon: ShieldCheck, adminOnly: true },
    { to: '/settings', label: 'Ayarlar', icon: Settings },
  ] },
];
const navItems = navGroups.flatMap((g) => g.items);

function useAccount() {
  const [user, setUser] = useState<any>(getStoredUser());
  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    window.addEventListener('auth-change', sync);
    return () => window.removeEventListener('auth-change', sync);
  }, []);
  return user;
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const loc = useLocation();
  const user = useAccount();
  const isAdmin = !user || user.role === 'admin';
  // Mobilde menüye tıklayınca çekmece kapanır; masaüstünde menü açık kalır.
  const handleNavigate = () => { if (window.innerWidth < 768) onClose(); };
  return <>
    {open && <div className='fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] md:hidden' onClick={onClose} />}
    <aside className={clsx('fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col transition-transform duration-200', open ? 'translate-x-0' : '-translate-x-full')}>
      <div className='m-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-[#0b1f3a] shadow-xl'>
        <div className='flex h-16 items-center gap-3 px-5'>
          <span className='flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white'><Command size={19} /></span>
          <div className='min-w-0'><p className='truncate text-sm font-semibold text-white'>YKS Command</p><p className='text-[10px] uppercase tracking-widest text-white/40'>Control Center</p></div>
          <button onClick={onClose} title='Menüyü kapat' className='ml-auto text-white/50 hover:text-white'><X size={18} /></button>
        </div>
        <nav className='flex-1 overflow-y-auto px-3 py-2'>
          {navGroups.map(group => {
            const items = group.items.filter(n => !n.adminOnly || isAdmin);
            if (!items.length) return null;
            return <div key={group.label} className='mb-4'>
              <p className='mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-white/35'>{group.label}</p>
              <div className='space-y-0.5'>
                {items.map(n => {
                  const Icon = n.icon;
                  const active = n.end ? loc.pathname === '/' : loc.pathname.startsWith(n.to);
                  return <NavLink key={n.to} to={n.to} onClick={handleNavigate} className={clsx('group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition', active ? 'bg-white/10 font-medium text-white' : 'text-slate-300/80 hover:bg-white/5 hover:text-white')}>
                    <Icon size={17} className={active ? 'text-white' : 'text-white/40 group-hover:text-white/70'} />
                    <span className='truncate'>{n.label}</span>
                    {n.badge && <span className='ml-auto rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold text-white'>{n.badge}</span>}
                  </NavLink>;
                })}
              </div>
            </div>;
          })}
        </nav>
        <div className='p-3'>
          <AccountBox onNavigate={handleNavigate} />
        </div>
      </div>
    </aside>
  </>;
}

function AccountBox({ onNavigate }: { onNavigate: () => void }) {
  const user = useAccount();
  const [localUser, setLocalUser] = useState<any>(null);
  useEffect(() => {
    get('/auth/me').then((r: any) => setLocalUser(r.local ? r.user : null)).catch(() => {});
  }, [user]);
  const logout = async () => {
    try { await post('/auth/logout', {}); } catch {}
    clearSession();
  };
  if (user) {
    return <div className='rounded-2xl border border-white/10 bg-white/5 p-3'>
      <div className='flex items-center gap-2'>
        <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-[11px] font-bold text-white'>{String(user.name || '?').slice(0, 1)}</span>
        <div className='min-w-0 flex-1'>
          <p className='truncate text-[11px] font-medium text-white'>{user.name}</p>
          <p className='text-[9px] uppercase tracking-widest text-white/40'>{user.role === 'teacher' ? 'Öğretmen' : user.role === 'admin' ? 'Yönetici' : 'Öğrenci'} • {user.username}</p>
        </div>
        <button onClick={logout} title='Çıkış yap' className='text-white/50 hover:text-red-300'><LogOut size={15} /></button>
      </div>
    </div>;
  }
  return <div className='rounded-2xl border border-white/10 bg-white/5 p-3'>
    <div className='flex items-center gap-2'><span className='h-2 w-2 rounded-full bg-emerald-400'></span><span className='text-[11px] font-medium text-white/85'>{localUser?.name || 'Yerel kullanıcı'} • bu cihaz</span></div>
    <p className='mt-1 text-[10px] text-white/40'>Giriş yapılmadı; cihazın yerel hesabı kullanılıyor.</p>
    <NavLink to='/login' onClick={onNavigate} className='mt-2 inline-flex items-center gap-1 text-[11px] text-sky-300 hover:underline'><LogIn size={12} /> Hesap değiştir / Giriş</NavLink>
  </div>;
}

function TopSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [subjects, setSubjects] = useState<any[]>([]);
  const nav = useNavigate();
  const loadSubjects = () => { if (!subjects.length) get('/subjects').then(setSubjects).catch(() => {}); };
  const results = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return [];
    const pages = navItems.filter((n) => n.label.toLocaleLowerCase('tr-TR').includes(q)).map((n) => ({ kind: 'Sayfa', label: n.label, to: n.to }));
    const topics: any[] = [];
    for (const s of subjects) for (const t of (s.topics || [])) {
      if (String(t.name).toLocaleLowerCase('tr-TR').includes(q)) topics.push({ kind: s.name, label: t.name, to: '/lessons' });
    }
    return [...pages, ...topics].slice(0, 8);
  }, [query, subjects]);
  const go = (to: string) => { nav(to); setQuery(''); setOpen(false); };
  return <div className='relative hidden min-w-0 flex-1 sm:block'>
    <Search size={16} className='pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted' />
    <input value={query}
      onChange={(e) => { setQuery(e.target.value); setOpen(true); loadSubjects(); }}
      onFocus={() => { setOpen(true); loadSubjects(); }}
      onBlur={() => setTimeout(() => setOpen(false), 150)}
      onKeyDown={(e) => { if (e.key === 'Escape') { setQuery(''); setOpen(false); } if (e.key === 'Enter' && results[0]) go(results[0].to); }}
      placeholder='Ara...'
      className='w-full max-w-xl rounded-xl border border-border bg-panel py-2 pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/15' />
    {open && query.trim() && <div className='absolute left-0 top-full z-30 mt-1 w-full max-w-xl overflow-hidden rounded-xl border border-border bg-panel shadow-soft'>
      {results.length === 0 ? <p className='px-3 py-3 text-xs text-muted'>Sonuç bulunamadı.</p> :
        results.map((r, i) => <button key={r.kind + r.label + i} onMouseDown={(e) => e.preventDefault()} onClick={() => go(r.to)} className='flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-panel2'>
          <span className='truncate text-slate-700'>{r.label}</span>
          <span className='ml-auto shrink-0 text-[10px] text-muted'>{r.kind}</span>
        </button>)}
    </div>}
  </div>;
}

function Shell() {
  const [open, setOpen] = useState(() => {
    if (window.innerWidth < 768) return false; // mobilde çekmece kapalı başlar
    try { const saved = localStorage.getItem('yks-sidebar'); if (saved !== null) return saved === '1'; } catch {}
    return true;
  });
  // Yalnızca masaüstü tercihini hatırla; mobil çekmece durumu kaydedilmez.
  useEffect(() => { if (window.innerWidth >= 768) { try { localStorage.setItem('yks-sidebar', open ? '1' : '0'); } catch {} } }, [open]);
  const loc = useLocation();
  const [me, setMe] = useState<any>(getStoredUser());
  useEffect(() => { get('/auth/me').then((r: any) => setMe(r.user)).catch(() => {}); }, []);
  const initial = String(me?.name || 'Y').slice(0, 1).toLocaleUpperCase('tr-TR');
  const current = navItems.find(n => n.end ? loc.pathname === '/' : loc.pathname.startsWith(n.to));
  return <div className='min-h-screen bg-bg text-slate-800'>
    <Sidebar open={open} onClose={() => setOpen(false)} />
    <div className={clsx('transition-[padding] duration-200', open ? 'md:pl-[258px]' : 'md:pl-0')}>
      <header className='sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-bg/90 px-4 backdrop-blur-md md:px-8'>
        <button onClick={() => setOpen((v) => !v)} title={open ? 'Menüyü kapat' : 'Menüyü aç'} className='text-muted hover:text-slate-900'><Menu size={21} /></button>
        <div className='min-w-0 sm:hidden'><p className='truncate text-sm font-medium text-slate-700'>{current?.label || 'YKS Command Center'}</p></div>
        <TopSearch />
        <div className='ml-auto flex items-center gap-3'>
          <span className='hidden text-xs text-muted md:block'>{new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <span className='flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-white'>{initial}</span>
        </div>
      </header>
      <main className='mx-auto max-w-[1500px] px-4 py-6 md:px-8 md:py-7'>
        <Routes>
          <Route path='/' element={<Dashboard />} />
          <Route path='/program' element={<Program />} />
          <Route path='/timetable' element={<Timetable />} />
          <Route path='/performance' element={<Performance />} />
          <Route path='/camps' element={<Camps />} />
          <Route path='/camps/:id' element={<CampDetail />} />
          <Route path='/videos' element={<Videos />} />
          <Route path='/lessons' element={<Lessons />} />
          <Route path='/tasks' element={<Todos />} />
          <Route path='/exams' element={<Exams />} />
          <Route path='/stats' element={<Stats />} />
          <Route path='/assistant' element={<Assistant />} />
          <Route path='/classroom' element={<Classroom />} />
          <Route path='/login' element={<Login />} />
          <Route path='/admin' element={<Admin />} />
          <Route path='/settings' element={<SettingsPage />} />
          <Route path='*' element={<div className='p-8 text-muted'>Sayfa bulunamadı.</div>} />
        </Routes>
      </main>
    </div>
  </div>;
}

function TeacherApp() {
  return <TeacherShell><Routes>
    <Route path='/' element={<Navigate to='/teacher/home' replace />} />
    <Route path='/teacher' element={<Navigate to='/teacher/home' replace />} />
    <Route path='/teacher/home' element={<TeacherHome />} />
    <Route path='/teacher/classes' element={<TeacherClasses />} />
    <Route path='/teacher/analytics' element={<TeacherAnalytics />} />
    <Route path='/teacher/materials' element={<TeacherMaterials />} />
    <Route path='/teacher/reports' element={<TeacherReports />} />
    <Route path='/teacher/templates' element={<TeacherTemplates />} />
    <Route path='/teacher/daily-digest' element={<TeacherDigest />} />
    <Route path='/teacher/students/:id' element={<TeacherStudentProfile />} />
    <Route path='/teacher/assignments' element={<TeacherAssignments />} />
    <Route path='/teacher/announcements' element={<TeacherAnnouncements />} />
    <Route path='/teacher/settings' element={<TeacherSettings />} />
    <Route path='/login' element={<Login />} />
    <Route path='*' element={<Navigate to='/teacher/home' replace />} />
  </Routes></TeacherShell>;
}

function Root() {
  const [user, setUser] = useState<any>(getStoredUser());
  const [onlineLocked, setOnlineLocked] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const sync = () => {
      const token = getToken();
      setUser(getStoredUser());
      get('/auth/me').then((r: any) => {
        const locked = r.mode === 'online' && (!r.authenticated || !token);
        if (locked && token) clearSession(); // süresi dolmuş anahtarı bir kez temizle; döngüye girmez
        setOnlineLocked(locked);
        setChecked(true);
      }).catch(() => { setChecked(true); });
    };
    sync();
    window.addEventListener('auth-change', sync);
    return () => window.removeEventListener('auth-change', sync);
  }, []);

  useEffect(() => {
    if (onlineLocked && window.location.pathname !== '/login') window.history.replaceState(null, '', '/login');
  }, [onlineLocked]);

  // Online modda oturum yoksa tüm menü kilitli: doğrudan giriş/kayıt ekranı.
  if (onlineLocked) return <Login />;
  if (!checked) return null;
  return user?.role === 'teacher' ? <TeacherApp /> : <Shell />;
}

export default function App() {
  return <BrowserRouter><ToastProvider><Root /></ToastProvider></BrowserRouter>;
}
