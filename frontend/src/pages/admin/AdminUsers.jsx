import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Ban, CheckCircle2, KeyRound, MoreVertical, Pencil, Trash2, UserPlus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { useDebounce, useFetch } from '../../hooks/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { EmptyState, PageHeader, Pagination, SearchInput, SortTh, Tabs, TableSkeleton } from '../../components/common/ui.jsx';
import { fmtDate, fmtDateTime, fmtNum } from '../../utils/format.js';
import { Avatar, RoleBadge, UserStatusBadge } from '../../components/admin/badges.jsx';
import { CredentialsModal, DeleteUserModal, ResetPasswordModal, UserFormModal } from '../../components/admin/UserModals.jsx';
import { MODULE_KEYS } from '../../utils/modules.js';

function RowMenu({ items }) {
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [pos]);
  const toggle = () => {
    if (pos) return setPos(null);
    const r = btn.current.getBoundingClientRect();
    const h = items.filter(Boolean).length * 38 + 12;
    const up = window.innerHeight - r.bottom < h + 12;
    setPos({ right: window.innerWidth - r.right, top: up ? r.top - h - 4 : r.bottom + 4 });
  };
  return (
    <>
      <button ref={btn} className="btn-ghost btn-sm" onClick={toggle} aria-label="Row actions"><MoreVertical size={15} /></button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setPos(null)} />
          <div role="menu" style={{ top: pos.top, right: pos.right }} className="fixed z-[61] w-56 rounded-xl bg-white border border-line shadow-xl shadow-slate-900/10 p-1.5 mf-fade-up">
            {items.filter(Boolean).map((it) => (
              <button key={it.label} role="menuitem" onClick={() => { setPos(null); it.onClick(); }}
                className={`w-full flex items-center gap-2.5 text-left px-3 py-2 text-[13px] font-medium rounded-lg transition-colors ${it.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100'}`}>{it.icon}{it.label}</button>
            ))}
          </div>
        </>, document.body)}
    </>
  );
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [status, setStatus] = useState(sp.get('status') || 'all');
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState({ sort: 'createdAt', order: 'desc' });
  const q = useDebounce(search);
  const { data, loading, reload } = useFetch('/admin/users', { status: status === 'all' ? undefined : status, role: role || undefined, search: q || undefined, page, limit: 12, ...sort });
  const [modal, setModal] = useState(sp.get('new') ? { type: 'form' } : null);
  const close = () => { setModal(null); if (sp.get('new')) setSp({}, { replace: true }); };
  const counts = data?.counts || {};

  const setStatusFor = async (u, s, msg) => { try { await api.put(`/admin/users/${u._id}`, { status: s }); toast.success(msg); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const tabs = [
    { value: 'all', label: 'All', count: counts.all }, { value: 'active', label: 'Active', count: counts.active },
    { value: 'pending', label: 'Awaiting approval', count: counts.pending }, { value: 'suspended', label: 'Suspended', count: counts.suspended },
  ];
  const list = data?.data || [];

  return (
    <>
      <PageHeader title="Users" subtitle="Create accounts, choose what each person can use, and suspend or remove access">
        <button className="btn-primary" onClick={() => setModal({ type: 'form' })}><UserPlus size={15} /> Create user</button>
      </PageHeader>

      <div className="card">
        <div className="px-3 pt-1"><Tabs tabs={tabs} value={status} onChange={(v) => { setStatus(v); setPage(1); }} /></div>
        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-line">
          <SearchInput className="w-full sm:w-72" value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name or email…" />
          <select className="input w-auto" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">All roles</option><option value="superadmin">Super admins</option><option value="user">Users</option></select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <SortTh label="User" field="name" sort={sort} onSort={setSort} />
              <th className="th">Role</th><th className="th">Status</th><th className="th">Access</th><th className="th">Usage</th>
              <SortTh label="Last login" field="lastLoginAt" sort={sort} onSort={setSort} />
              <th className="th w-10" />
            </tr></thead>
            {loading ? <TableSkeleton rows={6} cols={7} /> : (
              <tbody>
                {list.map((u) => {
                  const self = u._id === me._id;
                  const access = u.role === 'superadmin' ? 'All' : `${u.permissions.length}/${MODULE_KEYS.length}`;
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/60">
                      <td className="td"><div className="flex items-center gap-2.5"><Avatar name={u.name} /><div className="min-w-0"><div className="font-medium truncate">{u.name}{self && <span className="ml-1.5 text-[11px] text-muted font-normal">(you)</span>}</div><div className="text-[12px] text-muted truncate">{u.email}</div></div></div></td>
                      <td className="td"><RoleBadge role={u.role} /></td>
                      <td className="td"><UserStatusBadge status={u.status} /></td>
                      <td className="td text-[13px]">{access}</td>
                      <td className="td text-[12px] text-muted whitespace-nowrap">{fmtNum(u.usage.contacts)} contacts · {fmtNum(u.usage.campaigns)} campaigns · {fmtNum(u.usage.sent)} sent</td>
                      <td className="td text-[12px] text-muted whitespace-nowrap">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never'}</td>
                      <td className="td">
                        <RowMenu items={[
                          { label: 'Edit & access', icon: <Pencil size={14} />, onClick: () => setModal({ type: 'form', user: u }) },
                          u.status === 'pending' && { label: 'Approve', icon: <CheckCircle2 size={14} className="text-green-600" />, onClick: () => setStatusFor(u, 'active', `${u.name} approved`) },
                          !self && u.status === 'active' && { label: 'Suspend', icon: <Ban size={14} />, onClick: () => setStatusFor(u, 'suspended', `${u.name} suspended`) },
                          !self && u.status === 'suspended' && { label: 'Re-activate', icon: <CheckCircle2 size={14} className="text-green-600" />, onClick: () => setStatusFor(u, 'active', `${u.name} re-activated`) },
                          { label: 'Reset password', icon: <KeyRound size={14} />, onClick: () => setModal({ type: 'reset', user: u }) },
                          !self && { label: 'Delete…', icon: <Trash2 size={14} />, danger: true, onClick: () => setModal({ type: 'delete', user: u }) },
                        ]} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            )}
          </table>
        </div>
        {!loading && list.length === 0 && <EmptyState icon={Users} title="No users match" text="Try a different filter or search." />}
        <Pagination pagination={data?.pagination} onPage={setPage} />
      </div>

      {modal?.type === 'form' && <UserFormModal user={modal.user} selfId={me._id} onClose={close} onSaved={(r) => { reload(); if (r?.created) setModal({ type: 'creds', creds: r.created }); }} />}
      {modal?.type === 'creds' && <CredentialsModal creds={modal.creds} title={modal.reset ? 'Password updated' : 'User created'} onClose={close} />}
      {modal?.type === 'reset' && <ResetPasswordModal user={modal.user} onClose={close} onDone={(c) => setModal({ type: 'creds', creds: { ...c, name: '' }, reset: true })} />}
      {modal?.type === 'delete' && <DeleteUserModal user={modal.user} onClose={close} onDeleted={reload} />}
    </>
  );
}
