import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ClipboardList } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { get, post, put, del, fmtShort, todayStr } from '../api';
import { Badge, Btn, Card, Empty, Field, Modal, inputCls, useConfirm, useToast } from '../ui';

const tytSubjects = ['Türkçe','Sosyal','Matematik','Fen'];
const aytSubjects = ['Matematik','Fizik','Kimya','Biyoloji'];
const empty = { exam_type:'TYT', name:'', date:todayStr(), notes:'', scores:[] as any[] };

export default function Exams() {
  const [exams, setExams] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<any>(empty);
  const [editing, setEditing] = useState<string|null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  const load=()=>get('/exams').then(setExams).catch((e:any)=>toast.push({type:'error',message:e.message}));
  useEffect(()=>{load();},[]);

  const subjects = form.exam_type==='TYT'?tytSubjects:aytSubjects;
  const openNew=()=>{setForm({...empty,scores:subjects.map(s=>({subject:s,net:0}))});setEditing(null);setModal(true);};
  const openEdit=(e:any)=>{setForm({exam_type:e.exam_type,name:e.name,date:e.date,notes:e.notes||'',scores:subjectsFor(e.exam_type).map(s=>({subject:s,net:e.scores.find((x:any)=>x.subject===s)?.net||0}))});setEditing(e.id);setModal(true);};
  const save=async()=>{
    if(!form.name.trim())return toast.push({type:'warning',message:'Deneme adı gerekli'});
    try{
      const p={...form,scores:form.scores.map((s:any)=>({subject:s.subject,net:Number(s.net)||0}))};
      if(editing)await put('/exams/'+editing,p);else await post('/exams',p);
      toast.push({type:'success',message:editing?'Deneme güncellendi':'Deneme kaydedildi'});setModal(false);load();
    }catch(e:any){toast.push({type:'error',message:e.message});}
  };
  const remove=(e:any)=>confirm(e.name+' silinsin mi?',undefined,async()=>{try{await del('/exams/'+e.id);toast.push({type:'success',message:'Deneme silindi'});load();}catch(e:any){toast.push({type:'error',message:e.message});}});
  const switchType=(t:string)=>{const ss=t==='TYT'?tytSubjects:aytSubjects;setForm({...form,exam_type:t,scores:ss.map(s=>({subject:s,net:0}))});};

  const chartData = [...exams].reverse().map(e=>({ name:e.name.slice(0,14), total:e.total_net, ...Object.fromEntries(e.scores.map((s:any)=>[s.subject,s.net])) }));
  const tyt = exams.filter(e=>e.exam_type==='TYT');
  const ayt = exams.filter(e=>e.exam_type==='AYT');
  const latest = exams[0];
  const prev = exams[1];

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div><p className='text-xs text-muted uppercase tracking-widest'>Performans</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Deneme Takibi</h1><p className='mt-1 text-sm text-muted'>TYT ve AYT netlerini kaydet, ders bazında değişimi izle.</p></div>
        <Btn onClick={openNew}><Plus size={16}/> Deneme Ekle</Btn>
      </div>

      <div className='grid gap-4 sm:grid-cols-3'>
        <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Kayıtlı Deneme</p><p className='mt-1 text-3xl font-semibold text-slate-900'>{exams.length}</p><p className='mt-1 text-xs text-muted'>{tyt.length} TYT • {ayt.length} AYT</p></div>
        <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Son Toplam Net</p><p className='mt-1 text-3xl font-semibold text-indigo-600'>{latest?latest.total_net:'—'}</p><p className='mt-1 text-xs text-muted'>{latest?latest.name:'Henüz deneme yok'}</p></div>
        <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Öncekiye Göre Değişim</p><p className={`mt-1 text-3xl font-semibold ${latest&&prev?(latest.total_net>=prev.total_net?'text-emerald-600':'text-red-600'):'text-slate-900'}`}>{latest&&prev?(latest.total_net>=prev.total_net?'+':'')+(Math.round((latest.total_net-prev.total_net)*100)/100):'—'}</p><p className='mt-1 text-xs text-muted'>Net farkı</p></div>
      </div>

      <Card title='Net Eğrisi' subtitle='Denemelere göre toplam net'>
        {chartData.length===0 ? <Empty title='Grafik için veri yok' description='En az bir deneme kaydettiğinde netlerin burada görünecek.'/> :
        <div className='h-72'><ResponsiveContainer width='100%' height='100%'>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray='3 3' stroke='#e4e7ee' vertical={false}/>
            <XAxis dataKey='name' tick={{fill:'#64748b',fontSize:10}} axisLine={false} tickLine={false}/>
            <YAxis tick={{fill:'#64748b',fontSize:10}} axisLine={false} tickLine={false}/>
            <Tooltip contentStyle={{background:'#ffffff',border:'1px solid #e4e7ee',borderRadius:10,fontSize:12}}/>
            <Legend wrapperStyle={{fontSize:11}}/>
            <Line type='monotone' dataKey='total' name='Toplam' stroke='#7c3aed' strokeWidth={3} dot={{r:4,fill:'#7c3aed'}}/>
            {latest && latest.scores.map((s:any)=><Line key={s.subject} type='monotone' dataKey={s.subject} name={s.subject} stroke={subjectColor(s.subject)} strokeWidth={1.5} dot={{r:2}}/>)}
          </LineChart>
        </ResponsiveContainer></div>}
      </Card>

      <Card title='Deneme Geçmişi' subtitle={`${exams.length} kayıt`}>
        {exams.length===0 ? <Empty title='Deneme kaydı yok' description='İlk denemeni ekleyerek netlerini takip etmeye başla.' action={<Btn onClick={openNew}><Plus size={15}/> Deneme Ekle</Btn>}/> :
        <div className='space-y-2'>
          {exams.map(e=><div key={e.id} className='rounded-xl border border-border/70 bg-slate-50 p-4'>
            <div className='flex flex-wrap items-center gap-3'>
              <span className='flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 text-indigo-600'><ClipboardList size={17}/></span>
              <div className='min-w-0 flex-1'><p className='text-sm font-semibold text-slate-900'>{e.name}</p><p className='text-[11px] text-muted'>{e.exam_type} • {fmtShort(e.date)}{e.notes?' • '+e.notes:''}</p></div>
              <div className='text-right'><p className='text-xl font-semibold text-indigo-600'>{e.total_net}</p><p className='text-[10px] text-muted'>toplam net</p></div>
              <button onClick={()=>openEdit(e)} className='text-muted hover:text-slate-900'><Pencil size={15}/></button>
              <button onClick={()=>remove(e)} className='text-muted hover:text-red-600'><Trash2 size={15}/></button>
            </div>
            <div className='mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3'>
              {e.scores.map((s:any)=><span key={s.subject} className='rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-600'><span className='text-muted'>{s.subject}:</span> <b className='text-slate-900'>{s.net}</b></span>)}
            </div>
          </div>)}
        </div>}
      </Card>
    </div>

    <Modal open={modal} title={editing?'Denemeyi Düzenle':'Yeni Deneme Ekle'} onClose={()=>setModal(false)}>
      <div className='grid gap-4 sm:grid-cols-2'>
        <Field label='Sınav Türü'><select className={inputCls} value={form.exam_type} onChange={e=>switchType(e.target.value)}><option value='TYT'>TYT</option><option value='AYT'>AYT</option></select></Field>
        <Field label='Deneme Adı'><input className={inputCls} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder='Deneme 1'/></Field>
        <Field label='Deneme Tarihi'><input type='date' className={inputCls} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></Field>
        <Field label='Not'><input className={inputCls} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})} placeholder='Örn. Evde çözüldü'/></Field>
        <div className='sm:col-span-2'><p className='mb-2 text-xs font-medium uppercase tracking-wide text-slate-400'>Netler</p>
          <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
            {form.scores.map((s:any,i:number)=><Field key={s.subject} label={s.subject}><input type='number' step='0.25' className={inputCls} value={s.net} onChange={e=>{const arr=[...form.scores];arr[i]={...arr[i],net:e.target.value};setForm({...form,scores:arr});}}/></Field>)}
          </div>
        </div>
      </div>
      <div className='mt-6 flex items-center justify-between'>
        <span className='text-xs text-muted'>Toplam: <b className='text-indigo-600'>{form.scores.reduce((a:number,s:any)=>a+(Number(s.net)||0),0)}</b></span>
        <div className='flex gap-2'><Btn variant='secondary' onClick={()=>setModal(false)}>Vazgeç</Btn><Btn onClick={save}>{editing?'Kaydet':'Denemeyi Kaydet'}</Btn></div>
      </div>
    </Modal>
  </>;
}

function subjectsFor(t:string){return t==='TYT'?tytSubjects:aytSubjects;}
function subjectColor(s:string){const m:Record<string,string>={'Türkçe':'#2563eb','Sosyal':'#ea580c','Matematik':'#7c3aed','Fen':'#059669','Fizik':'#db2777','Kimya':'#d97706','Biyoloji':'#16a34a'};return m[s]||'#64748b';}
