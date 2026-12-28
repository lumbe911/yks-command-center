import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Send, AlertTriangle, Info, CheckCircle2, AlertCircle, Wand2, Check, Clock3, School, ArrowRight } from 'lucide-react';
import { get, post, put, fmtShort } from '../api';
import { Badge, Btn, Card, Empty, Modal } from '../ui';

const suggestions = [
  'Bugün ne çalışsam?',
  'Daha fazla çalışmak istiyorum',
  'Bugün boş zamanım var',
  'Geciken videoları bul',
  'Bu haftaki programımı daha dengeli yap',
  'Bugün yapamadığım görevleri yarına dağıt',
];

type Msg = { role:'user'|'ai'; text:string; result?:any };

export default function Assistant() {
  const [insights, setInsights] = useState<any>(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Msg[]>([{role:'ai',text:'Merhaba! Ben YKS Command Center asistanı. Programını, kamplarını ve eksiklerini analiz edebilir; öneri olarak planlar hazırlayabilirim. Bir şeyler deneyebilirsin.'}]);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<any>(null);
  const [daily, setDaily] = useState<any>(null);
  const nav = useNavigate();

  useEffect(()=>{
    get('/ai/insights').then(setInsights).catch(()=>{});
    get('/ai/daily').then(setDaily).catch(()=>{});
  },[]);

  const ask = async (text:string)=>{
    if(!text.trim()||busy)return;
    setMessages(m=>[...m,{role:'user',text}]); setInput(''); setBusy(true);
    try{
      const r:any = await post('/ai/command',{message:text});
      setMessages(m=>[...m,{role:'ai',text:r.message||'İşte sonuç.',result:r}]);
      if(r.kind==='plan_suggestion'&&r.plan) setPlan(r.plan);
    }catch(e:any){setMessages(m=>[...m,{role:'ai',text:'Bir hata oluştu: '+e.message}]);}
    finally{setBusy(false);}
  };

  const applyProposal = async (p:any)=>{
    try{
      if(p.action==='move_incomplete_tasks'){ const r:any=await post('/tasks/move-incomplete',{from_date:p.from_date,to_date:p.to_date}); alert(`${r.moved} görev yarına aktarıldı.`); }
      if(p.action==='create_task'){ await post('/tasks',p.task); alert('Görev eklendi.'); }
      if(p.action==='set_camp_target'){ await put('/camps/'+p.camp_id,{target_end_date:p.target_end_date}); alert(p.camp_name+' hedef tarihi güncellendi.'); }
      if(p.action==='increase_daily_goal'){ await put('/settings',{daily_goal_minutes:String(p.minutes)}); alert('Günlük çalışma hedefi '+p.minutes+' dakikaya çıkarıldı.'); }
      setMessages(m=>m.map(x=>({...x,result:x.result?.proposal?.action===p.action?{...x.result,applied:true}:x.result})));
    }catch(e:any){alert('İşlem uygulanamadı: '+e.message);}
  };

  const savePlan = async ()=>{
    if(!plan)return;
    setBusy(true);
    try{
      let count=0;
      for(const day of plan.plan){
        for(const it of day.items){
          await post('/tasks',{title:it.title,subject:it.subject||null,date:it.suggested_date||day.date,start_time:it.suggested_start_time||null,estimated_minutes:it.estimated_minutes||30,task_type:['video','question','review','exam','analysis'].includes(it.task_type)?it.task_type:'general',priority:it.priority||'medium',description:it.reason||'',camp_id:it.source_camp_id||null,source_video_id:it.source_video_id||null,source_topic_id:it.source_topic_id||null,source_plan_key:`${day.date}|${it.suggested_start_time||''}|${it.title}`});
          count++;
        }
      }
      alert(`${count} görev programa eklendi.`); setPlan(null);
    }catch(e:any){alert('Plan kaydedilemedi: '+e.message);}finally{setBusy(false);}
  };

  return <>
    <div className='space-y-5 animate-in'>
      <div><p className='text-xs text-muted uppercase tracking-widest'>Akıllı Analiz</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Yapay Zekâ Asistanı</h1><p className='mt-1 text-sm text-muted'>Verilerini analiz eder, eksikleri bulur ve plan önerir. Değişiklikler yalnızca sen onaylarsan uygulanır.</p></div>

      {daily && <div className='rounded-2xl border border-accent/30 bg-accent/5 p-4'>
        <div className='flex flex-wrap items-start gap-3'>
          <span className='flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-indigo-600'><Sparkles size={16}/></span>
          <div className='min-w-0 flex-1'>
            <p className='text-sm font-medium text-indigo-700'>Bugünün AI rehberliği</p>
            <p className='mt-1 text-xs leading-relaxed text-muted'>{daily.message}</p>
            {daily.school?.lessons?.length > 0 && <p className='mt-1 flex items-center gap-1 text-[11px] text-slate-400'><School size={12}/> {daily.school.lessons.length} ders • {daily.school.start}–{daily.school.end} • çalışma {daily.studyStart} sonrası</p>}
            <div className='mt-2 flex flex-wrap gap-1.5'>
              {(daily.suggestions||[]).map((s:any)=><button key={s.rank} onClick={()=>ask(s.action?.message||s.title)} className='rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[10px] text-indigo-700 hover:bg-accent/20'>{s.rank}. {s.title}</button>)}
            </div>
          </div>
        </div>
      </div>}

      <div className='grid gap-5 lg:grid-cols-3'>
        <Card title='Sistem Analizi' subtitle='Otomatik tespit edilenler' className='lg:col-span-1'>
          {!insights?<p className='text-sm text-muted'>Analiz ediliyor...</p>: insights.insights.length===0?<Empty title='Öneri yok'/>:<div className='space-y-2 max-h-[520px] overflow-y-auto pr-1'>
            {insights.insights.map((s:any,i:number)=>{
              const icon = s.type==='warning'?<AlertTriangle size={15}/>:s.type==='success'?<CheckCircle2 size={15}/>:s.type==='action'?<Wand2 size={15}/>:<Info size={15}/>;
              const tone = s.type==='warning'?'danger':s.type==='success'?'success':s.type==='action'?'accent':'info';
              return <div key={i} className='rounded-xl border border-border/70 bg-slate-50 p-3'>
                <div className='flex items-start gap-2'><span className={`mt-0.5 ${tone==='danger'?'text-red-600':tone==='success'?'text-emerald-600':tone==='accent'?'text-indigo-600':'text-blue-600'}`}>{icon}</span><div><p className='text-xs font-semibold text-slate-900'>{s.title}</p><p className='mt-1 text-[11px] leading-relaxed text-muted'>{s.detail}</p></div></div>
                {s.action && <button onClick={()=>{
                  if(s.action.kind==='navigate') nav(s.action.to);
                  if(s.action.kind==='suggest_plan') ask(s.action.mode==='week'?'Bu haftaki planımı oluştur':'Bugünkü planımı oluştur');
                }} className='mt-2 text-[11px] text-accent hover:underline'>{s.action.kind==='navigate'?'İlgili sayfaya git →':'Plan önerisi iste →'}</button>}
              </div>;
            })}
          </div>}
        </Card>

        <Card title='Asistan ile Konuş' subtitle='Doğal dilde komut ver' className='lg:col-span-2'>
          <div className='flex h-[440px] flex-col'>
            <div className='flex-1 space-y-3 overflow-y-auto pr-1'>
              {messages.map((m,i)=><div key={i} className={`flex ${m.role==='user'?'justify-end':'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${m.role==='user'?'bg-accent text-white':'border border-border bg-slate-50 text-slate-800'}`}>
                  <p className='leading-relaxed'>{m.text}</p>
                  {m.result?.items && <div className='mt-2 space-y-1'>{m.result.items.slice(0,6).map((it:any)=><p key={it.id} className='text-[11px] text-muted'>• {it.title} {it.planned_date?'('+fmtShort(it.planned_date)+')':''}</p>)}</div>}
                  {m.result?.analysis && <div className='mt-2 grid grid-cols-3 gap-2 text-center'>{Object.entries(m.result.analysis.counts).map(([k,v]:any)=><div key={k} className='rounded-lg bg-slate-100 p-2'><div className='text-sm font-semibold text-slate-900'>{v}</div><div className='text-[9px] text-muted'>{k.replace(/Videos|Tasks|Videos/g,'')}</div></div>)}</div>}
                  {m.result?.guidance && <div className='mt-2 space-y-1'>
                    {m.result.guidance.school?.lessons?.length > 0 && <p className='text-[11px] text-muted'>Okul: {m.result.guidance.school.start}–{m.result.guidance.school.end} • çalışma {m.result.guidance.studyStart} sonrası</p>}
                    {m.result.guidance.suggestions?.map((s:any)=><button key={s.rank} onClick={()=>ask(s.action?.message||s.title)} className='block text-left text-[11px] text-accent hover:underline'>{s.rank}. {s.title} <span className='text-muted'>— {s.detail}</span></button>)}
                  </div>}
                  {m.result?.suggestions?.length > 0 && <div className='mt-2 space-y-1'>{m.result.suggestions.map((s:any)=><button key={s.rank} onClick={()=>ask(s.action?.message||s.title)} className='block text-left text-[11px] text-accent hover:underline'>{s.rank}. {s.title} <span className='text-muted'>— {s.detail}</span></button>)}</div>}
                  {m.result?.proposal && <div className='mt-3 rounded-xl border border-amber-200 bg-amber-500/5 p-3'>
                    <p className='text-[11px] font-semibold text-amber-700'>Öneri — onayın gerekiyor</p>
                    <p className='mt-1 text-[11px] text-muted'>{m.result.proposal.action.replace(/_/g,' ')} • {m.result.proposal.count||''}</p>
                    <button disabled={m.result.applied} onClick={()=>applyProposal(m.result.proposal)} className='mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50'><Check size={13}/> {m.result.applied?'Uygulandı':'Onayla ve Uygula'}</button>
                  </div>}
                  {m.result?.kind==='plan_suggestion' && <button onClick={()=>setPlan(m.result.plan)} className='mt-3 inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs text-white'><Clock3 size={13}/> Planı İncele</button>}
                </div>
              </div>)}
              {busy && <p className='text-xs text-muted'>Düşünüyor...</p>}
            </div>
            <div className='mt-3 flex flex-wrap gap-1 border-t border-border/60 pt-3'>
              {suggestions.slice(0,4).map(s=><button key={s} onClick={()=>ask(s)} className='rounded-full border border-border px-2.5 py-1 text-[10px] text-muted hover:border-accent hover:text-indigo-700'>{s}</button>)}
            </div>
            <div className='mt-3 flex gap-2'>
              <input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')ask(input);}} className='flex-1 rounded-lg bg-white border border-border px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-600 outline-none focus:border-accent' placeholder='Örn. Yarın matematik kampından 2 video ekle'/>
              <Btn onClick={()=>ask(input)} disabled={busy}><Send size={15}/> Gönder</Btn>
            </div>
          </div>
        </Card>
      </div>
    </div>

    <Modal open={!!plan} title='AI Plan Önerisi — Onay Bekleniyor' onClose={()=>setPlan(null)} wide>
      {plan && <>
        <div className='rounded-xl border border-accent/30 bg-accent/10 p-4'><p className='text-sm font-semibold text-slate-900'>{plan.summary.text}</p></div>
        <div className='mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1'>
          {plan.plan.map((day:any)=><div key={day.date} className='rounded-xl border border-border/70 bg-slate-50 p-3'>
            <div className='mb-2 flex items-center justify-between'><p className='text-xs font-semibold text-indigo-600'>{day.dayName} • {fmtShort(day.date)}</p><Badge tone='default'>{Math.round(day.totalMinutes/60*10)/10} saat</Badge></div>
            {day.context?.reasons?.map((r:string,i:number)=><p key={i} className='mb-1 flex items-start gap-1 text-[10px] text-amber-700'><Info size={10} className='mt-0.5 shrink-0'/>{r}</p>)}
            <div className='space-y-1'>{day.items.map((it:any)=><div key={it.title+it.suggested_start_time} title={it.reason||''} className='flex items-center gap-2 text-[11px]'>
              <span className='w-10 text-muted'>{it.suggested_start_time}</span><span className='truncate text-slate-800'>{it.title}</span><span className='ml-auto shrink-0 text-muted'>{it.estimated_minutes} dk</span>
            </div>)}</div>
          </div>)}
        </div>
        <div className='mt-5 flex justify-end gap-2'><Btn variant='secondary' onClick={()=>setPlan(null)}>Vazgeç</Btn><Btn onClick={savePlan} disabled={busy}><Check size={15}/> Onayla ve Kaydet</Btn></div>
      </>}
    </Modal>
  </>;
}
