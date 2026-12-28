import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Pencil, Trash2, Clock3, CalendarDays, Link2, Video as VideoIcon } from 'lucide-react';
import { get, post, put, patch, del, todayStr, fmtShort } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, inputCls, useConfirm, useToast } from '../ui';

export default function Videos() {
  const [videos, setVideos] = useState<any[]>([]);
  const [camps, setCamps] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [filter, setFilter] = useState({ camp_id:'', subject:'', topic_id:'', status:'all' });
  const [edit, setEdit] = useState<any>(null);
  const [bringing, setBringing] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => Promise.all([get('/videos'),get('/camps'),get('/subjects')]).then(([v,c,s])=>{setVideos(v);setCamps(c);setSubjects(s);}).catch((e:any)=>toast.push({type:'error',message:e.message}));
  useEffect(()=>{load();},[]);

  const shown = useMemo(()=>videos.filter(v=>{
    if(filter.camp_id && v.camp_id!==filter.camp_id) return false;
    if(filter.subject && v.camp_subject!==filter.subject) return false;
    if(filter.topic_id && v.topic_id!==filter.topic_id) return false;
    const today = todayStr();
    if(filter.status==='watched' && !v.watched) return false;
    if(filter.status==='unwatched' && v.watched) return false;
    if(filter.status==='today' && (v.watched || v.planned_date!==today)) return false;
    if(filter.status==='overdue' && (v.watched || !v.planned_date || v.planned_date>=today)) return false;
    return true;
  }),[videos,filter]);

  const toggle = async (v:any)=>{ try{await patch('/videos/'+v.id+'/toggle');toast.push({type:'success',message:v.watched?'İzlenmedi olarak işaretlendi':'Video tamamlandı'});load();}catch(e:any){toast.push({type:'error',message:e.message});} };
  const remove=(v:any)=>confirm(v.title+' silinsin mi?',undefined,async()=>{try{await del('/videos/'+v.id);toast.push({type:'success',message:'Video silindi'});load();}catch(e:any){toast.push({type:'error',message:e.message});}});
  const saveEdit=async()=>{try{await put('/videos/'+edit.id,{planned_date:edit.planned_date||null,priority:edit.priority,duration_minutes:Number(edit.duration_minutes)||null,title:edit.title,topic_id:edit.topic_id||null});toast.push({type:'success',message:'Video güncellendi'});setEdit(null);load();}catch(e:any){toast.push({type:'error',message:e.message});}};

  const overdueCount = videos.filter((v:any)=>!v.watched && v.planned_date && v.planned_date<todayStr()).length;
  const bringOverdue = async () => {
    setBringing(true);
    try {
      const r: any = await post('/videos/overdue-to-today', {});
      toast.push({ type: r.updated ? 'success' : 'info', message: r.message });
      load();
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
    finally { setBringing(false); }
  };

  const statusTabs = [['all','Tümü'],['unwatched','İzlenmemiş'],['watched','İzlenmiş'],['today','Bugün İzlenecek'],['overdue','Geciken']];
  const subjectNames = Array.from(new Set(subjects.map((s:any)=>s.name))) as string[];
  const grouped = camps.map(c=>({...c, videos: shown.filter(v=>v.camp_id===c.id)}));

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div><p className='text-xs text-muted uppercase tracking-widest'>İçerik Takibi</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Video Takip Sistemi</h1><p className='mt-1 text-sm text-muted'>Tüm kamplardan videoları tek yerden filtrele ve takip et.</p></div>

      <Card className='!p-4'>
        <div className='flex flex-wrap items-center gap-3'>
          <div className='inline-flex flex-wrap rounded-lg border border-border bg-white p-1'>
            {statusTabs.map(([k,l])=><button key={k} onClick={()=>setFilter({...filter,status:k})} className={`rounded-md px-3 py-1.5 text-xs ${filter.status===k?'bg-accent text-white':'text-muted hover:text-slate-900'}`}>{l}</button>)}
          </div>
          <div className='ml-auto flex flex-wrap items-center gap-2'>
            {overdueCount > 0 && <Btn size='sm' onClick={bringOverdue} disabled={bringing}><CalendarDays size={14}/> {bringing ? 'Alınıyor...' : `Gecikmiş ${overdueCount} Videoyu Bugüne Al`}</Btn>}
            <select className={inputCls+' !w-auto !py-2'} value={filter.camp_id} onChange={e=>setFilter({...filter,camp_id:e.target.value})}><option value=''>Tüm Kamplar</option>{camps.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select className={inputCls+' !w-auto !py-2'} value={filter.subject} onChange={e=>setFilter({...filter,subject:e.target.value})}><option value=''>Tüm Dersler</option>{subjectNames.map(s=><option key={s} value={s}>{s}</option>)}</select>
            <select className={inputCls+' !w-auto !py-2'} value={filter.topic_id} onChange={e=>setFilter({...filter,topic_id:e.target.value})}><option value=''>Tüm Konular</option>{subjects.map((s:any)=><optgroup key={s.id} label={`${s.exam_type} • ${s.name}`}>{s.topics.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select>
          </div>
        </div>
      </Card>

      {shown.length===0 ? <Card><Empty title='Video bulunamadı' description='Filtreleri değiştirmeyi dene veya kamplara video ekle.'/></Card> :
      <div className='space-y-5'>
        {grouped.filter(g=>g.videos.length>0).map(g=><div key={g.id}>
          <div className='mb-2 flex items-center gap-2'><span className='h-2.5 w-2.5 rounded-full' style={{background:g.color||'#8b7cf6'}}/><h2 className='text-sm font-semibold text-slate-900'>{g.name}</h2><Badge>{g.videos.length} video</Badge></div>
          <div className='grid gap-3 md:grid-cols-2 xl:grid-cols-3'>
            {g.videos.map((v:any)=>{
              const late = !v.watched && v.planned_date && v.planned_date<todayStr();
              const thumb = v.thumbnail_url || (v.youtube_video_id ? `https://i.ytimg.com/vi/${v.youtube_video_id}/mqdefault.jpg` : null);
              return <div key={v.id} className={`rounded-xl border p-4 ${v.watched?'border-emerald-200 bg-emerald-500/[0.03]':late?'border-red-200 bg-red-500/[0.03]':'border-border bg-panel'}`}>
                {thumb ? <a href={v.youtube_url||'#'} target='_blank' rel='noreferrer' className='relative mb-3 block overflow-hidden rounded-lg'>
                  <img src={thumb} alt='' loading='lazy' className='h-32 w-full object-cover' onError={(e:any)=>{e.currentTarget.style.display='none';}}/>
                  <span className='absolute inset-0 flex items-center justify-center bg-black/15 text-white/90'><VideoIcon size={18}/></span>
                </a> : <div className='mb-3 flex h-32 w-full items-center justify-center rounded-lg bg-slate-100 text-slate-600'><VideoIcon size={20}/></div>}
                <div className='flex items-start justify-between gap-2'>
                  <p className={`text-sm font-medium ${v.watched?'text-slate-500 line-through':'text-slate-900'}`}>{v.title}</p>
                  <button onClick={()=>toggle(v)} title={v.watched?'İzlenmedi yap':'İzledi olarak işaretle'} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${v.watched?'border-emerald-500 bg-emerald-500/20 text-emerald-600':'border-slate-300 text-transparent hover:border-accent'}`}><CheckCircle2 size={14}/></button>
                </div>
                <div className='mt-3 flex flex-wrap gap-2 text-[11px] text-muted'>
                  {v.duration_minutes&&<span className='flex items-center gap-1'><Clock3 size={12}/>{v.duration_minutes} dk</span>}
                  <span className='flex items-center gap-1'><CalendarDays size={12}/>{fmtShort(v.planned_date)}</span>
                  <Badge tone={late?'danger':v.watched?'success':v.priority==='high'?'warn':'default'}>{late?'Gecikti':v.watched?'İzlendi':v.priority==='high'?'Yüksek öncelik':'Bekliyor'}</Badge>
                  {v.watched && v.watched_at && <Badge tone='success'>{new Date(v.watched_at).toLocaleDateString('tr-TR')}</Badge>}
                  {v.topic_name && <Badge tone='info'><Link2 size={10} className='mr-0.5'/>{v.topic_name}</Badge>}
                  {v.topic_confidence!=null && !v.topic_manual && <span className='text-[10px] text-slate-500'>%{Math.round(Number(v.topic_confidence)*100)} eşleşme</span>}
                </div>
                <div className='mt-3 flex items-center gap-2 border-t border-border/60 pt-3'>
                  {v.youtube_url ? <a href={v.youtube_url} target='_blank' rel='noreferrer' className='inline-flex items-center gap-1 text-xs text-accent hover:underline'><ExternalLink size={13}/> YouTube'da Aç</a> : <span className='text-[11px] text-slate-600'>Bağlantı yok</span>}
                  <div className='ml-auto flex gap-1'>
                    <button onClick={()=>setEdit({...v})} className='text-muted hover:text-slate-900'><Pencil size={14}/></button>
                    <button onClick={()=>remove(v)} className='text-muted hover:text-red-600'><Trash2 size={14}/></button>
                  </div>
                </div>
              </div>;
            })}
          </div>
        </div>)}
      </div>}
    </div>

    <Modal open={!!edit} title='Videoyu Düzenle' onClose={()=>setEdit(null)}>
      {edit && <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Başlık'><input className={inputCls} value={edit.title||''} onChange={e=>setEdit({...edit,title:e.target.value})}/></Field></div>
        <Field label='İzleneceği Tarih'><input type='date' className={inputCls} value={edit.planned_date||''} onChange={e=>setEdit({...edit,planned_date:e.target.value})}/></Field>
        <Field label='Süre (dk)'><input type='number' className={inputCls} value={edit.duration_minutes||''} onChange={e=>setEdit({...edit,duration_minutes:e.target.value})}/></Field>
        <Field label='Öncelik'><select className={inputCls} value={edit.priority} onChange={e=>setEdit({...edit,priority:e.target.value})}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
        <div className='sm:col-span-2'><Field label='İlgili Konu' hint='Otomatik eşleşmeyi elle değiştirebilirsin.'><select className={inputCls} value={edit.topic_id||''} onChange={e=>setEdit({...edit,topic_id:e.target.value})}><option value=''>Konu seçilmedi</option>{subjects.map((s:any)=><optgroup key={s.id} label={`${s.exam_type} • ${s.name}`}>{s.topics.map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select></Field></div>
      </div>}
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setEdit(null)}>Vazgeç</Btn><Btn onClick={saveEdit}>Kaydet</Btn></div>
    </Modal>
  </>;
}
