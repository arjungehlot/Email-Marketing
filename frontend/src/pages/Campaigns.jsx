import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, Pause, Play, Plus, Send, Trash2, XCircle } from 'lucide-react';
import api from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, EmptyState, PageHeader, Pagination, SearchInput, SortTh, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDate, fmtNum, fmtTime, tzAbbr } from '../utils/format.js';

const STATUSES = ['draft', 'scheduled', 'queued', 'running', 'paused', 'completed', 'failed', 'cancelled'];

export default function Campaigns() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [f, setF] = useState({ search: '', status: sp.get('status') || '', from: '', to: '', page: 1, sort: 'createdAt', order: 'desc' });
  const q = useDebounce(f.search);
  const { data, loading, reload } = useFetch('/campaigns', { ...f, search: q });
  const [confirm, setConfirm] = useState(null);
  const set = (p) => setF((s) => ({ ...s, page: 1, ...p }));

  const doAction = async (c, action, msg) => { await act(() => api.post(`/campaigns/${c._id}/${action}`), msg); setConfirm(null); reload(); };

  return (
    <>
      <PageHeader title="Campaigns" subtitle="Create, schedule and monitor email campaigns">
        <button className="btn-primary" onClick={() => nav('/campaigns/new')}><Plus size={15} /> Create campaign</button>
      </PageHeader>
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap gap-2 items-center">
          <SearchInput className="w-full sm:w-60" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search campaigns…" />
          <select className="input w-40" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>
          <label className="flex items-center gap-1.5 text-xs text-muted">From <input type="date" className="input w-36" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label className="flex items-center gap-1.5 text-xs text-muted">To <input type="date" className="input w-36" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <SortTh label="Campaign" field="name" sort={f} onSort={(s) => set(s)} /><th className="th">Recipients</th><th className="th">Sent</th><th className="th">Opens</th>
              <th className="th">Schedule</th><SortTh label="Status" field="status" sort={f} onSort={(s) => set(s)} /><SortTh label="Created" field="createdAt" sort={f} onSort={(s) => set(s)} /><th className="th w-28" />
            </tr></thead>
            {loading ? <TableSkeleton cols={8} /> : (
              <tbody>
                {data.data.length === 0 ? <tr><td colSpan="8"><EmptyState icon={Send} title="No campaigns found" action={<button className="btn-primary" onClick={() => nav('/campaigns/new')}>Create campaign</button>} /></td></tr> : data.data.map((c) => {
                  const live = ['scheduled', 'queued', 'running'].includes(c.status);
                  return (
                    <tr key={c._id} className="hover:bg-slate-50">
                      <td className="td"><Link to={c.status === 'draft' ? `/campaigns/${c._id}/edit` : `/campaigns/${c._id}`} className="font-medium hover:text-primary">{c.name}</Link><div className="text-[11px] text-muted">{c.category}</div></td>
                      <td className="td">{fmtNum(c.statistics?.total)}</td>
                      <td className="td">{fmtNum(c.statistics?.sent)}{c.statistics?.failed > 0 && <span className="text-red-600 text-[11px] ml-1">({c.statistics.failed} failed)</span>}</td>
                      <td className="td">{fmtNum(c.statistics?.opened)}</td>
                      <td className="td text-[12px] whitespace-nowrap">{c.startAtUTC ? <>{fmtDate(c.startAtUTC, c.campaignTimeZone)} {fmtTime(c.startAtUTC, c.campaignTimeZone)} {tzAbbr(c.campaignTimeZone, c.startAtUTC)}<div className="text-muted">{c.schedulingMode === 'recipient_timezone' ? 'Recipient local time' : c.campaignTimeZone}</div></> : <span className="text-muted">—</span>}</td>
                      <td className="td"><StatusBadge status={c.status} /></td>
                      <td className="td text-muted whitespace-nowrap">{fmtDate(c.createdAt)}</td>
                      <td className="td"><div className="flex justify-end gap-0.5">
                        {live && <button className="btn-ghost btn-sm" title="Pause" onClick={() => doAction(c, 'pause', 'Campaign paused')}><Pause size={14} /></button>}
                        {c.status === 'paused' && <button className="btn-ghost btn-sm" title="Resume" onClick={() => doAction(c, 'resume', 'Campaign resumed')}><Play size={14} /></button>}
                        {(live || c.status === 'paused') && <button className="btn-ghost btn-sm text-red-600" title="Cancel" onClick={() => setConfirm({ c, type: 'cancel' })}><XCircle size={14} /></button>}
                        <button className="btn-ghost btn-sm" title="Duplicate" onClick={async () => { const r = await act(() => api.post(`/campaigns/${c._id}/duplicate`), 'Duplicated as draft'); if (r) nav(`/campaigns/${r.data.data._id}/edit`); }}><Copy size={14} /></button>
                        {!live && c.status !== 'paused' && <button className="btn-ghost btn-sm text-red-600" title="Delete" onClick={() => setConfirm({ c, type: 'delete' })}><Trash2 size={14} /></button>}
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>
        <Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} />
      </div>
      <Confirm open={!!confirm} danger title={confirm?.type === 'cancel' ? 'Cancel campaign' : 'Delete campaign'} confirmText={confirm?.type === 'cancel' ? 'Cancel campaign' : 'Delete'}
        message={confirm?.type === 'cancel' ? `Cancel "${confirm?.c.name}"? Emails not yet sent will not be sent. This cannot be undone.` : `Delete "${confirm?.c.name}"? Email logs are kept for your records.`}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm.type === 'cancel' ? doAction(confirm.c, 'cancel', 'Campaign cancelled') : act(() => api.delete(`/campaigns/${confirm.c._id}`), 'Campaign deleted').then(() => { setConfirm(null); reload(); })} />
    </>
  );
}
