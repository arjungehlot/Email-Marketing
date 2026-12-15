import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CheckCircle2, Info, Mail, MailOpen, MousePointerClick, Plus, RotateCcw, Rocket, ShieldAlert, UserMinus, XCircle } from 'lucide-react';
import { useFetch } from '../hooks/index.js';
import { PageHeader, Skeleton, Tabs } from '../components/common/ui.jsx';
import { fmtNum, fmtPct } from '../utils/format.js';

const ax = { fontSize: 11, fill: '#64748B' };
const tt = { contentStyle: { fontSize: 12, borderRadius: 10, border: '1px solid #E2E8F0', boxShadow: '0 4px 12px rgba(15,23,42,.08)' } };
const TONES = { blue: ['#2563EB', 'bg-blue-50'], green: ['#16A34A', 'bg-green-50'], amber: ['#D97706', 'bg-amber-50'], red: ['#DC2626', 'bg-red-50'], teal: ['#0D9488', 'bg-teal-50'], violet: ['#7C3AED', 'bg-violet-50'] };
const EMPTY = { from: '', to: '', campaignId: '', listId: '', provider: '' };
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => iso(new Date(Date.now() - n * 86400000));
const RANGES = [['7 days', 7], ['30 days', 30], ['90 days', 90]];

function Kpi({ icon: Icon, label, value, hint, tone, data, dk }) {
  const [color, bg] = TONES[tone];
  const id = `sp-${dk}`;
  return (
    <div className="card relative overflow-hidden px-3.5 pt-3 pb-2.5">
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: color }} />
      <div className="flex items-center gap-2">
        <span className={`h-7 w-7 rounded-lg grid place-items-center ${bg}`} style={{ color }}><Icon size={15} /></span>
        <span className="text-[11px] font-semibold text-muted uppercase tracking-wide truncate">{label}</span>
      </div>
      <div className="flex items-end justify-between gap-2 mt-2">
        <div className="text-[24px] font-semibold leading-none tracking-tight">{value}</div>
        {data?.length > 1 && (
          <AreaChart width={64} height={30} data={data} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".35" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
            <Area dataKey={dk} stroke={color} strokeWidth={1.8} fill={`url(#${id})`} isAnimationActive={false} />
          </AreaChart>
        )}
      </div>
      <div className="text-[11px] text-muted mt-1.5 h-4 truncate">{hint || '\u00A0'}</div>
    </div>
  );
}

function Funnel({ t }) {
  const steps = [['Sent', t.sent, '#2563EB'], ['Delivered', t.delivered, '#16A34A'], ['Opened', t.opened, '#0D9488'], ['Clicked', t.clicked, '#7C3AED']];
  const base = Math.max(t.sent, 1);
  return (
    <div className="p-4 space-y-3.5">
      {steps.map(([label, n, color], i) => (
        <div key={label}>
          <div className="flex items-baseline justify-between text-[12.5px]"><span className="font-medium">{label}</span><span><b>{fmtNum(n)}</b><span className="text-muted ml-1.5">{i === 0 ? '' : fmtPct((n / base) * 100)}</span></span></div>
          <div className="h-2.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.max((n / base) * 100, n ? 2 : 0)}%`, background: color }} /></div>
        </div>
      ))}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line text-center">
        {[['Bounced', t.bounced, 'text-amber-600'], ['Failed', t.failed, 'text-red-600'], ['Unsubscribed', t.unsubscribed, 'text-slate-600']].map(([l, n, c]) => (
          <div key={l}><div className={`text-[17px] font-semibold ${c}`}>{fmtNum(n)}</div><div className="text-[11px] text-muted">{l}</div></div>
        ))}
      </div>
    </div>
  );
}

const Panel = ({ title, sub, right, children, className = '' }) => (
  <section className={`card ${className}`}>
    <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line"><div><h2 className="text-[14px]">{title}</h2>{sub && <p className="text-[11.5px] text-muted">{sub}</p>}</div>{right}</header>
    {children}
  </section>
);

export default function Analytics() {
  const [f, setF] = useState(EMPTY);
  const [tab, setTab] = useState('campaigns');
  const { data, loading } = useFetch('/analytics', f);
  const { data: camps } = useFetch('/campaigns', { limit: 100 });
  const { data: lists } = useFetch('/lists');
  const t = data?.totals;
  const set = (p) => setF((s) => ({ ...s, ...p }));
  const filtered = Object.values(f).some(Boolean);
  const hasData = !!t && t.sent + t.failed > 0;
  const activeRange = useMemo(() => RANGES.find(([, n]) => f.from === daysAgo(n) && !f.to)?.[1], [f.from, f.to]);
  const daily = data?.daily || [];

  return (
    <>
      <PageHeader title="Analytics" subtitle="Performance of your campaigns">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
          {RANGES.map(([l, n]) => <button key={n} onClick={() => set({ from: daysAgo(n), to: '' })} className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${activeRange === n ? 'bg-white shadow-sm text-ink' : 'text-muted hover:text-ink'}`}>{l}</button>)}
          <button onClick={() => set({ from: '', to: '' })} className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${!f.from && !f.to ? 'bg-white shadow-sm text-ink' : 'text-muted hover:text-ink'}`}>All time</button>
        </div>
      </PageHeader>

      <div className="card px-3 py-2.5 mb-3 flex flex-wrap gap-2 items-center">
        <input type="date" aria-label="From" className="input w-[140px]" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        <span className="text-muted text-xs">to</span>
        <input type="date" aria-label="To" className="input w-[140px]" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        <span className="hidden md:block w-px h-6 bg-line mx-1" />
        <select className="input w-44" value={f.campaignId} onChange={(e) => set({ campaignId: e.target.value })}><option value="">All campaigns</option>{camps?.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
        <select className="input w-44" value={f.listId} onChange={(e) => set({ listId: e.target.value })}><option value="">All contact lists</option>{lists?.data.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}</select>
        <select className="input w-36" value={f.provider} onChange={(e) => set({ provider: e.target.value })}><option value="">All providers</option><option value="smtp">SMTP</option><option value="ses">Amazon SES</option><option value="sendgrid">SendGrid</option><option value="demo">Demo</option></select>
        {filtered && <button className="btn-ghost ml-auto" onClick={() => setF(EMPTY)}><RotateCcw size={13} /> Reset</button>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {loading || !t ? Array.from({ length: 7 }).map((_, i) => <div key={i} className="card p-3.5"><Skeleton className="h-14" /></div>) : <>
          <Kpi icon={Mail} label="Sent" value={fmtNum(t.sent)} tone="blue" data={daily} dk="sent" />
          <Kpi icon={CheckCircle2} label="Delivered" value={fmtNum(t.delivered)} hint={`${fmtPct(t.deliveryRate)} of sent`} tone="green" data={daily} dk="delivered" />
          <Kpi icon={MailOpen} label="Open rate" value={fmtPct(t.openRate)} hint={`${fmtNum(t.opened)} opened`} tone="teal" data={daily} dk="opened" />
          <Kpi icon={MousePointerClick} label="Click rate" value={fmtPct(t.clickRate)} hint={`${fmtNum(t.clicked)} clicked`} tone="violet" data={daily} dk="clicked" />
          <Kpi icon={ShieldAlert} label="Bounced" value={fmtNum(t.bounced)} hint={`${fmtPct(t.bounceRate)} of sent`} tone="amber" data={daily} dk="bounced" />
          <Kpi icon={XCircle} label="Failed" value={fmtNum(t.failed)} tone="red" data={daily} dk="failed" />
          <Kpi icon={UserMinus} label="Unsubscribed" value={fmtPct(t.unsubscribeRate)} hint={`${fmtNum(t.unsubscribed)} people`} tone="amber" data={daily} dk="unsubscribed" />
        </>}
      </div>

      {!loading && t && !hasData && (
        <div className="card mt-3 px-6 py-7 flex flex-wrap items-center gap-5 bg-gradient-to-r from-blue-50 via-white to-white">
          <span className="h-14 w-14 rounded-2xl bg-primary text-white grid place-items-center shadow-lg shadow-primary/25"><Rocket size={26} /></span>
          <div className="flex-1 min-w-[220px]">
            <h2 className="text-[17px]">{filtered ? 'No data for this selection' : 'No sending activity yet'}</h2>
            <p className="text-[13px] text-muted mt-1">{filtered ? 'Try a wider date range or reset the filters.' : 'Launch your first campaign and delivery, open and click statistics will appear here automatically.'}</p>
          </div>
          {filtered ? <button className="btn-outline" onClick={() => setF(EMPTY)}><RotateCcw size={14} /> Reset filters</button> : <Link to="/campaigns/new" className="btn-primary px-4 py-2"><Plus size={15} /> Create campaign</Link>}
        </div>
      )}

      {hasData && (
        <>
          <div className="grid xl:grid-cols-3 gap-3 mt-3">
            <Panel className="xl:col-span-2" title="Daily sending" sub="Emails per day in your time zone">
              <div className="p-3 h-[270px]">
                <ResponsiveContainer>
                  <AreaChart data={daily} margin={{ left: -18, right: 8, top: 8 }}>
                    <defs>
                      {[['gs', '#2563EB'], ['gd', '#16A34A'], ['go', '#0D9488']].map(([id, c]) => <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity=".28" /><stop offset="100%" stopColor={c} stopOpacity="0" /></linearGradient>)}
                    </defs>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={ax} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={ax} axisLine={false} tickLine={false} />
                    <Tooltip {...tt} /><Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                    <Area dataKey="sent" name="Sent" stroke="#2563EB" strokeWidth={2} fill="url(#gs)" />
                    <Area dataKey="delivered" name="Delivered" stroke="#16A34A" strokeWidth={2} fill="url(#gd)" />
                    <Area dataKey="opened" name="Opened" stroke="#0D9488" strokeWidth={1.8} fill="url(#go)" />
                    <Area dataKey="failed" name="Failed" stroke="#DC2626" strokeWidth={1.5} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Engagement funnel" sub="Share of sent emails"><Funnel t={t} /></Panel>
          </div>

          <div className="grid xl:grid-cols-2 gap-3 mt-3">
            <Panel title="Campaign comparison" sub="Delivery, open and click rate (%)">
              <div className="p-3 h-[300px]">
                {data.campaigns.length === 0 ? <p className="text-center text-[13px] text-muted pt-24">No campaigns to compare</p> : (
                  <ResponsiveContainer>
                    <BarChart data={data.campaigns} margin={{ left: -18, right: 8, top: 8 }} barCategoryGap="22%">
                      <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={ax} interval={0} axisLine={false} tickLine={false} tickFormatter={(n) => (n.length > 12 ? n.slice(0, 11) + '…' : n)} />
                      <YAxis tick={ax} unit="%" axisLine={false} tickLine={false} />
                      <Tooltip {...tt} cursor={{ fill: 'rgba(148,163,184,.12)' }} /><Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                      <Bar dataKey="deliveryRate" name="Delivery" fill="#16A34A" radius={[4, 4, 0, 0]} /><Bar dataKey="openRate" name="Open" fill="#0D9488" radius={[4, 4, 0, 0]} /><Bar dataKey="clickRate" name="Click" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>)}
              </div>
            </Panel>

            <Panel title="Breakdown" right={<div className="-mb-3"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'campaigns', label: 'Campaigns' }, { value: 'countries', label: 'Countries' }, { value: 'providers', label: 'Providers' }]} /></div>}>
              <Breakdown rows={tab === 'campaigns' ? data.campaigns : tab === 'countries' ? data.countries : data.providers} nameKey={tab === 'campaigns' ? 'name' : tab === 'countries' ? 'country' : 'provider'} label={tab === 'campaigns' ? 'Campaign' : tab === 'countries' ? 'Country' : 'Provider'} emptyText={tab === 'countries' ? "Country comes from the contact's country field (or its time zone)." : 'No data'} />
            </Panel>
          </div>

          <details className="mt-3 text-[12px] text-muted group">
            <summary className="cursor-pointer inline-flex items-center gap-1.5 select-none hover:text-ink"><Info size={13} /> How are these numbers calculated?</summary>
            <p className="mt-1.5 max-w-3xl leading-relaxed">{data?.notes?.delivered} {data?.notes?.opens}</p>
          </details>
        </>
      )}
    </>
  );
}

function Breakdown({ rows, nameKey, label, emptyText }) {
  if (!rows?.length) return <p className="text-center text-[13px] text-muted py-10 px-4">{emptyText}</p>;
  return (
    <div className="overflow-auto max-h-[300px]">
      <table className="w-full">
        <thead><tr><th className="th">{label}</th><th className="th text-right">Sent</th><th className="th text-right">Delivered</th><th className="th text-right">Opened</th><th className="th text-right">Clicked</th><th className="th text-right">Bounced</th></tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} className="hover:bg-slate-50/70"><td className="td font-medium max-w-[180px] truncate">{r[nameKey]}</td><td className="td text-right">{fmtNum(r.sent)}</td>
            <td className="td text-right">{fmtNum(r.delivered)} <span className="text-muted text-[11px]">{fmtPct(r.deliveryRate)}</span></td>
            <td className="td text-right">{fmtNum(r.opened)} <span className="text-muted text-[11px]">{fmtPct(r.openRate)}</span></td>
            <td className="td text-right">{fmtNum(r.clicked)}</td><td className="td text-right">{fmtNum(r.bounced)}</td></tr>))}</tbody>
      </table>
    </div>
  );
}
