import { useEffect, useState } from 'react';
import { Database, Trash2, Download, Upload, Info } from 'lucide-react';
import { get, put, post, del, todayStr, getStoredUser } from '../api';
import { Badge, Btn, Card, Field, inputCls, useConfirm, useToast } from '../ui';
import { THEMES, applyTheme, getThemeId } from '../theme';

export default function Settings() {
  const [settings, setSettings] = useState<Record<string,string>>({});
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [themeId, setThemeId] = useState(getThemeId());
  const [account] = useState<any>(getStoredUser());
  const [pw, setPw] = useState({ current: '', next: '' });
  const toast = useToast();
  const confirm = useConfirm();

  useEffect(()=>{
    Promise.all([get('/settings'),get('/dashboard'),get('/camps'),get('/exams')]).then(([s,d,c,e])=>{
      setSettings(s); setStats({progress:d.overallProgress,camps:c.length,videos:c.reduce((a:number,x:any)=>a+x.total_videos,0),tasks:d.todayStats.total,exams:e.length});
    }).catch((e:any)=>toast.push({type:'error',message:e.message})).finally(()=>setLoading(false));
  },[]);

  const save = async (key:string,value:string)=>{ try{await put('/settings',{[key]:value});toast.push({type:'success',message:'Ayar kaydedildi'});}catch(e:any){toast.push({type:'error',message:e.message});} };

  const changePassword = async () => {
    try {
      await post('/auth/password', { current_password: pw.current, new_password: pw.next });
      toast.push({ type: 'success', message: 'Şifre güncellendi' });
      setPw({ current: '', next: '' });
    } catch (e: any) { toast.push({ type: 'error', message: e.message }); }
  };

  const exportData = async ()=>{
    try{
      const [camps,videos,tasks,subjects,exams,timetable,performance,settings] = await Promise.all([get('/camps'),get('/videos'),get('/tasks'),get('/subjects'),get('/exams'),get('/timetable'),get('/performance'),get('/settings')]);
      const blob=new Blob([JSON.stringify({exported_at:new Date().toISOString(),camps,videos,tasks,subjects,exams,timetable,performance,settings},null,2)],{type:'application/json'});
      const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`yks-command-center-${todayStr()}.json`;a.click();URL.revokeObjectURL(url);
      toast.push({type:'success',message:'Veriler dışa aktarıldı'});
    }catch(e:any){toast.push({type:'error',message:e.message});}
  };

  return <>
    {confirm.node}
    <div className='space-y-5 animate-in'>
      <div><p className='text-xs text-muted uppercase tracking-widest'>Tercihler</p><h1 className='mt-1 text-2xl font-semibold text-slate-900'>Ayarlar</h1><p className='mt-1 text-sm text-muted'>Kişisel platformunu özelleştir ve verilerini yönet.</p></div>

      <div className='grid gap-5 lg:grid-cols-2'>
        <Card title='Genel Tercihler' subtitle='Kişisel ayarların'>
          {loading?<p className='text-sm text-muted'>Yükleniyor...</p>:<div className='space-y-4'>
            <Field label='Görünen Ad' hint='Bu bilgi arayüzde kişisel karşılama için kullanılabilir.'><input className={inputCls} defaultValue={settings.display_name||''} onBlur={e=>save('display_name',e.target.value)} placeholder='Adın'/></Field>
            <Field label='Günlük Çalışma Hedefi (dakika)' hint='Ana sayfadaki hedef çubuğu bu değeri kullanır.'><input type='number' className={inputCls} defaultValue={settings.daily_goal_minutes||'240'} onBlur={e=>save('daily_goal_minutes',e.target.value)}/></Field>
            <Field label='Haftalık Çalışma Hedefi (saat)'><input type='number' className={inputCls} defaultValue={settings.weekly_goal_hours||'20'} onBlur={e=>save('weekly_goal_hours',e.target.value)}/></Field>
            <Field label='Hedef Üniversite' hint='Motivasyon amaçlı, sadece sende saklanır.'><input className={inputCls} defaultValue={settings.target_university||''} onBlur={e=>save('target_university',e.target.value)} placeholder='Örn. İstanbul Üniversitesi'/></Field>
            <Field label='YKS Sınav Tarihi' hint='Ana sayfadaki geri sayım bu tarihi kullanır.'><input type='date' className={inputCls} defaultValue={settings.yks_date||''} onBlur={e=>save('yks_date',e.target.value)}/></Field>
          </div>}
        </Card>

        <Card title='Veri Yönetimi' subtitle='Kalıcı yerel veritabanı'>
          <div className='flex items-center gap-3 rounded-xl border border-border/70 bg-slate-50 p-4'>
            <span className='flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600'><Database size={19}/></span>
            <div><p className='text-sm font-medium text-slate-900'>SQLite veritabanı aktif</p><p className='text-[11px] text-muted'>Tüm değişiklikler otomatik kaydedilir.</p></div>
            <div className='ml-auto'><Badge tone='success'>Bağlı</Badge></div>
          </div>
          <div className='mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3'>
            {Object.entries(stats as Record<string, string | number>).map(([k,v])=><div key={k} className='rounded-lg bg-slate-50 p-3 text-center'><div className='text-lg font-semibold text-slate-900'>{v}</div><div className='text-[10px] uppercase text-muted'>{k==='progress'?'İlerleme %':k==='camps'?'Kamp':k==='videos'?'Video':k==='tasks'?'Görev':k==='exams'?'Deneme':k}</div></div>)}
          </div>
          <div className='mt-5 flex flex-wrap gap-2'>
            <Btn variant='secondary' onClick={exportData}><Download size={15}/> Verileri Dışa Aktar</Btn>
          </div>
        </Card>
      </div>

      {account && <Card title='Hesap ve Şifre' subtitle={`${account.name} • ${account.username || ''} • ${account.role === 'teacher' ? 'Öğretmen' : account.role === 'admin' ? 'Yönetici' : 'Öğrenci'}`}>
        <div className='grid gap-3 sm:grid-cols-2'>
          <Field label='Mevcut şifre'><input type='password' className={inputCls} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete='current-password' /></Field>
          <Field label='Yeni şifre (en az 6 karakter)'><input type='password' className={inputCls} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete='new-password' /></Field>
        </div>
        <div className='mt-3 flex justify-end'><Btn onClick={changePassword} disabled={!pw.current || pw.next.length < 6}>Şifreyi Değiştir</Btn></div>
      </Card>}

      <Card title='Görünüm ve Motivasyon' subtitle='Arka plan ve vurgu renkleri • anında uygulanır, bu cihazda hatırlanır'>
        <div className='space-y-4'>
          {(['light', 'dark'] as const).map((mode) => <div key={mode}>
            <p className='mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500'>{mode === 'light' ? 'Aydınlık temalar' : 'Karanlık temalar'}</p>
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
              {THEMES.filter((t) => t.mode === mode).map((t) => <button key={t.id} onClick={() => { applyTheme(t.id); setThemeId(t.id); toast.push({ type: 'success', message: `${t.name} teması uygulandı` }); }}
                className={`rounded-xl border p-2 text-left transition ${themeId === t.id ? 'border-accent ring-1 ring-accent/40' : 'border-border hover:border-accent/40'}`}>
                <span className='flex h-12 w-full items-center justify-center rounded-lg border border-border/60' style={{ background: `rgb(${t.colors.bg})` }}>
                  <span className='h-6 w-10 rounded-md shadow' style={{ background: `linear-gradient(135deg, rgb(${t.colors.accent}), rgb(${t.colors.accent2}))` }} />
                </span>
                <span className='mt-1.5 flex items-center gap-1 text-xs font-medium text-slate-800'>{t.name}{themeId === t.id && <span className='text-[9px] text-accent'>✓</span>}</span>
                <span className='block text-[10px] text-muted'>{t.hint}</span>
              </button>)}
            </div>
          </div>)}
        </div>
      </Card>

      <Card title='Yapay Zekâ Entegrasyonu' subtitle='Modüler servis katmanı'>
        <div className='flex flex-wrap items-start gap-3 rounded-xl border border-border/70 bg-slate-50 p-4'>
          <Info size={17} className='mt-0.5 text-blue-600'/>
          <div className='flex-1'><p className='text-sm font-medium text-slate-900'>Yerel analiz motoru aktif</p><p className='mt-1 text-xs leading-relaxed text-muted'>Asistan şu an verilerini doğrudan analiz ederek çalışır; program önerileri ve eksik tespitleri kullanılabilir. Harici AI sağlayıcı entegrasyonu için sunucu tarafında <code className='rounded bg-slate-100 px-1 text-indigo-600'>server/src/ai.ts</code> servis katmanı hazırdır. API anahtarı yalnızca <code className='rounded bg-slate-100 px-1 text-indigo-600'>server/.env</code> dosyasında tutulur; frontend'e asla gönderilmez. AI çıktıları doğrudan veritabanına yazılmaz — önce onayın istenir.</p></div>
          <Badge tone='info'>Hazır</Badge>
        </div>
      </Card>

      <Card title='Tehlikeli Bölge' subtitle='Bu işlemler geri alınamaz' className='!border-red-900/30'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div><p className='text-sm font-medium text-red-600'>Tüm verileri sil</p><p className='mt-1 text-xs text-muted'>Kamp, video, görev, konu ve deneme kayıtları kalıcı olarak silinir.</p></div>
          <Btn variant='danger' onClick={()=>confirm('Tüm veriler silinsin mi?','Kamp, video, görev, ders, konu, deneme ve ayarlar kalıcı olarak silinir. Bu işlem geri alınamaz; istersen önce dışa aktar.',async()=>{
            try{
              await Promise.all([del('/camps'),del('/tasks'),del('/exams'),del('/subjects'),del('/timetable'),del('/performance'),del('/schedule-files'),del('/notices'),del('/settings')]);
              toast.push({type:'success',message:'Tüm veriler silindi'});
              setTimeout(()=>window.location.reload(),400);
            }
            catch(e:any){toast.push({type:'error',message:e.message});}
          })}><Trash2 size={15}/> Tüm Verileri Sil</Btn>
        </div>
      </Card>
    </div>
  </>;
}
