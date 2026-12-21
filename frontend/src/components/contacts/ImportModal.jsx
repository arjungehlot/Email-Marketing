import { useRef, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';
import api, { errMsg } from '../../services/api.js';
import toast from 'react-hot-toast';
import { Field, Modal } from '../common/ui.jsx';
import TimeZoneSelect from '../scheduler/TimeZoneSelect.jsx';
import { downloadContactTemplate, downloadContactTemplateXlsx } from '../../utils/format.js';

const FIELD_LABELS = { email: 'Email *', firstName: 'First name', lastName: 'Last name', fullName: 'Full name (split into first / last)', company: 'Company', phone: 'Phone', country: 'Country', tags: 'Tags', timeZone: 'Time zone (IANA, e.g. Asia/Kolkata)' };

export default function ImportModal({ lists, onClose, onDone }) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [custom, setCustom] = useState({});
  const [listId, setListId] = useState('');
  const [defaultTz, setDefaultTz] = useState('');
  const [dup, setDup] = useState('skip');
  const [consent, setConsent] = useState(false);
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const input = useRef(null);

  const pick = async (f) => {
    if (!f) return;
    if (!/\.(csv|xlsx)$/i.test(f.name)) return toast.error('Only .csv and .xlsx files are supported');
    if (f.size > 10 * 1024 * 1024) return toast.error('File is larger than 10 MB');
    setFile(f);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', f);
      const { data } = await api.post('/contacts/import/preview', fd);
      setPreview(data);
      setMapping(data.suggestedMapping);
      setSource(`Imported from ${f.name}`);
      setStep(2);
    } catch (e) {
      toast.error(errMsg(e));
      setFile(null);
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const map = { ...mapping };
      Object.entries(custom).forEach(([col, name]) => name && (map[`custom:${name}`] = Number(col)));
      fd.append('mapping', JSON.stringify(map));
      fd.append('consentConfirmed', String(consent));
      fd.append('consentSource', source);
      fd.append('duplicateStrategy', dup);
      if (listId) fd.append('listId', listId);
      if (defaultTz) fd.append('defaultTimeZone', defaultTz);
      const { data } = await api.post('/contacts/import', fd);
      setResult(data.summary);
      setStep(4);
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const mappedCols = new Set(Object.values(mapping).filter((v) => v !== '' && v != null));
  const footer = {
    1: <button className="btn-outline" onClick={onClose}>Cancel</button>,
    2: <><button className="btn-outline" onClick={() => setStep(1)}>Back</button><button className="btn-primary" disabled={typeof mapping.email !== 'number'} onClick={() => setStep(3)}>Continue</button></>,
    3: <><button className="btn-outline" onClick={() => setStep(2)}>Back</button><button className="btn-primary" disabled={!consent || busy} onClick={run}>{busy && <Loader2 size={14} className="animate-spin" />}Import {preview?.totalRows?.toLocaleString()} rows</button></>,
    4: <button className="btn-primary" onClick={onClose}>Done</button>,
  }[step];

  return (
    <Modal open onClose={onClose} title={`Import contacts · step ${step} of 4`} width="max-w-3xl" footer={footer}>
      {step === 1 && (
        <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
          className="border-2 border-dashed border-line rounded-xl p-10 text-center hover:border-primary/50 transition cursor-pointer" onClick={() => input.current.click()}>
          {busy ? <Loader2 className="mx-auto animate-spin text-primary" /> : <UploadCloud className="mx-auto text-slate-400" size={34} />}
          <div className="font-medium mt-2">Drop a CSV or XLSX file here, or click to browse</div>
          <p className="text-xs text-muted mt-1">Max 10 MB. First row must contain column headers. Email is required.</p>
          <input ref={input} type="file" hidden accept=".csv,.xlsx" onChange={(e) => pick(e.target.files[0])} />
          <div className="flex justify-center gap-2 mt-4"><button type="button" className="btn-primary" onClick={(e) => { e.stopPropagation(); downloadContactTemplateXlsx().catch(() => toast.error('Could not download the template')); }}>Download Excel template</button>
            <button type="button" className="btn-outline" onClick={(e) => { e.stopPropagation(); downloadContactTemplate(); }}>CSV</button></div>
          <p className="text-[11px] text-muted mt-2">Columns: First Name, Last Name, Email, Company, Phone, Country, Tags (separate with ;), Time Zone (e.g. Asia/Kolkata)</p>
        </div>
      )}

      {step === 2 && preview && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-[13px]"><FileSpreadsheet size={16} className="text-primary" /><b>{file?.name}</b><span className="text-muted">· {preview.totalRows.toLocaleString()} rows</span></div>
          <div>
            <div className="label">Map your columns to contact fields</div>
            <div className="grid sm:grid-cols-2 gap-x-4 gap-y-2">
              {Object.entries(FIELD_LABELS).map(([f, label]) => (
                <div key={f} className="flex items-center gap-2">
                  <span className="w-44 text-[13px] shrink-0">{label}</span>
                  <select className="input" value={mapping[f] ?? ''} onChange={(e) => setMapping((m) => { const n = { ...m }; if (e.target.value === '') delete n[f]; else n[f] = Number(e.target.value); return n; })}>
                    <option value="">— skip —</option>
                    {preview.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                  </select>
                </div>
              ))}
            </div>
          </div>
          {typeof mapping.firstName !== 'number' && typeof mapping.fullName !== 'number' && (
            <p className="text-[12px] rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 px-3 py-2">No name column is mapped, so mails will say "Hello there". If your sheet has names, pick that column in <b>First name</b> (or <b>Full name</b> if it holds the whole name).</p>
          )}
          {preview.headers.some((_, i) => !mappedCols.has(i)) && (
            <div>
              <div className="label">Unmapped columns → custom fields (optional, name the field to keep it)</div>
              <div className="grid sm:grid-cols-2 gap-2">
                {preview.headers.map((h, i) => !mappedCols.has(i) && (
                  <div key={i} className="flex items-center gap-2"><span className="w-32 truncate text-[13px] text-muted" title={h}>{h || `Column ${i + 1}`}</span>
                    <input className="input" placeholder="custom field name" value={custom[i] || ''} onChange={(e) => setCustom((c) => ({ ...c, [i]: e.target.value.replace(/[^\w]/g, '') }))} /></div>
                ))}
              </div>
            </div>
          )}
          <div className="overflow-x-auto border border-line rounded-lg">
            <table className="w-full text-[12px]"><thead><tr>{preview.headers.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
              <tbody>{preview.sample.slice(0, 4).map((r, i) => <tr key={i}>{preview.headers.map((_, j) => <td key={j} className="td">{r[j]}</td>)}</tr>)}</tbody></table>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Add imported contacts to list"><select className="input" value={listId} onChange={(e) => setListId(e.target.value)}><option value="">No list</option>{lists.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select></Field>
            <Field label="If a contact already exists"><select className="input" value={dup} onChange={(e) => setDup(e.target.value)}><option value="skip">Skip duplicates (still fills missing names)</option><option value="update">Update existing contact</option></select></Field>
            <div className="sm:col-span-2"><Field label="Default time zone" hint="Applied to rows without a valid time zone value. Leave empty to use each campaign's fallback."><TimeZoneSelect value={defaultTz} onChange={setDefaultTz} allowEmpty emptyLabel="None" /></Field></div>
            <div className="sm:col-span-2"><Field label="Consent source (kept for your audit trail)"><input className="input" value={source} onChange={(e) => setSource(e.target.value)} /></Field></div>
          </div>
          <label className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-[13px] text-amber-900 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I confirm that everyone in this file has given consent to receive marketing emails from us (GDPR, CAN-SPAM and similar laws). Invalid addresses and addresses on the suppression list are never mailed.</span>
          </label>
        </div>
      )}

      {step === 4 && result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-green-700 font-medium"><CheckCircle2 size={18} /> Import finished</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[['Created', result.created], ['Updated', result.updated], ['Duplicates', result.duplicates], ['Names / details filled', result.filled || 0], ['Invalid', result.invalid], ['Suppressed', result.suppressed], ['Bad time zones', result.invalidTimeZones]].map(([l, v]) => (
              <div key={l} className="card p-2.5"><div className="text-[11px] text-muted uppercase">{l}</div><div className="text-lg font-semibold">{v}</div></div>
            ))}
          </div>
          {result.errors?.length > 0 && (
            <details className="text-[12px]"><summary className="cursor-pointer text-primary">Show first {result.errors.length} problems</summary>
              <ul className="mt-2 max-h-40 overflow-y-auto border border-line rounded-lg divide-y divide-line">{result.errors.map((e, i) => <li key={i} className="px-3 py-1.5">Row {e.row}: {e.email || '(blank)'} — {e.reason}</li>)}</ul></details>
          )}
        </div>
      )}
    </Modal>
  );
}
