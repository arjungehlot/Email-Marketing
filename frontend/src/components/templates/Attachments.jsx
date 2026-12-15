import { useEffect, useRef, useState } from 'react';
import { Download, Eye, File as FileGeneric, FileArchive, FileImage, FileSpreadsheet, FileText, Loader2, Paperclip, UploadCloud, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { Modal } from '../common/ui.jsx';

export const MAX_FILE_MB = 5;
export const MAX_TOTAL_MB = 8;
export const MAX_FILES = 10;
const MB = 1024 * 1024;
const BLOCKED = new Set(['exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'jar', 'dll', 'lnk', 'reg', 'hta', 'cpl', 'apk', 'app', 'sh', 'iso']);

export const fmtSize = (b = 0) => (b < 1024 ? `${b} B` : b < MB ? `${Math.round(b / 1024)} KB` : `${(b / MB).toFixed(1)} MB`);
const extOf = (n = '') => (n.includes('.') ? n.split('.').pop().toLowerCase() : '');
export const isImage = (a) => ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(extOf(a.filename));
const isPdf = (a) => extOf(a.filename) === 'pdf';
const fileUrl = (a) => `/attachments/${a.storedName}?name=${encodeURIComponent(a.filename)}`;

const KIND = {
  pdf: ['bg-red-50 text-red-600', FileText], doc: ['bg-blue-50 text-blue-600', FileText], docx: ['bg-blue-50 text-blue-600', FileText], txt: ['bg-slate-100 text-slate-600', FileText],
  xls: ['bg-green-50 text-green-600', FileSpreadsheet], xlsx: ['bg-green-50 text-green-600', FileSpreadsheet], csv: ['bg-green-50 text-green-600', FileSpreadsheet],
  ppt: ['bg-orange-50 text-orange-600', FileText], pptx: ['bg-orange-50 text-orange-600', FileText], zip: ['bg-amber-50 text-amber-600', FileArchive], svg: ['bg-purple-50 text-purple-600', FileImage],
};

/** Loads a file through the authenticated API and returns a temporary browser URL. */
function useBlobUrl(a, enabled = true) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!enabled || !a?.storedName) return undefined;
    let dead = false;
    let u;
    api.get(fileUrl(a), { responseType: 'blob' }).then((r) => { if (!dead) { u = URL.createObjectURL(r.data); setSrc(u); } }).catch(() => {});
    return () => { dead = true; if (u) URL.revokeObjectURL(u); };
  }, [a?.storedName, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return src;
}

export function Thumb({ a, size = 44 }) {
  const img = isImage(a);
  const src = useBlobUrl(a, img);
  const [cls, Icon] = KIND[extOf(a.filename)] || ['bg-slate-100 text-slate-500', extOf(a.filename) ? FileGeneric : FileGeneric];
  const st = { width: size, height: size };
  if (img && src) return <img src={src} alt="" style={st} className="rounded-md object-cover border border-line shrink-0" />;
  return <div style={st} className={`rounded-md grid place-items-center shrink-0 ${cls}`}>{img ? <Loader2 size={16} className="animate-spin" /> : <Icon size={size * 0.45} />}</div>;
}

export async function openAttachment(a) {
  const w = isPdf(a) ? window.open('', '_blank') : null; // opened first so the pop-up isn't blocked
  try {
    const r = await api.get(fileUrl(a), { responseType: 'blob' });
    const u = URL.createObjectURL(r.data);
    if (w) w.location.href = u;
    else { const l = document.createElement('a'); l.href = u; l.download = a.filename; l.click(); }
    setTimeout(() => URL.revokeObjectURL(u), 120000);
  } catch (e) { w?.close(); toast.error(errMsg(e)); }
}

function ImageModal({ a, onClose }) {
  const src = useBlobUrl(a, !!a);
  return (
    <Modal center open={!!a} onClose={onClose} title={a?.filename || ''} width="max-w-3xl" footer={<><button className="btn-outline" onClick={() => a && openAttachment(a)}><Download size={14} /> Download</button><button className="btn-primary" onClick={onClose}>Close</button></>}>
      <div className="bg-slate-100 rounded-lg p-2 grid place-items-center min-h-40">{src ? <img src={src} alt={a?.filename} className="max-h-[60vh] max-w-full object-contain" /> : <Loader2 className="animate-spin text-muted" />}</div>
    </Modal>
  );
}

/** Click handler + modal: images open in a viewer, PDFs in a new tab, other files download. */
export function useAttachmentViewer() {
  const [a, setA] = useState(null);
  const open = (x) => (isImage(x) ? setA(x) : openAttachment(x));
  return [open, <ImageModal key="viewer" a={a} onClose={() => setA(null)} />];
}

/** Gmail-style chips shown under the email preview. */
export function AttachmentChips({ value = [] }) {
  const [open, modal] = useAttachmentViewer();
  if (!value.length) return null;
  return (
    <div className="border-t border-line bg-white px-3 py-2.5">
      <div className="text-[11px] font-semibold uppercase text-muted mb-1.5 flex items-center gap-1"><Paperclip size={12} /> {value.length} attachment{value.length > 1 ? 's' : ''} · {fmtSize(value.reduce((s, a) => s + (a.size || 0), 0))}</div>
      <div className="flex flex-wrap gap-2">
        {value.map((a) => (
          <button key={a.storedName} type="button" onClick={() => open(a)} title="Click to preview" className="flex items-center gap-2 max-w-[230px] border border-line rounded-lg pr-3 p-1 hover:bg-slate-50 text-left">
            <Thumb a={a} size={32} />
            <span className="min-w-0"><span className="block text-[12px] font-medium truncate">{a.filename}</span><span className="block text-[11px] text-muted">{fmtSize(a.size)}</span></span>
          </button>
        ))}
      </div>
      {modal}
    </div>
  );
}

/** Upload box + list of attached files (with thumbnails and preview). */
export function AttachmentManager({ value = [], onChange }) {
  const [busy, setBusy] = useState([]);
  const [drag, setDrag] = useState(false);
  const input = useRef(null);
  const [open, modal] = useAttachmentViewer();
  const total = value.reduce((s, a) => s + (a.size || 0), 0);

  const addFiles = async (files) => {
    let list = [...value];
    let sum = total;
    for (const f of files) {
      const e = extOf(f.name);
      if (list.length >= MAX_FILES) { toast.error(`You can attach up to ${MAX_FILES} files`); break; }
      if (BLOCKED.has(e)) { toast.error(`${f.name}: .${e} files can't be attached. Zip it or share a link instead.`); continue; }
      if (f.size > MAX_FILE_MB * MB) { toast.error(`${f.name} is ${fmtSize(f.size)} — the limit is ${MAX_FILE_MB} MB per file`); continue; }
      if (sum + f.size > MAX_TOTAL_MB * MB) { toast.error(`Total attachments can't exceed ${MAX_TOTAL_MB} MB`); continue; }
      const id = Math.random().toString(36).slice(2);
      setBusy((b) => [...b, { id, name: f.name, pct: 0 }]);
      try {
        const fd = new FormData();
        fd.append('file', f);
        const r = await api.post('/attachments', fd, { onUploadProgress: (ev) => setBusy((b) => b.map((x) => (x.id === id ? { ...x, pct: ev.total ? Math.round((ev.loaded * 100) / ev.total) : 0 } : x))) });
        list = [...list, r.data.data];
        sum += r.data.data.size;
        onChange(list);
      } catch (err) { toast.error(`${f.name}: ${errMsg(err)}`); } finally { setBusy((b) => b.filter((x) => x.id !== id)); }
    }
  };
  const remove = (a) => {
    onChange(value.filter((x) => x.storedName !== a.storedName));
    api.delete(`/attachments/${a.storedName}`).catch(() => {}); // the server keeps files that are still used by a saved template/campaign
  };
  const pct = Math.min(100, Math.round((total / (MAX_TOTAL_MB * MB)) * 100));

  return (
    <div>
      <div
        role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles([...e.dataTransfer.files]); }}
        className={`border-2 border-dashed rounded-lg px-4 py-5 text-center cursor-pointer transition-colors ${drag ? 'border-primary bg-blue-50' : 'border-line hover:bg-slate-50'}`}>
        <UploadCloud className="mx-auto text-muted" size={24} />
        <div className="text-[13px] font-medium mt-1">Drag files here or <span className="text-primary">browse</span></div>
        <div className="text-[11.5px] text-muted mt-0.5">PDF, images, Word, Excel, PowerPoint, ZIP… · up to {MAX_FILE_MB} MB each · {MAX_TOTAL_MB} MB in total · {MAX_FILES} files max</div>
        <input ref={input} type="file" multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
      </div>

      {(value.length > 0 || busy.length > 0) && (
        <>
          <div className="flex items-center gap-2 mt-3 text-[11.5px] text-muted">
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full ${pct > 85 ? 'bg-amber-500' : 'bg-primary'}`} style={{ width: `${pct}%` }} /></div>
            <span>{fmtSize(total)} of {MAX_TOTAL_MB} MB</span>
          </div>
          <ul className="mt-2 grid sm:grid-cols-2 gap-2">
            {value.map((a) => (
              <li key={a.storedName} className="flex items-center gap-2.5 border border-line rounded-lg p-2">
                <Thumb a={a} />
                <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate" title={a.filename}>{a.filename}</div><div className="text-[11.5px] text-muted">{fmtSize(a.size)} · {extOf(a.filename).toUpperCase() || 'FILE'}</div></div>
                <button type="button" className="btn-ghost btn-sm" title={isImage(a) ? 'Preview' : isPdf(a) ? 'Open PDF' : 'Download'} onClick={() => open(a)}>{isImage(a) || isPdf(a) ? <Eye size={14} /> : <Download size={14} />}</button>
                <button type="button" className="btn-ghost btn-sm text-red-600" title="Remove" onClick={() => remove(a)}><X size={14} /></button>
              </li>
            ))}
            {busy.map((b) => (
              <li key={b.id} className="flex items-center gap-2.5 border border-line rounded-lg p-2 bg-slate-50">
                <div className="w-11 h-11 grid place-items-center"><Loader2 size={18} className="animate-spin text-muted" /></div>
                <div className="min-w-0 flex-1"><div className="text-[13px] truncate">{b.name}</div><div className="h-1 mt-1.5 rounded bg-slate-200 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${b.pct}%` }} /></div></div>
              </li>
            ))}
          </ul>
        </>
      )}
      {modal}
    </div>
  );
}
