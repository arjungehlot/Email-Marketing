import { useEffect, useState } from 'react';
import { Loader2, LockKeyhole, UserPlus, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { useFetch } from '../../hooks/index.js';
import { PageHeader, Skeleton, Toggle } from '../../components/common/ui.jsx';
import PermissionPicker from '../../components/admin/PermissionPicker.jsx';

export default function AdminSettings() {
  const { data, loading, reload } = useFetch('/admin/settings');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setF({ allowRegistration: data.data.allowRegistration, requireApproval: data.data.requireApproval, defaultPermissions: data.data.defaultPermissions }); }, [data]);
  const dirty = f && data && JSON.stringify(f) !== JSON.stringify({ allowRegistration: data.data.allowRegistration, requireApproval: data.data.requireApproval, defaultPermissions: data.data.defaultPermissions });

  const save = async () => {
    setBusy(true);
    try { await api.put('/admin/settings', f); toast.success('Settings saved'); reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const Row = ({ icon: Icon, title, text, children }) => (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <div className="h-9 w-9 rounded-lg bg-primary-50 text-primary grid place-items-center shrink-0"><Icon size={17} /></div>
      <div className="flex-1 min-w-0"><div className="text-[13.5px] font-medium">{title}</div><p className="text-[12.5px] text-muted mt-0.5">{text}</p></div>
      <div className="pt-1">{children}</div>
    </div>
  );

  return (
    <>
      <PageHeader title="Access & sign-up" subtitle="Control how new people get an account" />
      {loading || !f ? <div className="card p-5"><Skeleton className="h-40" /></div> : (
        <div className="grid lg:grid-cols-12 gap-3 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="card divide-y divide-line">
              <Row icon={f.allowRegistration ? UserPlus : LockKeyhole} title="Public sign-up" text={f.allowRegistration ? 'Anyone can create an account from the login page.' : 'Sign-up is closed. Only you can add users, so there is no "Create an account" link on the login page.'}>
                <Toggle checked={f.allowRegistration} onChange={(v) => setF({ ...f, allowRegistration: v })} />
              </Row>
              <Row icon={UserCheck} title="Require approval" text="New sign-ups wait as “Awaiting approval” and cannot log in until you approve them.">
                <Toggle checked={f.requireApproval} onChange={(v) => setF({ ...f, requireApproval: v })} />
              </Row>
            </div>
            <div className="card p-4 flex items-center justify-between gap-3">
              <div className="text-[12.5px] text-muted">{dirty ? <span className="text-amber-500 font-medium">You have unsaved changes</span> : 'All changes are saved'}</div>
              <button className="btn-primary px-5" disabled={!dirty || busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save settings</button>
            </div>
          </div>
          <div className="card lg:col-span-7">
            <div className="px-4 py-3 border-b border-line"><h2>Default access for new sign-ups</h2><p className="text-[12.5px] text-muted mt-0.5">Applied to people who register themselves. Users you create get whatever you choose in the form.</p></div>
            <div className="p-4"><PermissionPicker value={f.defaultPermissions} onChange={(p) => setF({ ...f, defaultPermissions: p })} /></div>
          </div>
        </div>
      )}
    </>
  );
}
