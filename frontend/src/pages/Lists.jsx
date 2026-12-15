import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import api from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { Confirm, EmptyState, Field, Modal, PageHeader, SearchInput, Skeleton } from '../components/common/ui.jsx';
import { fmtDate, fmtNum } from '../utils/format.js';

const schema = z.object({ name: z.string().trim().min(1, 'Name is required').max(120), description: z.string().max(500).optional() });

function ListModal({ list, onClose, onSaved }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { name: list?.name || '', description: list?.description || '' } });
  const submit = async (v) => {
    const r = await act(() => (list?._id ? api.put(`/lists/${list._id}`, v) : api.post('/lists', v)), list?._id ? 'List renamed' : 'List created');
    if (r) { onSaved(); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={list?._id ? 'Rename list' : 'Create list'} width="max-w-md"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={isSubmitting} onClick={handleSubmit(submit)}>Save</button></>}>
      <form className="space-y-3" onSubmit={handleSubmit(submit)}>
        <Field label="Name" error={errors.name?.message}><input className="input" autoFocus placeholder="e.g. India Clients" {...register('name')} /></Field>
        <Field label="Description (optional)" error={errors.description?.message}><textarea rows="2" className="input" {...register('description')} /></Field>
      </form>
    </Modal>
  );
}

export default function Lists() {
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const { data, loading, reload } = useFetch('/lists', { search: q });
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);

  return (
    <>
      <PageHeader title="Contact Lists" subtitle="Group contacts for campaigns">
        <button className="btn-primary" onClick={() => setEdit({})}><Plus size={15} /> Create list</button>
      </PageHeader>
      <div className="card">
        <div className="p-3 border-b border-line"><SearchInput className="max-w-xs" value={search} onChange={setSearch} placeholder="Search lists…" /></div>
        {loading ? <div className="p-4 space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : data.data.length === 0 ? (
          <EmptyState icon={ListChecks} title="No lists yet" text="Create lists such as India Clients or Newsletter Subscribers, then add contacts or import straight into them." action={<button className="btn-primary" onClick={() => setEdit({})}>Create list</button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Name</th><th className="th">Contacts</th><th className="th">Eligible to email</th><th className="th">Created</th><th className="th w-24" /></tr></thead>
              <tbody>
                {data.data.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50">
                    <td className="td"><Link to={`/lists/${l._id}`} className="font-medium hover:text-primary">{l.name}</Link>{l.description && <div className="text-[12px] text-muted">{l.description}</div>}</td>
                    <td className="td">{fmtNum(l.contactCount)}</td>
                    <td className="td">{fmtNum(l.eligibleCount)}</td>
                    <td className="td text-muted">{fmtDate(l.createdAt)}</td>
                    <td className="td"><div className="flex justify-end gap-1">
                      <button className="btn-ghost btn-sm" onClick={() => setEdit(l)} aria-label="Rename"><Pencil size={14} /></button>
                      <button className="btn-ghost btn-sm text-red-600" onClick={() => setDel(l)} aria-label="Delete"><Trash2 size={14} /></button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {edit && <ListModal list={edit} onClose={() => setEdit(null)} onSaved={reload} />}
      <Confirm open={!!del} danger title="Delete list" confirmText="Delete" onClose={() => setDel(null)}
        message={`Delete "${del?.name}"? The ${del?.contactCount || 0} contact(s) in it are kept, only the list is removed.`}
        onConfirm={async () => { await act(() => api.delete(`/lists/${del._id}`), 'List deleted'); setDel(null); reload(); }} />
    </>
  );
}
