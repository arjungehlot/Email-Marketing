import { useEffect, useState } from 'react';
import { AlertCircle, CheckCheck, Download, Eye, MailCheck, MousePointerClick, MailOpen, RefreshCw, RotateCcw, Send, XCircle } from 'lucide-react';
import api, { download } from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { DemoBadge, EmptyState, Modal, PageHeader, Pagination, SearchInput, Spinner, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDateTime, fmtNum, timeAgo, tzAbbr } from '../utils/format.js';
import { Avatar } from '../components/admin/badges.jsx';

const NEW_MINUTES = 15; // anything sent in the last 15 minutes carries the "New" badge
const PROVIDERS = { smtp: 'SMTP', ses: 'Amazon SES', sendgrid: 'SendGrid', demo: 'Demo' };

function Details({ id, onClose, onChanged }) {
  const { data, loading } = useFetch(`/logs/${id}`);
  const l = data?.data;
  const Row = ({ k, children }) => <><dt className="text-muted">{k}</dt><dd className="min-w-0">{children}</dd></>;
  return (
    <Modal open onClose={onClose} title="Email details" width="max-w-xl" footer={<>
      {l?.status === 'failed' && !data.job?.permanentFailure && <button className="btn-outline" onClick={async () => { const r = await act(() => api.post(`/logs/${id}/retry`), 'Re-queued for retry'); if (r) { onChanged(); onClose(); } }}><RotateCcw size={14} /> Retry</button>}
      <button className="btn-primary" onClick={onClose}>Close</button></>}>
      {loading || !l ? <div className="grid place-items-center h-32"><Spinner /></div> : (
        <div className="space-y-4 text-[13px]">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-line p-3">
            <Avatar name={l.recipient} size="h-10 w-10" />
            <div className="min-w-0 flex-1"><div className="font-semibold truncate">{l.recipient}</div><div className="text-muted truncate">{l.subject}</div></div>
            <div className="flex items-center gap-1.5"><StatusBadge status={l.status} />{l.demo && <DemoBadge />}</div>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-y-2">
            <Row k="Campaign">{l.campaignId?.name || '—'}</Row>
            <Row k="Provider">{PROVIDERS[l.provider] || l.provider}</Row>
            <Row k="Sent at">{fmtDateTime(l.sentAt, l.timeZone)} {tzAbbr(l.timeZone, l.sentAt)} <span className="text-muted">· {l.timeZone}</span></Row>
            <Row k="Opens / clicks">{l.openCount} / {l.clickCount}</Row>
            <Row k="Message ID"><span className="break-all text-[12px] text-slate-600">{l.providerMessageId || '—'}</span></Row>
            {data.job && <Row k="Attempts">{data.job.attempts}{data.job.permanentFailure ? ' · permanent failure (not retryable)' : ''}</Row>}
            {l.errorDetails && <Row k="Error"><span className="text-red-600">{l.errorDetails}</span></Row>}
          </dl>
          <div><div className="font-medium mb-1.5">Timeline</div>
            <ol className="border-l-2 border-blue-100 pl-4 space-y-2">{(l.events || []).map((e, i) => <li key={i} className="relative"><span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-white" /><span className="font-medium capitalize">{e.type}</span> <span className="text-muted text-[12px]">{fmtDateTime(e.at, l.timeZone)} {tzAbbr(l.timeZone, e.at)}</span></li>)}</ol></div>
        </div>
      )}
    </Modal>
  );
}

const TONES = {
  slate: { card: 'bg-slate-50 border-slate-200 hover:bg-slate-100', icon: 'bg-white text-slate-600', num: 'text-slate-800', ring: 'ring-slate-400' },
  blue: { card: 'bg-blue-50 border-blue-100 hover:bg-blue-100/60', icon: 'bg-white text-blue-600', num: 'text-blue-700', ring: 'ring-blue-400' },
  green: { card: 'bg-emerald-50 border-emerald-100 hover:bg-emerald-100/60', icon: 'bg-white text-emerald-600', num: 'text-emerald-700', ring: 'ring-emerald-400' },
  teal: { card: 'bg-teal-50 border-teal-100 hover:bg-teal-100/60', icon: 'bg-white text-teal-600', num: 'text-teal-700', ring: 'ring-teal-400' },
  violet: { card: 'bg-violet-50 border-violet-100 hover:bg-violet-100/60', icon: 'bg-white text-violet-600', num: 'text-violet-700', ring: 'ring-violet-400' },
  red: { card: 'bg-red-50 border-red-100 hover:bg-red-100/60', icon: 'bg-white text-red-600', num: 'text-red-700', ring: 'ring-red-400' },
};
const Chip = ({ active, onClick, icon: Icon, label, value, pct, tone }) => {
  const t = TONES[tone];
  return (
    <button onClick={onClick} aria-pressed={active} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${t.card} ${active ? `ring-2 ring-offset-1 ${t.ring} shadow-sm` : ''}`}>
      <span className={`h-8 w-8 rounded-lg grid place-items-center shadow-sm shrink-0 ${t.icon}`}><Icon size={15} /></span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className="flex items-baseline gap-1.5"><span className={`text-[18px] font-bold ${t.num}`}>{fmtNum(value)}</span>{pct != null && <span className="text-[11px] text-slate-500">{pct}%</span>}</span>
      </span>
    </button>
  );
};

export default function EmailActivity() {
  const [f, setF] = useState({ search: '', status: '', campaignId: '', provider: '', from: '', to: '', page: 1 });
  const q = useDebounce(f.search);
  const params = { ...f, search: q };
  const { data, loading, reload } = useFetch('/logs', params);
  const { data: camps } = useFetch('/campaigns', { limit: 100 });
  const [view, setView] = useState(null);
  const [now, setNow] = useState(Date.now());
  const set = (p) => setF((s) => ({ ...s, page: 1, ...p }));

  useEffect(() => { if (data) setNow(Date.now()); }, [data]);

  // quietly pull fresh rows every 15 s (only when the tab is visible) so new emails appear on top by themselves
  useEffect(() => {
    const t = setInterval(() => { setNow(Date.now()); if (!document.hidden && !view) reload(); }, 15000);
    return () => clearInterval(t);
  }, [reload, view]);

  const sm = data?.summary || {};
  const all = Object.values(sm).reduce((a, b) => a + b, 0);
  const rows = data?.data || [];
  const clock = now;
  const isNew = (l) => l.sentAt && clock - new Date(l.sentAt).getTime() < NEW_MINUTES * 60_000 && f.page === 1;
  const newCount = rows.filter(isNew).length;

  return (
    <>
      <PageHeader title="Email Activity" subtitle={<>Every email processed, newest first{newCount > 0 && <span className="ml-2 inline-flex items-center gap-1 text-primary font-medium"><span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />{newCount} new</span>}</>}>
        <button className="btn-outline" onClick={reload} title="Refresh"><RefreshCw size={14} className={loading && data ? 'animate-spin' : ''} /> Refresh</button>
        <button className="btn-outline" onClick={() => download('/logs/export', { ...params, page: undefined }, 'email-activity.csv')}><Download size={14} /> Export</button>
      </PageHeader>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 mb-3">
        <Chip tone="slate" active={!f.status} onClick={() => set({ status: '' })} icon={Send} label="All emails" value={all} />
        <Chip tone="blue" active={f.status === 'sent'} onClick={() => set({ status: 'sent' })} icon={MailCheck} label="Sent" value={sm.sent} pct={all ? Math.round(((sm.sent||0) / all) * 100) : 0} />
        <Chip tone="green" active={f.status === 'delivered'} onClick={() => set({ status: 'delivered' })} icon={CheckCheck} label="Delivered" value={sm.delivered} pct={all ? Math.round(((sm.delivered||0) / all) * 100) : 0} />
        <Chip tone="teal" active={f.status === 'opened'} onClick={() => set({ status: 'opened' })} icon={MailOpen} label="Opened" value={sm.opened} pct={all ? Math.round(((sm.opened||0) / all) * 100) : 0} />
        <Chip tone="violet" active={f.status === 'clicked'} onClick={() => set({ status: 'clicked' })} icon={MousePointerClick} label="Clicked" value={sm.clicked} pct={all ? Math.round(((sm.clicked||0) / all) * 100) : 0} />
        <Chip tone="red" active={f.status === 'failed'} onClick={() => set({ status: 'failed' })} icon={XCircle} label="Failed" value={(sm.failed || 0) + (sm.bounced || 0)} pct={all ? Math.round((((sm.failed||0)+(sm.bounced||0)) / all) * 100) : 0} />
      </div>

      <div className="card">
        <div className="px-3 py-2.5 border-b border-line flex flex-wrap items-center gap-2">
          <SearchInput className="w-full sm:w-60" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search recipient or subject…" />
          <select className="input w-auto" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option>{['sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed', 'unsubscribed', 'complained'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>
          <select className="input w-auto max-w-[200px]" value={f.campaignId} onChange={(e) => set({ campaignId: e.target.value })}><option value="">All campaigns</option>{camps?.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
          <select className="input w-auto" value={f.provider} onChange={(e) => set({ provider: e.target.value })}><option value="">All providers</option>{Object.entries(PROVIDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <div className="flex items-center gap-1.5 text-[12px] text-muted"><input type="date" className="input w-auto" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="From date" />–<input type="date" className="input w-auto" value={f.to} onChange={(e) => set({ to: e.target.value })} aria-label="To date" /></div>
        </div>

        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className="th">Recipient</th><th className="th">Subject</th><th className="th">Campaign</th><th className="th">Sent</th><th className="th">Provider</th><th className="th">Status</th><th className="th w-8" /></tr></thead>
          {loading && !data ? <TableSkeleton cols={7} rows={8} /> : (
            <tbody>
              {rows.length === 0 ? <tr><td colSpan="7"><EmptyState title="No email activity yet" text="Logs appear when campaigns start sending." /></td></tr> : rows.map((l) => {
                const fresh = isNew(l);
                return (
                  <tr key={l._id} className={`group transition-colors cursor-pointer ${fresh ? 'bg-blue-50/50 hover:bg-blue-50' : 'hover:bg-slate-50'}`} onClick={() => setView(l._id)}>
                    <td className="px-3 py-2 border-t border-line">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={l.recipient} size="h-7 w-7" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5"><span className="text-[13px] font-medium truncate max-w-[220px]" title={l.recipient}>{l.recipient}</span>
                            {fresh && <span className="shrink-0 rounded-full bg-blue-100 text-blue-700 text-[9.5px] font-bold tracking-wide px-1.5 py-px">NEW</span>}</div>
                          {l.errorDetails && <div className="flex items-center gap-1 text-[11px] text-red-600 max-w-[240px]"><AlertCircle size={11} className="shrink-0" /><span className="truncate" title={l.errorDetails}>{l.errorDetails}</span></div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 border-t border-line text-[13px] max-w-[260px] truncate" title={l.subject}>{l.subject}</td>
                    <td className="px-3 py-2 border-t border-line text-[12.5px] text-slate-600 max-w-[170px] truncate" title={l.campaignId?.name}>{l.campaignId?.name || '—'}</td>
                    <td className="px-3 py-2 border-t border-line whitespace-nowrap" title={`${fmtDateTime(l.sentAt, l.timeZone)} ${tzAbbr(l.timeZone, l.sentAt)} (${l.timeZone})`}>
                      <div className={`text-[12.5px] ${fresh ? 'font-semibold text-primary' : 'font-medium'}`}>{timeAgo(l.sentAt, clock)}</div>
                      <div className="text-[11px] text-muted">{fmtDateTime(l.sentAt, l.timeZone)} · {tzAbbr(l.timeZone, l.sentAt)}</div>
                    </td>
                    <td className="px-3 py-2 border-t border-line whitespace-nowrap"><span className="text-[12px] text-slate-600">{PROVIDERS[l.provider] || l.provider}</span> {l.demo && <DemoBadge />}</td>
                    <td className="px-3 py-2 border-t border-line"><StatusBadge status={l.status} /></td>
                    <td className="px-2 py-2 border-t border-line"><Eye size={15} className="text-slate-300 group-hover:text-primary transition-colors" /></td>
                  </tr>
                );
              })}
            </tbody>
          )}
        </table></div>
        <Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} />
      </div>
      {view && <Details id={view} onClose={() => setView(null)} onChanged={reload} />}
    </>
  );
}
