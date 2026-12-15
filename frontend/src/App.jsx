import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import { Spinner } from './components/common/ui.jsx';
import Login from './pages/Login.jsx';
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Contacts = lazy(() => import('./pages/Contacts.jsx'));
const Lists = lazy(() => import('./pages/Lists.jsx'));
const ListDetail = lazy(() => import('./pages/ListDetail.jsx'));
const Templates = lazy(() => import('./pages/Templates.jsx'));
const TemplateEditor = lazy(() => import('./pages/TemplateEditor.jsx'));
const Campaigns = lazy(() => import('./pages/Campaigns.jsx'));
const CampaignWizard = lazy(() => import('./pages/CampaignWizard.jsx'));
const CampaignDetail = lazy(() => import('./pages/CampaignDetail.jsx'));
const ScheduledEmails = lazy(() => import('./pages/ScheduledEmails.jsx'));
const EmailActivity = lazy(() => import('./pages/EmailActivity.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const EmailAccounts = lazy(() => import('./pages/EmailAccounts.jsx'));
const TimeZoneSettings = lazy(() => import('./pages/TimeZoneSettings.jsx'));
const Suppression = lazy(() => import('./pages/Suppression.jsx'));
const GeneralSettings = lazy(() => import('./pages/GeneralSettings.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings.jsx'));
import { Lock, Compass } from 'lucide-react';

function NotFound() {
  return (
    <div className="card max-w-md mx-auto mt-16 p-8 text-center">
      <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 grid place-items-center"><Compass size={20} className="text-slate-500" /></div>
      <h2 className="mt-3 text-[16px]">Page not found</h2>
      <p className="text-[13px] text-muted mt-1">The page you are looking for does not exist or has moved.</p>
      <Link to="/" className="btn-primary mt-4 inline-flex">Go to dashboard</Link>
    </div>
  );
}

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="h-full grid place-items-center"><Spinner /></div>;
  return user ? children : <Navigate to="/login" replace />;
}

function NoAccess() {
  return (
    <div className="card max-w-md mx-auto mt-16 p-8 text-center">
      <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 grid place-items-center"><Lock size={20} className="text-slate-500" /></div>
      <h2 className="mt-3 text-[16px]">You don't have access to this feature</h2>
      <p className="text-[13px] text-muted mt-1">Ask your administrator to enable it for your account.</p>
    </div>
  );
}

/** Renders the page only if the signed-in user has the feature switched on. */
function Gate({ mod, children }) {
  const { can } = useAuth();
  return can(mod) ? children : <NoAccess />;
}

function SuperAdminOnly({ children }) {
  const { isSuperAdmin } = useAuth();
  return isSuperAdmin ? children : <Navigate to="/dashboard" replace />;
}

function Home() {
  const { isSuperAdmin } = useAuth();
  return <Navigate to={isSuperAdmin ? '/admin' : '/dashboard'} replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Suspense fallback={<div className="h-screen grid place-items-center"><Spinner /></div>}>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <Login register />} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Home />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="admin" element={<SuperAdminOnly><AdminOverview /></SuperAdminOnly>} />
        <Route path="admin/users" element={<SuperAdminOnly><AdminUsers /></SuperAdminOnly>} />
        <Route path="admin/settings" element={<SuperAdminOnly><AdminSettings /></SuperAdminOnly>} />
        <Route path="contacts" element={<Gate mod="contacts"><Contacts /></Gate>} />
        <Route path="lists" element={<Gate mod="lists"><Lists /></Gate>} />
        <Route path="lists/:id" element={<Gate mod="lists"><ListDetail /></Gate>} />
        <Route path="templates" element={<Gate mod="templates"><Templates /></Gate>} />
        <Route path="templates/new" element={<Gate mod="templates"><TemplateEditor /></Gate>} />
        <Route path="templates/:id" element={<Gate mod="templates"><TemplateEditor /></Gate>} />
        <Route path="campaigns" element={<Gate mod="campaigns"><Campaigns /></Gate>} />
        <Route path="campaigns/new" element={<Gate mod="campaigns"><CampaignWizard /></Gate>} />
        <Route path="campaigns/:id/edit" element={<Gate mod="campaigns"><CampaignWizard /></Gate>} />
        <Route path="campaigns/:id" element={<Gate mod="campaigns"><CampaignDetail /></Gate>} />
        <Route path="scheduled" element={<Gate mod="scheduled"><ScheduledEmails /></Gate>} />
        <Route path="activity" element={<Gate mod="activity"><EmailActivity /></Gate>} />
        <Route path="analytics" element={<Gate mod="analytics"><Analytics /></Gate>} />
        <Route path="email-accounts" element={<Gate mod="emailAccounts"><EmailAccounts /></Gate>} />
        <Route path="timezones" element={<Gate mod="timezones"><TimeZoneSettings /></Gate>} />
        <Route path="suppression" element={<Gate mod="suppression"><Suppression /></Gate>} />
        <Route path="settings" element={<GeneralSettings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
