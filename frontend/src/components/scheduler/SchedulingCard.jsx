import { useEffect, useState } from 'react';
import { AlertTriangle, Globe2, Repeat, User2, Zap, CalendarClock, CheckCircle2 } from 'lucide-react';
import api from '../../services/api.js';
import { Field, Toggle } from '../common/ui.jsx';
import { GlassSlider } from '../common/glass.jsx';
import TimeZoneSelect from './TimeZoneSelect.jsx';
import { WEEKDAYS, fmtUtc } from '../../utils/format.js';
import { useDebounce } from '../../hooks/index.js';

const Option = ({ active, onClick, icon: Icon, title, text }) => (
  <button type="button" onClick={onClick} className={`text-left rounded-lg border p-3 transition ${active ? 'border-primary bg-primary-50 ring-2 ring-primary/15' : 'border-line hover:bg-slate-50'}`}>
    <div className="flex items-center gap-2 font-medium text-[13px]"><Icon size={15} className={active ? 'text-primary' : 'text-muted'} />{title}</div>
    <p className="text-[12px] text-muted mt-1">{text}</p>
  </button>
);

/** Step 4 of the wizard. `value` is the campaign form; `onChange(patch)` merges changes. */
function SliderField({ label, value, onChange, min, max, step, unit, floor = 1 }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-0.5">
        <label className="label !mb-0">{label}</label>
        <span className="flex items-center gap-1">
          <input type="number" min={floor} className="input !w-[76px] !py-0.5 text-right font-semibold" value={value} onChange={(e) => onChange(Math.max(floor, +e.target.value || 0))} aria-label={label} />
          {unit && <span className="text-[11px] text-muted">{unit}</span>}
        </span>
      </div>
      <GlassSlider value={value} onChange={onChange} min={min} max={max} step={step} ariaLabel={label} format={(v) => (unit ? `${v} ${unit}` : v.toLocaleString())} />
    </div>
  );
}

export default function SchedulingCard({ value: f, onChange }) {
  const set = (patch) => onChange(patch);
  const recipientMode = f.schedulingMode === 'recipient_timezone';
  const time = recipientMode ? f.localSendTime : f.startTime;
  const probe = useDebounce(`${f.startDate}|${time}|${f.campaignTimeZone}|${f.sendMode}`, 400);
  const [check, setCheck] = useState(null);

  // server-side DST-aware validation + UTC conversion
  useEffect(() => {
    if (f.sendMode === 'now' || !f.startDate || !time || !f.campaignTimeZone) return setCheck(null);
    let cancel = false;
    api.post('/timezones/validate', { date: f.startDate, time, timeZone: f.campaignTimeZone })
      .then((r) => !cancel && setCheck(r.data))
      .catch((e) => !cancel && setCheck({ status: 'invalid', message: e.response?.data?.message || 'Invalid date/time' }));
    return () => { cancel = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probe]);

  const toggleDay = (n) => {
    const days = f.allowedDays.includes(n) ? f.allowedDays.filter((d) => d !== n) : [...f.allowedDays, n].sort();
    if (days.length) set({ allowedDays: days });
  };

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-2">
        <Option active={f.sendMode === 'scheduled'} onClick={() => set({ sendMode: 'scheduled' })} icon={CalendarClock} title="Schedule for later" text="Pick a date and time. Browser can be closed; the server sends on schedule." />
        <Option active={f.sendMode === 'now'} onClick={() => set({ sendMode: 'now' })} icon={Zap} title="Send immediately" text="Start as soon as you launch. Batches and sending windows still apply." />
      </div>

      <div>
        <div className="label">Scheduling mode</div>
        <div className="grid sm:grid-cols-2 gap-2">
          <Option active={!recipientMode} onClick={() => set({ schedulingMode: 'campaign_timezone' })} icon={Globe2} title="Mode A · Campaign time zone" text="Every email follows one time zone. Example: 10:00 AM India time for all recipients." />
          <Option active={recipientMode} onClick={() => set({ schedulingMode: 'recipient_timezone' })} icon={User2} title="Mode B · Recipient local time" text="Each contact gets the email at the chosen local time in their own time zone (10:00 AM IST in India, 10:00 AM in New York…)." />
        </div>
      </div>

      <div className="card p-4 bg-slate-50/60 space-y-4">
        <div className="grid md:grid-cols-2 gap-4">
          <Field label={recipientMode ? 'Fallback time zone (contacts without one)' : 'Campaign time zone'}>
            <TimeZoneSelect value={f.campaignTimeZone} onChange={(v) => set({ campaignTimeZone: v })} />
          </Field>
          {f.sendMode === 'scheduled' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date"><input type="date" className="input" value={f.startDate || ''} onChange={(e) => set({ startDate: e.target.value })} /></Field>
              <Field label={recipientMode ? 'Local send time' : 'Start time'}>
                <input type="time" className="input" value={time || ''} onChange={(e) => set(recipientMode ? { localSendTime: e.target.value } : { startTime: e.target.value })} />
              </Field>
            </div>
          )}
        </div>

        {f.sendMode === 'scheduled' && check && (
          <div className={`rounded-lg border px-3 py-2 text-[12px] ${check.status === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : check.status === 'invalid' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
            <div className="flex items-start gap-2">
              {check.status === 'ok' ? <CheckCircle2 size={14} className="mt-0.5" /> : <AlertTriangle size={14} className="mt-0.5" />}
              <div>
                {check.status !== 'invalid' && (
                  <div>
                    {recipientMode ? <>Contacts in <b>{f.campaignTimeZone}</b> ({check.abbreviation}, {check.offset}) are sent at {time} local → <b>{fmtUtc(check.utc)}</b>. Other zones use their own offset.</>
                      : <>Local <b>{f.startDate} {time}</b> {check.abbreviation} ({check.offset}) → <b>{fmtUtc(check.utc)}</b></>}
                  </div>
                )}
                {check.status !== 'ok' && <div>{check.message}</div>}
              </div>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-x-6 gap-y-2">
          <SliderField label="Emails per batch" value={f.batchSize} onChange={(v) => set({ batchSize: v })} min={1} max={500} step={1} />
          <SliderField label="Interval between batches" unit="min" value={f.batchIntervalMinutes} onChange={(v) => set({ batchIntervalMinutes: v })} min={0} max={120} step={1} floor={0} />
          <SliderField label={recipientMode ? 'Daily limit (per time zone)' : 'Daily sending limit'} value={f.dailyLimit} onChange={(v) => set({ dailyLimit: v })} min={10} max={5000} step={10} />
        </div>

        <div>
          <div className="label">Allowed sending days (in {recipientMode ? "each recipient's" : 'the campaign'} time zone)</div>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => (
              <button type="button" key={d.n} onClick={() => toggleDay(d.n)} className={`rounded-md border px-2.5 py-1 text-xs font-medium ${f.allowedDays.includes(d.n) ? 'border-primary bg-primary text-white' : 'border-line bg-white text-muted hover:bg-slate-50'}`}>{d.label}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Allowed from"><input type="time" className="input" value={f.allowedStartTime} onChange={(e) => set({ allowedStartTime: e.target.value })} /></Field>
          <Field label="Allowed until"><input type="time" className="input" value={f.allowedEndTime} onChange={(e) => set({ allowedEndTime: e.target.value })} /></Field>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium text-[13px]"><Repeat size={15} className="text-muted" /> Repeat campaign</div>
          <Toggle checked={f.repeat.enabled} onChange={(v) => set({ repeat: { ...f.repeat, enabled: v } })} />
        </div>
        {f.repeat.enabled && (
          <div className="grid grid-cols-2 gap-3 mt-3 max-w-md">
            <Field label="Every (days)"><input type="number" min="1" className="input" value={f.repeat.everyDays} onChange={(e) => set({ repeat: { ...f.repeat, everyDays: +e.target.value } })} /></Field>
            <Field label="Additional runs"><input type="number" min="1" max="52" className="input" value={f.repeat.times} onChange={(e) => set({ repeat: { ...f.repeat, times: +e.target.value } })} /></Field>
          </div>
        )}
        {f.repeat.enabled && <p className="text-[11px] text-muted mt-2">Each run re-checks consent, unsubscribes and suppression before sending.</p>}
      </div>
    </div>
  );
}
