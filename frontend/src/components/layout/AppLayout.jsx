import { Suspense, useEffect, useRef, useState } from 'react';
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

/** Pages are code-split; fetch them in the background so switching pages from the sidebar is instant. */
const PRELOAD = [
    () => import('../../pages/Dashboard.jsx'),
    () => import('../../pages/Contacts.jsx'),
    () => import('../../pages/Lists.jsx'),
    () => import('../../pages/ListDetail.jsx'),
    () => import('../../pages/Templates.jsx'),
    () => import('../../pages/TemplateEditor.jsx'),
    () => import('../../pages/Campaigns.jsx'),
    () => import('../../pages/CampaignWizard.jsx'),
    () => import('../../pages/CampaignDetail.jsx'),
    () => import('../../pages/ScheduledEmails.jsx'),
    () => import('../../pages/EmailActivity.jsx'),
    () => import('../../pages/Analytics.jsx'),
    () => import('../../pages/EmailAccounts.jsx'),
    () => import('../../pages/TimeZoneSettings.jsx'),
    () => import('../../pages/Suppression.jsx'),
    () => import('../../pages/GeneralSettings.jsx'),
    () => import('../../pages/admin/AdminOverview.jsx'),
    () => import('../../pages/admin/AdminUsers.jsx'),
    () => import('../../pages/admin/AdminSettings.jsx'),
];
function usePreloadPages() {
  useEffect(() => {
    const run = () => PRELOAD.forEach((load, i) => setTimeout(() => load().catch(() => {}), i * 120));
    const id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 1500);
    return () => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);
}

function PageFallback() {
  return (
    <div className="animate-pulse space-y-3 pt-1" aria-busy="true">
      <div className="h-6 w-48 rounded-lg bg-white/[.06]" />
      <div className="h-4 w-72 rounded bg-white/[.04]" />
      <div className="grid sm:grid-cols-3 gap-3 pt-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-white/[.04]" />)}</div>
      <div className="h-64 rounded-2xl bg-white/[.04]" />
    </div>
  );
}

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
    <nav ref={navRef} className="relative flex-1 overflow-y-auto mf-nav-scroll px-2 pb-2">
      <LiquidPill box={pill} axis="y" inset={4} tone="blue" />
      {groups.map((g) => (
        <div key={g.section} className="mt-2.5 first:mt-1">
          {!collapsed && <div className="px-2.5 mb-0.5 text-[10px] font-semibold tracking-wider uppercase text-slate-500">{g.section}</div>}
          {collapsed && <div className="mx-3 my-2 border-t border-white/15" />}
          {g.items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined}
              className={({ isActive }) => `relative z-10 flex items-center gap-2.5 rounded-xl px-2.5 py-[7px] mb-px text-[13px] font-medium transition-colors duration-200 ${isActive ? '!text-white font-semibold' : 'text-slate-300 hover:bg-white/[.07] hover:text-white'} ${collapsed ? 'justify-center' : ''}`}>
              <Icon size={16} className="shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

const Logo = ({ collapsed, onToggle }) => (
  <div className={`flex items-center gap-2.5 px-3 pt-3.5 pb-2 ${collapsed ? 'justify-center px-2' : ''}`}>
    <div className="h-9 w-9 shrink-0 rounded-xl bg-[linear-gradient(180deg,#2f63e6,#1e4fc9)] grid place-items-center border border-white/15 shadow-[0_2px_8px_rgba(0,0,0,.4)]"><Mail size={18} className="text-white" /></div>
    {!collapsed && <div className="min-w-0 flex-1 leading-tight"><div className="font-bold text-[16px] tracking-tight text-white">MailConnect</div><div className="text-[10px] text-slate-400 truncate">Smart Email. Big Impact.</div></div>}
    {!collapsed && onToggle && <button onClick={onToggle} aria-label="Collapse sidebar" className="mf-icon-btn !h-7 !w-7"><PanelLeftClose size={15} /></button>}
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

  usePreloadPages();
  useEffect(() => { document.body.classList.add('dg'); return () => document.body.classList.remove('dg'); }, []);
  useEffect(() => setDrawer(false), [loc.pathname]);
  useEffect(() => {
    api.get('/notifications').then((r) => setNotes(r.data)).catch(() => {});
  }, [loc.pathname]);

  return (
    <div className="h-full flex relative isolate lg:p-2 lg:gap-2">
      {/* desktop sidebar (fixed width, collapsible) */}
      <aside className={`hidden lg:flex flex-col mf-glass-sidebar rounded-2xl shrink-0 transition-[width] duration-200 ${collapsed ? 'w-[64px]' : 'w-[224px]'}`}>
        <Logo collapsed={collapsed} onToggle={() => setCollapsed(true)} />
        <Sidebar collapsed={collapsed} />
        <div className={`p-2 flex ${collapsed ? 'justify-center' : ''}`}>
          <button className={`mf-icon-btn !flex items-center gap-2 text-[13px] font-medium ${collapsed ? '!rounded-xl justify-center' : '!w-full !rounded-2xl justify-start px-4'}`} onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen size={16} /> : <><PanelLeftClose size={16} /> Collapse</>}
          </button>
        </div>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-[270px] max-w-[85vw] mf-glass-sidebar flex flex-col shadow-xl rounded-r-[24px] mf-drawer-left">
            <Logo />
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setDrawer(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 flex items-center gap-2.5 px-3 sm:px-4 shrink-0">
          <button className="lg:hidden mf-icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu size={18} /></button>

          <div className="flex-1" />
          {can('campaigns') && <button className="btn-primary !rounded-full !px-4 !py-1.5 !text-[13px] !font-semibold hidden sm:inline-flex" onClick={() => nav('/campaigns/new')}><Plus size={15} /> New Campaign</button>}

          <Dropdown button={
            <button className="mf-icon-btn relative" aria-label="Notifications"><Bell size={16} />{(notes.data.length > 0 || notes.running > 0) && <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-blue-400 " />}</button>}>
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
            <button className="flex items-center gap-2.5 rounded-full pl-1 pr-2 py-1 border border-white/10 bg-white/[.03] hover:bg-white/[.06] transition-colors">
              <span className="h-8 w-8 rounded-full bg-[linear-gradient(180deg,#2f63e6,#1e4fc9)] border border-white/15 text-white grid place-items-center text-[13px] font-bold">{user?.name?.[0]?.toUpperCase()}</span>
              <span className="hidden sm:block text-left leading-tight"><span className="flex items-center gap-1 text-[13px] font-medium">{user?.name}{isSuperAdmin && <span className="badge bg-violet-500/25 text-violet-200 !px-1.5 !py-0 text-[9.5px]">ADMIN</span>}</span><span className="block text-[11px] text-muted">{user?.email}</span></span>
              <ChevronDown size={13} className="text-muted" />
            </button>}>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50" onClick={() => nav('/settings')}>Profile & settings</button>
            <button className="w-full text-left px-3 py-1.5 text-[13px] rounded hover:bg-slate-50 text-red-600 flex items-center gap-2" onClick={() => { logout(); nav('/login'); }}><LogOut size={14} /> Sign out</button>
          </Dropdown>
        </header>

        <main className="flex-1 overflow-y-auto px-3 sm:px-4 pb-4">
          <div className="max-w-[1400px] mx-auto"><Suspense fallback={<PageFallback />}><Outlet /></Suspense></div>
        </main>
      </div>
    </div>
  );
}
