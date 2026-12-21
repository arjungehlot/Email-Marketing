import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Sun } from 'lucide-react';
import api from '../../services/api.js';
import { fmtTime, tzAbbr } from '../../utils/format.js';

let cache = null; // time zone list is static enough to share between components
const loadZones = () => (cache ? Promise.resolve(cache) : api.get('/timezones').then((r) => (cache = r.data.data)));

export function useZones() {
  const [zones, setZones] = useState(cache || []);
  useEffect(() => {
    if (!cache) loadZones().then(setZones).catch(() => {});
  }, []);
  return zones;
}

const offsetOf = (tz) => {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName')?.value || '';
    return p.replace('GMT', 'UTC') || 'UTC';
  } catch {
    return '';
  }
};

/** Searchable, grouped IANA time zone picker with live clock, abbreviation, UTC offset and DST badge. */
export default function TimeZoneSelect({ value, onChange, allowEmpty, emptyLabel = 'Use fallback', className = '', showInfo = true }) {
  const zones = useZones();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => { document.removeEventListener('mousedown', h); clearInterval(t); };
  }, []);

  const selected = zones.find((z) => z.id === value);
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/\s+/g, '_');
    const list = zones.filter((z) => !s || z.id.toLowerCase().includes(s) || z.label.toLowerCase().includes(q.trim().toLowerCase()) || z.country.toLowerCase().includes(q.trim().toLowerCase()) || z.abbreviation.toLowerCase() === q.trim().toLowerCase());
    const out = new Map();
    for (const z of list) {
      const g = z.common ? z.group : z.group;
      if (!out.has(g)) out.set(g, []);
      out.get(g).push(z);
    }
    return [...out.entries()];
  }, [zones, q]);

  const abbr = value ? tzAbbr(value) : '';

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button type="button" className="input flex items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        <span className="truncate">{value ? (selected ? selected.label.replace(/\([^)]*\)$/, '').trim() + ` (${abbr})` : value) : <span className="text-slate-400">{emptyLabel}</span>}</span>
        <ChevronDown size={14} className="text-muted shrink-0" />
      </button>

      {showInfo && value && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          <span>Local time: <b className="text-ink">{fmtTime(new Date(), value)}</b></span>
          <span>{abbr}</span>
          <span>{offsetOf(value)}</span>
          {selected?.observesDST ? (
            <span className="inline-flex items-center gap-1 text-amber-700"><Sun size={11} />{selected.isDST ? 'Daylight saving active' : 'Observes daylight saving'}</span>
          ) : selected ? <span>No daylight saving</span> : null}
        </div>
      )}

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[300px] card mf-modal mf-tzpop overflow-hidden">
          <div className="relative border-b border-line">
            <Search size={14} className="absolute z-10 left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input autoFocus className="w-full pl-8 pr-3 py-2 text-[13px] outline-none bg-transparent" placeholder="Search city, country or abbreviation…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-64 overflow-y-auto">
            {allowEmpty && (
              <button type="button" className="w-full text-left px-3 py-1.5 text-[13px] hover:bg-slate-50 text-muted" onClick={() => { onChange(''); setOpen(false); }}>{emptyLabel}</button>
            )}
            {groups.length === 0 && <div className="px-3 py-4 text-[13px] text-muted">No matching time zones</div>}
            {groups.map(([g, list]) => (
              <div key={g}>
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400 bg-slate-50 sticky top-0">{g}</div>
                {list.map((z) => (
                  <button type="button" key={z.id} onClick={() => { onChange(z.id); setOpen(false); setQ(''); }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-primary-50 ${z.id === value ? 'bg-primary-50 text-primary' : ''}`}>
                    <span className="truncate">{z.common ? z.label : z.id.replace(/_/g, ' ')}</span>
                    <span className="text-[11px] text-muted shrink-0">{tzAbbr(z.id)} · {offsetOf(z.id)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
