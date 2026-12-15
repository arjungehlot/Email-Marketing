import { useEffect, useRef, useState } from 'react';
import { LiquidPill, useLiquidPill } from '../common/glass.jsx';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, ListChecks, FileText, Send, CalendarClock, Activity, BarChart3, Mail, Globe2, ShieldOff, Settings,
  Menu, PanelLeftClose, PanelLeftOpen, Bell, ChevronDown, LogOut, Plus, Crown, UserCog, SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';
import { fmtDateTime } from '../../utils/format.js';

const NAV = [
  { section: 'Workspace', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/contacts', mod: 'contacts', label: 'Contacts', icon: Users },
    { to: '/lists', mod: 'lists', label: 'Contact Lists', icon: ListChecks },
    { to: '/templates', mod: 'templates', label: 'Email Templates', icon: FileText },
    { to: '/campaigns', mod: 'campaigns', label: 'Campaigns', icon: Send },
    { to: '/scheduled', mod: 'scheduled', label: 'Scheduled Emails', icon: CalendarClock },
    { to: '/activity', mod: 'activity', label: 'Email Activity', icon: Activity },
    { to: '/analytics', mod: 'analytics', label: 'Analytics', icon: BarChart3 },
  ] },
  { section: 'Configuration', items: [
    { to: '/email-accounts', mod: 'emailAccounts', label: 'Email Accounts', icon: Mail },
    { to: '/timezones', mod: 'timezones', label: 'Time Zone Settings', icon: Globe2 },
    { to: '/suppression', mod: 'suppression', label: 'Suppression & Unsubscribes', icon: ShieldOff },
    { to: '/settings', mod: 'settings', label: 'General Settings', icon: Settings },
  ] },
];

function useOutside(ref, cb) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && cb();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, cb]);
}

const ADMIN_NAV = { section: 'Administration', items: [
  { to: '/admin', label: 'Overview', icon: Crown, end: true },
  { to: '/admin/users', label: 'Users & access', icon: UserCog },
  { to: '/admin/settings', label: 'Sign-up settings', icon: SlidersHorizontal },
] };

function Sidebar({ collapsed, onNavigate }) {
  const { can, isSuperAdmin } = useAuth();
  const loc = useLocation();
  const navRef = useRef(null);
  const groups = [...(isSuperAdmin ? [ADMIN_NAV] : []), ...NAV]
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.mod || can(i.mod)) }))
    .filter((g) => g.items.length);
  const pill = useLiquidPill(navRef, { axis: 'y', deps: [loc.pathname, collapsed, groups.length] });
  return (
    <nav ref={navRef} className="relative flex-1 overflow-y-auto px-3 pb-3">
      <LiquidPill box={pill} axis="y" inset={4} tone="blue" />
      {groups.map((g) => (
        <div key={g.section} className="mt-4 first:mt-2">
          {!collapsed && <div className="px-3 mb-1 text-[11px] font-semibold tracking-wider uppercase text-slate-300/80">{g.section}</div>}
          {collapsed && <div className="mx-3 my-2 border-t border-white/15" />}
          {g.items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
              className={({ isActive }) => `relative z-10 flex items-center gap-2.5 rounded-xl px-3 py-2.5 mb-0.5 text-[13.5px] font-medium transition-colors duration-200 ${isActive ? '!text-white font-semibold' : 'text-slate-300 hover:bg-white/[.07] hover:text-white'} ${collapsed ? 'justify-center' : ''}`}>
              <Icon size={17} className="shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

const Logo = ({ collapsed, onToggle }) => (
  <div className={`flex items-center gap-3 px-4 pt-5 pb-3 ${collapsed ? 'justify-center px-2' : ''}`}>
    <div className="h-11 w-11 shrink-0 rounded-2xl bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] grid place-items-center shadow-[0_8px_22px_rgba(37,99,235,.55),inset_0_1px_0_rgba(255,255,255,.45)]"><Mail size={22} className="text-white" /></div>
    {!collapsed && <div className="min-w-0 flex-1 leading-tight"><div className="font-bold text-[18px] tracking-tight text-white">MailFlow</div><div className="text-[10.5px] text-slate-300/80 truncate">Smart Email. Big Impact.</div></div>}
    {!collapsed && onToggle && <button onClick={onToggle} aria-label="Collapse sidebar" className="mf-icon-btn !h-8 !w-8"><PanelLeftClose size={15} /></button>}
  </div>
);

function Dropdown({ button, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{button}</div>
      {open && <div className={`absolute z-40 mt-1.5 card mf-modal p-1 min-w-[220px] ${align === 'right' ? 'right-0' : 'left-0'}`} onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}

export default function AppLayout() {
  const { user, logout, can, isSuperAdmin } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [notes, setNotes] = useState({ data: [], running: 0 });

  useEffect(() => { document.body.classList.add('dg'); return () => document.body.classList.remove('dg'); }, []);
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    api.get('/notifications').then((r) => setNotes(r.data)).catch(() => {});
  }, [loc.pathname]);

  return (
    <div className="h-full flex relative isolate lg:p-3 lg:gap-3">
      <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="mf-blob absolute -top-32 -left-24 h-[560px] w-[560px] bg-[radial-gradient(circle_at_40%_40%,#2563eb,transparent_70%)] opacity-50 blur-3xl" />
        <div className="mf-blob b absolute top-[6%] right-[-6%] h-[520px] w-[520px] bg-[radial-gradient(circle_at_40%_40%,#7c3aed,transparent_70%)] opacity-30 blur-3xl" />
        <div className="mf-blob absolute bottom-[-14%] left-[30%] h-[560px] w-[640px] bg-[radial-gradient(circle_at_50%_40%,#0ea5e9,transparent_70%)] opacity-25 blur-3xl" style={{ animationDelay: '-12s' }} />
        <div className="mf-noise absolute inset-0" />
      </div>
      {/* desktop sidebar (fixed width, collapsible) */}
      <aside className={`hidden lg:flex flex-col mf-glass-sidebar rounded-[28px] shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[76px]' : 'w-[262px]'}`}>
        <Logo collapsed={collapsed} onToggle={() => setCollapsed(true)} />
        <Sidebar collapsed={collapsed} />
        <button className={`m-3 mf-icon-btn !flex items-center !w-auto !rounded-2xl gap-2 text-[13px] font-medium ${collapsed ? '' : 'justify-start px-4'}`} onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /> Collapse</>}
        </button>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-[270px] mf-glass-sidebar flex flex-col shadow-xl rounded-r-[28px]">
            <Logo />
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
          <div className="flex-1 bg-[#020617]/60 backdrop-blur-sm" onClick={() => setDrawer(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-[68px] flex items-center gap-3 px-3 sm:px-5 shrink-0">
          <button className="lg:hidden mf-icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={18} /></button>

          <div className="flex-1" />
          {can('campaigns') && <button className="btn-primary !rounded-full !px-5 !py-2.5 !text-[14px] !font-semibold hidden sm:inline-flex" onClick={() => nav('/campaigns/new')}><Plus size={16} /> New Campaign</button>}

          <Dropdown button={
            <button className="mf-icon-btn relative" aria-label="Notifications"><Bell size={18} />{(notes.data.length > 0 || notes.running > 0) && <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-blue-400 shadow-[0_0_8px_#60a5fa]" />}</button>}>
            <div className="px-3 py-2 text-xs font-semibold">Notifications</div>
            {notes.running > 0 && <div className="px-3 py-1.5 text-[13px] text-emerald-700">{notes.running} campaign(s) sending now</div>}
            {notes.data.length === 0 && notes.running === 0 && <div className="px-3 py-4 text-[13px] text-muted">You're all caught up.</div>}
            <div className="max-h-72 overflow-y-auto w-80">
              {notes.data.map((n) => (
                <div key={n._id} className="px-3 py-2 text-[13px] border-t border-line">
                  <div>{n.message}</div>
                  <div className="text-[11px] text-muted">{fmtDateTime(n.createdAt)}</div>
                </div>
              ))}
            </div>
          </Dropdown>

          <Dropdown button={
            <button className="flex items-center gap-2.5 rounded-full pl-1 pr-2 py-1 hover:bg-white/10 transition-colors">
              <span className="h-10 w-10 rounded-full bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-white grid place-items-center text-sm font-bold shadow-[0_4px_14px_rgba(37,99,235,.5)]">{user?.name?.[0]?.toUpperCase()}</span>
              <span className="hidden sm:block text-left leading-tight"><span className="flex items-center gap-1 text-[13px] font-medium">{user?.name}{isSuperAdmin && <span className="badge bg-violet-500/25 text-violet-200 !px-1.5 !py-0 text-[9.5px]">ADMIN</span>}</span><span className="block text-[11px] text-muted">{user?.email}</span></span>
              <ChevronDown size={13} className="text-muted" />
            </button>}>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50" onClick={() => nav('/settings')}>Profile & settings</button>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50 text-red-600 flex items-center gap-2" onClick={() => { logout(); nav('/login'); }}><LogOut size={14} /> Sign out</button>
          </Dropdown>
        </header>

        <main className="flex-1 overflow-y-auto px-3 sm:px-5 pb-5">
          <div className="max-w-[1400px] mx-auto"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
