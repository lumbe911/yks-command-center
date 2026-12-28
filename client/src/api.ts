const TOKEN_KEY = 'yks-token';
const USER_KEY = 'yks-user';

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function getStoredUser(): any | null {
  try { const raw = localStorage.getItem(USER_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function setSession(token: string, user: any) {
  try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch {}
  window.dispatchEvent(new Event('auth-change'));
}
export function clearSession() {
  try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch {}
  window.dispatchEvent(new Event('auth-change'));
}

export async function api<T = any>(path: string, options?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    if (res.status === 401 && getToken()) clearSession();
    let msg = 'İşlem başarısız';
    try { const j = await res.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const get = <T = any>(p: string) => api<T>(p);
export const post = <T = any>(p: string, body: any) => api<T>(p, { method: 'POST', body: JSON.stringify(body) });
export const put = <T = any>(p: string, body: any) => api<T>(p, { method: 'PUT', body: JSON.stringify(body) });
export const patch = <T = any>(p: string, body?: any) => api<T>(p, { method: 'PATCH', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const del = <T = any>(p: string) => api<T>(p, { method: 'DELETE' });

// CSV/PDF gibi ikili dosyaları oturum belirteciyle indirip tarayıcıya kaydeder.
export async function downloadFile(path: string, filename: string) {
  const token = getToken();
  const res = await fetch('/api' + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    if (res.status === 401 && getToken()) clearSession();
    let msg = 'İndirme başarısız';
    try { const j = await res.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fmtDate(d?: string | null) {
  if (!d) return '—';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}
export function fmtShort(d?: string | null) {
  if (!d) return '—';
  return d.slice(5).split('-').reverse().join('.');
}
export function dateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export function todayStr() { return dateStr(new Date()); }
export function addDays(ds: string, n: number) {
  const [y,m,d] = ds.split('-').map(Number);
  const dt = new Date(y, (m||1)-1, d||1);
  dt.setDate(dt.getDate()+n);
  return dateStr(dt);
}
