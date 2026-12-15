import { useState } from 'react';
import { CheckCircle2, Copy, Eye, EyeOff, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { Field, Modal } from '../common/ui.jsx';
import PermissionPicker from './PermissionPicker.jsx';
import { MODULE_KEYS, generatePassword } from '../../utils/modules.js';

const emailRe = /^\S+@\S+\.\S+$/;
const copy = async (text, label = 'Copied') => {
  try { await navigator.clipboard.writeText(text); toast.success(label); } catch { toast.error('Copy failed - select the text and copy it manually'); }
};

function PasswordField({ value, onChange, error, label = 'Password' }) {
  const [show, setShow] = useState(true);
  return (
    <Field label={label} error={error} hint="At least 8 characters. Share it with the user securely - it is shown only once.">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input className="input pr-9 font-mono" type={show ? 'text' : 'password'} autoComplete="new-password" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Set a password" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 grid place-items-center text-slate-400 hover:text-slate-700" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        </div>
        <button type="button" className="btn-outline" onClick={() => onChange(generatePassword())}><RefreshCw size={13} /> Generate</button>
      </div>
    </Field>
  );
}

/** Create a user or edit an existing one (name, email, role, status and feature access). */
export function UserFormModal({ user, selfId, onClose, onSaved }) {
  const editing = !!user;
  const isSelf = editing && user._id === selfId;
  const [f, setF] = useState({
    name: user?.name || '', email: user?.email || '', password: '', role: user?.role === 'superadmin' ? 'superadmin' : 'user',
    status: user?.status || 'active', permissions: user?.permissions ?? MODULE_KEYS,
  });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const submit = async () => {
    const e = {};
    if (f.name.trim().length < 2) e.name = 'Enter the name';
    if (!emailRe.test(f.email.trim())) e.email = 'Enter a valid email';
    if (!editing && f.password.length < 8) e.password = 'At least 8 characters';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = { name: f.name.trim(), email: f.email.trim().toLowerCase(), role: f.role, status: f.status, permissions: f.permissions };
      if (editing) { await api.put(`/admin/users/${user._id}`, body); toast.success('User updated'); onSaved(); onClose(); }
      else { const { data } = await api.post('/admin/users', { ...body, password: f.password }); onClose(); onSaved({ created: { name: body.name, email: body.email, password: f.password, role: f.role, id: data.data._id } }); }
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} width="max-w-2xl" title={editing ? `Edit user · ${user.name}` : 'Create user'}
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary px-5" disabled={busy} onClick={submit}>{busy && <Loader2 size={14} className="animate-spin" />}{editing ? 'Save changes' : 'Create user'}</button></>}>
      <div className="space-y-5">
        <section className="grid sm:grid-cols-2 gap-3">
          <Field label="Full name *" error={errs.name}><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Email (login) *" error={errs.email}><input className="input" type="email" autoComplete="off" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          {!editing && <div className="sm:col-span-2"><PasswordField value={f.password} onChange={(v) => set({ password: v })} error={errs.password} /></div>}
          <Field label="Role" hint={isSelf ? 'You cannot change your own role.' : f.role === 'superadmin' ? 'Super admins manage users and always have full access.' : 'Regular users only see the features enabled below.'}>
            <select className="input" value={f.role} disabled={isSelf} onChange={(e) => set({ role: e.target.value })}><option value="user">User</option><option value="superadmin">Super admin</option></select></Field>
          <Field label="Account status" hint={isSelf ? 'You cannot suspend yourself.' : 'Suspended users are signed out and cannot log in.'}>
            <select className="input" value={f.status} disabled={isSelf} onChange={(e) => set({ status: e.target.value })}>
              <option value="active">Active</option>{(editing && user.status === 'pending') && <option value="pending">Pending approval</option>}<option value="suspended">Suspended</option></select></Field>
        </section>
        <section>
          <div className="label">Feature access</div>
          {f.role === 'superadmin'
            ? <p className="text-[12.5px] text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2.5 flex gap-2"><ShieldAlert size={15} className="mt-0.5 shrink-0" />Super admins have full access to every feature and to this admin panel.</p>
            : <PermissionPicker value={f.permissions} onChange={(p) => set({ permissions: p })} />}
        </section>
      </div>
    </Modal>
  );
}

/** Shows the login details once so they can be copied and sent to the user. */
export function CredentialsModal({ creds, title = 'User created', onClose }) {
  const url = `${window.location.origin}/login`;
  const all = `MailConnect login\nURL: ${url}\nEmail: ${creds.email}\nPassword: ${creds.password}`;
  const Row = ({ k, v, mono }) => (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <div className="min-w-0"><div className="text-[11px] uppercase tracking-wide text-muted">{k}</div><div className={`text-[13.5px] font-medium break-all ${mono ? 'font-mono' : ''}`}>{v}</div></div>
      <button className="btn-ghost btn-sm shrink-0" onClick={() => copy(v, `${k} copied`)}><Copy size={13} /></button>
    </div>
  );
  return (
    <Modal center open onClose={onClose} width="max-w-md" title={title} footer={<><button className="btn-outline" onClick={() => copy(all, 'Login details copied')}><Copy size={14} /> Copy all</button><button className="btn-primary px-5" onClick={onClose}>Done</button></>}>
      <div className="text-center">
        <div className="mx-auto h-14 w-14 rounded-full bg-green-50 grid place-items-center mf-pop"><CheckCircle2 size={30} className="text-green-600" /></div>
        <h3 className="text-[16px] font-semibold mt-3">{creds.name ? `${creds.name} can now sign in` : 'Password updated'}</h3>
      </div>
      <div className="mt-4 rounded-lg border border-line divide-y divide-line"><Row k="Login page" v={url} /><Row k="Email" v={creds.email} /><Row k="Password" v={creds.password} mono /></div>
      <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3 flex gap-2"><ShieldAlert size={14} className="mt-0.5 shrink-0" />This password is shown only now and is not stored in readable form. Copy it before closing.</p>
    </Modal>
  );
}

export function ResetPasswordModal({ user, onClose, onDone }) {
  const [pw, setPw] = useState(generatePassword());
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (pw.length < 8) return toast.error('Password must be at least 8 characters');
    setBusy(true);
    try { await api.post(`/admin/users/${user._id}/reset-password`, { password: pw }); onClose(); onDone({ email: user.email, password: pw }); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} width="max-w-md" title={`Reset password · ${user.name}`}
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={submit}>{busy && <Loader2 size={14} className="animate-spin" />}Set new password</button></>}>
      <PasswordField label="New password" value={pw} onChange={setPw} />
      <p className="text-[12px] text-muted mt-3">The user is signed out of every device and must use the new password.</p>
    </Modal>
  );
}

export function DeleteUserModal({ user, onClose, onDeleted }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = text.trim().toLowerCase() === user.email;
  const submit = async () => {
    setBusy(true);
    try { await api.delete(`/admin/users/${user._id}`, { data: { confirmEmail: text.trim().toLowerCase() } }); toast.success('User deleted'); onDeleted(); onClose(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal center open onClose={onClose} width="max-w-md" title="Delete user permanently"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={!ok || busy} onClick={submit}>{busy && <Loader2 size={14} className="animate-spin" />}Delete user & data</button></>}>
      <p className="text-[13px]">This permanently deletes <b>{user.name}</b> and everything in their workspace: contacts, lists, templates, campaigns, logs, email accounts and uploaded files. <b>This cannot be undone.</b></p>
      <p className="text-[12.5px] text-muted mt-2">If you only want to block access, suspend the user instead.</p>
      <Field label={`Type ${user.email} to confirm`}><input className="input mt-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={user.email} autoFocus /></Field>
    </Modal>
  );
}


