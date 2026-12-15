import { useEffect, useState } from 'react';
import { ArrowRight, Globe2, Save, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';
import { act } from '../hooks/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, PageHeader } from '../components/common/ui.jsx';
import TimeZoneSelect, { useZones } from '../components/scheduler/TimeZoneSelect.jsx';
import { fmtTime, tzAbbr } from '../utils/format.js';

const COMMON = ['Asia/Kolkata', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'Europe/Paris', 'Asia/Dubai', 'Asia/Singapore', 'Australia/Sydney', 'UTC'];

export default function TimeZoneSettings() {
  const { user, setUser } = useAuth();
  const zones = useZones();
  const [def, setDef] = useState(user?.settings?.defaultTimeZone || 'UTC');
  const [now, setNow] = useState(new Date());
  const today = new Date().toISOString().slice(0, 10);
  const [c, setC] = useState({ date: today, time: '10:00', timeZone: 'Asia/Kolkata', targets: ['America/New_York', 'America/Los_Angeles', 'Europe/London'] });
  const [res, setRes] = useState(null);

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);
  useEffect(() => {
    api.post('/timezones/convert', { date: c.date, time: c.time, timeZone: c.timeZone, toTimeZones: c.targets }).then((r) => setRes(r.data)).catch((e) => setRes({ status: 'invalid', message: errMsg(e) }));
  }, [c]);

  const info = (id) => zones.find((z) => z.id === id);
  const save = async () => { const r = await act(() => api.put('/settings', { defaultTimeZone: def }), 'Default time zone saved'); if (r) setUser(r.data.user); };

  return (
    <>
      <PageHeader title="Time Zone Settings" subtitle="All schedules are stored in UTC and converted with the IANA time zone database, so daylight saving is handled automatically." />
      <div className="grid lg:grid-cols-12 gap-3">
        <div className="card p-4 flex flex-col gap-3 lg:col-span-4">
          <h2 className="flex items-center gap-2"><Globe2 size={16} className="text-primary" />Workspace default</h2>
          <Field label="Default time zone" hint="Pre-selected for new campaigns and used to display dates across the app."><TimeZoneSelect value={def} onChange={setDef} /></Field>
          <div className="rounded-xl border border-white/10 bg-white/[.04] px-4 py-3">
            <div className="text-[11px] uppercase tracking-wide text-muted">Right now in {def}</div>
            <div className="text-[28px] font-semibold leading-tight tracking-tight">{fmtTime(now, def)}</div>
            <div className="text-[12px] text-muted">{tzAbbr(def, now)} · {info(def)?.offset || ''}{info(def)?.observesDST ? (info(def).isDST ? ' · DST active' : ' · observes DST') : ' · no DST'}</div>
          </div>
          <button className="btn-primary mt-auto self-start" onClick={save}><Save size={14} /> Save default</button>
        </div>

        <div className="card p-4 lg:col-span-8 space-y-3">
          <h2>Time converter</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Date"><input type="date" className="input" value={c.date} onChange={(e) => setC({ ...c, date: e.target.value })} /></Field>
            <Field label="Time"><input type="time" className="input" value={c.time} onChange={(e) => setC({ ...c, time: e.target.value })} /></Field>
            <Field label="In time zone"><TimeZoneSelect value={c.timeZone} onChange={(v) => setC({ ...c, timeZone: v })} showInfo={false} /></Field>
          </div>
          {res?.status === 'invalid' && <p className="err">{res.message}</p>}
          {res && res.status !== 'invalid' && (
            <>
              {res.status !== 'ok' && <div className="text-[12px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2 flex gap-2"><Sun size={14} className="mt-0.5" />{res.message}</div>}
              <div className="rounded-lg border border-white/10 divide-y divide-white/10 text-[13px] overflow-hidden">
                <div className="flex justify-between px-3 py-2 bg-white/[.05]"><span className="font-medium">UTC (stored & executed)</span><span className="font-mono">{res.utc?.replace('T', ' ').slice(0, 16)}</span></div>
                {res.conversions?.map((x) => <div key={x.zone} className="flex justify-between px-3 py-2"><span>{x.zone} <span className="text-muted text-[11px]">{x.abbreviation} · {x.offset}</span></span><span className="font-medium">{x.display}</span></div>)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {COMMON.filter((z) => z !== c.timeZone).map((z) => { const on = c.targets.includes(z); return <button key={z} onClick={() => setC({ ...c, targets: on ? c.targets.filter((t) => t !== z) : [...c.targets, z] })} className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-primary bg-primary-50 text-primary' : 'border-line text-muted hover:bg-slate-50'}`}>{z.split('/').pop().replace('_', ' ')}</button>; })}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card mt-3">
        <div className="px-4 py-2.5 border-b border-line flex items-center justify-between"><h2>World clock</h2><span className="text-[12px] text-muted">{COMMON.length} common time zones · updates every 15 s</span></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 p-3">
          {COMMON.map((id) => { const z = info(id); const isDef = id === def; return (
            <div key={id} className={`rounded-xl border px-3 py-2.5 transition-colors ${isDef ? 'border-blue-400/50 bg-blue-500/10' : 'border-white/10 bg-white/[.03] hover:bg-white/[.06]'}`}>
              <div className="flex items-center justify-between gap-2"><span className="font-medium text-[12.5px] truncate">{id.replace('_', ' ')}</span><span className="text-[10.5px] font-semibold text-muted shrink-0">{tzAbbr(id, now)}</span></div>
              <div className="flex items-baseline justify-between mt-0.5"><span className="text-[20px] font-semibold tracking-tight leading-tight">{fmtTime(now, id)}</span>{isDef && <span className="text-[10px] font-semibold text-blue-300">DEFAULT</span>}</div>
              <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5">{z?.offset}{z?.observesDST ? <span className="inline-flex items-center gap-0.5 text-amber-600"><Sun size={10} />{z.isDST ? 'DST active' : 'observes DST'}</span> : ' · no DST'}</div>
            </div>
          ); })}
        </div>
      </div>
      <p className="text-[12px] text-muted mt-3 flex items-center gap-1"><ArrowRight size={12} />Set a time zone per contact in Contacts (single, bulk or via a CSV “time zone” column). Contacts without one use the campaign’s fallback zone.</p>
    </>
  );
}
