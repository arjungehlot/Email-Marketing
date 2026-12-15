import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, FileText, Pencil, Plus, Trash2, Paperclip } from 'lucide-react';
import api from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, EmptyState, PageHeader, Pagination, SearchInput, Skeleton, StatusBadge } from '../components/common/ui.jsx';
import { renderSample } from '../components/templates/EmailPreview.jsx';
import { fmtDate } from '../utils/format.js';

export default function Templates() {
  const nav = useNavigate();
  const [f, setF] = useState({ search: '', category: '', status: '', page: 1 });
  const q = useDebounce(f.search);
  const { data, loading, reload } = useFetch('/templates', { ...f, search: q, limit: 9 });
  const [del, setDel] = useState(null);
  const set = (p) => setF((s) => ({ ...s, page: 1, ...p }));

  const dup = async (t) => { const r = await act(() => api.post(`/templates/${t._id}/duplicate`), 'Template duplicated'); if (r) nav(`/templates/${r.data.data._id}`); };

  return (
    <>
      <PageHeader title="Email Templates" subtitle="Reusable, email-safe layouts with dynamic variables">
        <button className="btn-primary" onClick={() => nav('/templates/new')}><Plus size={15} /> New template</button>
      </PageHeader>
      <div className="flex flex-wrap gap-2 mb-3">
        <SearchInput className="w-full sm:w-64" value={f.search} onChange={(v) => set({ search: v })} placeholder="Search templates…" />
        <select className="input w-44" value={f.category} onChange={(e) => set({ category: e.target.value })}><option value="">All categories</option>{data?.categories?.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="input w-36" value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All statuses</option><option value="active">Active</option><option value="draft">Draft</option></select>
      </div>

      {loading ? <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1500px]:grid-cols-5 gap-3">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-64" />)}</div> : data.data.length === 0 ? (
        <div className="card"><EmptyState icon={FileText} title="No templates found" action={<button className="btn-primary" onClick={() => nav('/templates/new')}>Create template</button>} /></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1500px]:grid-cols-5 gap-3">
          {data.data.map((t) => (
            <div key={t._id} className="card overflow-hidden flex flex-col">
              <Link to={`/templates/${t._id}`} className="block h-40 bg-slate-100 overflow-hidden relative">
                <iframe title={t.name} sandbox="" tabIndex={-1} srcDoc={renderSample(t.htmlBody)} className="origin-top-left pointer-events-none" style={{ width: 800, height: 560, transform: 'scale(.4)' }} />
              </Link>
              <div className="p-3 flex-1 flex flex-col gap-1">
                <div className="flex items-start justify-between gap-2"><Link to={`/templates/${t._id}`} className="font-medium hover:text-primary">{t.name}</Link><StatusBadge status={t.status} /></div>
                <div className="text-[12px] text-muted truncate">{t.subject || 'No subject'}</div>
                <div className="flex items-center justify-between mt-auto pt-2">
                  <span className="text-[11px] text-muted"><span className="badge bg-slate-100 text-slate-600 mr-1.5">{t.category}</span>Updated {fmtDate(t.updatedAt)}{t.attachments?.length > 0 && <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle" title={`${t.attachments.length} attachment(s)`}><Paperclip size={11} />{t.attachments.length}</span>}</span>
                  <div className="flex gap-0.5">
                    <Link to={`/templates/${t._id}`} className="btn-ghost btn-sm" title="Edit"><Pencil size={13} /></Link>
                    <button className="btn-ghost btn-sm" title="Duplicate" onClick={() => dup(t)}><Copy size={13} /></button>
                    <button className="btn-ghost btn-sm text-red-600" title="Delete" onClick={() => setDel(t)}><Trash2 size={13} /></button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="card mt-3"><Pagination pagination={data?.pagination} onPage={(p) => setF((s) => ({ ...s, page: p }))} /></div>
      <Confirm open={!!del} danger title="Delete template" confirmText="Delete" message={`Delete "${del?.name}"? Campaigns already created keep their own copy of the content.`} onClose={() => setDel(null)}
        onConfirm={async () => { await act(() => api.delete(`/templates/${del._id}`), 'Template deleted'); setDel(null); reload(); }} />
    </>
  );
}
