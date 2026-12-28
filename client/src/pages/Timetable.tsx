import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, Pencil, MapPin, User, Upload,
  Download, FileText, Image as ImageIcon, Loader2,
} from 'lucide-react';
import { get, post, put, del, fmtShort } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, inputCls, useConfirm, useToast } from '../ui';

const DAYS = [
  { v: 1, label: 'Pazartesi' }, { v: 2, label: 'Salı' }, { v: 3, label: 'Çarşamba' },
  { v: 4, label: 'Perşembe' }, { v: 5, label: 'Cuma' }, { v: 6, label: 'Cumartesi' }, { v: 0, label: 'Pazar' },
];
const dayLabel = (v: number) => DAYS.find((d) => d.v === Number(v))?.label || '—';
const emptyLesson = { day_of_week: 1, start_time: '08:00', end_time: '08:40', subject: '', teacher: '', room: '', notes: '', grade: '', exam_type: '' };

function minutes(t?: string | null) { if (!t) return 0; const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); }

export default function Timetable() {
  const [lessons, setLessons] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(emptyLesson);
  const [rows, setRows] = useState<any[]>([{ ...emptyLesson }]);
  const [editing, setEditing] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => Promise.all([get('/timetable'), get('/subjects'), get('/schedule-files')])
    .then(([t, s, f]) => { setLessons(t); setSubjects(s); setFiles(f); })
    .catch((e: any) => toast.push({ type: 'error', message: e.message }));
  useEffect(() => { load(); }, []);

  const openNew = (day?: number) => { setRows([{ ...emptyLesson, day_of_week: day ?? 1 }]); setEditing(null); setModal(true); };
  const openEdit = (l: any) => {
    setForm({ day_of_week: Number(l.day_of_week), start_time: l.start_time, end_time: l.end_time, subject: l.subject || '', teacher: l.teacher || '', room: l.room || '', notes: l.notes || '', grade: l.grade || '', exam_type: l.exam_type || '' });
    setEditing(l.id); setModal(true);
  };

  const updateRow = (i: number, patch: any) => setRows((rs) => rs.map((r, idx) => idx === i ? { ...r, ...patch } : r));
  const addRow = () => setRows((rs) => [...rs, { ...(rs[rs.length - 1] || emptyLesson) }]);
  const removeRow = (i: number) => setRows((rs) => rs.length === 1 ? rs : rs.filter((_, idx) => idx !== i));

  const save = async () => {
    if (editing) {
      if (!form.subject?.trim()) return toast.push({ type: 'warning', message: 'Ders adı gerekli' });
      if (minutes(form.end_time) <= minutes(form.start_time)) return toast.push({ type: 'warning', message: 'Bitiş saati başlangıçtan sonra olmalı' });
      const payload = { ...form, day_of_week: Number(form.day_of_week), grade: form.grade || null, exam_type: form.exam_type || null };
      try {
        await put('/timetable/' + editing, payload);
        toast.push({ type: 'success', message: 'Ders saati güncellendi' });
        setModal(false); load();
      } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
      return;
    }

    const filled = rows.filter((r) => r.subject?.trim());
    if (!filled.length) return toast.push({ type: 'warning', message: 'En az bir ders adı gir' });
    for (const r of filled) {
      if (!r.start_time || !r.end_time) return toast.push({ type: 'warning', message: `${r.subject}: başlangıç ve bitiş saati gerekli` });
      if (minutes(r.end_time) <= minutes(r.start_time)) return toast.push({ type: 'warning', message: `${r.subject}: bitiş saati başlangıçtan sonra olmalı` });
    }
    try {
      const payload = filled.map((r) => ({ ...r, day_of_week: Number(r.day_of_week), grade: r.grade || null, exam_type: r.exam_type || null }));
      const result: any = await post('/timetable/bulk', { lessons: payload });
      toast.push({ type: result.errors.length ? 'warning' : 'success', message: result.message });
      for (const err of result.errors.slice(0, 3)) toast.push({ type: 'error', message: `${err.lesson.subject || 'Satır ' + (err.index + 1)}: ${err.error}` });
      if (!result.errors.length) setModal(false);
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const remove = (l: any) => confirm(`"${l.subject || 'Ders'}" (${dayLabel(l.day_of_week)} ${l.start_time}) silinsin mi?`, undefined, async () => {
    try { await del('/timetable/' + l.id); toast.push({ type: 'success', message: 'Ders saati silindi' }); load(); }
    catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const weekly = useMemo(() => {
    const map: Record<number, any[]> = {};
    for (const d of DAYS) map[d.v] = [];
    for (const l of lessons) (map[Number(l.day_of_week)] ||= []).push(l);
    for (const k of Object.keys(map)) map[Number(k)].sort((a, b) => minutes(a.start_time) - minutes(b.start_time));
    return map;
  }, [lessons]);

  const totalMinutes = lessons.reduce((a, l) => a + Math.max(0, minutes(l.end_time) - minutes(l.start_time)), 0);
  const busiest = useMemo(() => DAYS
    .map((d) => ({ ...d, m: lessons.filter((l) => Number(l.day_of_week) === d.v).reduce((a, l) => a + Math.max(0, minutes(l.end_time) - minutes(l.start_time)), 0) }))
    .sort((a, b) => b.m - a.m)[0], [lessons]);

  const uploadFile = async (file: File) => {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) return toast.push({ type: 'warning', message: 'Dosya çok büyük (en fazla ~1,5 MB).' });
    setUploading(true);
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = () => reject(new Error('Dosya okunamadı'));
        reader.readAsDataURL(file);
      });
      await post('/schedule-files', { name: file.name, mime_type: file.type || null, size: file.size, content });
      toast.push({ type: 'success', message: 'Program dosyası eklendi' });
      if (fileRef.current) fileRef.current.value = '';
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setUploading(false); }
  };

  const removeFile = (f: any) => confirm(`"${f.name}" silinsin mi?`, undefined, async () => {
    try { await del('/schedule-files/' + f.id); load(); } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  });

  const downloadFile = async (f: any) => {
    try {
      const full: any = await get('/schedule-files/' + f.id);
      const a = document.createElement('a');
      a.href = `data:${full.mime_type || 'application/octet-stream'};base64,${full.content}`;
      a.download = full.name;
      a.click();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const subjectNames = Array.from(new Set(subjects.map((s: any) => s.name))) as string[];

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <p className='text-xs uppercase tracking-widest text-muted'>Okul Takvimi</p>
          <h1 className='mt-1 text-2xl font-semibold text-slate-900'>Ders Programı</h1>
          <p className='mt-1 max-w-2xl text-sm text-muted'>Haftalık okul programını gir; akıllı planlayıcı boş zamanlarını ve okul günlerini buna göre hesaplar.</p>
        </div>
        <Btn onClick={() => openNew()}><Plus size={16} /> Ders Saati Ekle</Btn>
      </div>

      <div className='grid gap-4 sm:grid-cols-3'>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Haftalık Ders</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{lessons.length}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Haftalık Süre</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{Math.floor(totalMinutes / 60)}<span className='text-sm text-muted'> sa {totalMinutes % 60} dk</span></p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>En Yoğun Gün</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{busiest?.m ? busiest.label : '—'}</p></div>
      </div>

      <div className='grid gap-3 md:grid-cols-2 xl:grid-cols-3'>
        {DAYS.map((d) => <div key={d.v} className='rounded-2xl border border-border bg-panel'>
          <div className='flex items-center justify-between border-b border-border/70 px-4 py-2.5'>
            <h3 className='text-sm font-semibold text-slate-900'>{d.label}</h3>
            <button onClick={() => openNew(d.v)} className='text-muted hover:text-accent' title='Bu güne ders ekle'><Plus size={14} /></button>
          </div>
          <div className='space-y-2 p-3'>
            {(weekly[d.v] || []).length === 0 ? <p className='py-3 text-center text-[11px] text-muted'>Ders yok</p> :
              weekly[d.v].map((l: any) => <div key={l.id} className='rounded-lg border border-border/60 bg-slate-50 px-3 py-2'>
                <div className='flex items-center gap-2'>
                  <span className='h-2 w-2 rounded-full bg-accent' />
                  <span className='min-w-0 flex-1 truncate text-xs font-medium text-slate-900'>{l.subject || 'Ders'}</span>
                  <button onClick={() => openEdit(l)} className='rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-accent/20 hover:text-slate-900' title='Saati düzenle'>{l.start_time}–{l.end_time}</button>
                  <button onClick={() => openEdit(l)} className='text-muted hover:text-slate-900'><Pencil size={11} /></button>
                  <button onClick={() => remove(l)} className='text-muted hover:text-red-600'><Trash2 size={11} /></button>
                </div>
                {(l.teacher || l.room) && <div className='mt-1 flex flex-wrap gap-2 pl-4 text-[10px] text-muted'>
                  {l.teacher && <span className='flex items-center gap-0.5'><User size={9} />{l.teacher}</span>}
                  {l.room && <span className='flex items-center gap-0.5'><MapPin size={9} />{l.room}</span>}
                </div>}
                {l.notes && <p className='mt-1 pl-4 text-[10px] text-muted'>{l.notes}</p>}
              </div>)}
          </div>
        </div>)}
      </div>

      <Card title='Program Dosyaları' subtitle='İsteğe bağlı görsel veya PDF eki. Dosyalar yalnızca saklanır; otomatik okunmaz/ayrıştırılmaz.'>
        <div className='space-y-3'>
          <div className='flex flex-wrap items-center gap-2'>
            <input ref={fileRef} type='file' accept='image/*,application/pdf' onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0])} className='hidden' />
            <Btn variant='secondary' onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 size={15} className='animate-spin' /> : <Upload size={15} />} Dosya Yükle</Btn>
            <span className='text-[11px] text-muted'>PNG/JPG/PDF • en fazla ~1,5 MB</span>
          </div>
          {files.length === 0 ? <p className='text-xs text-muted'>Henüz dosya eklenmedi.</p> :
            <div className='space-y-1.5'>{files.map((f: any) => <div key={f.id} className='flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-slate-50 px-3 py-2'>
              {String(f.mime_type || '').startsWith('image/') ? <ImageIcon size={14} className='text-accent' /> : <FileText size={14} className='text-accent' />}
              <span className='min-w-0 flex-1 truncate text-xs text-slate-800'>{f.name}</span>
              <Badge>{Math.max(1, Math.round(Number(f.size || 0) / 1024))} KB</Badge>
              <span className='text-[10px] text-muted'>{fmtShort(String(f.created_at).slice(0, 10))}</span>
              <button onClick={() => downloadFile(f)} className='text-muted hover:text-slate-900' title='İndir'><Download size={13} /></button>
              <button onClick={() => removeFile(f)} className='text-muted hover:text-red-600' title='Sil'><Trash2 size={13} /></button>
            </div>)}</div>}
        </div>
      </Card>
    </div>

    <Modal open={modal} title={editing ? 'Ders Saatini Düzenle' : 'Ders Programına Ekle'} onClose={() => setModal(false)} wide={!editing}>
      <datalist id='timetable-subjects'>{subjectNames.map((s) => <option key={s} value={s} />)}</datalist>
      {editing ? <div className='grid gap-4 sm:grid-cols-2'>
        <Field label='Gün'><select className={inputCls} value={form.day_of_week} onChange={(e) => setForm({ ...form, day_of_week: Number(e.target.value) })}>{DAYS.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}</select></Field>
        <Field label='Ders'><input className={inputCls} list='timetable-subjects' value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder='Matematik' /></Field>
        <Field label='Başlangıç'><input type='time' className={inputCls} value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></Field>
        <Field label='Bitiş'><input type='time' className={inputCls} value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></Field>
        <Field label='Öğretmen (isteğe bağlı)'><input className={inputCls} value={form.teacher} onChange={(e) => setForm({ ...form, teacher: e.target.value })} /></Field>
        <Field label='Derslik (isteğe bağlı)'><input className={inputCls} value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} /></Field>
        <Field label='Sınıf düzeyi (isteğe bağlı)'><input className={inputCls} value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} placeholder='11' /></Field>
        <Field label='Sınav kapsamı (isteğe bağlı)'><select className={inputCls} value={form.exam_type} onChange={(e) => setForm({ ...form, exam_type: e.target.value })}><option value=''>Belirtilmedi</option><option value='TYT'>TYT</option><option value='AYT'>AYT</option></select></Field>
        <div className='sm:col-span-2'><Field label='Not (isteğe bağlı)'><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></div>
      </div> : <div className='space-y-2'>
        <p className='text-[11px] text-muted'>Bir güne ait birden fazla dersi tek seferde gir; her satırın saatini ayrı ayarla. Aynı saatte çakışan satırlar eklenmez, diğerleri eklenir.</p>
        <div className='hidden gap-2 px-1 text-[10px] uppercase tracking-widest text-slate-500 sm:grid sm:grid-cols-[1.1fr_0.8fr_0.8fr_1.6fr_36px]'>
          <span>Gün</span><span>Başlangıç</span><span>Bitiş</span><span>Ders</span><span />
        </div>
        {rows.map((r, i) => <div key={i} className='grid gap-2 rounded-xl border border-border/60 bg-slate-50 p-2 sm:grid-cols-[1.1fr_0.8fr_0.8fr_1.6fr_36px] sm:items-center'>
          <select className={inputCls + ' !py-2'} value={r.day_of_week} onChange={(e) => updateRow(i, { day_of_week: Number(e.target.value) })}>{DAYS.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}</select>
          <input type='time' className={inputCls + ' !py-2'} value={r.start_time} onChange={(e) => updateRow(i, { start_time: e.target.value })} />
          <input type='time' className={inputCls + ' !py-2'} value={r.end_time} onChange={(e) => updateRow(i, { end_time: e.target.value })} />
          <input className={inputCls + ' !py-2'} list='timetable-subjects' value={r.subject} onChange={(e) => updateRow(i, { subject: e.target.value })} placeholder='Matematik' />
          <button onClick={() => removeRow(i)} disabled={rows.length === 1} className='flex h-9 items-center justify-center rounded-lg text-muted hover:text-red-600 disabled:opacity-30' title='Satırı kaldır'><Trash2 size={14} /></button>
        </div>)}
        <button onClick={addRow} className='inline-flex items-center gap-1 text-xs text-accent hover:underline'><Plus size={13} /> Satır Ekle</button>
      </div>}
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={() => setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing ? 'Kaydet' : `Hepsini Kaydet${rows.filter((r) => r.subject?.trim()).length > 1 ? ` (${rows.filter((r) => r.subject?.trim()).length})` : ''}`}</Btn></div>
    </Modal>
  </>;
}
