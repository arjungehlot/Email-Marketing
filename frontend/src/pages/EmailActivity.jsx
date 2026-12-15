import { useState } from 'react';
import { Download, Eye, RotateCcw } from 'lucide-react';
import api, { download } from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { DemoBadge, EmptyState, Modal, PageHeader, Pagination, SearchInput, Spinner, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDateTime, tzAbbr } from '../utils/format.js';

function Details({ id, onClose, onChanged }) {
  const { data, loading } = useFetch(`/logs/${id}`);
  const l = data?.data;
  return (
    <Modal open onClose={onClose} title="Email details" width="max-w-xl" footer={<>
      {l?.status === 'failed' && !data.job?.permanentFailure && <button className="btn-outline" onClick={async () => { const r = await act(() => api.post(`/logs/${id}/retry`), 'Re-queued for retry'); if (r) { onChanged(); onClose(); } }}><RotateCcw size={14} /> Retry</button>}
      <button className="btn-primary" onClick={onClose}>Close</button></>}>
      {loading || !l ? <div className="grid place-items-center h-32"><Spinner /></div> : (
        <div className="space-y-3 text-[13px]">
          <dl className="grid grid-cols-[110px_1fr] gap-y-1.5">
            <dt className="text-muted">Recipient</dt><dd>{l.recipient}</dd><dt className="text-muted">Subject</dt><dd>{l.subject}</dd>
            <dt className="text-muted">Campaign</dt><dd>{l.campaignId?.name || '—'}</dd><dt className="text-muted">Status</dt><dd><StatusBadge status={l.status} /> {l.demo && <DemoBadge />}</dd>
            <dt className="text-muted">Provider</dt><dd>{l.provider}</dd><dt className="text-muted">Message ID</dt><dd className="break-all text-[12px]">{l.providerMessageId || '—'}</dd>
            <dt className="text-muted">Opens / clicks</dt><dd>{l.openCount} / {l.clickCount}</dd>
            {l.errorDetails && <><dt className="text-muted">Error</dt><dd className="text-red-600">{l.errorDetails}</dd></>}
            {data.job && <><dt className="text-muted">Attempts</dt><dd>{data.job.attempts}{data.job.permanentFailure ? ' · permanent failure (not retryable)' : ''}</dd></>}
          </dl>
          <div><div className="font-medium mb-1">Timeline</div>
            <ol className="border-l border-line pl-3 space-y-1.5">{(l.events || []).map((e, i) => <li key={i}><span className="font-medium capitalize">{e.type}</span> <span className="text-muted text-[12px]">{fmtDateTime(e.at, l.timeZone)} {tzAbbr(l.timeZone, e.at)}</span></li>)}</ol></div>
        </div>
      )}
    </Modal>
  );
}

export default function EmailActivity() {
  const [f, setF] = useState({ search: '', status: '', campaignId: '', provider: '', from: '', to: '', page: 1 });
  const q = useDebounce(f.search);
  const params = { ...f, search: q };
  const { data, loading, reload } = useFetch('/logs', params);
  const { data: camps } = useFetch('/campaigns', { limit: 100 });
  const [view, setView] = useState(null);
  const set = (p) => setF((s) => ({ ...s, page: 1, ...p }));
  return (
    <>
      <PageHeader title="Email Activity" subtitle="Every email processed by the worker">
        <button className="btn-outline" onClick={() => download('/logs/export', { ...params, page: undefined }, 'email-activity.csv')}><Download size={14} /> Export</button>
      </PageHeader>
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap gap-2">
          <SearchInput className="w-full sm:w-56" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search recipient or subject…" />
          <select className="input w-40" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option>{['sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed', 'unsubscribed', 'complained'].map((s) => <option key={s}>{s}</option>)}</select>
          <select className="input w-48" value={f.campaignId} onChange={(e) => set({ campaignId: e.target.value })}><option value="">All campaigns</option>{camps?.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
          <select className="input w-36" value={f.provider} onChange={(e) => set({ provider: e.target.value })}><option value="">All providers</option><option value="smtp">SMTP</option><option value="ses">Amazon SES</option><option value="sendgrid">SendGrid</option><option value="demo">Demo</option></select>
          <input type="date" className="input w-36" value={f.from} onChange={(e) => set({ from: e.target.value })} /><input type="date" className="input w-36" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Recipient</th><th className="th">Subject</th><th className="th">Campaign</th><th className="th">Sent at</th><th className="th">Time zone</th><th className="th">Provider</th><th className="th">Status</th><th className="th">Error</th><th className="th w-10" /></tr></thead>
          {loading ? <TableSkeleton cols={9} /> : <tbody>{data.data.length === 0 ? <tr><td colSpan="9"><EmptyState title="No email activity yet" text="Logs appear when campaigns start sending." /></td></tr> : data.data.map((l) => (
            <tr key={l._id} className="hover:bg-slate-50"><td className="td">{l.recipient}</td><td className="td max-w-[220px] truncate" title={l.subject}>{l.subject}</td><td className="td">{l.campaignId?.name || '—'}</td>
              <td className="td whitespace-nowrap">{fmtDateTime(l.sentAt, l.timeZone)}</td><td className="td text-muted">{l.timeZone}</td><td className="td">{l.provider} {l.demo && <DemoBadge />}</td>
              <td className="td"><StatusBadge status={l.status} /></td><td className="td text-red-600 text-[12px] max-w-[200px] truncate" title={l.errorDetails}>{l.errorDetails}</td>
              <td className="td"><button className="btn-ghost btn-sm" onClick={() => setView(l._id)} aria-label="Details"><Eye size={14} /></button></td></tr>))}</tbody>}</table></div>
        <Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} />
      </div>
      {view && <Details id={view} onClose={() => setView(null)} onChanged={reload} />}
    </>
  );
}
