import { Check } from 'lucide-react';
import { MODULES, PRESETS } from '../../utils/modules.js';

/** Checkbox list of features, grouped, with one-click presets. */
export default function PermissionPicker({ value = [], onChange, disabled }) {
  const set = new Set(value);
  const toggle = (k) => { const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); onChange(MODULES.map((m) => m.key).filter((x) => n.has(x))); };
  const matches = (p) => p.keys.length === value.length && p.keys.every((k) => set.has(k));
  return (
    <div className={disabled ? 'opacity-60 pointer-events-none' : ''}>
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        <span className="text-[12px] text-muted mr-1">Quick set:</span>
        {PRESETS.map((p) => <button key={p.id} type="button" onClick={() => onChange([...p.keys])} className={`px-2.5 py-1 rounded-full text-[12px] border transition-colors ${matches(p) ? 'border-primary bg-primary-50 text-primary font-medium' : 'border-line hover:bg-slate-50'}`}>{p.label}</button>)}
        <span className="ml-auto text-[12px] text-muted">{value.length} of {MODULES.length} enabled</span>
      </div>
      {['Workspace', 'Configuration'].map((g) => (
        <div key={g} className="mb-3 last:mb-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5">{g}</div>
          <div className="grid sm:grid-cols-2 gap-1.5">
            {MODULES.filter((m) => m.group === g).map((m) => (
              <button key={m.key} type="button" onClick={() => toggle(m.key)} aria-pressed={set.has(m.key)}
                className={`flex items-start gap-2.5 text-left rounded-lg border px-2.5 py-2 transition-colors ${set.has(m.key) ? 'border-primary/40 bg-primary-50/60' : 'border-line hover:bg-slate-50'}`}>
                <span className={`mt-0.5 h-4 w-4 shrink-0 rounded grid place-items-center border ${set.has(m.key) ? 'bg-primary border-primary text-white' : 'border-slate-300 bg-white'}`}>{set.has(m.key) && <Check size={11} strokeWidth={3} />}</span>
                <span className="min-w-0"><span className="block text-[13px] font-medium leading-tight">{m.label}</span><span className="block text-[11px] text-muted leading-snug">{m.description}</span></span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
