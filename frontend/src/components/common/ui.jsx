import { useEffect, useRef, useState } from 'react';
import { LiquidPill, useLiquidPill } from './glass.jsx';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { STATUS_STYLES } from '../../utils/format.js';

export const StatusBadge = ({ status, children }) => (
  <span className={`badge capitalize ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700'}`}>{children || status}</span>
);

export const DemoBadge = () => <span className="badge bg-amber-100 text-amber-800 uppercase tracking-wide">Demo</span>;

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="text-[13px] text-slate-700 mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'blue' }) {
  const tones = { blue: 'bg-blue-50 text-blue-600', green: 'bg-green-50 text-green-600', red: 'bg-red-50 text-red-600', amber: 'bg-amber-50 text-amber-600', violet: 'bg-violet-50 text-violet-600', teal: 'bg-teal-50 text-teal-600' };
  return (
    <div className="card px-3.5 py-3 flex items-center gap-3">
      {Icon && (
        <div className={`h-9 w-9 rounded-lg grid place-items-center shrink-0 ${tones[tone]}`}>
          <Icon size={17} />
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-muted uppercase tracking-wide truncate">{label}</div>
        <div className="text-lg font-semibold leading-tight">{value}</div>
        {hint && <div className="text-[11px] text-muted truncate">{hint}</div>}
      </div>
    </div>
  );
}

export const Skeleton = ({ className = 'h-4 w-full' }) => <div className={`skeleton ${className}`} />;

export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i}>
          {Array.from({ length: cols }).map((__, j) => (
            <td key={j} className="td"><Skeleton className="h-4 w-full max-w-[160px]" /></td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-4">
      <div className="h-11 w-11 rounded-full bg-slate-100 grid place-items-center text-slate-400 mb-3"><Icon size={20} /></div>
      <div className="font-medium">{title}</div>
      {text && <p className="text-[13px] text-muted mt-1 max-w-sm">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={14} className="absolute z-10 left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
      <input className="input pl-8" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

export function Pagination({ pagination, onPage }) {
  if (!pagination) return null;
  const { page, pages, total, limit } = pagination;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="flex items-center justify-between px-3 py-2 border-t border-line text-xs text-muted">
      <span>{from}–{to} of {total.toLocaleString()}</span>
      <div className="flex items-center gap-1">
        <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={14} /></button>
        <span className="px-1">Page {page} / {pages}</span>
        <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={14} /></button>
      </div>
    </div>
  );
}

const DRAWER_W = { 'max-w-md': 'max-w-[440px]', 'max-w-lg': 'max-w-[500px]', 'max-w-xl': 'max-w-[560px]', 'max-w-2xl': 'max-w-[640px]', 'max-w-3xl': 'max-w-[780px]' };

/** Opens as a liquid-glass drawer from the right. Pass `center` for small confirmation-style popups. */
export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg', center = false }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className={`fixed inset-0 z-50 flex bg-black/65 mf-overlay-in ${center ? 'items-center justify-center p-4' : 'items-stretch justify-end p-2.5 sm:p-3'}`} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`card mf-modal relative overflow-hidden w-full flex flex-col ${center ? `${width} max-h-[92vh] mf-fade-up` : `${DRAWER_W[width] || 'max-w-[500px]'} h-full mf-drawer-in`}`} role="dialog" aria-modal="true">
        {!center && <span className="mf-drawer-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3" />}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line shrink-0">
          <h2 className="text-[15px]">{title}</h2>
          <button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2 shrink-0">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Confirm({ open, title, message, confirmText = 'Confirm', danger, onConfirm, onClose, busy }) {
  return (
    <Modal center open={open} onClose={onClose} title={title} width="max-w-md"
      footer={<>
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} disabled={busy} onClick={onConfirm}>{busy && <Loader2 size={14} className="animate-spin" />}{confirmText}</button>
      </>}>
      <p className="text-[13px] text-slate-600">{message}</p>
    </Modal>
  );
}

export const Field = ({ label, error, children, hint }) => (
  <div>
    {label && <label className="label">{label}</label>}
    {children}
    {hint && !error && <p className="text-[11px] text-muted mt-1">{hint}</p>}
    {error && <p className="err">{error}</p>}
  </div>
);

export const Spinner = () => <Loader2 size={16} className="animate-spin text-primary" />;

export function Toggle({ checked, onChange, label }) {
  const [press, setPress] = useState(false);
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[13px]">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        onPointerDown={() => setPress(true)} onPointerUp={() => setPress(false)} onPointerLeave={() => setPress(false)}
        className={`relative h-[26px] w-[46px] shrink-0 rounded-full border transition-[background,box-shadow] duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${checked ? 'mf-sw-on' : 'mf-sw-off'}`}>
        <span className="mf-glass-thumb absolute z-10 top-1/2 left-[3px] h-5 w-5 rounded-full"
          style={{ transform: `translate(${checked ? 20 : 0}px,-50%) scale(${press ? '1.3,.9' : '1'})`, transition: 'transform .38s cubic-bezier(.34,1.56,.64,1)' }} />
      </button>
      {label}
    </label>
  );
}

/** Glass segmented tabs with a liquid pill that stretches towards the selected tab. */
export function Tabs({ tabs, value, onChange }) {
  const ref = useRef(null);
  const box = useLiquidPill(ref, { axis: 'x', deps: [value, tabs.length, tabs.map((t) => t.count).join()] });
  return (
    <div ref={ref} role="tablist" className="mf-seg relative inline-flex max-w-full overflow-x-auto rounded-2xl p-1 gap-0.5">
      <LiquidPill box={box} axis="x" inset={4} />
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} data-active={value === t.value} onClick={() => onChange(t.value)}
          className={`relative z-10 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 ${value === t.value ? 'text-primary' : 'text-slate-500 hover:text-ink'}`}>
          {t.label}{t.count != null && <span className={`ml-1.5 rounded-full px-1.5 py-px text-[10.5px] font-semibold transition-colors ${value === t.value ? 'bg-primary/10 text-primary' : 'bg-slate-200/60 text-slate-500'}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SortTh({ label, field, sort, onSort }) {
  const active = sort.sort === field;
  return (
    <th className="th cursor-pointer select-none hover:text-ink" onClick={() => onSort({ sort: field, order: active && sort.order === 'asc' ? 'desc' : 'asc' })}>
      {label}{active ? (sort.order === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  );
}
