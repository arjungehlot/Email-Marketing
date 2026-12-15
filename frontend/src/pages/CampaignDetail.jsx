import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Pause, Play, RotateCcw, XCircle } from 'lucide-react';
import api from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, DemoBadge, EmptyState, Pagination, SearchInput, Spinner, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDateTime, fmtNum, fmtPct, fmtUtc, tzAbbr } from '../utils/format.js';

const Stat = ({ label, value, sub }) => <div className="card px-3.5 py-2.5"><div className="text-[11px] uppercase text-muted font-medium">{label}</div><div className="text-lg font-semibold">{value}</div>{sub && <div className="text-[11px] text-muted">{sub}</div>}</div>;

export default function CampaignDetail() {
  const { id } = useParams();
  const { data, loading, reload } = useFetch(`/campaigns/${id}`);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const { data: logs, loading: logsLoading, reload: reloadLogs } = useFetch(`/campaigns/${id}/logs`, { page, status, search: q });
  const [cancel, setCancel] = useState(false);

  const c = data?.data;
  const live = c && ['scheduled', 'queued', 'running'].includes(c.status);
  // auto refresh while the campaign is active
  useEffect(() => {
    if (!c || !(live || c.status === 'paused')) return;
    const t = setInterval(() => { reload(); reloadLogs(); }, 8000);
    return () => clearInterval(t);
  }, [c?.status]); // eslint-disable-line

  if (loading || !c) return <div className="grid place-items-center h-64"><Spinner /></div>;
  const s = c.statistics || {};
  const done = (data.jobStats.sent || 0) + (data.jobStats.failed || 0) + (data.jobStats.skipped || 0) + (data.jobStats.cancelled || 0);
  const pct = s.total ? Math.min(100, Math.round((done / s.total) * 100)) : 0;
  const run = async (action, msg) => { await act(() => api.post(`/campaigns/${id}/${action}`), msg); setCancel(false); reload(); reloadLogs(); };
  const recip = c.schedulingMode === 'recipient_timezone';

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink mb-2"><ArrowLeft size={14} /> Campaigns</Link>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div><div className="flex items-center gap-2"><h1>{c.name}</h1><StatusBadge status={c.status} /></div><p className="text-[13px] text-muted">{c.description || c.category}</p></div>
        <div className="flex gap-2">
          {live && <button className="btn-outline" onClick={() => run('pause', 'Campaign paused')}><Pause size={14} /> Pause</button>}
          {c.status === 'paused' && <button className="btn-primary" onClick={() => run('resume', 'Campaign resumed')}><Play size={14} /> Resume</button>}
          {(live || c.status === 'paused') && <button className="btn-outline text-red-600" onClick={() => setCancel(true)}><XCircle size={14} /> Cancel</button>}
          {(data.jobStats.failed > 0) && <button className="btn-outline" onClick={async () => { const r = await act(() => api.post(`/campaigns/${id}/retry-failed`), (x) => `${x.data.retried} email(s) re-queued`); if (r) { reload(); reloadLogs(); } }}><RotateCcw size={14} /> Retry failed</button>}
        </div>
      </div>

      {c.failureReason && c.status === 'paused' && <div className="mb-3 flex gap-2 text-[13px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2"><AlertTriangle size={15} className="mt-0.5" />{c.failureReason}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-4">
        <Stat label="Recipients" value={fmtNum(s.total)} /><Stat label="Sent" value={fmtNum(s.sent)} /><Stat label="Delivered" value={fmtNum(s.delivered)} sub={`${fmtPct(s.sent ? (s.delivered / s.sent) * 100 : 0)} · provider-reported`} />
        <Stat label="Opened" value={fmtNum(s.opened)} sub={fmtPct(s.sent ? (s.opened / s.sent) * 100 : 0)} /><Stat label="Clicked" value={fmtNum(s.clicked)} sub={fmtPct(s.sent ? (s.clicked / s.sent) * 100 : 0)} />
        <Stat label="Bounced" value={fmtNum(s.bounced)} /><Stat label="Failed" value={fmtNum(s.failed)} /><Stat label="Unsubscribed" value={fmtNum(s.unsubscribed)} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <div className="card p-4 lg:col-span-2">
          <div className="flex justify-between text-[13px] mb-1.5"><span className="font-medium">Progress</span><span className="text-muted">{fmtNum(done)} / {fmtNum(s.total)} processed ({pct}%)</span></div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} /></div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[12px] text-muted">
            {Object.entries(data.jobStats).map(([k, v]) => <span key={k}><StatusBadge status={k} /> {fmtNum(v)}</span>)}
          </div>
        </div>
        <div className="card p-4 text-[13px] space-y-1">
          <div className="font-medium mb-1">Schedule</div>
          <div><span className="text-muted">Mode:</span> {recip ? 'Recipient local time' : 'Campaign time zone'}</div>
          <div><span className="text-muted">{recip ? 'Fallback zone:' : 'Time zone:'}</span> {c.campaignTimeZone}</div>
          {c.startAtUTC && <div><span className="text-muted">First send:</span> {fmtDateTime(c.startAtUTC, c.campaignTimeZone)} {tzAbbr(c.campaignTimeZone, c.startAtUTC)}<div className="text-[11px] text-muted">{fmtUtc(c.startAtUTC)}</div></div>}
          {c.estimatedCompletionUTC && <div><span className="text-muted">Est. completion:</span> {fmtDateTime(c.estimatedCompletionUTC, c.campaignTimeZone)}</div>}
          <div><span className="text-muted">Batches:</span> {c.batchSize} / {c.batchIntervalMinutes} min · {c.dailyLimit}/day</div>
          {c.repeat?.enabled && <div><span className="text-muted">Repeat:</span> every {c.repeat.everyDays}d · run {c.run + 1}/{c.repeat.times + 1}</div>}
          {c.scheduleNotes?.map((n, i) => <div key={i} className="text-[11px] text-amber-800 bg-amber-50 rounded px-2 py-1">{n}</div>)}
        </div>
      </div>

      <div className="card">
        <div className="px-4 py-3 border-b border-line flex flex-wrap items-center gap-2"><h2 className="mr-auto">Delivery log</h2>
          <SearchInput className="w-56" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search recipient…" />
          <select className="input w-36" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{['sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed', 'unsubscribed', 'complained'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Recipient</th><th className="th">Sent at</th><th className="th">Time zone</th><th className="th">Provider</th><th className="th">Status</th><th className="th">Error</th></tr></thead>
          {logsLoading ? <TableSkeleton cols={6} /> : <tbody>{logs.data.length === 0 ? <tr><td colSpan="6"><EmptyState title="No emails sent yet" text="Entries appear here as soon as the worker processes them." /></td></tr> : logs.data.map((l) => (
            <tr key={l._id} className="hover:bg-slate-50"><td className="td">{l.recipient}</td><td className="td whitespace-nowrap">{fmtDateTime(l.sentAt, c.campaignTimeZone)}</td><td className="td text-muted">{l.timeZone}</td>
              <td className="td">{l.provider} {l.demo && <DemoBadge />}</td><td className="td"><StatusBadge status={l.status} /></td><td className="td text-red-600 text-[12px] max-w-xs truncate" title={l.errorDetails}>{l.errorDetails}</td></tr>))}</tbody>}</table></div>
        <Pagination pagination={logs?.pagination} onPage={setPage} />
      </div>
      <Confirm open={cancel} danger title="Cancel campaign" confirmText="Cancel campaign" message="Emails that have not been sent yet will be cancelled permanently. Already sent emails are unaffected." onClose={() => setCancel(false)} onConfirm={() => run('cancel', 'Campaign cancelled')} />
    </>
  );
}
