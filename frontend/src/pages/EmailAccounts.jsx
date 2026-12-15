import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, KeyRound, Loader2, Mail, Plus, Send, ShieldCheck, Star, Trash2, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';
import { act, useFetch } from '../hooks/index.js';
import { Confirm, DemoBadge, EmptyState, Field, Modal, PageHeader, Skeleton, StatusBadge, Toggle } from '../components/common/ui.jsx';
import { fmtDateTime } from '../utils/format.js';

const PROVIDERS = { smtp: 'SMTP (Nodemailer)', ses: 'Amazon SES', sendgrid: 'SendGrid', demo: 'Demo (no delivery)' };
const schema = z.object({
  name: z.string().trim().min(1, 'Provider name is required'), provider: z.enum(['smtp', 'ses', 'sendgrid', 'demo']),
  host: z.string().optional(), port: z.coerce.number().optional().or(z.literal('')), secure: z.boolean().optional(), region: z.string().optional(),
  username: z.string().optional(), secret: z.string().optional(),
  senderName: z.string().optional(), senderEmail: z.string().trim().email('Valid sender email required'), replyTo: z.string().email('Invalid reply-to').optional().or(z.literal('')),
  dailyLimit: z.coerce.number().min(0).optional(),
});

function AccountModal({ account, demoAvailable, onClose, onSaved }) {
  const editing = !!account?._id;
  const { register, handleSubmit, watch, getValues, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), defaultValues: { provider: 'smtp', port: 587, secure: false, dailyLimit: 500, region: 'us-east-1', ...account, secret: '' },
  });
  const provider = watch('provider');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  const clean = (v) => {
    const b = { ...v };
    if (b.port === '' || b.port == null) delete b.port;
    if (!b.secret) delete b.secret;
    if (b.provider !== 'smtp') { delete b.host; delete b.port; delete b.secure; }
    if (b.provider !== 'ses') delete b.region;
    if (b.provider === 'sendgrid' || b.provider === 'demo') delete b.username;
    return b;
  };
  const submit = async (v) => {
    const body = clean(v);
    const r = await act(() => (editing ? api.put(`/email-accounts/${account._id}`, body) : api.post('/email-accounts', body)), 'Email account saved');
    if (r) { onSaved(); onClose(); }
  };
  const test = async () => {
    setTesting(true); setResult(null);
    try { const { data } = await api.post('/email-accounts/test', { ...clean(getValues()), ...(editing ? { id: account._id } : {}) }); setResult(data); } catch (e) { setResult({ ok: false, message: errMsg(e) }); } finally { setTesting(false); }
  };

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit email account' : 'Add email account'} width="max-w-xl"
      footer={<><button className="btn-outline mr-auto" disabled={testing} onClick={test}>{testing ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Test connection</button>
        <button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={isSubmitting} onClick={handleSubmit(submit)}>Save</button></>}>
      <form className="grid sm:grid-cols-2 gap-3" onSubmit={handleSubmit(submit)}>
        <Field label="Provider name *" error={errors.name?.message}><input className="input" placeholder="e.g. Company SES" {...register('name')} /></Field>
        <Field label="Provider"><select className="input" {...register('provider')}>{Object.entries(PROVIDERS).filter(([k]) => k !== 'demo' || demoAvailable || account?.provider === 'demo').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {provider === 'smtp' && <>
          <Field label="SMTP host *"><input className="input" placeholder="smtp.example.com" {...register('host')} /></Field>
          <Field label="SMTP port *"><input className="input" type="number" {...register('port')} /></Field>
          <label className="sm:col-span-2 flex items-center gap-2 text-[13px]"><input type="checkbox" {...register('secure')} /> Use TLS from the start (port 465). Leave off for STARTTLS on 587.</label>
        </>}
        {provider === 'ses' && <Field label="AWS region *"><input className="input" placeholder="us-east-1" {...register('region')} /></Field>}
        {(provider === 'smtp' || provider === 'ses') && <Field label={provider === 'ses' ? 'Access key ID' : 'Username'}><input className="input" autoComplete="off" {...register('username')} /></Field>}
        {provider !== 'demo' && <div className={provider === 'sendgrid' ? 'sm:col-span-2' : ''}><Field label={provider === 'sendgrid' ? 'API key' : provider === 'ses' ? 'Secret access key' : 'Password'} hint={editing ? 'Leave blank to keep the stored credential. Credentials are encrypted and never shown again.' : 'Encrypted at rest. Never shown again.'}><div className="relative"><KeyRound size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-8" type="password" autoComplete="new-password" placeholder={editing && account.hasSecret ? '•••••••• (stored)' : ''} {...register('secret')} /></div></Field></div>}
        <Field label="Sender name"><input className="input" {...register('senderName')} /></Field>
        <Field label="Sender email *" error={errors.senderEmail?.message}><input className="input" type="email" {...register('senderEmail')} /></Field>
        <Field label="Reply-to email" error={errors.replyTo?.message}><input className="input" type="email" {...register('replyTo')} /></Field>
        <Field label="Daily provider limit" hint="0 = unlimited. The worker never exceeds it."><input className="input" type="number" min="0" {...register('dailyLimit')} /></Field>
        {provider === 'demo' && <p className="sm:col-span-2 text-[12px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">Demo provider: emails are processed and logged but <b>nothing is delivered</b>. Every log is flagged DEMO.</p>}
        {result && <div className={`sm:col-span-2 text-[13px] rounded-lg px-3 py-2 flex gap-2 ${result.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{result.ok ? <CheckCircle2 size={15} className="mt-0.5" /> : <XCircle size={15} className="mt-0.5" />}{result.message}</div>}
      </form>
    </Modal>
  );
}

function DomainPanel({ account, onClose }) {
  const [selector, setSelector] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(account.domainVerification?.details ? { status: account.domainVerification.status, checks: account.domainVerification.details, domain: account.domainVerification.domain } : null);
  const run = async () => { setBusy(true); try { const { data } = await api.post(`/email-accounts/${account._id}/verify-domain`, { dkimSelector: selector || undefined }); setRes(data.data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  return (
    <Modal open onClose={onClose} title={`Verify sending domain · ${account.senderEmail.split('@')[1]}`} width="max-w-lg" footer={<button className="btn-primary" onClick={onClose}>Close</button>}>
      <p className="text-[13px] text-muted mb-3">Checks the public DNS records that receiving servers use to trust your mail: SPF, DKIM and DMARC.</p>
      <div className="flex gap-2 mb-3"><input className="input" placeholder="DKIM selector (optional, e.g. selector1)" value={selector} onChange={(e) => setSelector(e.target.value)} /><button className="btn-primary" disabled={busy} onClick={run}>{busy && <Loader2 size={14} className="animate-spin" />}Check DNS</button></div>
      {res && <div className="space-y-2">{['spf', 'dkim', 'dmarc'].map((k) => <div key={k} className={`rounded-lg border px-3 py-2 text-[13px] ${res.checks[k].ok ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}`}>
        <div className="flex items-center gap-2 font-medium uppercase">{res.checks[k].ok ? <CheckCircle2 size={14} className="text-green-600" /> : <XCircle size={14} className="text-amber-600" />}{k}</div>
        <div className="text-[12px] text-slate-600 break-all">{res.checks[k].record || res.checks[k].hint}</div></div>)}</div>}
    </Modal>
  );
}

export default function EmailAccounts() {
  const { data, loading, reload } = useFetch('/email-accounts');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [dom, setDom] = useState(null);
  const [testTo, setTestTo] = useState(null);
  const [to, setTo] = useState('');

  return (
    <>
      <PageHeader title="Email Accounts" subtitle="Connect Amazon SES, SendGrid or any SMTP server. Credentials are encrypted and never leave the server.">
        <button className="btn-primary" onClick={() => setEdit({})}><Plus size={15} /> Add account</button>
      </PageHeader>
      {loading ? <div className="grid md:grid-cols-2 gap-3">{[1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div> : data.data.length === 0 ? (
        <div className="card"><EmptyState icon={Mail} title="No email accounts yet" text="Add a provider before launching a campaign." action={<button className="btn-primary" onClick={() => setEdit({})}>Add account</button>} /></div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-3">
          {data.data.map((a) => (
            <div key={a._id} className={`card p-4 ${!a.enabled ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div><div className="flex items-center gap-2 font-semibold">{a.name}{a.isDefault && <span className="badge bg-primary-50 text-primary"><Star size={10} className="mr-1" />Default</span>}{a.provider === 'demo' && <DemoBadge />}</div>
                  <div className="text-[12px] text-muted">{PROVIDERS[a.provider]} · {a.senderName ? `${a.senderName} ` : ''}&lt;{a.senderEmail}&gt;</div></div>
                <Toggle checked={a.enabled} onChange={(v) => act(() => api.put(`/email-accounts/${a._id}`, { enabled: v }), v ? 'Enabled' : 'Disabled').then(reload)} />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] mt-3">
                {a.host && <><dt className="text-muted">Host</dt><dd>{a.host}:{a.port}</dd></>}{a.region && <><dt className="text-muted">Region</dt><dd>{a.region}</dd></>}
                <dt className="text-muted">Daily limit</dt><dd>{a.dailyLimit || 'Unlimited'}</dd><dt className="text-muted">Credential</dt><dd>{a.hasSecret ? 'Stored (encrypted)' : a.provider === 'demo' ? 'Not needed' : 'Missing'}</dd>
                <dt className="text-muted">Last test</dt><dd>{a.lastTest?.at ? <span className={a.lastTest.ok ? 'text-green-700' : 'text-red-600'}>{a.lastTest.ok ? 'Passed' : 'Failed'} · {fmtDateTime(a.lastTest.at)}</span> : 'Never'}</dd>
                <dt className="text-muted">Domain</dt><dd><StatusBadge status={a.domainVerification?.status === 'verified' ? 'active' : a.domainVerification?.status === 'partial' ? 'unknown' : 'draft'}>{a.domainVerification?.status || 'unverified'}</StatusBadge></dd>
              </dl>
              <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-line">
                <button className="btn-outline btn-sm" onClick={() => setEdit(a)}>Edit</button>
                <button className="btn-outline btn-sm" onClick={async () => { const r = await act(() => api.post('/email-accounts/test', { id: a._id }), null); if (r) { r.data.ok ? toast.success(r.data.message) : toast.error(r.data.message); reload(); } }}><ShieldCheck size={13} /> Test</button>
                <button className="btn-outline btn-sm" onClick={() => { setTestTo(a); setTo(''); }}><Send size={13} /> Send test email</button>
                {a.provider !== 'demo' && <button className="btn-outline btn-sm" onClick={() => setDom(a)}>Verify domain</button>}
                {!a.isDefault && a.enabled && <button className="btn-outline btn-sm" onClick={() => act(() => api.post(`/email-accounts/${a._id}/default`), 'Default account updated').then(reload)}>Make default</button>}
                <button className="btn-ghost btn-sm text-red-600 ml-auto" onClick={() => setDel(a)}><Trash2 size={13} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <AccountModal account={edit._id ? edit : null} demoAvailable={data?.demoModeAvailable} onClose={() => setEdit(null)} onSaved={reload} />}
      {dom && <DomainPanel account={dom} onClose={() => { setDom(null); reload(); }} />}
      <Modal open={!!testTo} onClose={() => setTestTo(null)} title="Send test email" width="max-w-md" footer={<><button className="btn-outline" onClick={() => setTestTo(null)}>Cancel</button><button className="btn-primary" disabled={!to} onClick={async () => { const r = await act(() => api.post(`/email-accounts/${testTo._id}/test-email`, { to }), (x) => x.data.message); if (r) setTestTo(null); }}>Send</button></>}>
        <Field label="Recipient"><input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="you@company.com" /></Field>
      </Modal>
      <Confirm open={!!del} danger title="Remove email account" confirmText="Remove" message={`Remove "${del?.name}"? Campaigns using it will pause until another account is available.`} onClose={() => setDel(null)} onConfirm={async () => { await act(() => api.delete(`/email-accounts/${del._id}`), 'Account removed'); setDel(null); reload(); }} />
    </>
  );
}
