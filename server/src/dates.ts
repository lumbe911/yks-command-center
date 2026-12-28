// Tarih yardımcıları.
// ÖNEMLİ: `toISOString()` UTC döndürür; Türkiye saati (UTC+3) ile gece 00:00-03:00
// arasında bir önceki günü verir. Tarih-only değerler için her zaman yerel saat kullanılır.
export function localDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDayStr(ds: string, n: number): string {
  const [y, m, d] = String(ds).split("-").map(Number);
  const dt = new Date(y || 1970, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + n);
  return localDateStr(dt);
}

// Yerel günün ISO aralığı. ISO zaman damgalarıyla (watched_at, completed_at) karşılaştırmak için.
export function dayRangeIso(ds: string): { start: string; end: string } {
  const [y, m, d] = String(ds).split("-").map(Number);
  const start = new Date(y || 1970, (m || 1) - 1, d || 1, 0, 0, 0, 0);
  const end = new Date(y || 1970, (m || 1) - 1, (d || 1) + 1, 0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}
