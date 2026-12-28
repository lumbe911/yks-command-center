import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, CheckCircle2, ArrowRight, CalendarRange, GripVertical, Sparkles, Send, X } from 'lucide-react';
import { get, post, put, del, todayStr, addDays, dateStr, fmtShort } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, Progress, inputCls, useConfirm, useToast } from '../ui';

const typeLabel: Record<string,string> = { video:'Video İzleme', question:'Soru Çözümü', review:'Konu Tekrarı', exam:'Deneme Sınavı', analysis:'Yanlış Analizi', general:'Genel Tekrar' };
const tone: Record<string,any> = { high:'danger', medium:'warn', low:'default' };
const emptyTask = { title:'', subject:'', date: todayStr(), start_time:'', estimated_minutes:45, task_type:'general', priority:'medium', description:'' };

export default function Program() {
  const [view, setView] = useState<'day'|'week'|'month'>('day');
  const [anchor, setAnchor] = useState(todayStr());
  const [tasks, setTasks] = useState<any[]>([]);
  const [camps, setCamps] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(emptyTask);
  const [editing, setEditing] = useState<string|null>(null);
  const [dragId, setDragId] = useState<string|null>(null);
  const [dragOver, setDragOver] = useState<string|null>(null);
  const [aiModal, setAiModal] = useState(false);
  const [aiForm, setAiForm] = useState({ mode:'today' as 'today'|'week', focusSubjects:[] as string[], note:'', maxMinutes:240 });
  const [aiPlan, setAiPlan] = useState<any>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const range = () => {
    if (view==='day') return { from: anchor, to: anchor };
    if (view==='week') {
      const d = new Date(anchor+'T00:00:00'); const day = (d.getDay()+6)%7;
      const from = addDays(anchor,-day); return { from, to: addDays(from,6) };
    }
    return { from: anchor.slice(0,7)+'-01', to: anchor.slice(0,7)+'-31' };
  };
  const load = () => {
    const r = range();
    Promise.all([get(`/tasks?from=${r.from}&to=${r.to}`), get('/camps'), get('/subjects')])
      .then(([t,c,s])=>{setTasks(t);setCamps(c);setSubjects(s);}).catch((e:any)=>toast.push({type:'error',message:e.message}));
  };
  useEffect(()=>{ load(); },[view,anchor]);

  const shift = (dir:number) => {
    const d = new Date(anchor+'T00:00:00');
    if (view==='day') d.setDate(d.getDate()+dir);
    else if (view==='week') d.setDate(d.getDate()+dir*7);
    else d.setMonth(d.getMonth()+dir);
    setAnchor(dateStr(d));
  };

  const openNew = (date?:string, time?:string) => { setForm({...emptyTask,date:date||anchor,start_time:time||''}); setEditing(null); setModal(true); };
  const openEdit = (t:any) => { setForm({title:t.title,subject:t.subject||'',date:t.date||'',start_time:t.start_time||'',estimated_minutes:t.estimated_minutes||45,task_type:t.task_type,priority:t.priority,description:t.description||''}); setEditing(t.id); setModal(true); };
  const save = async () => {
    if (!form.title.trim()) return toast.push({type:'warning',message:'Görev başlığı gerekli'});
    const payload = {...form, subject: form.subject||null, date: form.date||null, start_time: form.start_time||null, estimated_minutes:Number(form.estimated_minutes)};
    try {
      if(editing) await put('/tasks/'+editing,payload); else await post('/tasks',payload);
      toast.push({type:'success',message:editing?'Görev güncellendi':'Görev eklendi'}); setModal(false); load();
    } catch(e:any){toast.push({type:'error',message:e.message});}
  };
  const toggle = async (t:any) => {
    try { await put('/tasks/'+t.id,{status:t.status==='done'?'pending':'done'}); toast.push({type:'success',message:t.status==='done'?'Görev yeniden açıldı':'Görev tamamlandı'}); load(); }
    catch(e:any){toast.push({type:'error',message:e.message});}
  };
  const remove = (t:any)=>confirm(t.title+' silinsin mi?',undefined,async()=>{ try{await del('/tasks/'+t.id);toast.push({type:'success',message:'Görev silindi'});load();}catch(e:any){toast.push({type:'error',message:e.message});} });

  const onDrop = async (targetDate:string, targetId?:string, targetTime?:string) => {
    if (!dragId || dragId===targetId) return;
    const dragged = tasks.find(x=>x.id===dragId);
    if (!dragged) return;
    const others = tasks
      .filter(x=>x.date===targetDate && x.id!==dragId)
      .sort((a,b)=>a.order_index-b.order_index || String(a.start_time||'99:99').localeCompare(String(b.start_time||'99:99')));
    const insertAt = targetId ? others.findIndex(x=>x.id===targetId) : -1;
    const ordered = [...others];
    ordered.splice(insertAt<0?ordered.length:insertAt, 0, dragged);
    const items = ordered.map((x,i)=>({
      id: x.id,
      date: targetDate,
      order_index: i,
      start_time: x.id===dragId ? (targetTime || x.start_time || null) : (x.start_time || null),
    }));
    try {
      await post('/tasks/reorder',{items});
      toast.push({type:'success',message:insertAt<0?'Görev güne taşındı':'Sıralama güncellendi'});
      setDragId(null); setDragOver(null); load();
    } catch(e:any){toast.push({type:'error',message:e.message});}
  };

  const carryOver = async () => {
    const from = todayStr(); const to = addDays(from,1);
    try {
      const pending:any[] = await get(`/tasks?date=${from}&status=pending`);
      if (!pending.length) return toast.push({type:'info',message:'Taşınacak görev yok'});
      confirm(`${pending.length} tamamlanmamış görevi yarına aktar?`, 'Bugünün tamamlanmayan görevleri yarın aynı saatlerde listelenecek.', async()=>{
        try{ const r:any=await post('/tasks/move-incomplete',{from_date:from,to_date:to}); toast.push({type:'success',message:`${r.moved} görev yarına aktarıldı`}); load(); }
        catch(e:any){toast.push({type:'error',message:e.message});}
      });
    } catch(e:any){toast.push({type:'error',message:e.message});}
  };

  const generateAiPlan = async () => {
    try {
      const r:any = await post('/ai/plan',{...aiForm,date: view==='week'?range().from:anchor});
      setAiPlan(r); toast.push({type:'success',message:'Plan önerisi hazır'});
    } catch(e:any){toast.push({type:'error',message:e.message});}
  };
  const applyAiPlan = async () => {
    if (!aiPlan) return;
    setSavingPlan(true);
    try {
      let count=0;
      for (const day of aiPlan.plan) {
        for (const it of day.items) {
          await post('/tasks',{
            title:it.title, subject:it.subject||null, date:it.suggested_date||day.date,
            start_time:it.suggested_start_time||null, estimated_minutes:it.estimated_minutes||30,
            task_type:['video','question','review','exam','analysis'].includes(it.task_type)?it.task_type:'general',
            priority:it.priority||'medium', description:(it.reason||'')+(it.source_video_id?' | Video kaynağı: '+it.source_video_id:'')
          });
          count++;
        }
      }
      toast.push({type:'success',message:`${count} görev programa eklendi`}); setAiModal(false); setAiPlan(null); load();
    } catch(e:any){toast.push({type:'error',message:e.message});} finally{setSavingPlan(false);}
  };

  const days = view==='day'?[anchor] : view==='week' ? Array.from({length:7},(_,i)=>addDays(range().from,i)) : [];
  if (view==='month') {
    const start = range().from; const first = new Date(start+'T00:00:00'); const dayCount = new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    for(let i=1;i<=dayCount;i++) days.push(`${start.slice(0,7)}-${String(i).padStart(2,'0')}`);
  }

  const subjectNames = Array.from(new Set(subjects.map((s:any)=>s.name))) as string[];

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div><p className='text-xs text-muted uppercase tracking-widest'>Zaman Yönetimi</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Günlük Programım</h1><p className='mt-1 text-sm text-muted'>Görevleri sürükleyip bırakarak sırala, tamamla veya sonraki güne aktar.</p></div>
        <div className='flex flex-wrap gap-2'>
          <Btn variant='secondary' onClick={carryOver}><ArrowRight size={15}/> Kalanları Yarına Aktar</Btn>
          <Btn variant='secondary' onClick={()=>{setAiModal(true);setAiPlan(null);}}><Sparkles size={15}/> AI Plan Öner</Btn>
          <Btn onClick={()=>openNew()}><Plus size={16}/> Görev Ekle</Btn>
        </div>
      </div>

      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='inline-flex rounded-lg border border-border bg-panel p-1'>
          {([['day','Günlük'],['week','Haftalık'],['month','Aylık']] as const).map(([k,l])=><button key={k} onClick={()=>setView(k)} className={`rounded-md px-3 py-1.5 text-xs ${view===k?'bg-accent text-white':'text-muted hover:text-slate-900'}`}>{l}</button>)}
        </div>
        <div className='flex items-center gap-2'>
          <Btn variant='secondary' size='sm' onClick={()=>shift(-1)}>‹</Btn>
          <span className='min-w-[160px] text-center text-sm text-slate-800'>{anchor}</span>
          <Btn variant='secondary' size='sm' onClick={()=>shift(1)}>›</Btn>
          <Btn variant='ghost' size='sm' onClick={()=>setAnchor(todayStr())}>Bugün</Btn>
        </div>
      </div>

      {view==='day' ? <Card title={`${fmtShort(anchor)} Programı`} subtitle={`${tasks.length} görev`}>
        {tasks.length===0 ? <Empty title='Bu gün için program yok' description='Sağ üstteki düğmeyle ilk görevini ekleyebilirsin.' action={<Btn onClick={()=>openNew()}><Plus size={15}/> Görev Ekle</Btn>}/> :
        <div className='space-y-2'>
          {tasks.map(t=><div key={t.id} draggable onDragStart={()=>setDragId(t.id)} onDragEnd={()=>{setDragId(null);setDragOver(null);}} onDragOver={e=>{e.preventDefault();setDragOver(t.id);}} onDragLeave={()=>setDragOver(null)} onDrop={e=>{e.preventDefault();onDrop(t.date||anchor,t.id,t.start_time||undefined);}}
            className={`flex flex-wrap items-center gap-3 rounded-xl border bg-slate-50 p-3 ${dragOver===t.id?'drag-over':''} ${t.status==='done'?'border-emerald-200':t.date&&t.date<todayStr()&&t.status==='pending'?'border-red-200':'border-border/70'}`}>
            <GripVertical size={15} className='cursor-grab text-slate-600'/>
            <button onClick={()=>toggle(t)} className={`flex h-6 w-6 items-center justify-center rounded-md border ${t.status==='done'?'border-emerald-500 bg-emerald-500/20 text-emerald-600':'border-slate-300 text-transparent hover:border-accent'}`}><CheckCircle2 size={14}/></button>
            <div className='min-w-0 flex-1'>
              <p className={`text-sm font-medium ${t.status==='done'?'text-slate-500 line-through':'text-slate-900'}`}>{t.title}</p>
              <div className='mt-1 flex flex-wrap gap-2 text-[11px] text-muted'>
                <Badge tone={tone[t.priority]}>{t.priority==='high'?'Yüksek':t.priority==='medium'?'Orta':'Düşük'}</Badge>
                <span>{typeLabel[t.task_type]||t.task_type}</span>{t.subject&&<span>{t.subject}</span>}
                {t.estimated_minutes?<span>~{t.estimated_minutes} dk</span>:null}
                {t.date&&t.date<todayStr()&&t.status==='pending'&&<Badge tone='danger'>Gecikti</Badge>}
              </div>
            </div>
            {t.start_time && <span className='rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600'>{t.start_time}</span>}
            <button onClick={()=>openEdit(t)} className='text-muted hover:text-slate-900'><Pencil size={15}/></button>
            <button onClick={()=>remove(t)} className='text-muted hover:text-red-600'><Trash2 size={15}/></button>
          </div>)}
        </div>}
        <div onDragOver={e=>{e.preventDefault();setDragOver('new-slot');}} onDragLeave={()=>setDragOver(null)} onDrop={e=>{e.preventDefault();onDrop(anchor);}} className={`mt-3 rounded-xl border border-dashed p-3 text-center text-xs ${dragOver==='new-slot'?'drag-over border-accent text-accent':'border-border text-muted'}`}>Buraya bırakarak bu güne taşı</div>
      </Card> :
      <div className={view==='week'?'grid gap-4 lg:grid-cols-7':'grid gap-3 sm:grid-cols-4 lg:grid-cols-7'}>
        {days.map(ds=>{
          const dt = tasks.filter(t=>t.date===ds);
          const done = dt.filter(t=>t.status==='done').length;
          return <div key={ds} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onDrop(ds);}} className='min-h-[220px] rounded-xl border border-border bg-panel p-3'>
            <div className='mb-3 flex items-center justify-between'>
              <div><p className='text-xs font-semibold text-slate-900'>{fmtShort(ds)}</p><p className='text-[10px] text-muted'>{dt.length} görev</p></div>
              <button onClick={()=>openNew(ds)} className='text-muted hover:text-accent'><Plus size={15}/></button>
            </div>
            {dt.length ? <Progress value={dt.length?done/dt.length*100:0} color='#34d399' height={3}/> : null}
            <div className='mt-3 space-y-2'>
              {dt.map(t=><div key={t.id} draggable onDragStart={()=>setDragId(t.id)} className='cursor-grab rounded-lg border border-border/70 bg-slate-50 p-2'>
                <div className='flex items-start gap-1'>
                  <button onClick={()=>toggle(t)} className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${t.status==='done'?'border-emerald-500 text-emerald-600':'border-slate-300 text-transparent'}`}><CheckCircle2 size={11}/></button>
                  <p className={`text-[11px] leading-tight ${t.status==='done'?'text-slate-500 line-through':'text-slate-800'}`}>{t.title}</p>
                </div>
                <div className='mt-1 flex gap-1 pl-5 text-[9px] text-muted'>{t.start_time&&<span>{t.start_time}</span>}{t.subject&&<span>• {t.subject}</span>}</div>
              </div>)}
            </div>
          </div>;
        })}
      </div>}
    </div>

    <Modal open={modal} title={editing?'Görevi Düzenle':'Görev Ekle'} onClose={()=>setModal(false)}>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='sm:col-span-2'><Field label='Görev Başlığı'><input className={inputCls} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder='Matematik 100 soru çöz'/></Field></div>
        <Field label='Ders'><select className={inputCls} value={form.subject||''} onChange={e=>setForm({...form,subject:e.target.value})}><option value=''>Ders seçilmedi</option>{subjectNames.map(s=><option key={s} value={s}>{s}</option>)}{camps.map(c=><option key={c.id} value={c.subject}>{c.subject}</option>)}</select></Field>
        <Field label='Görev Türü'><select className={inputCls} value={form.task_type} onChange={e=>setForm({...form,task_type:e.target.value})}>{Object.entries(typeLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label='Tarih'><input type='date' className={inputCls} value={form.date||''} onChange={e=>setForm({...form,date:e.target.value})}/></Field>
        <Field label='Başlangıç Saati'><input type='time' className={inputCls} value={form.start_time||''} onChange={e=>setForm({...form,start_time:e.target.value})}/></Field>
        <Field label='Tahmini Süre (dk)'><input type='number' className={inputCls} value={form.estimated_minutes} onChange={e=>setForm({...form,estimated_minutes:Number(e.target.value)})}/></Field>
        <Field label='Öncelik'><select className={inputCls} value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option value='high'>Yüksek</option><option value='medium'>Orta</option><option value='low'>Düşük</option></select></Field>
        <div className='sm:col-span-2'><Field label='Açıklama'><textarea rows={2} className={inputCls} value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></Field></div>
      </div>
      <div className='mt-6 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing?'Kaydet':'Görevi Ekle'}</Btn></div>
    </Modal>

    <Modal open={aiModal} title='AI ile Akıllı Program Önerisi' onClose={()=>setAiModal(false)} wide>
      <div className='grid gap-4 sm:grid-cols-2'>
        <Field label='Plan Türü'><select className={inputCls} value={aiForm.mode} onChange={e=>setAiForm({...aiForm,mode:e.target.value as any})}><option value='today'>Bugün</option><option value='week'>Hafta</option></select></Field>
        <Field label='Günlük Süre Sınırı (dk)'><input type='number' className={inputCls} value={aiForm.maxMinutes} onChange={e=>setAiForm({...aiForm,maxMinutes:Number(e.target.value)})}/></Field>
        <div className='sm:col-span-2'><Field label='Odak Dersleri (virgülle ayır)'><input className={inputCls} value={aiForm.focusSubjects.join(', ')} onChange={e=>setAiForm({...aiForm,focusSubjects:e.target.value.split(',').map(s=>s.trim()).filter(Boolean)})} placeholder='Matematik, Türkçe'/></Field></div>
        <div className='sm:col-span-2'><Field label='Not / Tercih'><input className={inputCls} value={aiForm.note} onChange={e=>setAiForm({...aiForm,note:e.target.value})} placeholder='Hafta içi daha az, hafta sonu daha fazla çalışabilirim'/></Field></div>
      </div>
      <div className='mt-4'><Btn onClick={generateAiPlan}><Sparkles size={15}/> Öneri Oluştur</Btn></div>
      {aiPlan && <div className='mt-5 border-t border-border pt-4'>
        <div className='mb-3 flex items-center justify-between'><p className='text-sm font-semibold text-slate-900'>{aiPlan.summary.text}</p><Badge tone='accent'>Onay bekleniyor</Badge></div>
        <div className='max-h-72 space-y-3 overflow-y-auto pr-1'>
          {aiPlan.plan.map((day:any)=><div key={day.date} className='rounded-xl border border-border/70 bg-slate-50 p-3'>
            <p className='mb-2 text-xs font-semibold text-indigo-600'>{day.dayName} • {fmtShort(day.date)} • {Math.round(day.totalMinutes/60*10)/10} saat</p>
            <div className='space-y-1'>{day.items.map((it:any)=><div key={it.title+it.suggested_start_time} className='flex items-center gap-2 text-[11px]'>
              <span className='w-10 text-muted'>{it.suggested_start_time}</span><span className='text-slate-800'>{it.title}</span><span className='ml-auto text-muted'>{it.estimated_minutes} dk</span>
            </div>)}</div>
          </div>)}
        </div>
        <div className='mt-4 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setAiPlan(null)}>Yeniden Oluştur</Btn><Btn onClick={applyAiPlan} disabled={savingPlan}><CheckCircle2 size={15}/> {savingPlan?'Kaydediliyor...':'Planı Onayla ve Kaydet'}</Btn></div>
      </div>}
    </Modal>
  </>;
}
