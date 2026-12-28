import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import { get, fmtShort } from '../api';
import { Badge, Card, Empty, Progress } from '../ui';

const COLORS = ['#7c3aed','#2563eb','#059669','#d97706','#db2777','#16a34a','#ea580c','#0d9488','#9333ea'];

export default function Stats() {
  const [d, setD] = useState<any>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [campStats, setCampStats] = useState<any[]>([]);
  useEffect(()=>{
    Promise.all([get('/dashboard'),get('/exams'),get('/camps')]).then(([a,b,c])=>{setD(a);setExams(b);setCampStats(c);}).catch(()=>{});
  },[]);
  if(!d) return <div className='p-8 text-muted'>Yükleniyor...</div>;

  const pieData = d.subjectProgress.filter((s:any)=>s.total>0).map((s:any)=>({name:s.name,value:s.completed}));
  const subjectBars = d.subjectProgress.filter((s:any)=>s.total>0);
  const examTrend = [...exams].reverse().map(e=>({name:e.name.slice(0,12),net:e.total_net}));

  return <div className='space-y-5 animate-in'>
    <div><p className='text-xs text-muted uppercase tracking-widest'>Analiz</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>İstatistikler</h1><p className='mt-1 text-sm text-muted'>Çalışma dağılımın, kamp performansın ve deneme eğilimlerin.</p></div>

    <div className='grid gap-4 sm:grid-cols-4'>
      <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Genel İlerleme</p><p className='mt-1 text-3xl font-semibold text-slate-900'>%{d.overallProgress}</p><div className='mt-2'><Progress value={d.overallProgress}/></div></div>
      <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Bugünkü Başarı</p><p className='mt-1 text-3xl font-semibold text-emerald-600'>%{d.todayStats.pct}</p><p className='mt-1 text-xs text-muted'>{d.todayStats.done}/{d.todayStats.total} görev</p></div>
      <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Aktif Kamp</p><p className='mt-1 text-3xl font-semibold text-slate-900'>{d.activeCampCount}</p><p className='mt-1 text-xs text-muted'>{campStats.length} kayıtlı kamp</p></div>
      <div className='rounded-2xl border border-border bg-panel p-5'><p className='text-xs text-muted'>Deneme Sayısı</p><p className='mt-1 text-3xl font-semibold text-slate-900'>{exams.length}</p><p className='mt-1 text-xs text-muted'>{exams.filter((e:any)=>e.exam_type==='TYT').length} TYT • {exams.filter((e:any)=>e.exam_type==='AYT').length} AYT</p></div>
    </div>

    <div className='grid gap-5 lg:grid-cols-2'>
      <Card title='Ders Bazında Tamamlanan Konular' subtitle='Konu sayısı'>
        {subjectBars.length===0?<Empty title='Veri yok'/>:<div className='h-64'><ResponsiveContainer width='100%' height='100%'>
          <BarChart data={subjectBars} layout='vertical' margin={{left:10}}>
            <CartesianGrid strokeDasharray='3 3' stroke='#e4e7ee' horizontal={false}/>
            <XAxis type='number' allowDecimals={false} tick={{fill:'#64748b',fontSize:10}} axisLine={false}/>
            <YAxis type='category' dataKey='name' width={80} tick={{fill:'#64748b',fontSize:10}} axisLine={false}/>
            <Tooltip cursor={{fill:'#f1f3f7'}} contentStyle={{background:'#ffffff',border:'1px solid #e4e7ee',borderRadius:10,fontSize:12}}/>
            <Bar dataKey='completed' name='Tamamlanan' fill='#7c3aed' radius={[0,5,5,0]}/>
          </BarChart>
        </ResponsiveContainer></div>}
      </Card>
      <Card title='Konu Dağılımı' subtitle='Tamamlanan konuların derslere göre dağılımı'>
        {pieData.length===0?<Empty title='Veri yok'/>:<div className='h-64'><ResponsiveContainer width='100%' height='100%'>
          <PieChart><Pie data={pieData} dataKey='value' nameKey='name' outerRadius={80} label={{fill:'#475569',fontSize:10}}>{pieData.map((_:any,i:number)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}</Pie><Legend wrapperStyle={{fontSize:10}}/><Tooltip contentStyle={{background:'#ffffff',border:'1px solid #e4e7ee',borderRadius:10,fontSize:12}}/></PieChart>
        </ResponsiveContainer></div>}
      </Card>
    </div>

    <div className='grid gap-5 lg:grid-cols-2'>
      <Card title='Kamp İlerlemeleri' subtitle='Video tamamlama oranları'>
        {campStats.length===0?<Empty title='Kamp bulunamadı'/>:<div className='space-y-4'>
          {campStats.map(c=><div key={c.id}>
            <div className='mb-1 flex justify-between text-xs'><span className='text-slate-600'>{c.name}</span><span className='text-muted'>{c.completed_videos}/{c.total_videos} • %{c.progress}</span></div>
            <Progress value={c.progress} color={c.color||'#8b7cf6'}/>
          </div>)}
        </div>}
      </Card>
      <Card title='Deneme Net Eğilimi' subtitle='Toplam net değişimi'>
        {examTrend.length===0?<Empty title='Deneme verisi yok'/>:<div className='h-52'><ResponsiveContainer width='100%' height='100%'>
          <BarChart data={examTrend}>
            <CartesianGrid strokeDasharray='3 3' stroke='#e4e7ee' vertical={false}/>
            <XAxis dataKey='name' tick={{fill:'#64748b',fontSize:10}} axisLine={false}/>
            <YAxis tick={{fill:'#64748b',fontSize:10}} axisLine={false}/>
            <Tooltip contentStyle={{background:'#ffffff',border:'1px solid #e4e7ee',borderRadius:10,fontSize:12}}/>
            <Bar dataKey='net' name='Toplam Net' fill='#2563eb' radius={[5,5,0,0]}/>
          </BarChart>
        </ResponsiveContainer></div>}
        {exams[0] && <div className='mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3'>{exams[0].scores.map((s:any)=><Badge key={s.subject} tone='info'>{s.subject}: {s.net}</Badge>)}</div>}
      </Card>
    </div>
  </div>;
}
