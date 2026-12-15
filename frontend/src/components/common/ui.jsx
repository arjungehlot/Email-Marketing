import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Inbox, Loader2, Search, X } from 'lucide-react';
import { STATUS_STYLES } from '../../utils/format.js';

export const StatusBadge = ({ status, children }) => (
  <span className={`badge capitalize ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700'}`}>{children || status}</span>
);

export const DemoBadge = () => <span className="badge bg-amber-100 text-amber-800 uppercase tracking-wide">Demo</span>;

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="text-[13px] text-muted mt-0.5">{subtitle}</p>}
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
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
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

export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4 bg-slate-900/40" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`card w-full ${width} max-h-[92vh] flex flex-col`} role="dialog" aria-modal="true">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <h2>{title}</h2>
          <button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="p-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-4 py-3 border-t border-line flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Confirm({ open, title, message, confirmText = 'Confirm', danger, onConfirm, onClose, busy }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-md"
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

export const Toggle = ({ checked, onChange, label }) => (
  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[13px]">
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
    {label}
  </label>
);

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)}
          className={`px-3 py-2 text-[13px] font-medium -mb-px border-b-2 transition-colors ${value === t.value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink'}`}>
          {t.label}{t.count != null && <span className="ml-1.5 text-[11px] text-muted">{t.count}</span>}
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
