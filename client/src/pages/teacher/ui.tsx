import React from 'react';
import clsx from 'clsx';

export const tInput = 'w-full rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-muted outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15';

export function BigButton({ children, icon, primary = false, danger = false, className, ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ReactNode; primary?: boolean; danger?: boolean }) {
  return <button {...props} className={clsx('inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[15px] font-semibold transition disabled:opacity-50',
    primary && 'bg-[#2563EB] text-white shadow-sm hover:bg-[#1D4ED8]',
    danger && 'border border-red-300 bg-red-50 text-red-700 hover:bg-red-100',
    !primary && !danger && 'border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]',
    className)}>
    {icon}{children}
  </button>;
}

export function BigStat({ label, value, sub, icon }: { label: string; value: React.ReactNode; sub?: string; icon: React.ReactNode }) {
  return <div className='flex items-start gap-4 rounded-2xl border border-[#93C5FD] bg-[#DBEAFE] p-5 shadow-sm'>
    <span className='flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1D4ED8]'>{icon}</span>
    <div className='min-w-0'>
      <p className='text-sm font-medium text-slate-700'>{label}</p>
      <p className='mt-1 text-3xl font-bold leading-none tabular-nums text-slate-900'>{value}</p>
      {sub && <p className='mt-2 text-xs text-muted'>{sub}</p>}
    </div>
  </div>;
}

export function Panel({ title, description, action, children, className }: {
  title?: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return <div className={clsx('rounded-2xl border border-[#93C5FD] bg-[#DBEAFE] p-5 shadow-sm', className)}>
    {(title || action) && <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
      <div>{title && <h2 className='text-lg font-semibold text-slate-900'>{title}</h2>}
        {description && <p className='mt-1 text-sm text-muted'>{description}</p>}</div>
      {action}
    </div>}
    {children}
  </div>;
}

export function Bar({ value, label, right }: { value: number | null; label?: string; right?: string }) {
  const pct = Math.max(0, Math.min(100, Number(value || 0)));
  return <div>
    {(label || right) && <div className='mb-1.5 flex items-center justify-between gap-2 text-sm'>
      <span className='truncate text-slate-700'>{label}</span>
      <span className='shrink-0 font-semibold tabular-nums text-slate-900'>{right ?? `%${pct}`}</span>
    </div>}
    <div className='h-3 overflow-hidden rounded-full bg-[#DBEAFE]'>
      <div className='h-full rounded-full bg-[#2563EB] transition-all' style={{ width: pct + '%' }} />
    </div>
  </div>;
}

export function EmptyBox({ title, help, action }: { title: string; help: string; action?: React.ReactNode }) {
  return <div className='rounded-xl border border-dashed border-[#BFDBFE] bg-[#EFF6FF] px-6 py-10 text-center'>
    <p className='text-base font-semibold text-slate-900'>{title}</p>
    <p className='mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600'>{help}</p>
    {action && <div className='mt-5'>{action}</div>}
  </div>;
}

export function BackButton({ onClick, label = 'Geri Dön' }: { onClick: () => void; label?: string }) {
  return <BigButton onClick={onClick}>← {label}</BigButton>;
}
