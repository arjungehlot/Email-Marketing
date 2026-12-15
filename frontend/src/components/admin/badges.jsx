import { Crown } from 'lucide-react';

export const Avatar = ({ name = '?', size = 'h-8 w-8', tone }) => {
  const hues = ['bg-blue-100 text-blue-700', 'bg-violet-100 text-violet-700', 'bg-teal-100 text-teal-700', 'bg-amber-100 text-amber-700', 'bg-rose-100 text-rose-700', 'bg-emerald-100 text-emerald-700'];
  const h = tone ?? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % hues.length;
  return <span className={`${size} rounded-full grid place-items-center text-[12px] font-semibold shrink-0 ${hues[h]}`}>{name.trim()[0]?.toUpperCase() || '?'}</span>;
};

export const RoleBadge = ({ role }) => role === 'superadmin'
  ? <span className="badge bg-violet-100 text-violet-700 gap-1"><Crown size={10} /> Super admin</span>
  : <span className="badge bg-slate-100 text-slate-600">User</span>;

const S = { active: 'bg-green-100 text-green-700', pending: 'bg-amber-100 text-amber-800', suspended: 'bg-red-100 text-red-700' };
export const UserStatusBadge = ({ status = 'active' }) => <span className={`badge ${S[status] || S.active}`}>{{ pending: 'Awaiting approval', suspended: 'Suspended', active: 'Active' }[status] || 'Active'}</span>;
