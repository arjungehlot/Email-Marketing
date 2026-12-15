import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, UserMinus } from 'lucide-react';
import api from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { EmptyState, Modal, PageHeader, Pagination, SearchInput, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import { fmtDate } from '../utils/format.js';

function AddMembers({ listId, onClose, onDone }) {
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const { data, loading } = useFetch('/contacts', { search: q, limit: 15 });
  const [sel, setSel] = useState(new Set());
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <Modal open onClose={onClose} title="Add contacts to list" footer={<><button className="btn-outline" onClick={onClose}>Cancel</button>
      <button className="btn-primary" disabled={!sel.size} onClick={async () => { const r = await act(() => api.post(`/lists/${listId}/members`, { contactIds: [...sel] }), `${sel.size} contact(s) added`); if (r) { onDone(); onClose(); } }}>Add {sel.size || ''}</button></>}>
      <SearchInput value={search} onChange={setSearch} placeholder="Search contacts…" className="mb-3" />
      <div className="max-h-72 overflow-y-auto border border-line rounded-lg">
        {loading ? <div className="p-4 text-muted text-[13px]">Loading…</div> : data.data.length === 0 ? <div className="p-4 text-muted text-[13px]">No contacts found</div> : data.data.map((c) => (
          <label key={c._id} className="flex items-center gap-2 px-3 py-2 border-b border-line last:border-0 cursor-pointer hover:bg-slate-50">
            <input type="checkbox" checked={sel.has(c._id)} onChange={() => toggle(c._id)} />
            <span className="text-[13px]">{c.firstName} {c.lastName} <span className="text-muted">· {c.email}</span></span>
          </label>
        ))}
      </div>
    </Modal>
  );
}

export default function ListDetail() {
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const q = useDebounce(search);
  const { data, loading, reload } = useFetch(`/lists/${id}/members`, { page, search: q, status });
  const [add, setAdd] = useState(false);

  const remove = async (cid) => { await act(() => api.delete(`/lists/${id}/members`, { data: { contactIds: [cid] } }), 'Removed from list'); reload(); };

  return (
    <>
      <Link to="/lists" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink mb-2"><ArrowLeft size={14} /> Contact Lists</Link>
      <PageHeader title={data?.list?.name || 'List'} subtitle={data?.list?.description || `${data?.pagination?.total ?? '…'} members`}>
        <button className="btn-primary" onClick={() => setAdd(true)}><Plus size={15} /> Add contacts</button>
      </PageHeader>
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap gap-2">
          <SearchInput className="w-64" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search members…" />
          <select className="input w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option><option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option><option value="bounced">Bounced</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Time zone</th><th className="th">Status</th><th className="th">Added</th><th className="th w-12" /></tr></thead>
            {loading ? <TableSkeleton cols={6} /> : (
              <tbody>
                {data.data.length === 0 ? <tr><td colSpan="6"><EmptyState title="No members" text="Add contacts here or choose this list while importing." /></td></tr> : data.data.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="td font-medium">{c.firstName} {c.lastName}</td><td className="td">{c.email}</td><td className="td text-muted">{c.timeZone || '—'}</td>
                    <td className="td"><StatusBadge status={c.subscriptionStatus} /></td><td className="td text-muted">{fmtDate(c.createdAt)}</td>
                    <td className="td"><button className="btn-ghost btn-sm" title="Remove from list" onClick={() => remove(c._id)}><UserMinus size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
        <Pagination pagination={data?.pagination} onPage={setPage} />
      </div>
      {add && <AddMembers listId={id} onClose={() => setAdd(false)} onDone={reload} />}
    </>
  );
}
