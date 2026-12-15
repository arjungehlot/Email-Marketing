import { useState } from 'react';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, PageHeader, Tabs, Toggle } from '../components/common/ui.jsx';
import SmtpSettings from '../components/settings/SmtpSettings.jsx';
import { useSearchParams } from 'react-router-dom';
import TimeZoneSelect from '../components/scheduler/TimeZoneSelect.jsx';

export default function GeneralSettings() {
  const { user, setUser } = useAuth();
  const s = user.settings;
  const [f, setF] = useState({ name: user.name, workspaceName: s.workspaceName, companyName: s.companyName, companyAddress: s.companyAddress, defaultTimeZone: s.defaultTimeZone, trackOpens: s.trackOpens, trackClicks: s.trackClicks, defaultDailyLimit: s.defaultDailyLimit });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'smtp' ? 'smtp' : 'general';

  const save = async (extra = {}) => {
    try { const { data } = await api.put('/settings', { ...f, ...extra }); setUser(data.user); toast.success('Settings saved'); return true; } catch (e) { toast.error(errMsg(e)); return false; }
  };

  return (
    <>
      <PageHeader title="General Settings" subtitle="Profile, workspace, compliance footer and email (SMTP) connection" />
      <div className="mb-4"><Tabs tabs={[{ value: 'general', label: 'General' }, { value: 'smtp', label: 'Email connection (SMTP)' }]} value={tab} onChange={(v) => setParams(v === 'smtp' ? { tab: 'smtp' } : {})} /></div>
      {tab === 'smtp' ? <SmtpSettings /> : <>
      <div className="grid xl:grid-cols-2 gap-4">
        <div className="card p-4 space-y-3">
          <h2>Workspace & profile</h2>
          <Field label="Your name"><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Workspace name"><input className="input" value={f.workspaceName} onChange={(e) => set({ workspaceName: e.target.value })} /></Field>
          <Field label="Default time zone"><TimeZoneSelect value={f.defaultTimeZone} onChange={(v) => set({ defaultTimeZone: v })} /></Field>
          <Field label="Default daily sending limit"><input type="number" min="1" className="input" value={f.defaultDailyLimit} onChange={(e) => set({ defaultDailyLimit: +e.target.value })} /></Field>
        </div>

        <div className="card p-4 space-y-3">
          <h2>Compliance footer (CAN-SPAM / GDPR)</h2>
          <p className="text-[12px] text-muted">Added automatically to every marketing email together with a one-click unsubscribe link. A physical mailing address is required before launching a real campaign.</p>
          <Field label="Company name"><input className="input" value={f.companyName} onChange={(e) => set({ companyName: e.target.value })} /></Field>
          <Field label="Physical mailing address"><textarea rows="2" className="input" value={f.companyAddress} onChange={(e) => set({ companyAddress: e.target.value })} placeholder="Street, city, postal code, country" /></Field>
          <Toggle checked={f.trackOpens} onChange={(v) => set({ trackOpens: v })} label="Track opens (tiny image pixel)" />
          <div><Toggle checked={f.trackClicks} onChange={(v) => set({ trackClicks: v })} label="Track link clicks" /></div>
        </div>

        <div className="card p-4 space-y-3">
          <h2>Change password</h2>
          <Field label="Current password"><input type="password" autoComplete="current-password" className="input" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="New password" hint="At least 8 characters"><input type="password" autoComplete="new-password" className="input" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <button className="btn-outline" disabled={!pw.newPassword} onClick={async () => { if (await save(pw)) setPw({ currentPassword: '', newPassword: '' }); }}>Update password</button>
        </div>
      </div>
      <div className="mt-4"><button className="btn-primary" onClick={() => save()}><Save size={14} /> Save settings</button></div>
      </>}
    </>
  );
}
