import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { useDebounce, useFetch } from '../hooks/index.js';
import { EmptyState, PageHeader, Pagination, SearchInput, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import TimeZoneSelect from '../components/scheduler/TimeZoneSelect.jsx';
import { fmtDateTime, fmtUtc, tzAbbr } from '../utils/format.js';
import { Link } from 'react-router-dom';

export default function ScheduledEmails() {
  const [f, setF] = useState({ search: '', campaignId: '', timeZone: '', status: '', from: '', to: '', page: 1 });
  const q = useDebounce(f.search);
  const { data, loading } = useFetch('/scheduled-emails', { ...f, search: q });
  const { data: camps } = useFetch('/campaigns', { limit: 100, status: 'scheduled,queued,running,paused' });
  const set = (p) => setF((s) => ({ ...s, page: 1, ...p }));
  return (
    <>
      <PageHeader title="Scheduled Emails" subtitle="Individual emails waiting in the queue. Shown in each recipient's time zone and in UTC (what the worker executes)." />
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap gap-2 items-start">
          <SearchInput className="w-full sm:w-56" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search recipient…" />
          <select className="input w-48" value={f.campaignId} onChange={(e) => set({ campaignId: e.target.value })}><option value="">All campaigns</option>{camps?.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
          <select className="input w-36" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">Waiting</option><option value="pending">Pending (paused)</option><option value="queued">Queued</option><option value="processing">Processing</option></select>
          <div className="w-56"><TimeZoneSelect value={f.timeZone} onChange={(v) => set({ timeZone: v })} allowEmpty emptyLabel="All time zones" showInfo={false} /></div>
          <input type="date" className="input w-36" value={f.from} onChange={(e) => set({ from: e.target.value })} title="From (UTC)" />
          <input type="date" className="input w-36" value={f.to} onChange={(e) => set({ to: e.target.value })} title="To (UTC)" />
        </div>
        <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className="th">Recipient</th><th className="th">Campaign</th><th className="th">Time zone</th><th className="th">Scheduled (recipient local)</th><th className="th">Scheduled (UTC)</th><th className="th">Status</th></tr></thead>
          {loading ? <TableSkeleton cols={6} /> : <tbody>{data.data.length === 0 ? <tr><td colSpan="6"><EmptyState icon={CalendarClock} title="Nothing waiting to be sent" text="Scheduled campaigns create one queued email per recipient." /></td></tr> : data.data.map((j) => (
            <tr key={j._id} className="hover:bg-slate-50"><td className="td">{j.email}</td><td className="td">{j.campaignId ? <Link className="hover:text-primary" to={`/campaigns/${j.campaignId._id}`}>{j.campaignId.name}</Link> : '—'}</td>
              <td className="td text-muted">{j.timeZone}</td><td className="td whitespace-nowrap">{fmtDateTime(j.scheduledAtUTC, j.timeZone)} {tzAbbr(j.timeZone, j.scheduledAtUTC)}</td><td className="td text-muted whitespace-nowrap">{fmtUtc(j.scheduledAtUTC)}</td><td className="td"><StatusBadge status={j.status} /></td></tr>))}</tbody>}</table></div>
        <Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} />
      </div>
    </>
  );
}
