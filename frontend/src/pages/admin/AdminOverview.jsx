import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Clock, Mail, ShieldCheck, UserCheck, UserPlus, Users, UserX } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { useFetch } from '../../hooks/index.js';
import { EmptyState, PageHeader, Skeleton, StatCard } from '../../components/common/ui.jsx';
import { fmtDate, fmtDateTime, fmtNum } from '../../utils/format.js';
import { RoleBadge, UserStatusBadge, Avatar } from '../../components/admin/badges.jsx';

export default function AdminOverview() {
  const { data, loading, reload } = useFetch('/admin/overview');
  const t = data?.totals;
  const approve = async (u) => { try { await api.put(`/admin/users/${u._id}`, { status: 'active' }); toast.success(`${u.name} approved`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const total30 = (data?.signups || []).reduce((a, d) => a + d.users, 0);

  return (
    <>
      <PageHeader title="Super admin" subtitle="Everyone using this MailConnect installation, at a glance">
        <Link to="/admin/users?new=1" className="btn-primary"><UserPlus size={15} /> Create user</Link>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {loading ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="card p-4"><Skeleton className="h-10 w-full" /></div>) : <>
          <StatCard icon={Users} label="Total users" value={fmtNum(t.users)} hint={`${t.superAdmins} super admin${t.superAdmins === 1 ? '' : 's'}`} />
          <StatCard icon={UserCheck} tone="green" label="Active" value={fmtNum(t.active)} hint="Can sign in" />
          <StatCard icon={Clock} tone="amber" label="Awaiting approval" value={fmtNum(t.pending)} hint={t.pending ? 'Needs your decision' : 'Nobody waiting'} />
          <StatCard icon={UserX} tone="red" label="Suspended" value={fmtNum(t.suspended)} hint="Blocked from signing in" />
        </>}
      </div>
      {!loading && (
        <div className="grid grid-cols-3 gap-3 mt-3">
          <StatCard icon={Mail} tone="violet" label="Emails sent (all users)" value={fmtNum(t.emailsSent)} />
          <StatCard icon={Activity} tone="teal" label="Campaigns" value={fmtNum(t.campaigns)} />
          <StatCard icon={Users} label="Contacts stored" value={fmtNum(t.contacts)} />
        </div>
      )}

      {!loading && t.pending > 0 && (
        <div className="card mt-4 border-amber-200">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-amber-50/60 rounded-t-xl">
            <h2 className="flex items-center gap-2"><Clock size={15} className="text-amber-600" /> Waiting for approval ({t.pending})</h2>
            <Link to="/admin/users?status=pending" className="text-xs text-primary font-medium hover:underline">Review all</Link>
          </div>
          <ul className="divide-y divide-line">
            {data.pendingUsers.map((u) => (
              <li key={u._id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={u.name} />
                <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{u.name}</div><div className="text-[12px] text-muted truncate">{u.email} · signed up {fmtDate(u.createdAt)}</div></div>
                <button className="btn-primary btn-sm" onClick={() => approve(u)}>Approve</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid lg:grid-cols-5 gap-4 mt-4">
        <div className="card lg:col-span-3">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between"><h2>New users · last 30 days</h2><span className="text-xs text-muted">{total30} sign-ups</span></div>
          <div className="p-3 h-[230px]">
            {loading ? <Skeleton className="h-full w-full" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.signups} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} interval={4} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: '#F1F5F9' }} formatter={(v) => [v, 'New users']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="users" fill="#2563EB" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
        <div className="card lg:col-span-2">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between"><h2>Newest users</h2><Link to="/admin/users" className="text-xs text-primary font-medium hover:underline">View all</Link></div>
          {loading ? <div className="p-4 space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-8" />)}</div> : (
            <ul className="divide-y divide-line">
              {data.recentUsers.map((u) => (
                <li key={u._id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar name={u.name} />
                  <div className="min-w-0 flex-1"><div className="text-[13px] font-medium truncate">{u.name}</div><div className="text-[12px] text-muted truncate">{u.email}</div></div>
                  <div className="flex flex-col items-end gap-1"><RoleBadge role={u.role} /><UserStatusBadge status={u.status} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-4">
        <div className="px-4 py-3 border-b border-line"><h2 className="flex items-center gap-2"><ShieldCheck size={15} className="text-violet-600" /> Recent admin actions</h2></div>
        {loading ? <div className="p-4"><Skeleton className="h-16" /></div> : data.activity.length === 0
          ? <EmptyState title="No admin actions yet" text="Creating, editing, suspending or deleting users will be recorded here." />
          : <ul className="divide-y divide-line">{data.activity.map((a) => <li key={a._id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-[13px]"><span>{a.message}</span><span className="text-[11px] text-muted whitespace-nowrap">{fmtDateTime(a.createdAt)}</span></li>)}</ul>}
      </div>
    </>
  );
}
