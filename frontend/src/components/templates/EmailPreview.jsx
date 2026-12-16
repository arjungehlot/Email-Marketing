import { useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { AttachmentChips } from './Attachments.jsx';

export const SAMPLE = { firstName: 'Alex', lastName: 'Morgan', email: 'alex@example.com', companyName: 'Acme Inc' };
export const VARIABLES = ['firstName|there', 'lastName', 'email', 'companyName'];
const VAR_RE = /\{\{\s*([\w.]+)\s*(?:\|\s*([^{}]*?)\s*)?\}\}/g;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const renderSample = (html) => {
  const out = (html || '').replace(VAR_RE, (_m, k, fb) => esc(SAMPLE[k] ?? fb ?? ''));
  return out.includes('<!--mf-plain-->') ? `<style>body{padding:16px!important}</style>${out}` : out; // plain mails get breathing room in the preview only
};

/** Sandboxed live preview (no scripts run inside the frame) with desktop / mobile toggle. */
export default function EmailPreview({ html, subject, height = 520, attachments = [] }) {
  const [mode, setMode] = useState('desktop');
  const empty = !html?.trim();
  return (
    <div className="card overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-line bg-slate-50">
        <div className="min-w-0 text-[12px]"><span className="text-muted">Subject: </span><b className="truncate">{subject ? subject.replace(VAR_RE, (_m, k, fb) => SAMPLE[k] ?? fb ?? '') : '(no subject)'}</b></div>
        <div className="flex gap-1">
          <button type="button" className={`btn-sm ${mode === 'desktop' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMode('desktop')}><Monitor size={13} /></button>
          <button type="button" className={`btn-sm ${mode === 'mobile' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMode('mobile')}><Smartphone size={13} /></button>
        </div>
      </div>
      <div className="bg-slate-100 p-3 flex justify-center overflow-auto" style={{ height }}>
        {empty ? <div className="self-center text-[13px] text-muted">Nothing to preview yet</div> : (
          <iframe title="Email preview" sandbox="" srcDoc={renderSample(html)} className="bg-white border border-line rounded-lg shadow-card transition-all h-full" style={{ width: mode === 'mobile' ? 375 : '100%' }} />
        )}
      </div>
      <AttachmentChips value={attachments} />
    </div>
  );
}
