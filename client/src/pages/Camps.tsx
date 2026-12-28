import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Archive, Trash2, BookOpen, Video, RotateCcw, Youtube, Loader2, CheckCircle2, AlertTriangle, Play } from 'lucide-react';
import { get, post, put, del, fmtShort, todayStr, addDays } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const emptyCamp = { name:'', subject:'Matematik', exam_type:'TYT', description:'', start_date: todayStr(), target_end_date: addDays(todayStr(),60), status:'active', color:'#8b7cf6', youtube_url:'' };

export default function Camps() {
  const [camps, setCamps] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(emptyCamp);
  const [editing, setEditing] = useState<string|null>(null);
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState<any>(null);
  const [previewing, setPreviewing] = useState(false);
  const [ytStatus, setYtStatus] = useState<any>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load = () => {
    Promise.all([get('/camps'), get('/subjects')]).then(([c,s])=>{ setCamps(c); setSubjects(s); }).catch((e:any)=>toast.push({type:'error',message:e.message}));
  };
  useEffect(()=>{ load(); get('/youtube/status').then(setYtStatus).catch(()=>{}); },[]);

  const openNew = () => { setForm({ ...emptyCamp }); setPreview(null); setEditing(null); setModal(true); };
  const openEdit = (c:any) => { setForm({ ...c }); setPreview(null); setEditing(c.id); setModal(true); };

  const previewLink = async () => {
    if (!form.youtube_url?.trim()) return toast.push({type:'warning',message:'Önce bir YouTube bağlantısı gir'});
    setPreviewing(true);
    try { setPreview(await post('/youtube/preview', { url: form.youtube_url.trim() })); }
    catch(e:any) { setPreview(null); toast.push({type:'error',message:e.message}); }
    finally { setPreviewing(false); }
  };

  const save = async () => {
    if (!form.name.trim()) return toast.push({type:'warning',message:'Kamp adı gerekli'});
    try {
      if (editing) await put('/camps/'+editing, form);
      else {
        const created: any = await post('/camps', form);
        if (created.import) {
          toast.push({type: created.import.imported ? 'success' : 'warning',
            message: `${created.import.imported} video içe aktarıldı${created.import.warnings?.length ? ' (uyarılar var)' : ''}.`});
          for (const w of created.import.warnings || []) toast.push({type:'warning',message:w});
        }
      }
      toast.push({type:'success',message:editing?'Kamp güncellendi':'Kamp eklendi'}); setModal(false); load();
    } catch(e:any) { toast.push({type:'error',message:e.message}); }
  };
  const archive = async (c:any) => {
    try { await put('/camps/'+c.id, { status: c.status==='archived'?'active':'archived' }); toast.push({type:'success',message:c.status==='archived'?'Kamp aktifleştirildi':'Kamp arşivlendi'}); load(); }
    catch(e:any){ toast.push({type:'error',message:e.message}); }
  };
  const remove = (c:any) => confirm(`${c.name} silinsin mi?`, 'Bu kampa ait tüm videolar da kalıcı olarak silinecek. Bu işlem geri alınamaz.', async () => {
    try { await del('/camps/'+c.id); toast.push({type:'success',message:'Kamp silindi'}); load(); } catch(e:any){ toast.push({type:'error',message:e.message}); }
  });

  const subjectNames = Array.from(new Set(subjects.map((s:any)=>s.name))) as string[];
  const shown = camps.filter(c => filter==='all' ? true : filter==='active' ? c.status==='active' : filter==='archived' ? c.status==='archived' : c.exam_type===filter);

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div><p className='text-xs text-muted uppercase tracking-widest'>Çalışma Merkezi</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Kamp Yönetimi</h1><p className='mt-1 text-sm text-muted'>Aynı anda birden fazla TYT / AYT kampını takip et.</p></div>
        <Btn onClick={openNew}><Plus size={16}/> Yeni Kamp</Btn>
      </div>

      <div className='flex flex-wrap gap-2'>
        {[['all','Tümü'],['active','Aktif'],['archived','Arşiv'],['TYT','TYT'],['AYT','AYT']].map(([k,l])=>
          <button key={k} onClick={()=>setFilter(k)} className={`rounded-lg border px-3 py-1.5 text-xs ${filter===k?'border-accent bg-accent/15 text-indigo-700':'border-border text-muted hover:text-slate-900'}`}>{l}</button>)}
      </div>

      {shown.length === 0 ? <Card><Empty title='Kamp bulunamadı' description='İlk kamplarını ekleyerek video takibine başlayabilirsin.' action={<Btn onClick={openNew}><Plus size={15}/> Kamp Ekle</Btn>}/></Card> :
      <div className='grid gap-4 md:grid-cols-2 xl:grid-cols-3'>
        {shown.map(c => <div key={c.id} className='group rounded-2xl border border-border bg-panel p-5 shadow-soft hover:border-accent/40 transition'>
          <Link to={'/camps/'+c.id} className='relative -m-5 mb-4 block aspect-video overflow-hidden rounded-t-2xl bg-slate-50'>
            {c.cover_thumbnail_url
              ? <img src={c.cover_thumbnail_url} alt={c.cover_video_title || c.name} loading='lazy' className='h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]' onError={(e:any)=>{e.currentTarget.style.display='none';}}/>
              : <div className='flex h-full w-full items-center justify-center bg-panel2'><BookOpen size={30} style={{color:c.color||'#8b7cf6'}}/></div>}
            <span className='absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition group-hover:opacity-100'>
              <span className='flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg'><Play size={18} fill='currentColor'/></span>
            </span>
            {c.cover_video_title && <span className='absolute inset-x-0 bottom-0 truncate bg-black/60 px-3 py-1.5 text-[11px] text-white'>{c.cover_video_title}</span>}
            <span className='absolute right-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] text-white'>{c.total_videos} video</span>
          </Link>
          <div className='flex items-start justify-between gap-2'>
            <div className='flex items-center gap-3 min-w-0'>
              <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl' style={{background:(c.color||'#8b7cf6')+'20',color:c.color||'#8b7cf6'}}><BookOpen size={19}/></span>
              <div className='min-w-0'><h3 className='truncate text-sm font-semibold text-slate-900'>{c.name}</h3><p className='text-[11px] text-muted'>{c.exam_type} • {c.subject}</p></div>
            </div>
            <Badge tone={c.status==='active'?'success':c.status==='archived'?'default':c.status==='paused'?'warn':'info'}>{c.status==='active'?'Aktif':c.status==='archived'?'Arşiv':c.status==='paused'?'Duraklatıldı':'Tamamlandı'}</Badge>
          </div>
          {c.description && <p className='mt-3 line-clamp-2 text-xs text-muted'>{c.description}</p>}
          <div className='mt-4'>
            <div className='mb-1.5 flex justify-between text-xs'><span className='text-slate-500'>İlerleme</span><span className='text-slate-900 font-medium'>%{c.progress}</span></div>
            <Progress value={c.progress} color={c.color||'#8b7cf6'}/>
          </div>
          <div className='mt-4 grid grid-cols-3 gap-2 text-center'>
            <div className='rounded-lg bg-slate-50 py-2'><div className='text-sm font-semibold text-slate-900'>{c.total_videos}</div><div className='text-[10px] text-muted'>Video</div></div>
            <div className='rounded-lg bg-slate-50 py-2'><div className='text-sm font-semibold text-emerald-600'>{c.completed_videos}</div><div className='text-[10px] text-muted'>İzlendi</div></div>
            <div className='rounded-lg bg-slate-50 py-2'><div className='text-[10px] font-medium text-slate-800 mt-1'>{fmtShort(c.target_end_date||c.start_date)}</div><div className='text-[10px] text-muted'>Hedef</div></div>
          </div>
          <div className='mt-4 flex flex-wrap items-center gap-1'>
            <Link to={'/camps/'+c.id} className='inline-flex items-center gap-1 rounded-lg bg-accent/15 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-accent/25'><Video size={13}/> Detay / Videolar</Link>
            <button onClick={()=>openEdit(c)} className='rounded-lg p-1.5 text-muted hover:bg-panel2 hover:text-slate-900' title='Düzenle'><Pencil size={15}/></button>
            <button onClick={()=>archive(c)} className='rounded-lg p-1.5 text-muted hover:bg-panel2 hover:text-slate-900' title={c.status==='archived'?'Aktifleştir':'Arşivle'}>{c.status==='archived'?<RotateCcw size={15}/>:<Archive size={15}/>}</button>
            <button onClick={()=>remove(c)} className='rounded-lg p-1.5 text-muted hover:bg-red-500/10 hover:text-red-600' title='Sil'><Trash2 size={15}/></button>
          </div>
        </div>)}
      </div>}
    </div>

    <Modal open={modal} title={editing?'Kampı Düzenle':'Yeni Kamp Ekle'} onClose={()=>setModal(false)} wide>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Kamp Adı'><input className={inputCls} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder='TYT Matematik Kampı'/></Field></div>
        <Field label='Ders'><select className={inputCls} value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})}>{subjectNames.map(s=><option key={s} value={s}>{s}</option>)}</select></Field>
        <Field label='Sınav Türü'><select className={inputCls} value={form.exam_type} onChange={e=>setForm({...form,exam_type:e.target.value})}><option value='TYT'>TYT</option><option value='AYT'>AYT</option></select></Field>
        <Field label='Başlangıç Tarihi'><input type='date' className={inputCls} value={form.start_date||''} onChange={e=>setForm({...form,start_date:e.target.value})}/></Field>
        <Field label='Hedef Bitiş Tarihi'><input type='date' className={inputCls} value={form.target_end_date||''} onChange={e=>setForm({...form,target_end_date:e.target.value})}/></Field>
        <Field label='Durum'><select className={inputCls} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value='active'>Aktif</option><option value='paused'>Duraklatıldı</option><option value='completed'>Tamamlandı</option><option value='archived'>Arşiv</option></select></Field>
        <Field label='Vurgu Rengi'><input type='color' className='h-[42px] w-full rounded-lg bg-white border border-border p-1' value={form.color||'#8b7cf6'} onChange={e=>setForm({...form,color:e.target.value})}/></Field>
        <div className='sm:col-span-2'><Field label='Açıklama'><textarea rows={3} className={inputCls} value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})} placeholder='Kampın içeriği, hedefi...'/></Field></div>
        {!editing && <div className='sm:col-span-2 space-y-2 rounded-xl border border-border bg-white p-3'>
          <Field label='YouTube Oynatma Listesi / Video Bağlantısı (isteğe bağlı)' hint={ytStatus?.message}>
            <div className='flex gap-2'>
              <input className={inputCls} value={form.youtube_url||''} onChange={e=>{setForm({...form,youtube_url:e.target.value}); setPreview(null);}} placeholder='https://www.youtube.com/playlist?list=...'/>
              <Btn variant='secondary' onClick={previewLink} disabled={previewing}>{previewing?<Loader2 size={15} className='animate-spin'/>:<Youtube size={15}/>} Önizle</Btn>
            </div>
          </Field>
          {preview && <div className='rounded-lg border border-border/60 bg-panel px-3 py-2 text-xs'>
            <div className='flex flex-wrap items-center gap-2 text-slate-800'>
              <CheckCircle2 size={14} className='text-emerald-600'/>
              <span className='font-medium'>{preview.kind==='playlist'?'Oynatma listesi':'Tek video'}{preview.playlist_title?`: ${preview.playlist_title}`:''}</span>
              <Badge tone='info'>{preview.videos.length} video</Badge>
            </div>
            <ul className='mt-1.5 space-y-0.5 text-[11px] text-muted'>
              {preview.videos.slice(0,4).map((v:any)=><li key={v.youtube_video_id} className='truncate'>• {v.title}{v.duration_minutes?` (${v.duration_minutes} dk)`:''}</li>)}
              {preview.videos.length>4 && <li>• ... +{preview.videos.length-4} video</li>}
            </ul>
            {preview.warnings?.map((w:string,i:number)=><p key={i} className='mt-1 flex items-start gap-1 text-[11px] text-amber-700'><AlertTriangle size={12} className='mt-0.5 shrink-0'/>{w}</p>)}
            <p className='mt-1.5 text-[10px] text-slate-500'>Kampı oluşturduğunda videolar orijinal sırayla içe aktarılır.</p>
          </div>}
        </div>}
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing?'Değişiklikleri Kaydet':'Kampı Oluştur'}</Btn></div>
    </Modal>
  </>;
}
