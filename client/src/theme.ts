// Motivasyon/odak için renk temaları: aydınlık ve karanlık.
// Renkler RGB üçlüsü olarak CSS değişkenlerine yazılır; Tailwind bu değişkenleri kullanır.
export interface ThemeColors {
  bg: string; panel: string; panel2: string; border: string; muted: string; accent: string; accent2: string;
}
export interface Theme {
  id: string;
  name: string;
  hint: string;
  mode: 'light' | 'dark';
  glow: string;
  colors: ThemeColors;
}

const LIGHT = { bg: '247 249 252', panel: '255 255 255', panel2: '241 245 249', border: '226 232 240', muted: '100 116 139' };
const DARK = { bg: '8 11 18', panel: '15 20 30', panel2: '22 29 43', border: '35 45 63', muted: '148 163 184' };

export const THEMES: Theme[] = [
  // ---- Aydınlık ----
  { id: 'mor', name: 'Akademik', hint: 'Sakin ve odaklı (varsayılan)', mode: 'light', glow: 'rgba(15,118,110,0.06)', colors: { ...LIGHT, accent: '15 118 110', accent2: '13 148 136' } },
  { id: 'okyanus', name: 'Okyanus', hint: 'Serin ve dingin', mode: 'light', glow: 'rgba(13,148,136,0.05)', colors: { ...LIGHT, accent: '13 148 136', accent2: '2 132 199' } },
  { id: 'orman', name: 'Orman', hint: 'Doğal ve taze', mode: 'light', glow: 'rgba(22,163,74,0.05)', colors: { ...LIGHT, accent: '22 163 74', accent2: '13 148 136' } },
  { id: 'gunbatimi', name: 'Gün Batımı', hint: 'Sıcak ve enerjik', mode: 'light', glow: 'rgba(234,88,12,0.05)', colors: { ...LIGHT, accent: '234 88 12', accent2: '219 39 119' } },
  { id: 'buz', name: 'Buz Mavisi', hint: 'Net ve disiplinli', mode: 'light', glow: 'rgba(2,132,199,0.05)', colors: { ...LIGHT, accent: '2 132 199', accent2: '79 70 229' } },
  { id: 'altin', name: 'Altın', hint: 'Motivasyon ve başarı', mode: 'light', glow: 'rgba(217,119,6,0.05)', colors: { ...LIGHT, accent: '217 119 6', accent2: '234 88 12' } },
  { id: 'neon', name: 'Fuşya', hint: 'Cesur ve dinamik', mode: 'light', glow: 'rgba(192,38,211,0.05)', colors: { ...LIGHT, accent: '192 38 211', accent2: '79 70 229' } },
  { id: 'ates', name: 'Ateş', hint: 'Hırs ve kararlılık', mode: 'light', glow: 'rgba(220,38,38,0.05)', colors: { ...LIGHT, accent: '220 38 38', accent2: '234 88 12' } },
  { id: 'lavanta', name: 'Lavanta', hint: 'Yumuşak ve sakin', mode: 'light', glow: 'rgba(147,51,234,0.05)', colors: { ...LIGHT, accent: '147 51 234', accent2: '192 38 211' } },
  { id: 'seftali', name: 'Şeftali', hint: 'Neşeli ve sıcak', mode: 'light', glow: 'rgba(244,63,94,0.05)', colors: { ...LIGHT, accent: '244 63 94', accent2: '249 115 22' } },
  { id: 'gul', name: 'Gül', hint: 'Zarif ve motive edici', mode: 'light', glow: 'rgba(225,29,72,0.05)', colors: { ...LIGHT, accent: '225 29 72', accent2: '147 51 234' } },
  // ---- Karanlık ----
  { id: 'gece', name: 'Gece', hint: 'Koyu ve odaklı', mode: 'dark', glow: 'rgba(129,140,248,0.12)', colors: { ...DARK, accent: '129 140 248', accent2: '99 102 241' } },
  { id: 'komur', name: 'Kömür', hint: 'Nötr ve sakin', mode: 'dark', glow: 'rgba(251,191,36,0.08)', colors: { bg: '12 12 14', panel: '20 20 24', panel2: '28 28 34', border: '42 42 52', muted: '156 163 175', accent: '251 191 36', accent2: '251 146 60' } },
  { id: 'derin', name: 'Derin Mor', hint: 'Yaratıcı ve derin', mode: 'dark', glow: 'rgba(192,132,252,0.12)', colors: { bg: '12 9 20', panel: '21 16 33', panel2: '30 23 46', border: '46 36 68', muted: '167 157 188', accent: '192 132 252', accent2: '139 124 246' } },
  { id: 'geceOkyanus', name: 'Okyanus Gece', hint: 'Serin ve huzurlu', mode: 'dark', glow: 'rgba(45,212,191,0.12)', colors: { bg: '6 14 20', panel: '11 23 32', panel2: '16 32 44', border: '28 48 64', muted: '148 170 185', accent: '45 212 191', accent2: '56 189 248' } },
];

const STORAGE_KEY = 'yks-theme';

export function getThemeId(): string {
  try { return localStorage.getItem(STORAGE_KEY) || 'mor'; } catch { return 'mor'; }
}

export function getTheme(id = getThemeId()): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(id: string): Theme {
  const theme = getTheme(id);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.colors)) root.style.setProperty(`--c-${key}`, value);
  root.style.setProperty('--theme-glow', theme.glow);
  root.dataset.theme = theme.id;
  root.dataset.mode = theme.mode;
  try { localStorage.setItem(STORAGE_KEY, theme.id); } catch {}
  window.dispatchEvent(new CustomEvent('theme-change', { detail: theme.id }));
  return theme;
}
