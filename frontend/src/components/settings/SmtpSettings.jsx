import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, AtSign, Check, CheckCircle2, Eye, EyeOff, Gauge, Hash, KeyRound, Loader2, Lock, Mail, Plug, Reply, Send, Server, ShieldCheck, Trash2, User, UserCheck, X, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../../services/api.js';
import { useFetch } from '../../hooks/index.js';
import { Confirm, Field, Modal, Skeleton } from '../common/ui.jsx';
import { fmtDateTime } from '../../utils/format.js';

const PRESETS = [
  { id: 'gmail', label: 'Gmail', host: 'smtp.gmail.com', port: 587, secure: false, note: 'Turn on 2-Step Verification, then create an App Password (Google Account → Security → App passwords) and use it as the password. Your normal Gmail password will not work.' },
  { id: 'outlook', label: 'Outlook / Microsoft 365', host: 'smtp.office365.com', port: 587, secure: false, note: 'Use your full email address as username. If sign-in fails, ask your admin to enable "Authenticated SMTP" for the mailbox, or use an app password when MFA is on.' },
  { id: 'zoho', label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, secure: true, note: 'Use your full Zoho address as username. With 2FA enabled, create an application-specific password.' },
  { id: 'yahoo', label: 'Yahoo', host: 'smtp.mail.yahoo.com', port: 465, secure: true, note: 'Create an app password in Yahoo Account Security and use it as the password.' },
  { id: 'sendgrid', label: 'SendGrid', host: 'smtp.sendgrid.net', port: 587, secure: false, user: 'apikey', note: 'Username is the word apikey and the password is your SendGrid API key.' },
  { id: 'mailgun', label: 'Mailgun', host: 'smtp.mailgun.org', port: 587, secure: false, note: 'Use the SMTP credentials from your Mailgun domain settings (postmaster@your-domain).' },
  { id: 'ses', label: 'Amazon SES', host: 'email-smtp.us-east-1.amazonaws.com', port: 587, secure: false, note: 'Use the SMTP credentials created in the SES console (not your AWS login). Change the region in the host if needed.' },
  { id: 'custom', label: 'Other / Custom', host: '', port: 587, secure: false, note: 'Ask your hosting or email provider for the SMTP host, port, username and password. cPanel hosts usually use mail.yourdomain.com on port 465.' },
];
const EMPTY = { preset: 'custom', host: '', port: 587, secure: false, username: '', secret: '', senderName: '', senderEmail: '', replyTo: '', dailyLimit: 500 };
const STEPS = [['connect', 'Reaching the mail server'], ['tls', 'Securing the connection'], ['auth', 'Signing in']];
/** Input with a leading icon (icon sits above the input background). */
const Ico = ({ icon: Icon, children }) => <div className="relative"><Icon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 pointer-events-none" />{children}</div>;
const emailRe = /^\S+@\S+\.\S+$/;
const presetFor = (host) => PRESETS.find((p) => p.host && p.host === host)?.id || 'custom';

function StepRow({ state, label }) {
  return (
    <li className="flex items-center gap-2.5 text-[13px]">
      <span className={`h-5 w-5 rounded-full grid place-items-center shrink-0 ${state === 'done' ? 'bg-green-500 text-white' : state === 'fail' ? 'bg-red-500 text-white' : state === 'active' ? 'bg-blue-100 text-primary' : 'bg-slate-100 text-slate-400'}`}>
        {state === 'done' ? <Check size={12} strokeWidth={3} /> : state === 'fail' ? <X size={12} strokeWidth={3} /> : state === 'active' ? <Loader2 size={12} className="animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />}
      </span>
      <span className={state === 'idle' ? 'text-slate-400' : state === 'fail' ? 'text-red-700 font-medium' : 'text-ink'}>{label}</span>
    </li>
  );
}

function SuccessModal({ info, account, onClose }) {
  const [to, setTo] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);
  const sendTest = async () => {
    setSending(true); setSent(null);
    try { const { data } = await api.post(`/email-accounts/${account._id}/test-email`, { to }); setSent({ ok: true, message: data.message }); } catch (e) { setSent({ ok: false, message: errMsg(e) }); } finally { setSending(false); }
  };
  const rows = [['Server', `${account.host}:${account.port}`], ['Security', account.secure ? 'SSL/TLS' : 'STARTTLS / plain'], ['Username', account.username || '—'], ['Sender', account.senderName ? <>{account.senderName}<br /><span className="text-muted font-normal">{account.senderEmail}</span></> : account.senderEmail]];
  const rowIcons = [Server, ShieldCheck, User, Mail];
  return (
    <Modal center open onClose={onClose} width="max-w-xl" title="SMTP connection" footer={<button className="btn-primary px-8" onClick={onClose}>Done</button>}>
      <div className="relative text-center pt-8 pb-5 -mx-5 -mt-5 px-5 bg-[radial-gradient(ellipse_at_top,rgba(34,197,94,.18),transparent_70%)]">
        <div className="mx-auto h-20 w-20 rounded-full bg-green-500/15 border border-green-400/30 grid place-items-center mf-pop mf-ring">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path className="mf-draw" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
        <h3 className="text-[21px] font-semibold mt-4">Connected successfully!</h3>
        <p className="text-[13.5px] text-muted mt-1">Your SMTP account is set up and ready to send campaigns.</p>
        <p className="flex items-center justify-center gap-2 text-[12.5px] text-green-300 bg-green-500/10 border border-green-400/20 rounded-xl px-3.5 py-2 mt-3 text-left"><CheckCircle2 size={14} className="shrink-0" /><span>{info.message}</span></p>
      </div>
      <dl className="mt-1 rounded-xl border border-line divide-y divide-line text-[13px] overflow-hidden">
        {rows.map(([k, v], i) => { const I = rowIcons[i] || Server; return (
          <div key={k} className="flex items-center gap-3 px-3.5 py-2.5 bg-white/[.02]">
            <span className="h-8 w-8 rounded-lg bg-blue-500/10 text-blue-300 grid place-items-center shrink-0"><I size={15} /></span>
            <dt className="text-muted w-20 shrink-0">{k}</dt><dd className="font-medium text-right flex-1 min-w-0 [overflow-wrap:anywhere]">{v}</dd>
          </div>); })}
      </dl>
      <div className="mt-5">
        <label className="label">Send a test email (optional)</label>
        <div className="flex gap-2">
          <div className="relative flex-1"><AtSign size={15} className="absolute left-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 pointer-events-none" /><input className="input pl-9" type="email" placeholder="you@company.com" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <button className="btn-primary" disabled={!emailRe.test(to) || sending} onClick={sendTest}>{sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send test</button>
        </div>
        {sent && <p className={`text-[12px] mt-2 flex items-start gap-1.5 ${sent.ok ? 'text-green-400' : 'text-red-400'}`}>{sent.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <XCircle size={14} className="mt-0.5 shrink-0" />}{sent.message}</p>}
      </div>
    </Modal>
  );
}

export default function SmtpSettings() {
  const { data, loading, reload } = useFetch('/email-accounts');
  const acc = useMemo(() => data?.data.find((a) => a.provider === 'smtp' && a.isDefault) || data?.data.find((a) => a.provider === 'smtp'), [data]);
  const [f, setF] = useState(null);
  const [errs, setErrs] = useState({});
  const [showPw, setShowPw] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | running | ok | fail
  const [step, setStep] = useState(0);
  const [res, setRes] = useState(null);
  const [success, setSuccess] = useState(null);
  const [del, setDel] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    if (loading || f) return;
    setF(acc ? { preset: presetFor(acc.host), host: acc.host || '', port: acc.port || 587, secure: !!acc.secure, username: acc.username || '', secret: '', senderName: acc.senderName || '', senderEmail: acc.senderEmail || '', replyTo: acc.replyTo || '', dailyLimit: acc.dailyLimit ?? 500 } : EMPTY);
  }, [loading, acc, f]);
  useEffect(() => () => clearInterval(timer.current), []);

  if (loading || !f) return <Skeleton className="h-96" />;
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const preset = PRESETS.find((p) => p.id === f.preset);
  const hasStoredPw = !!acc?.hasSecret;

  const pickPreset = (p) => set({ preset: p.id, host: p.host || f.host, port: p.port, secure: p.secure, username: p.user && !f.username ? p.user : f.username });
  const setPort = (v) => set({ port: v, ...(Number(v) === 465 ? { secure: true } : [587, 25, 2525].includes(Number(v)) ? { secure: false } : {}) });
  const setSender = (v) => set({ senderEmail: v, ...(!f.username || f.username === f.senderEmail ? { username: v } : {}) });

  const validate = () => {
    const e = {};
    if (!f.host.trim()) e.host = 'Enter the SMTP host';
    const p = Number(f.port);
    if (!(p >= 1 && p <= 65535)) e.port = 'Port 1–65535';
    if (f.username && !f.secret && !hasStoredPw) e.secret = 'Enter the password';
    if (!emailRe.test(f.senderEmail.trim())) e.senderEmail = 'Enter a valid email';
    if (f.replyTo && !emailRe.test(f.replyTo.trim())) e.replyTo = 'Invalid email';
    setErrs(e);
    return !Object.keys(e).length;
  };

  const body = () => ({
    ...(acc ? { id: acc._id } : {}), name: acc?.name || 'SMTP connection', provider: 'smtp',
    host: f.host.trim(), port: Number(f.port), secure: !!f.secure, username: f.username.trim(),
    senderName: f.senderName.trim(), senderEmail: f.senderEmail.trim(), replyTo: f.replyTo.trim(), dailyLimit: Number(f.dailyLimit) || 0,
    ...(f.secret ? { secret: f.secret } : {}),
  });

  const run = async (mode) => {
    if (!validate()) return;
    setPhase('running'); setRes(null); setStep(0);
    timer.current = setInterval(() => setStep((s) => Math.min(s + 1, 2)), 800);
    const minWait = new Promise((r) => setTimeout(r, 1400)); // keeps the progress readable on fast servers
    try {
      const [{ data: r }] = await Promise.all([api.post(mode === 'connect' ? '/email-accounts/connect' : '/email-accounts/test', body()), minWait]);
      clearInterval(timer.current);
      setRes(r);
      if (r.ok) {
        setPhase('ok');
        if (mode === 'connect') { set({ secret: '' }); await reload(); setSuccess({ info: r, account: r.data }); }
      } else setPhase('fail');
    } catch (e) {
      clearInterval(timer.current);
      setRes({ ok: false, stage: 'unknown', message: errMsg(e, 'Could not reach the MailConnect server') });
      setPhase('fail');
    }
  };

  const failIdx = Math.max(0, STEPS.findIndex(([k]) => k === res?.stage));
  const stepState = (i) => (phase === 'running' ? (i < step ? 'done' : i === step ? 'active' : 'idle') : phase === 'ok' ? 'done' : phase === 'fail' ? (i < failIdx ? 'done' : i === failIdx ? 'fail' : 'idle') : 'idle');
  const busy = phase === 'running';
  const status = !acc ? ['bg-slate-100 text-slate-600', 'Not connected'] : acc.lastTest?.ok === false ? ['bg-red-50 text-red-700', 'Last test failed'] : acc.lastTest?.ok ? ['bg-green-50 text-green-700', 'Connected'] : ['bg-amber-50 text-amber-700', 'Saved · not tested'];

  return (
    <>
      <div className="grid lg:grid-cols-[1fr_330px] gap-4 items-start">
        <div className="card">
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line">
            <span className="h-9 w-9 rounded-lg bg-primary-50 text-primary grid place-items-center"><Server size={17} /></span>
            <div className="flex-1 min-w-0"><h2>SMTP connection</h2><p className="text-[12px] text-muted">Connect the mailbox or mail server MailConnect sends your campaigns from.</p></div>
            <span className={`badge ${status[0]}`}>{status[1]}</span>
          </div>
          <form className="p-4 space-y-5" onSubmit={(e) => { e.preventDefault(); run('connect'); }}>
            <section>
              <label className="label">1. Choose your email provider</label>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => <button key={p.id} type="button" onClick={() => pickPreset(p)} className={`px-3 py-1.5 rounded-full text-[12.5px] border transition-colors ${f.preset === p.id ? 'border-primary bg-primary-50 text-primary font-medium' : 'border-line hover:bg-slate-50'}`}>{p.label}</button>)}
              </div>
              {preset?.note && <p className="text-[12px] text-slate-600 bg-slate-50 border border-line rounded-lg px-3 py-2 mt-2.5">{preset.note}</p>}
            </section>

            <section className="grid sm:grid-cols-[1fr_110px] gap-3">
              <div className="sm:col-span-2"><label className="label">2. Server</label></div>
              <Field label="SMTP host" error={errs.host}><Ico icon={Server}><input className="input pl-9" placeholder="smtp.example.com" value={f.host} onChange={(e) => set({ host: e.target.value, preset: presetFor(e.target.value.trim()) })} /></Ico></Field>
              <Field label="Port" error={errs.port}><Ico icon={Hash}><input className="input pl-9" type="number" value={f.port} onChange={(e) => setPort(e.target.value)} /></Ico></Field>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-2 -mt-1">
                <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={f.secure} onChange={(e) => set({ secure: e.target.checked })} /> Use SSL/TLS from the start</label>
                <span className="text-[12px] text-muted flex items-center gap-1.5">Quick ports:
                  {[[587, 'STARTTLS'], [465, 'SSL']].map(([p, l]) => <button key={p} type="button" onClick={() => setPort(p)} className={`px-2 py-0.5 rounded border text-[11.5px] ${Number(f.port) === p ? 'border-primary text-primary bg-primary-50' : 'border-line hover:bg-slate-50'}`}>{p} · {l}</button>)}</span>
              </div>
            </section>

            <section className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><label className="label">3. Login</label></div>
              <Field label="Username"><Ico icon={User}><input className="input pl-9" autoComplete="off" placeholder="Usually your full email address" value={f.username} onChange={(e) => set({ username: e.target.value })} /></Ico></Field>
              <Field label="Password / app password" error={errs.secret} hint={hasStoredPw ? 'Leave blank to keep the saved password. It is encrypted and never shown again.' : 'Encrypted on the server and never shown again.'}>
                <div className="relative"><Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 z-10 text-slate-400 pointer-events-none" />
                  <input className="input pl-9 pr-9" type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder={hasStoredPw ? '•••••••• (saved)' : ''} value={f.secret} onChange={(e) => set({ secret: e.target.value })} />
                  <button type="button" onClick={() => setShowPw((s) => !s)} className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 h-7 w-7 grid place-items-center text-slate-400 hover:text-slate-700" aria-label={showPw ? 'Hide password' : 'Show password'}>{showPw ? <EyeOff size={14} /> : <Eye size={14} />}</button></div>
              </Field>
            </section>

            <section className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><label className="label">4. Sender</label></div>
              <Field label="From name"><Ico icon={UserCheck}><input className="input pl-9" placeholder="Acme Inc" value={f.senderName} onChange={(e) => set({ senderName: e.target.value })} /></Ico></Field>
              <Field label="From email *" error={errs.senderEmail}><Ico icon={Mail}><input className="input pl-9" type="email" placeholder="hello@yourdomain.com" value={f.senderEmail} onChange={(e) => setSender(e.target.value)} /></Ico></Field>
              <Field label="Reply-to email (optional)" error={errs.replyTo}><Ico icon={Reply}><input className="input pl-9" type="email" value={f.replyTo} onChange={(e) => set({ replyTo: e.target.value })} /></Ico></Field>
              <Field label="Daily sending limit" hint="0 = unlimited. Check your provider's limit (Gmail ≈ 500/day)."><Ico icon={Gauge}><input className="input pl-9" type="number" min="0" value={f.dailyLimit} onChange={(e) => set({ dailyLimit: e.target.value })} /></Ico></Field>
            </section>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line">
              {acc && <button type="button" className="btn-ghost text-red-600" onClick={() => setDel(true)}><Trash2 size={14} /> Remove connection</button>}
              <div className="ml-auto flex gap-2">
                <button type="button" className="btn-outline" disabled={busy} onClick={() => run('test')}><ShieldCheck size={14} /> Test only</button>
                <button type="submit" className="btn-primary px-4" disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />} {acc ? 'Save & reconnect' : 'Connect'}</button>
              </div>
            </div>
          </form>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-2">
          <div className="card p-4">
            <h2 className="text-[14px] mb-3">Connection check</h2>
            <ul className="space-y-3">{STEPS.map(([k, label], i) => <StepRow key={k} state={stepState(i)} label={label} />)}</ul>
            {phase === 'idle' && <p className="text-[12px] text-muted mt-3">Press <b>Connect</b> — MailConnect signs in to your server and only saves the settings if it works.</p>}
            {phase === 'ok' && res && <p className="text-[12.5px] text-green-800 bg-green-50 rounded-lg px-3 py-2 mt-3 flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0" />{res.message}{!res.saved && ' (not saved yet — press Connect to save)'}</p>}
            {phase === 'fail' && res && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px]">
                <div className="flex gap-2 font-medium text-red-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{res.message}</div>
                {res.hint && <p className="text-red-700/90 mt-1.5 ml-[23px]">{res.hint}</p>}
                {res.detail && <details className="mt-2 ml-[23px] text-[11.5px] text-red-700/80"><summary className="cursor-pointer">Technical detail</summary><code className="block mt-1 break-all">{res.code ? `${res.code}: ` : ''}{res.detail}</code></details>}
              </div>
            )}
          </div>
          {acc && (
            <div className="card p-4 text-[12.5px] space-y-1.5">
              <h2 className="text-[14px] mb-1">Current connection</h2>
              <div className="flex justify-between"><span className="text-muted">Server</span><span className="font-medium">{acc.host}:{acc.port}</span></div>
              <div className="flex justify-between"><span className="text-muted">Last test</span><span className={acc.lastTest?.ok ? 'text-green-700 font-medium' : 'text-red-600 font-medium'}>{acc.lastTest?.at ? `${acc.lastTest.ok ? 'Passed' : 'Failed'} · ${fmtDateTime(acc.lastTest.at)}` : 'Never'}</span></div>
              <div className="flex justify-between"><span className="text-muted">Password</span><span className="flex items-center gap-1 font-medium"><Lock size={11} /> {acc.hasSecret ? 'Saved (encrypted)' : 'Not set'}</span></div>
            </div>
          )}
        </aside>
      </div>

      {success && <SuccessModal info={success.info} account={success.account} onClose={() => setSuccess(null)} />}
      <Confirm open={del} danger title="Remove SMTP connection" confirmText="Remove" message="Campaigns that use this account will pause until another email account is available." onClose={() => setDel(false)}
        onConfirm={async () => { try { await api.delete(`/email-accounts/${acc._id}`); toast.success('Connection removed'); setF(null); setPhase('idle'); setRes(null); await reload(); } catch (e) { toast.error(errMsg(e)); } setDel(false); }} />
    </>
  );
}
