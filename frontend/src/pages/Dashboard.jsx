import { Link, useNavigate } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, Send, Mail, CheckCircle2, MailOpen, XCircle, Plus } from 'lucide-react';
import { useFetch } from '../hooks/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { EmptyState, PageHeader, Skeleton, StatCard, StatusBadge } from '../components/common/ui.jsx';
import { fmtDate, fmtDateTime, fmtNum, fmtPct, fmtTime, tzAbbr } from '../utils/format.js';

const Section = ({ title, to, children, className = '' }) => (
  <div className={`card ${className}`}>
    <div className="flex items-center justify-between px-4 py-3 border-b border-line">
      <h2>{title}</h2>
      {to && <Link to={to} className="text-xs text-primary font-medium hover:underline">View all</Link>}
    </div>
    {children}
  </div>
);

export default function Dashboard() {
  const { data, loading } = useFetch('/dashboard');
  const { user } = useAuth();
  const nav = useNavigate();
  const tz = user?.settings?.defaultTimeZone;
  const s = data?.stats;

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Overview of your email programme · times in ${tz || 'UTC'}`}>
        <button className="btn-primary" onClick={() => nav('/campaigns/new')}><Plus size={15} /> Create Campaign</button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
        {loading || !s ? Array.from({ length: 6 }).map((_, i) => <div key={i} className="card p-3.5"><Skeleton className="h-10 w-full" /></div>) : (
          <>
            <StatCard icon={Users} label="Total Contacts" value={fmtNum(s.totalContacts)} />
            <StatCard icon={Send} label="Total Campaigns" value={fmtNum(s.totalCampaigns)} tone="violet" />
            <StatCard icon={Mail} label="Emails Sent" value={fmtNum(s.sent)} hint={s.pendingEmails ? `${fmtNum(s.pendingEmails)} queued` : undefined} />
            <StatCard icon={CheckCircle2} label="Delivered" value={fmtNum(s.delivered)} tone="green" hint="provider-reported" />
            <StatCard icon={MailOpen} label="Open Rate" value={fmtPct(s.openRate)} tone="teal" hint="approximate" />
            <StatCard icon={XCircle} label="Failed" value={fmtNum(s.failed)} tone="red" />
          </>
        )}
      </div>

      <div className="grid xl:grid-cols-3 gap-4 mb-4">
        <Section title="Campaign performance · last 30 days" className="xl:col-span-2">
          <div className="p-3 h-[280px]">
            {loading ? <Skeleton className="h-full w-full" /> : data.performance.length === 0 ? (
              <EmptyState title="No sending activity yet" text="Charts appear after your first campaign sends." />
            ) : (
              <ResponsiveContainer>
                <LineChart data={data.performance} margin={{ left: -15, right: 8, top: 8 }}>
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #E2E8F0' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="sent" name="Sent" stroke="#2563EB" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="delivered" name="Delivered" stroke="#16A34A" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="failed" name="Failed" stroke="#DC2626" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="opened" name="Opened" stroke="#0D9488" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                  <Line type="monotone" dataKey="clicked" name="Clicked" stroke="#7C3AED" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Section>

        <Section title="Upcoming campaigns" to="/campaigns?status=scheduled,queued">
          {loading ? <div className="p-4 space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : data.upcomingCampaigns.length === 0 ? (
            <EmptyState title="Nothing scheduled" text="Scheduled campaigns will show up here." />
          ) : (
            <ul>
              {data.upcomingCampaigns.map((c) => {
                const recip = c.schedulingMode === 'recipient_timezone';
                return (
                  <li key={c._id} className="px-4 py-2.5 border-t border-line first:border-0">
                    <Link to={`/campaigns/${c._id}`} className="font-medium hover:text-primary">{c.name}</Link>
                    <div className="text-[12px] text-muted flex flex-wrap gap-x-2">
                      <span>{fmtDate(c.startAtUTC, c.campaignTimeZone)}</span>
                      <span>{fmtTime(c.startAtUTC, c.campaignTimeZone)} {tzAbbr(c.campaignTimeZone, c.startAtUTC)}</span>
                      <span>{recip ? 'Recipient local time' : c.campaignTimeZone}</span>
                      <span>{fmtNum(c.statistics?.total)} recipients</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Section title="Recent campaigns" to="/campaigns" className="xl:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Campaign</th><th className="th">Recipients</th><th className="th">Sent</th><th className="th">Delivery</th><th className="th">Status</th><th className="th">Created</th></tr></thead>
              <tbody>
                {loading ? <tr><td className="td" colSpan="6"><Skeleton className="h-5" /></td></tr> : data.recentCampaigns.length === 0 ? (
                  <tr><td colSpan="6"><EmptyState title="No campaigns yet" action={<Link to="/campaigns/new" className="btn-primary">Create your first campaign</Link>} /></td></tr>
                ) : data.recentCampaigns.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="td font-medium"><Link to={`/campaigns/${c._id}`} className="hover:text-primary">{c.name}</Link></td>
                    <td className="td">{fmtNum(c.statistics?.total)}</td>
                    <td className="td">{fmtNum(c.statistics?.sent)}</td>
                    <td className="td">{fmtPct(c.deliveryRate)}</td>
                    <td className="td"><StatusBadge status={c.status} /></td>
                    <td className="td text-muted">{fmtDate(c.createdAt, tz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Recent activity">
          {loading ? <div className="p-4 space-y-3">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-8" />)}</div> : data.activity.length === 0 ? <EmptyState title="No activity yet" /> : (
            <ul className="max-h-[360px] overflow-y-auto">
              {data.activity.map((a) => (
                <li key={a._id} className="px-4 py-2 border-t border-line first:border-0 text-[13px]">
                  <div>{a.message}</div>
                  <div className="text-[11px] text-muted">{fmtDateTime(a.createdAt, tz)}</div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
