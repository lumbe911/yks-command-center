import { useRef, useState } from 'react';
import { FileText, ExternalLink, Paperclip, X, Upload } from 'lucide-react';
import { getToken } from '../api';

export type AttachmentDraft = {
  attachment_name?: string;
  attachment_file?: string;
  attachment_url?: string;
};

export const MAX_PDF_MB = 8;

export function readPdf(file: File): Promise<AttachmentDraft> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_PDF_MB * 1024 * 1024) return reject(new Error(`PDF en fazla ${MAX_PDF_MB} MB olabilir`));
    if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return reject(new Error('Yalnızca PDF dosyası seçebilirsiniz'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.onload = () => resolve({
      attachment_name: file.name,
      attachment_file: String(reader.result || ''),
      attachment_url: '',
    });
    reader.readAsDataURL(file);
  });
}

export function AttachmentField({ value, onChange, compact = false, materials, materialId = '', onMaterialChange }: {
  value: AttachmentDraft;
  onChange: (next: AttachmentDraft) => void;
  compact?: boolean;
  materials?: any[];
  materialId?: string;
  onMaterialChange?: (id: string) => void;
}) {
  const [mode, setMode] = useState<'pdf' | 'link' | 'library'>(materialId ? 'library' : value.attachment_url ? 'link' : 'pdf');
  const fileRef = useRef<HTMLInputElement>(null);
  const label = compact ? 'text-[11px]' : 'text-sm font-semibold text-slate-900';
  const control = compact ? 'rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-slate-800' : 'w-full rounded-xl border border-border bg-[#F8FAFF] px-4 py-3 text-[15px] text-slate-900';
  const tabBtn = (active: boolean) => compact
    ? `inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${active ? 'bg-accent text-white' : 'text-muted hover:text-slate-900'}`
    : `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[14px] font-semibold ${active ? 'bg-[#2563EB] text-white' : 'border border-border bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'}`;

  return <div className={compact ? 'space-y-2' : 'space-y-3'}>
    <div className='flex flex-wrap items-center gap-2'>
      <span className={label}>Ödev eki (isteğe bağlı)</span>
      <div className='flex items-center gap-1'>
        <button type='button' onClick={() => setMode('pdf')} className={tabBtn(mode === 'pdf')}><Upload size={compact ? 12 : 15} /> PDF Yükle</button>
        <button type='button' onClick={() => setMode('link')} className={tabBtn(mode === 'link')}><ExternalLink size={compact ? 12 : 15} /> Link Ekle</button>
        {materials && <button type='button' onClick={() => setMode('library')} className={tabBtn(mode === 'library')}><FileText size={compact ? 12 : 15} /> Kütüphaneden Seç</button>}
      </div>
    </div>
    {mode === 'library' && materials ? <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <select className={compact ? 'w-full rounded-lg border border-border bg-panel px-2.5 py-1.5 text-xs text-slate-800' : 'w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFF] px-4 py-3 text-[15px] text-slate-900'}
        value={materialId} onChange={(e) => onMaterialChange?.(e.target.value)}>
        <option value=''>Kütüphaneden materyal seçin</option>
        {materials.map((m) => <option key={m.id} value={m.id}>{m.title}{m.attachment?.kind === 'pdf' ? ' (PDF)' : ' (Link)'}</option>)}
      </select>
      {materialId && <button type='button' onClick={() => onMaterialChange?.('')} className='text-xs font-medium text-red-700 hover:underline'>Seçimi kaldır</button>}
    </div> : mode === 'pdf' ? <>
      <input ref={fileRef} type='file' accept='application/pdf,.pdf' className='hidden'
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { onChange(await readPdf(f)); } catch (err: any) { alert(err.message); }
        }} />
      {value.attachment_file ? <div className={`flex items-center gap-2 ${compact ? 'rounded-lg border border-border bg-panel px-2.5 py-1.5' : 'rounded-xl border border-[#93C5FD] bg-[#DBEAFE] px-4 py-3'}`}>
        <FileText size={compact ? 14 : 18} className='text-accent' />
        <span className={`min-w-0 flex-1 truncate ${compact ? 'text-xs' : 'text-[15px] font-medium'} text-slate-900`}>{value.attachment_name || 'PDF dosyası'}</span>
        <button type='button' onClick={() => onChange({})} title='Ekı kaldır' className='text-muted hover:text-red-600'><X size={compact ? 13 : 16} /></button>
      </div> : <button type='button' onClick={() => fileRef.current?.click()} className={compact
        ? 'inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-xs text-muted hover:text-slate-900'
        : 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-[#93C5FD] bg-[#EFF6FF] px-4 py-2.5 text-[15px] font-medium text-[#1D4ED8] hover:bg-[#DBEAFE]'}>
        <Paperclip size={compact ? 13 : 17} /> PDF dosyası seç (en fazla {MAX_PDF_MB} MB)
      </button>}
    </> : <input type='url' className={control} value={value.attachment_url || ''}
      onChange={(e) => onChange(e.target.value.trim() ? { attachment_url: e.target.value.trim(), attachment_name: value.attachment_name || '' } : {})}
      placeholder='https://... (pdf veya kaynak bağlantısı)' />}
  </div>;
}

export function AttachmentChip({ attachment, compact = false }: {
  attachment: any;
  compact?: boolean;
}) {
  if (!attachment?.url) return null;
  const isPdf = attachment.kind === 'pdf';
  const token = isPdf && String(attachment.url || '').startsWith('/api/attachments/') ? getToken() : null;
  const href = token ? `${attachment.url}${attachment.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : attachment.url;
  return <a href={href} target='_blank' rel='noopener noreferrer'
    className={compact
      ? 'mt-1.5 inline-flex max-w-full items-center gap-1 rounded-md border border-accent/30 bg-accent/[0.06] px-2 py-1 text-[11px] font-medium text-accent hover:bg-accent/15'
      : 'mt-3 inline-flex max-w-full items-center gap-2 rounded-xl border border-[#93C5FD] bg-[#EFF6FF] px-4 py-2 text-[14px] font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]'}>
    {isPdf ? <FileText size={compact ? 12 : 17} className='shrink-0' /> : <ExternalLink size={compact ? 12 : 17} className='shrink-0' />}
    <span className='truncate'>{isPdf ? `PDF: ${attachment.name || 'Ödev dosyası'}` : (attachment.name || 'Bağlantıyı aç')}</span>
  </a>;
}
