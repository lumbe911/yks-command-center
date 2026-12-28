import React, { createContext, useContext, useState } from 'react';
import clsx from 'clsx';
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react';

type Toast = { id: number; type: 'success'|'error'|'info'|'warning'; message: string };
const ToastCtx = createContext<{ push: (t: Omit<Toast,'id'>) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = (t: Omit<Toast,'id'>) => {
    const id = Date.now() + Math.random();
    setToasts(s => [...s, { ...t, id }]);
    setTimeout(() => setToasts(s => s.filter(x => x.id !== id)), 3600);
  };
  return <ToastCtx.Provider value={{ push }}>
    {children}
    <div className='fixed bottom-5 right-5 z-[100] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-40px)]'>
      {toasts.map(t => <div key={t.id} className={clsx('flex items-start gap-3 rounded-xl border px-4 py-3 shadow-soft text-sm animate-in bg-white',
        t.type==='success' && 'border-emerald-200 text-emerald-800',
        t.type==='error' && 'border-red-200 text-red-800',
        t.type==='warning' && 'border-amber-200 text-amber-800',
        t.type==='info' && 'border-indigo-200 text-indigo-800')}>
        {t.type==='success' ? <CheckCircle2 size={17} className='mt-0.5 shrink-0'/> :
         t.type==='error' ? <AlertCircle size={17} className='mt-0.5 shrink-0'/> :
         t.type==='warning' ? <AlertTriangle size={17} className='mt-0.5 shrink-0'/> : <Info size={17} className='mt-0.5 shrink-0'/>}
        <span className='flex-1'>{t.message}</span>
        <button onClick={() => setToasts(s=>s.filter(x=>x.id!==t.id))} className='opacity-50 hover:opacity-100'><X size={15}/></button>
      </div>)}
    </div>
  </ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

export function Confirm({ open, title, description, confirmLabel='Sil', onCancel, onConfirm, danger=true }: {
  open: boolean; title: string; description?: string; confirmLabel?: string;
  onCancel: () => void; onConfirm: () => void; danger?: boolean;
}) {
  if (!open) return null;
  return <div className='fixed inset-0 z-[90] bg-slate-900/30 backdrop-blur-[2px] flex items-center justify-center p-4' onMouseDown={onCancel}>
    <div className='w-full max-w-md rounded-2xl border border-border bg-panel shadow-soft p-6' onMouseDown={e=>e.stopPropagation()}>
      <h3 className='text-lg font-semibold text-slate-900'>{title}</h3>
      {description && <p className='mt-2 text-sm text-muted leading-relaxed'>{description}</p>}
      <div className='mt-6 flex justify-end gap-2'>
        <button onClick={onCancel} className='px-4 py-2 rounded-lg border border-border text-slate-700 hover:bg-panel2 text-sm'>Vazgeç</button>
        <button onClick={onConfirm} className={clsx('px-4 py-2 rounded-lg text-white text-sm font-medium', danger?'bg-red-600 hover:bg-red-500':'bg-accent hover:bg-accent/90')}>{confirmLabel}</button>
      </div>
    </div>
  </div>;
}

export function Modal({ open, title, onClose, children, wide=false }: { open: boolean; title: string; onClose: ()=>void; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return <div className='fixed inset-0 z-[80] bg-slate-900/30 backdrop-blur-[2px] flex items-start justify-center p-4 overflow-y-auto' onMouseDown={onClose}>
    <div className={clsx('w-full rounded-2xl border border-border bg-panel shadow-soft my-6', wide?'max-w-3xl':'max-w-xl')} onMouseDown={e=>e.stopPropagation()}>
      <div className='flex items-center justify-between border-b border-border px-6 py-4'>
        <h3 className='text-base font-semibold text-slate-900'>{title}</h3>
        <button onClick={onClose} className='text-muted hover:text-slate-900'><X size={20}/></button>
      </div>
      <div className='p-6'>{children}</div>
    </div>
  </div>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className='block'>
    <span className='mb-1.5 block text-xs font-medium text-slate-600'>{label}</span>
    {children}
    {hint && <span className='mt-1 block text-[11px] text-muted'>{hint}</span>}
  </label>;
}

export const inputCls = 'w-full rounded-lg bg-white border border-border px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 transition';

export function Btn({ children, variant='primary', size='md', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary'|'secondary'|'ghost'|'danger'|'success'; size?: 'sm'|'md' }) {
  return <button {...props} className={clsx('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed',
    size==='sm'?'px-3 py-1.5 text-xs':'px-4 py-2.5 text-sm',
    variant==='primary' && 'bg-accent text-white hover:bg-accent/90',
    variant==='secondary' && 'border border-border bg-white text-slate-700 hover:bg-panel2',
    variant==='ghost' && 'text-slate-500 hover:text-slate-900 hover:bg-panel2',
    variant==='danger' && 'bg-red-600 text-white hover:bg-red-500',
    variant==='success' && 'bg-emerald-600 text-white hover:bg-emerald-500',
    className)}>{children}</button>;
}

export function Badge({ children, tone='default' }: { children: React.ReactNode; tone?: 'default'|'success'|'warn'|'danger'|'info'|'accent' }) {
  return <span className={clsx('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
    tone==='default' && 'bg-slate-100 text-slate-600',
    tone==='success' && 'bg-emerald-50 text-emerald-700',
    tone==='warn' && 'bg-amber-50 text-amber-700',
    tone==='danger' && 'bg-red-50 text-red-700',
    tone==='info' && 'bg-sky-50 text-sky-700',
    tone==='accent' && 'bg-accent/10 text-accent')}>{children}</span>;
}

export function Card({ children, className, title, subtitle, action }: { children: React.ReactNode; className?: string; title?: string; subtitle?: string; action?: React.ReactNode }) {
  return <div className={clsx('rounded-2xl border border-border bg-panel shadow-soft', className)}>
    {(title || action) && <div className='flex items-start justify-between gap-3 border-b border-border px-5 py-4'>
      <div><h3 className='text-sm font-semibold text-slate-900'>{title}</h3>{subtitle && <p className='mt-0.5 text-xs text-muted'>{subtitle}</p>}</div>
      {action}
    </div>}
    <div className='p-5'>{children}</div>
  </div>;
}

export function Progress({ value, color='#4f46e5', height=6 }: { value: number; color?: string; height?: number }) {
  return <div className='w-full rounded-full bg-slate-100 overflow-hidden' style={{ height }}>
    <div className='h-full rounded-full transition-all duration-500' style={{ width: Math.min(100,Math.max(0,value)) + '%', background: color }}/>
  </div>;
}

export function Empty({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return <div className='flex flex-col items-center justify-center py-14 text-center'>
    <div className='mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400'><Info size={20}/></div>
    <p className='text-sm font-medium text-slate-800'>{title}</p>
    {description && <p className='mt-1 max-w-md text-xs text-muted'>{description}</p>}
    {action && <div className='mt-4'>{action}</div>}
  </div>;
}

export function useConfirm() {
  const [state, setState] = useState<{ title: string; description?: string; onConfirm: ()=>void } | null>(null);
  const confirm = (title: string, description: string | undefined, onConfirm: ()=>void) => setState({ title, description, onConfirm });
  const node = <Confirm open={!!state} title={state?.title||''} description={state?.description} onCancel={()=>setState(null)} onConfirm={()=>{ state?.onConfirm(); setState(null); }}/>;
  const fn = confirm as typeof confirm & { node: React.ReactNode };
  fn.node = node;
  return fn;
}
