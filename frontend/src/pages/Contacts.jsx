import { useMemo, useState } from 'react';
import { Download, FileDown, Globe2, ListPlus, Pencil, Plus, Tag, Trash2, Upload, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { download } from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, EmptyState, Modal, PageHeader, Pagination, SearchInput, SortTh, StatusBadge, TableSkeleton } from '../components/common/ui.jsx';
import ContactModal from '../components/contacts/ContactModal.jsx';
import ImportModal from '../components/contacts/ImportModal.jsx';
import TimeZoneSelect from '../components/scheduler/TimeZoneSelect.jsx';
import { fmtDate, downloadContactTemplateXlsx } from '../utils/format.js';

export default function Contacts() {
  const [f, setF] = useState({ search: '', listId: '', tag: '', status: '', consent: '', page: 1, sort: 'createdAt', order: 'desc' });
  const q = useDebounce(f.search);
  const params = useMemo(() => ({ ...f, search: q }), [f, q]);
  const { data, loading, reload } = useFetch('/contacts', params);
  const { data: lists, reload: reloadLists } = useFetch('/lists');
  const { data: tags, reload: reloadTags } = useFetch('/contacts/tags');
  const [sel, setSel] = useState(new Set());
  const [selAll, setSelAll] = useState(false); // every contact matching the current filters, across all pages
  const [edit, setEdit] = useState(null);
  const [importing, setImporting] = useState(false);
  const [bulk, setBulk] = useState(null); // { type }
  const [bulkVal, setBulkVal] = useState('');
  const [del, setDel] = useState(null);

  const clearSel = () => { setSel(new Set()); setSelAll(false); };
  const set = (patch) => { setF((s) => ({ ...s, page: 1, ...patch })); clearSel(); };
  const rows = data?.data || [];
  const total = data?.pagination?.total || 0;
  const showName = data?.hasNames !== false; // hide the Name column when nobody has a name
  const cols = showName ? 10 : 9;
  const on = (id) => selAll || sel.has(id);
  const allOn = rows.length > 0 && rows.every((r) => on(r._id));
  const count = selAll ? total : sel.size;
  const toggleAll = () => (allOn ? clearSel() : setSel(new Set(rows.map((r) => r._id))));
  const toggle = (id) => {
    if (selAll) { setSelAll(false); setSel(new Set(rows.filter((r) => r._id !== id).map((r) => r._id))); return; }
    setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };
  // the filters the server needs to find "everyone matching" (no paging / sorting)
  const selFilter = () => Object.fromEntries(['search', 'listId', 'tag', 'status', 'consent'].map((k) => [k, k === 'search' ? q : f[k]]).filter(([, v]) => v));
  const refresh = () => { reload(); reloadLists(); reloadTags(); };

  const runBulk = async (body, msg) => {
    const target = selAll ? { filter: selFilter() } : { ids: [...sel] };
    const r = await act(() => api.post('/contacts/bulk', { ...target, ...body }), (x) => `${msg} (${x.data.affected})`);
    if (r) { clearSel(); setBulk(null); setBulkVal(''); setDel(null); refresh(); }
  };

  const exportCsv = () => download('/contacts/export', { ...params, page: undefined }, 'contacts.csv');

  return (
    <>
      <PageHeader title="Contacts" subtitle="Import, organise and manage everyone you email">
        <button className="btn-outline" onClick={() => downloadContactTemplateXlsx().catch(() => toast.error('Could not download the template'))}><FileDown size={14} /> Template</button>
        <button className="btn-outline" onClick={exportCsv}><Download size={14} /> Export</button>
        <button className="btn-outline" onClick={() => setImporting(true)}><Upload size={14} /> Import</button>
        <button className="btn-primary" onClick={() => setEdit({})}><Plus size={15} /> Add contact</button>
      </PageHeader>

      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap items-center gap-2">
          <SearchInput className="w-full sm:w-64" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search email, name, company…" />
          <select className="input w-44" value={f.listId} onChange={(e) => set({ listId: e.target.value })}><option value="">All lists</option>{lists?.data.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select>
          <select className="input w-36" value={f.tag} onChange={(e) => set({ tag: e.target.value })}><option value="">All tags</option>{tags?.data.map((t) => <option key={t}>{t}</option>)}</select>
          <select className="input w-40" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option><option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option><option value="bounced">Bounced</option><option value="complained">Complained</option></select>
          <select className="input w-40" value={f.consent} onChange={(e) => set({ consent: e.target.value })}><option value="">Any consent</option><option value="granted">Consent granted</option><option value="unknown">No consent recorded</option><option value="withdrawn">Withdrawn</option></select>
        </div>

        {allOn && !selAll && total > rows.length && (
          <div className="px-3 py-2 border-b border-line text-[13px] text-center bg-primary-50">
            All {rows.length} contacts on this page are selected.{' '}
            <button className="text-primary font-semibold hover:underline" onClick={() => setSelAll(true)}>Select all {total.toLocaleString()} contacts</button>
          </div>
        )}
        {selAll && (
          <div className="px-3 py-2 border-b border-line text-[13px] text-center bg-primary-50">
            All <b>{total.toLocaleString()}</b> contacts{Object.keys(selFilter()).length ? ' matching this filter' : ''} are selected.{' '}
            <button className="text-primary font-semibold hover:underline" onClick={clearSel}>Clear selection</button>
          </div>
        )}
        {count > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-primary-50 border-b border-line text-[13px]">
            <b>{count.toLocaleString()} selected</b>
            <button className="btn-outline btn-sm" onClick={() => setBulk({ type: 'addTags' })}><Tag size={13} /> Add tags</button>
            <button className="btn-outline btn-sm" onClick={() => setBulk({ type: 'setTimeZone' })}><Globe2 size={13} /> Set time zone</button>
            <button className="btn-outline btn-sm" onClick={() => setBulk({ type: 'addToList' })}><ListPlus size={13} /> Add to list</button>
            <button className="btn-outline btn-sm text-red-600" onClick={() => setDel(true)}><Trash2 size={13} /> Delete</button>
            <button className="btn-ghost btn-sm ml-auto" onClick={clearSel}>Clear</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <th className="th w-8"><input type="checkbox" checked={allOn} onChange={toggleAll} /></th>
              {showName && <SortTh label="Name" field="firstName" sort={f} onSort={(s) => set(s)} />}
              <SortTh label="Email" field="email" sort={f} onSort={(s) => set(s)} />
              <SortTh label="Company" field="company" sort={f} onSort={(s) => set(s)} />
              <th className="th">Time zone</th><th className="th">Tags</th><th className="th">Consent</th>
              <SortTh label="Status" field="subscriptionStatus" sort={f} onSort={(s) => set(s)} />
              <SortTh label="Created" field="createdAt" sort={f} onSort={(s) => set(s)} /><th className="th w-12" />
            </tr></thead>
            {loading ? <TableSkeleton cols={cols} /> : (
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={cols}><EmptyState icon={Users} title="No contacts found" text="Import a CSV/XLSX file or add a contact manually." action={<button className="btn-primary" onClick={() => setImporting(true)}><Upload size={14} /> Import contacts</button>} /></td></tr>
                ) : rows.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="td"><input type="checkbox" checked={on(c._id)} onChange={() => toggle(c._id)} /></td>
                    {showName && <td className="td font-medium whitespace-nowrap">{`${c.firstName || ''} ${c.lastName || ''}`.trim() || <span className="text-muted font-normal">—</span>}</td>}
                    <td className="td">{c.email}</td>
                    <td className="td text-muted">{c.company || '—'}</td>
                    <td className="td text-muted whitespace-nowrap">{c.timeZone || '—'}</td>
                    <td className="td"><div className="flex flex-wrap gap-1">{(c.tags || []).slice(0, 3).map((t) => <span key={t} className="badge bg-slate-100 text-slate-600">{t}</span>)}</div></td>
                    <td className="td"><StatusBadge status={c.consentStatus} /></td>
                    <td className="td"><StatusBadge status={c.subscriptionStatus} /></td>
                    <td className="td text-muted whitespace-nowrap">{fmtDate(c.createdAt)}</td>
                    <td className="td"><button className="btn-ghost btn-sm" onClick={() => setEdit(c)} aria-label="Edit"><Pencil size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
        <Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} />
      </div>

      {edit && <ContactModal contact={edit._id ? edit : null} lists={lists?.data || []} onClose={() => setEdit(null)} onSaved={refresh} />}
      {importing && <ImportModal lists={lists?.data || []} onClose={() => setImporting(false)} onDone={refresh} />}

      <Modal open={!!bulk} onClose={() => { setBulk(null); setBulkVal(''); }} width="max-w-md"
        title={{ addTags: 'Add tags', setTimeZone: 'Set time zone', addToList: 'Add to list' }[bulk?.type] || ''}
        footer={<><button className="btn-outline" onClick={() => setBulk(null)}>Cancel</button><button className="btn-primary" disabled={!bulkVal}
          onClick={() => runBulk(bulk.type === 'addTags' ? { action: 'addTags', tags: bulkVal.split(',').map((t) => t.trim()).filter(Boolean) } : bulk.type === 'setTimeZone' ? { action: 'setTimeZone', timeZone: bulkVal } : { action: 'addToList', listId: bulkVal }, 'Updated')}>Apply to {count.toLocaleString()}</button></>}>
        {bulk?.type === 'addTags' && <input className="input" autoFocus placeholder="tag1, tag2" value={bulkVal} onChange={(e) => setBulkVal(e.target.value)} />}
        {bulk?.type === 'setTimeZone' && <TimeZoneSelect value={bulkVal} onChange={setBulkVal} />}
        {bulk?.type === 'addToList' && <select className="input" value={bulkVal} onChange={(e) => setBulkVal(e.target.value)}><option value="">Choose a list…</option>{lists?.data.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select>}
      </Modal>
      <Confirm open={!!del} danger title="Delete contacts" confirmText="Delete" message={`Permanently delete ${count.toLocaleString()} contact(s)? This cannot be undone.`} onClose={() => setDel(null)} onConfirm={() => runBulk({ action: 'delete' }, 'Deleted')} />
    </>
  );
}
