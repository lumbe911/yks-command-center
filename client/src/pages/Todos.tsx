import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { get, post, put, del, todayStr, fmtShort } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, inputCls, useConfirm, useToast } from '../ui';

const empty = { title:'', subject:'', date:todayStr(), priority:'medium', description:'' };
const tone:Record<string,any> = { high:'danger', medium:'warn', low:'default' };

export default function Todos() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string|null>(null);
  const [tab, setTab] = useState<'active'|'overdue'|'done'>('active');
  const toast = useToast();
  const confirm = useConfirm();

  const load = ()=>Promise.all([get('/tasks'),get('/subjects')]).then(([t,s])=>{setTasks(t);setSubjects(s);}).catch((e:any)=>toast.push({type:'error',message:e.message}));
  useEffect(()=>{load();},[]);

  const filtered = useMemo(()=>tasks.filter(t=>{
    if(tab==='active') return t.status==='pending' && (!t.date || t.date>=todayStr());
    if(tab==='overdue') return t.status==='pending' && t.date && t.date<todayStr();
    return t.status==='done';
  }).sort((a,b)=> (a.date||'9999').localeCompare(b.date||'9999') || (a.priority==='high'?-1:1)),[tasks,tab]);

  const openNew=()=>{setForm({...empty});setEditing(null);setModal(true);};
  const openEdit=(t:any)=>{setForm({title:t.title,subject:t.subject||'',date:t.date||'',priority:t.priority,description:t.description||''});setEditing(t.id);setModal(true);};
  const save=async()=>{
    if(!form.title.trim())return toast.push({type:'warning',message:'Görev başlığı gerekli'});
    try{
      const p={...form,subject:form.subject||null,date:form.date||null,task_type:'general'};
      if(editing) await put('/tasks/'+editing,p); else await post('/tasks',p);
      toast.push({type:'success',message:editing?'Görev güncellendi':'Görev eklendi'});setModal(false);load();
    }catch(e:any){toast.push({type:'error',message:e.message});}
  };
  const toggle=async(t:any)=>{try{await put('/tasks/'+t.id,{status:t.status==='done'?'pending':'done'});toast.push({type:'success',message:t.status==='done'?'Görev yeniden açıldı':'Görev tamamlandı'});load();}catch(e:any){toast.push({type:'error',message:e.message});}};
  const remove=(t:any)=>confirm(t.title+' silinsin mi?',undefined,async()=>{try{await del('/tasks/'+t.id);toast.push({type:'success',message:'Görev silindi'});load();}catch(e:any){toast.push({type:'error',message:e.message});}});

  const counts={active:tasks.filter(t=>t.status==='pending'&&(!t.date||t.date>=todayStr())).length,overdue:tasks.filter(t=>t.status==='pending'&&t.date&&t.date<todayStr()).length,done:tasks.filter(t=>t.status==='done').length};

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div><p className='text-xs text-muted uppercase tracking-widest'>Bağımsız Görevler</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Yapılacaklar</h1><p className='mt-1 text-sm text-muted'>Günlük programa bağlı olmayan işlerini tarih ve önceliğe göre yönet.</p></div>
        <Btn onClick={openNew}><Plus size={16}/> Görev Ekle</Btn>
      </div>

      <div className='flex flex-wrap gap-2'>
        {([['active','Bekleyen'],['overdue','Geciken'],['done','Tamamlanan']] as const).map(([k,l])=><button key={k} onClick={()=>setTab(k)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${tab===k?'border-accent bg-accent/15 text-indigo-700':'border-border text-muted hover:text-slate-900'}`}>{l}<Badge tone={k==='overdue'&&counts[k]?'danger':'default'}>{counts[k]}</Badge></button>)}
      </div>

      <Card title={tab==='active'?'Bekleyen Görevler':tab==='overdue'?'Geciken Görevler':'Tamamlanan Görevler'} subtitle={`${filtered.length} kayıt`}>
        {filtered.length===0 ? <Empty title={tab==='active'?'Bekleyen görev yok':tab==='overdue'?'Gecikmiş görev yok':'Henüz tamamlanmış görev yok'} description={tab==='active'?'Yeni bir görev ekleyerek başlayabilirsin.':'Durum değişiklikleri burada görünecek.'} action={tab==='active'?<Btn onClick={openNew}><Plus size={15}/> Görev Ekle</Btn>:undefined}/> :
        <div className='space-y-2'>
          {filtered.map(t=><div key={t.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${tab==='overdue'?'border-red-200 bg-red-500/[0.03]':t.status==='done'?'border-emerald-200 bg-emerald-500/[0.03]':'border-border/70 bg-slate-50'}`}>
            <button onClick={()=>toggle(t)} className={`flex h-6 w-6 items-center justify-center rounded-md border ${t.status==='done'?'border-emerald-500 bg-emerald-500/20 text-emerald-600':'border-slate-300 text-transparent hover:border-accent'}`}><CheckCircle2 size={14}/></button>
            <div className='min-w-0 flex-1'>
              <p className={`text-sm font-medium ${t.status==='done'?'text-slate-500 line-through':'text-slate-900'}`}>{t.title}</p>
              <div className='mt-1 flex flex-wrap gap-2 text-[11px] text-muted'>{t.subject&&<span>{t.subject}</span>}<span className='flex items-center gap-1'>{fmtShort(t.date)}</span><Badge tone={tone[t.priority]}>{t.priority==='high'?'Yüksek':t.priority==='medium'?'Orta':'Düşük'}</Badge>{tab==='overdue'&&<span className='flex items-center gap-1 text-red-600'><AlertTriangle size={11}/> Gecikti</span>}</div>
            </div>
            <button onClick={()=>openEdit(t)} className='text-muted hover:text-slate-900'><Pencil size={15}/></button>
            <button onClick={()=>remove(t)} className='text-muted hover:text-red-600'><Trash2 size={15}/></button>
          </div>)}
        </div>}
      </Card>
    </div>

    <Modal open={modal} title={editing?'Görevi Düzenle':'Yeni Görev'} onClose={()=>setModal(false)}>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Görev Başlığı'><input className={inputCls} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder='Matematik 100 soru çöz'/></Field></div>
        <Field label='Ders'><select className={inputCls} value={form.subject||''} onChange={e=>setForm({...form,subject:e.target.value})}><option value=''>Ders seçilmedi</option>{Array.from(new Set(subjects.map((s:any)=>s.name))).map((s:any)=><option key={s} value={s}>{s}</option>)}</select></Field>
        <Field label='Tarih'><input type='date' className={inputCls} value={form.date||''} onChange={e=>setForm({...form,date:e.target.value})}/></Field>
        <Field label='Öncelik'><select className={inputCls} value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
        <div className='sm:col-span-2'><Field label='Açıklama'><textarea rows={2} className={inputCls} value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></Field></div>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing?'Kaydet':'Görev Ekle'}</Btn></div>
    </Modal>
  </>;
}
