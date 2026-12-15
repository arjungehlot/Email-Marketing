import { useState } from 'react';
import { Download, Plus, ShieldOff, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { download, errMsg } from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, EmptyState, Modal, PageHeader, Pagination, SearchInput, Tabs, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDateTime } from '../utils/format.js';

const REASONS = { unsubscribe: 'Unsubscribed', hard_bounce: 'Hard bounce', complaint: 'Complaint', manual: 'Manual' };

export default function Suppression() {
  const [tab, setTab] = useState('list');
  const [f, setF] = useState({ search: '', reason: '', page: 1 });
  const q = useDebounce(f.search);
  const { data, loading, reload } = useFetch('/suppressions', { ...f, search: q });
  const [aPage, setAPage] = useState(1);
  const { data: audit, loading: aLoading } = useFetch('/audit', { page: aPage }, { enabled: tab === 'audit' });
  const [add, setAdd] = useState(false);
  const [text, setText] = useState('');
  const [del, setDel] = useState(null);
  const counts = data?.counts || {};

  const addEmails = async () => {
    const emails = [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    if (!emails.length) return;
    const r = await act(() => api.post('/suppressions', { emails, reason: 'manual' }), (x) => `${x.data.added} address(es) suppressed`);
    if (r) { setAdd(false); setText(''); reload(); }
  };
  const remove = async (force) => {
    try { await api.delete(`/suppressions/${del._id}`, { params: force ? { force: true } : {} }); toast.success('Removed. Fresh consent is required before this contact can be emailed again.'); setDel(null); reload(); }
    catch (e) { if (e.response?.status === 409 && !force) setDel({ ...del, warn: errMsg(e) }); else toast.error(errMsg(e)); }
  };

  return (
    <>
      <PageHeader title="Suppression & Unsubscribes" subtitle="Addresses that must never receive marketing email. Unsubscribes, hard bounces and spam complaints are added automatically.">
        <button className="btn-outline" onClick={() => download('/suppressions/export', {}, 'suppression-list.csv')}><Download size={14} /> Export</button>
        <button className="btn-primary" onClick={() => setAdd(true)}><Plus size={15} /> Add addresses</button>
      </PageHeader>

      <div className="grid sm:grid-cols-4 gap-3 mb-4">
        {Object.entries(REASONS).map(([k, v]) => <button key={k} onClick={() => { setTab('list'); setF({ ...f, reason: f.reason === k ? '' : k, page: 1 }); }} className={`card px-3.5 py-2.5 text-left ${f.reason === k ? 'ring-2 ring-primary/30 border-primary' : ''}`}><div className="text-[11px] uppercase text-muted font-medium">{v}</div><div className="text-lg font-semibold">{counts[k] || 0}</div></button>)}
      </div>

      <div className="card">
        <div className="px-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'list', label: 'Suppression list' }, { value: 'audit', label: 'Consent & audit log' }]} /></div>
        {tab === 'list' && (<>
          <div className="p-3 border-b border-line"><SearchInput className="w-64" value={f.search} onChange={(v) => setF({ ...f, search: v, page: 1 })} placeholder="Search email…" /></div>
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Email</th><th className="th">Reason</th><th className="th">Source</th><th className="th">Added</th><th className="th w-12" /></tr></thead>
            {loading ? <TableSkeleton cols={5} /> : <tbody>{data.data.length === 0 ? <tr><td colSpan="5"><EmptyState icon={ShieldOff} title="Nobody is suppressed" text="Great: no unsubscribes, bounces or complaints yet." /></td></tr> : data.data.map((s) => (
              <tr key={s._id} className="hover:bg-slate-50"><td className="td">{s.email}</td><td className="td"><span className="badge bg-slate-100 text-slate-700">{REASONS[s.reason]}</span></td><td className="td text-muted">{s.source || '—'}</td><td className="td text-muted whitespace-nowrap">{fmtDateTime(s.createdAt)}</td>
                <td className="td"><button className="btn-ghost btn-sm text-red-600" title="Remove from suppression list" onClick={() => setDel(s)}><Trash2 size={14} /></button></td></tr>))}</tbody>}</table></div>
          <Pagination pagination={data?.pagination} onPage={(p) => setF({ ...f, page: p })} />
        </>)}
        {tab === 'audit' && (<>
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">When</th><th className="th">Event</th><th className="th">Details</th></tr></thead>
            {aLoading ? <TableSkeleton cols={3} /> : <tbody>{audit.data.map((a) => <tr key={a._id}><td className="td whitespace-nowrap text-muted">{fmtDateTime(a.createdAt)}</td><td className="td"><code className="text-[12px]">{a.type}</code></td><td className="td">{a.message}</td></tr>)}</tbody>}</table></div>
          <Pagination pagination={audit?.pagination} onPage={setAPage} />
        </>)}
      </div>

      <Modal open={add} onClose={() => setAdd(false)} title="Add addresses to the suppression list" width="max-w-md" footer={<><button className="btn-outline" onClick={() => setAdd(false)}>Cancel</button><button className="btn-primary" onClick={addEmails}>Suppress</button></>}>
        <textarea rows="6" className="input" placeholder="One email per line, or separated by commas" value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-[12px] text-muted mt-2">Pending emails to these addresses are cancelled immediately.</p>
      </Modal>
      <Confirm open={!!del} danger title={del?.warn ? 'Force removal?' : 'Remove from suppression list'} confirmText={del?.warn ? 'Remove anyway' : 'Remove'} busy={false} onClose={() => setDel(null)} onConfirm={() => remove(!!del?.warn)}
        message={del?.warn || `Remove ${del?.email}? The contact will need fresh consent recorded before it can receive campaigns again.`} />
    </>
  );
}
