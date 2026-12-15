import { useEffect, useRef, useState } from 'react';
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
  const groups = [...(isSuperAdmin ? [ADMIN_NAV] : []), ...NAV]
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.mod || can(i.mod)) }))
    .filter((g) => g.items.length);
  return (
    <nav className="flex-1 overflow-y-auto px-2 pb-4">
      {groups.map((g) => (
        <div key={g.section} className="mt-4 first:mt-2">
          {!collapsed && <div className="px-3 mb-1 text-[10px] font-semibold tracking-widest uppercase text-slate-400">{g.section}</div>}
          {collapsed && <div className="mx-3 my-2 border-t border-line" />}
          {g.items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
              className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-3 py-2 mb-0.5 text-[13px] font-medium transition-colors ${isActive ? 'bg-primary-50 text-primary' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'} ${collapsed ? 'justify-center' : ''}`}>
              <Icon size={17} className="shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

const Logo = ({ collapsed }) => (
  <div className={`h-14 flex items-center gap-2 px-4 border-b border-line ${collapsed ? 'justify-center' : ''}`}>
    <div className="h-7 w-7 rounded-lg bg-primary grid place-items-center"><Mail size={15} className="text-white" /></div>
    {!collapsed && <span className="font-semibold text-[15px] tracking-tight">MailFlow</span>}
  </div>
);

function Dropdown({ button, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{button}</div>
      {open && <div className={`absolute z-40 mt-1.5 card p-1 min-w-[220px] ${align === 'right' ? 'right-0' : 'left-0'}`} onClick={() => setOpen(false)}>{children}</div>}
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

  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    api.get('/notifications').then((r) => setNotes(r.data)).catch(() => {});
  }, [loc.pathname]);

  return (
    <div className="h-full flex">
      {/* desktop sidebar (fixed width, collapsible) */}
      <aside className={`hidden lg:flex flex-col bg-white border-r border-line shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[68px]' : 'w-[240px]'}`}>
        <Logo collapsed={collapsed} />
        <Sidebar collapsed={collapsed} />
        <button className="m-2 btn-ghost justify-start" onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /> Collapse</>}
        </button>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-[260px] bg-white flex flex-col shadow-xl">
            <Logo />
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
          <div className="flex-1 bg-slate-900/40" onClick={() => setDrawer(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-line flex items-center gap-2 px-3 sm:px-5 shrink-0">
          <button className="lg:hidden btn-ghost" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={18} /></button>

          <div className="flex-1" />
          {can('campaigns') && <button className="btn-primary hidden sm:inline-flex" onClick={() => nav('/campaigns/new')}><Plus size={14} /> New campaign</button>}

          <Dropdown button={
            <button className="btn-ghost relative" aria-label="Notifications"><Bell size={17} />{(notes.data.length > 0 || notes.running > 0) && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-primary" />}</button>}>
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
            <button className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100">
              <span className="h-7 w-7 rounded-full bg-primary text-white grid place-items-center text-xs font-semibold">{user?.name?.[0]?.toUpperCase()}</span>
              <span className="hidden sm:block text-left leading-tight"><span className="flex items-center gap-1 text-[13px] font-medium">{user?.name}{isSuperAdmin && <span className="badge bg-violet-100 text-violet-700 !px-1.5 !py-0 text-[9.5px]">ADMIN</span>}</span><span className="block text-[11px] text-muted">{user?.email}</span></span>
              <ChevronDown size={13} className="text-muted" />
            </button>}>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50" onClick={() => nav('/settings')}>Profile & settings</button>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50 text-red-600 flex items-center gap-2" onClick={() => { logout(); nav('/login'); }}><LogOut size={14} /> Sign out</button>
          </Dropdown>
        </header>

        <main className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="max-w-[1400px] mx-auto"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
