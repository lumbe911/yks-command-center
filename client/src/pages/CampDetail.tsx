import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Plus, Pencil, Trash2, CheckCircle2, ExternalLink, Clock3, CalendarDays,
  Youtube, Loader2, AlertTriangle, Download, Video as VideoIcon, Link2,
} from 'lucide-react';
import { get, post, put, patch, del, fmtDate, fmtShort, todayStr, addDays } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const prio: Record<string,string> = { high:'Yüksek', medium:'Orta', low:'Düşük' };
const tone: Record<string,any> = { high:'danger', medium:'warn', low:'default' };
const emptyVideo = { title:'', youtube_url:'', duration_minutes:40, planned_date: todayStr(), priority:'medium', topic_id:'', notes:'' };

export default function CampDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [camp, setCamp] = useState<any>(null);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(emptyVideo);
  const [editing, setEditing] = useState<string|null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [importPreview, setImportPreview] = useState<any>(null);
  const [importSelected, setImportSelected] = useState<Record<string, boolean>>({});
  const [importOpts, setImportOpts] = useState<any>({ topic_id:'', priority:'medium', planned_date:'' });
  const [busy, setBusy] = useState(false);
  const [autoPlan, setAutoPlan] = useState<any>({ videos_per_day: 2, start_date: todayStr(), skip_weekends: false, only_unplanned: true });
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => Promise.all([get('/camps/'+id), get('/subjects')]).then(([c,s])=>{setCamp(c);setSubjects(s);}).catch((e:any)=>toast.push({type:'error',message:e.message}));
  useEffect(()=>{ load(); },[id]);

  const openNew = () => { setForm({ ...emptyVideo }); setEditing(null); setModal(true); };
  const openEdit = (v:any) => { setForm({ title:v.title, youtube_url:v.youtube_url||'', duration_minutes:v.duration_minutes||40, planned_date:v.planned_date||'', priority:v.priority, topic_id:v.topic_id||'', notes:v.notes||'' }); setEditing(v.id); setModal(true); };
  const save = async () => {
    if (!form.title.trim()) return toast.push({type:'warning',message:'Video başlığı gerekli'});
    const payload = { ...form, duration_minutes: Number(form.duration_minutes)||null, topic_id: form.topic_id||null, planned_date: form.planned_date||null };
    try {
      if (editing) await put('/videos/'+editing, payload); else await post('/camps/'+id+'/videos', payload);
      toast.push({type:'success',message:editing?'Video güncellendi':'Video eklendi'}); setModal(false); load();
    } catch(e:any){ toast.push({type:'error',message:e.message}); }
  };
  const toggle = async (v:any) => {
    try { await patch('/videos/'+v.id+'/toggle'); toast.push({type:'success',message:v.watched?'İzlenmedi olarak işaretlendi':'Video tamamlandı • kamp ve konu ilerlemesi güncellendi'}); load(); }
    catch(e:any){ toast.push({type:'error',message:e.message}); }
  };
  const remove = (v:any) => confirm(v.title+' silinsin mi?', 'Bu video kamp kayıtlarından kalıcı olarak kaldırılacak.', async()=>{
    try { await del('/videos/'+v.id); toast.push({type:'success',message:'Video silindi'}); load(); } catch(e:any){toast.push({type:'error',message:e.message});}
  });

  const previewImport = async () => {
    if (!importUrl.trim()) return toast.push({type:'warning',message:'Önce bir YouTube bağlantısı gir'});
    setBusy(true);
    try {
      const p = await post('/youtube/preview', { url: importUrl.trim() });
      setImportPreview(p);
      setImportSelected(Object.fromEntries((p.videos||[]).map((v:any)=>[v.youtube_video_id, true])));
    } catch(e:any) { setImportPreview(null); toast.push({type:'error',message:e.message}); }
    finally { setBusy(false); }
  };

  const runImport = async () => {
    if (!importPreview) return;
    const selected = Object.entries(importSelected).filter(([,v])=>v).map(([k])=>k);
    if (!selected.length) return toast.push({type:'warning',message:'İçe aktarmak için en az bir video seç'});
    setBusy(true);
    try {
      const r:any = await post('/camps/'+id+'/videos/import', {
        url: importUrl.trim(), selected,
        topic_id: importOpts.topic_id || null,
        priority: importOpts.priority,
        planned_date: importOpts.planned_date || null,
      });
      toast.push({type: r.imported ? 'success' : 'info', message: r.message});
      for (const w of r.warnings || []) toast.push({type:'warning', message:w});
      setImportPreview(null); setImportUrl(''); setImportOpts({ ...importOpts, topic_id:'' });
      load();
    } catch(e:any) { toast.push({type:'error',message:e.message}); }
    finally { setBusy(false); }
  };

  if (!camp) return <div className='p-8 text-muted'>Yükleniyor...</div>;
  const overdue = camp.videos.filter((v:any)=>!v.watched && v.planned_date && v.planned_date < todayStr()).length;
  const autoCandidates = camp.videos.filter((v:any)=>!v.watched && (!autoPlan.only_unplanned || !v.planned_date));
  const daysToTarget = camp.target_end_date
    ? Math.max(1, Math.ceil((new Date(camp.target_end_date + 'T00:00:00').getTime() - new Date(todayStr() + 'T00:00:00').getTime()) / 86400000) + 1)
    : null;
  const suggestedPerDay = daysToTarget ? Math.max(1, Math.ceil(autoCandidates.length / daysToTarget)) : null;
  const estimateDays = (count: number, perDay: number, skipWeekends: boolean, start: string) => {
    if (!count) return 0;
    if (!skipWeekends) return Math.ceil(count / perDay);
    let days = 0, remaining = count, cursor = start, guard = 0;
    while (remaining > 0 && guard++ < 1000) {
      const dow = new Date(cursor + 'T00:00:00').getDay();
      if (dow !== 0 && dow !== 6) { remaining -= perDay; days++; }
      cursor = addDays(cursor, 1);
    }
    return days;
  };
  const autoSchedule = async () => {
    setBusy(true);
    try {
      const r: any = await post(`/camps/${id}/auto-schedule`, autoPlan);
      toast.push({ type: r.updated ? 'success' : 'info', message: r.message });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBusy(false); }
  };
  const allSelected = importPreview ? importPreview.videos.every((v:any)=>importSelected[v.youtube_video_id]) : false;

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <button onClick={()=>nav('/camps')} className='inline-flex items-center gap-1 text-xs text-muted hover:text-slate-900'><ArrowLeft size={14}/> Kamplara dön</button>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div className='flex items-start gap-4'>
          <span className='flex h-12 w-12 items-center justify-center rounded-xl' style={{background:(camp.color||'#8b7cf6')+'20',color:camp.color||'#8b7cf6'}}><VideoIcon size={20}/></span>
          <div><h1 className='text-2xl font-semibold text-slate-900'>{camp.name}</h1><p className='mt-1 text-sm text-muted'>{camp.exam_type} • {camp.subject} {camp.description?'• '+camp.description:''}</p></div>
        </div>
        <Btn onClick={openNew}><Plus size={16}/> Video Ekle</Btn>
      </div>

      <div className='grid gap-4 sm:grid-cols-4'>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>İlerleme</p><p className='mt-1 text-2xl font-semibold text-slate-900'>%{camp.progress}</p><div className='mt-2'><Progress value={camp.progress} color={camp.color||'#8b7cf6'}/></div></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Toplam Video</p><p className='mt-1 text-2xl font-semibold text-slate-900'>{camp.total_videos}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>İzlenen</p><p className='mt-1 text-2xl font-semibold text-emerald-600'>{camp.completed_videos}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-4'><p className='text-xs text-muted'>Geciken</p><p className={'mt-1 text-2xl font-semibold '+(overdue?'text-red-600':'text-slate-900')}>{overdue}</p></div>
      </div>

      <Card title='Kamp Bilgileri'>
        <div className='grid gap-4 sm:grid-cols-3 text-sm'>
          <div><p className='text-xs text-muted'>Başlangıç</p><p className='mt-1 flex items-center gap-1 text-slate-800'><CalendarDays size={14}/>{fmtDate(camp.start_date)}</p></div>
          <div><p className='text-xs text-muted'>Hedef Bitiş</p><p className='mt-1 flex items-center gap-1 text-slate-800'><CalendarDays size={14}/>{fmtDate(camp.target_end_date)}</p></div>
          <div><p className='text-xs text-muted'>Durum</p><div className='mt-1'><Badge tone={camp.status==='active'?'success':'default'}>{camp.status==='active'?'Aktif':camp.status}</Badge></div></div>
        </div>
      </Card>

      <Card title='YouTube’dan Video İçe Aktar' subtitle='Oynatma listesi veya tek video bağlantısı; videolar orijinal sırayla eklenir, yinelenenler atlanır.'>
        <div className='space-y-3'>
          <div className='flex flex-wrap gap-2'>
            <input className={inputCls+' flex-1 min-w-[240px]'} value={importUrl} onChange={e=>{setImportUrl(e.target.value); setImportPreview(null);}} placeholder='https://www.youtube.com/playlist?list=... veya watch?v=...'/>
            <Btn variant='secondary' onClick={previewImport} disabled={busy}>{busy?<Loader2 size={15} className='animate-spin'/>:<Youtube size={15}/>} Listeyi Getir</Btn>
          </div>

          {importPreview && <div className='space-y-3 rounded-xl border border-border/70 bg-slate-50 p-3'>
            <div className='flex flex-wrap items-center gap-2 text-xs'>
              <Badge tone='info'>{importPreview.kind==='playlist'?'Oynatma listesi':'Tek video'}</Badge>
              {importPreview.playlist_title && <span className='font-medium text-slate-800'>{importPreview.playlist_title}</span>}
              <span className='text-muted'>{importPreview.videos.length} video bulundu</span>
              <button onClick={()=>setImportSelected(Object.fromEntries(importPreview.videos.map((v:any)=>[v.youtube_video_id, !allSelected])))} className='ml-auto text-[11px] text-accent hover:underline'>{allSelected?'Tümünü kaldır':'Tümünü seç'}</button>
            </div>
            {importPreview.warnings?.map((w:string,i:number)=><p key={i} className='flex items-start gap-1 text-[11px] text-amber-700'><AlertTriangle size={12} className='mt-0.5 shrink-0'/>{w}</p>)}
            <div className='max-h-64 space-y-1 overflow-y-auto pr-1'>
              {importPreview.videos.map((v:any,i:number)=><label key={v.youtube_video_id} className='flex cursor-pointer items-center gap-2 rounded-lg border border-border/50 bg-panel px-2 py-1.5 hover:border-accent/40'>
                <input type='checkbox' checked={!!importSelected[v.youtube_video_id]} onChange={e=>setImportSelected({...importSelected,[v.youtube_video_id]:e.target.checked})}/>
                <span className='w-5 text-[10px] text-muted'>{i+1}</span>
                <img src={v.thumbnail_url} alt='' loading='lazy' className='h-9 w-16 rounded object-cover' onError={(e:any)=>{e.currentTarget.style.display='none';}}/>
                <span className='min-w-0 flex-1 truncate text-xs text-slate-800'>{v.title}</span>
                {v.duration_minutes && <span className='text-[10px] text-muted'>{v.duration_minutes} dk</span>}
              </label>)}
            </div>
            <div className='grid gap-2 sm:grid-cols-3'>
              <Field label='Ortak Konu (isteğe bağlı)'><select className={inputCls} value={importOpts.topic_id} onChange={e=>setImportOpts({...importOpts,topic_id:e.target.value})}><option value=''>Otomatik eşleştir</option>{subjects.map(s=><optgroup key={s.id} label={`${s.exam_type} • ${s.name}`}>{s.topics.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select></Field>
              <Field label='Öncelik'><select className={inputCls} value={importOpts.priority} onChange={e=>setImportOpts({...importOpts,priority:e.target.value})}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
              <Field label='İzleneceği Tarih'><input type='date' className={inputCls} value={importOpts.planned_date} onChange={e=>setImportOpts({...importOpts,planned_date:e.target.value})}/></Field>
            </div>
            <div className='flex justify-end'><Btn onClick={runImport} disabled={busy}>{busy?<Loader2 size={15} className='animate-spin'/>:<Download size={15}/>} Seçilenleri İçe Aktar</Btn></div>
          </div>}
        </div>
      </Card>

      <Card title='Videoları Günlere Dağıt' subtitle='“Her gün şu kadar izleyeceğim” de; videolar sırayla günlere yerleşsin. Tek tek tarih vermek istersen videonun kalem simgesini kullan.'>
        <div className='grid gap-3 sm:grid-cols-4'>
          <Field label='Günde kaç video'><input type='number' min={1} max={20} className={inputCls} value={autoPlan.videos_per_day} onChange={e=>setAutoPlan({...autoPlan, videos_per_day: Math.max(1, Math.min(20, Number(e.target.value) || 1))})}/></Field>
          <Field label='Başlangıç'><input type='date' className={inputCls} value={autoPlan.start_date} onChange={e=>setAutoPlan({...autoPlan,start_date:e.target.value})}/></Field>
          <Field label='Hafta sonu'><label className='flex h-[42px] items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs text-slate-600'><input type='checkbox' checked={autoPlan.skip_weekends} onChange={e=>setAutoPlan({...autoPlan,skip_weekends:e.target.checked})}/> Hafta sonunu atla</label></Field>
          <Field label='Kapsam'><label className='flex h-[42px] items-center gap-2 rounded-lg border border-border bg-white px-3 text-xs text-slate-600'><input type='checkbox' checked={autoPlan.only_unplanned} onChange={e=>setAutoPlan({...autoPlan,only_unplanned:e.target.checked})}/> Sadece tarihsizler</label></Field>
        </div>
        <div className='mt-3 flex flex-wrap items-center gap-3'>
          <p className='text-[11px] text-muted'>{autoCandidates.length} video • yaklaşık {estimateDays(autoCandidates.length, autoPlan.videos_per_day, autoPlan.skip_weekends, autoPlan.start_date || todayStr())} gün{suggestedPerDay ? ` • hedefe göre günde ~${suggestedPerDay} video` : ''}</p>
          {suggestedPerDay && suggestedPerDay !== autoPlan.videos_per_day && <button onClick={()=>setAutoPlan({...autoPlan, videos_per_day: Math.min(20, suggestedPerDay)})} className='text-[11px] text-accent hover:underline'>Öneriyi uygula</button>}
          <Btn className='ml-auto' onClick={autoSchedule} disabled={busy || !autoCandidates.length}>{busy ? <Loader2 size={15} className='animate-spin'/> : <CalendarDays size={15}/>} Günlere Dağıt</Btn>
        </div>
      </Card>

      <Card title='Videolar' subtitle={`${camp.videos.length} video • izlendi işaretleyince kamp ve bağlı konu ilerlemesi güncellenir`}>
        {camp.videos.length===0 ? <Empty title='Henüz video eklenmedi' description='YouTube listesi içe aktararak veya elle video ekleyerek takibe başlayabilirsin.' action={<Btn onClick={openNew}><Plus size={15}/> İlk Videoyu Ekle</Btn>}/> :
        <div className='space-y-2'>
          {camp.videos.map((v:any,i:number)=>{
            const late = !v.watched && v.planned_date && v.planned_date < todayStr();
            const thumb = v.thumbnail_url || (v.youtube_video_id ? `https://i.ytimg.com/vi/${v.youtube_video_id}/mqdefault.jpg` : null);
            return <div key={v.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${v.watched?'border-emerald-200 bg-emerald-500/[0.03]':late?'border-red-200 bg-red-500/[0.03]':'border-border/70 bg-slate-50'}`}>
              {thumb ? <a href={v.youtube_url||'#'} target='_blank' rel='noreferrer' className='group relative shrink-0 overflow-hidden rounded-lg'>
                <img src={thumb} alt='' loading='lazy' className='h-20 w-36 object-cover transition duration-300 group-hover:scale-105 sm:h-24 sm:w-44' onError={(e:any)=>{e.currentTarget.style.display='none';}}/>
                <span className='absolute inset-0 flex items-center justify-center bg-black/20 text-white/90 transition group-hover:bg-black/35'><VideoIcon size={20}/></span>
              </a> : <span className='flex h-20 w-36 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 sm:h-24 sm:w-44'><VideoIcon size={20}/></span>}
              <button onClick={()=>toggle(v)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${v.watched?'border-emerald-500 bg-emerald-500/20 text-emerald-600':'border-slate-300 text-transparent hover:border-accent'}`} title={v.watched?'İzlenmedi yap':'İzledi olarak işaretle'}><CheckCircle2 size={14}/></button>
              <span className='w-5 text-center text-xs text-muted'>{i+1}</span>
              <div className='min-w-0 flex-1'>
                <p className={`text-sm font-medium ${v.watched?'text-slate-500 line-through':'text-slate-900'}`}>{v.title}</p>
                <div className='mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted'>
                  <span className='flex items-center gap-1'><CalendarDays size={11}/>{fmtShort(v.planned_date)}</span>
                  <span className='flex items-center gap-1'><Clock3 size={11}/>{v.duration_minutes?v.duration_minutes+' dk':'—'}</span>
                  <Badge tone={tone[v.priority]}>{prio[v.priority]}</Badge>
                  {late && <Badge tone='danger'>Gecikti</Badge>}
                  {v.watched && v.watched_at && <Badge tone='success'>İzlendi • {new Date(v.watched_at).toLocaleDateString('tr-TR')}</Badge>}
                  {v.topic_id && <Badge tone='info'><Link2 size={10} className='mr-0.5'/>{v.topic_name||'Konu'}</Badge>}
                  {v.topic_confidence != null && !v.topic_manual && <span className='text-[10px] text-slate-500'>otomatik eşleşme %{Math.round(Number(v.topic_confidence)*100)}</span>}
                </div>
              </div>
              {v.youtube_url && <a href={v.youtube_url} target='_blank' rel='noreferrer' className='text-muted hover:text-accent' title='YouTube da aç'><ExternalLink size={16}/></a>}
              <button onClick={()=>openEdit(v)} className='text-muted hover:text-slate-900' title='Düzenle'><Pencil size={15}/></button>
              <button onClick={()=>remove(v)} className='text-muted hover:text-red-600' title='Sil'><Trash2 size={15}/></button>
            </div>;
          })}
        </div>}
      </Card>
    </div>

    <Modal open={modal} title={editing?'Video Düzenle':'Kampa Video Ekle'} onClose={()=>setModal(false)}>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Video Başlığı'><input className={inputCls} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder='1. Ders: Temel Kavramlar'/></Field></div>
        <div className='sm:col-span-2'><Field label='YouTube Bağlantısı'><input className={inputCls} value={form.youtube_url||''} onChange={e=>setForm({...form,youtube_url:e.target.value})} placeholder='https://youtube.com/watch?v=...'/></Field></div>
        <Field label='Süre (dakika)'><input type='number' className={inputCls} value={form.duration_minutes} onChange={e=>setForm({...form,duration_minutes:Number(e.target.value)})}/></Field>
        <Field label='İzleneceği Tarih'><input type='date' className={inputCls} value={form.planned_date||''} onChange={e=>setForm({...form,planned_date:e.target.value})}/></Field>
        <Field label='Öncelik'><select className={inputCls} value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
        <Field label='İlgili Konu'><select className={inputCls} value={form.topic_id||''} onChange={e=>setForm({...form,topic_id:e.target.value})}><option value=''>Konu seçilmedi</option>{subjects.map((s:any)=><optgroup key={s.id} label={`${s.exam_type} • ${s.name}`}>{s.topics.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select></Field>
        <div className='sm:col-span-2'><Field label='Not'><textarea rows={2} className={inputCls} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></Field></div>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing?'Kaydet':'Videoyu Ekle'}</Btn></div>
    </Modal>
  </>;
}
