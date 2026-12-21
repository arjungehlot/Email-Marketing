import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, ChevronLeft, ChevronRight, Loader2, Rocket, Save, Zap, CalendarClock } from 'lucide-react';
import { z } from 'zod';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';
import { act, useDebounce, useFetch } from '../hooks/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Confirm, Field, Spinner, Modal } from '../components/common/ui.jsx';
import SchedulingCard from '../components/scheduler/SchedulingCard.jsx';
import { AttachmentManager } from '../components/templates/Attachments.jsx';
import EmailPreview, { VARIABLES } from '../components/templates/EmailPreview.jsx';
import { fmtDateTime, fmtNum, fmtUtc } from '../utils/format.js';

const STEPS = ['Details', 'Recipients', 'Template', 'Sending', 'Review', 'Launch'];
const todayIso = () => new Date().toISOString().slice(0, 10);

const stepSchemas = [
  z.object({ name: z.string().trim().min(1, 'Campaign name is required') }),
  z.object({ recipientLists: z.array(z.string()).min(1, 'Select at least one contact list') }),
  z.object({ subject: z.string().trim().min(1, 'Subject is required'), htmlBody: z.string().trim().min(1, 'Email content is required') }),
];

export default function CampaignWizard() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(!!id);
  const [campaignId, setCampaignId] = useState(id || null);
  const [saving, setSaving] = useState(false);
  const [launchMode, setLaunchMode] = useState('schedule');
  const [confirm, setConfirm] = useState(false);
  const [form, setForm] = useState({
    name: '', description: '', category: 'General', recipientLists: [], filters: { tags: [], excludeTags: [] }, recipientLimit: 0, skipPreviouslyEmailed: false,
    templateId: '', accountId: '', subject: '', htmlBody: '', textBody: '', attachments: [],
    sendMode: 'scheduled', schedulingMode: 'campaign_timezone', campaignTimeZone: user?.settings?.defaultTimeZone || 'UTC',
    startDate: todayIso(), startTime: '10:00', localSendTime: '10:00',
    batchSize: 20, batchIntervalMinutes: 15, dailyLimit: 200, allowedDays: [1, 2, 3, 4, 5, 6, 7], allowedStartTime: '00:00', allowedEndTime: '23:59',
    repeat: { enabled: false, everyDays: 7, times: 1 },
  });
  const set = (p) => setForm((f) => ({ ...f, ...p }));

  const { data: lists } = useFetch('/lists');
  const { data: tpls } = useFetch('/templates', { limit: 100 });
  const { data: accts } = useFetch('/email-accounts');
  const { data: tags } = useFetch('/contacts/tags');

  useEffect(() => {
    if (!id) return;
    api.get(`/campaigns/${id}`).then(({ data }) => {
      const c = data.data;
      if (c.status !== 'draft') { toast('Only drafts can be edited'); return nav(`/campaigns/${id}`, { replace: true }); }
      setForm((f) => ({
        ...f, ...c, recipientLists: c.recipientLists || [], templateId: c.templateId || '', accountId: c.accountId || '',
        filters: { tags: c.filters?.tags || [], excludeTags: c.filters?.excludeTags || [] },
        startDate: c.startDateTime?.slice(0, 10) || todayIso(), startTime: c.startDateTime?.slice(11, 16) || '10:00', localSendTime: c.localSendTime || '10:00',
        repeat: { enabled: !!c.repeat?.enabled, everyDays: c.repeat?.everyDays || 7, times: c.repeat?.times || 1 },
      }));
    }).catch((e) => { toast.error(errMsg(e)); nav('/campaigns'); }).finally(() => setLoading(false));
  }, [id, nav]);

  const payload = useMemo(() => ({
    name: form.name, description: form.description, category: form.category, recipientLists: form.recipientLists, filters: form.filters, recipientLimit: Number(form.recipientLimit) || 0, skipPreviouslyEmailed: !!form.skipPreviouslyEmailed,
    templateId: form.templateId || null, accountId: form.accountId || null, subject: form.subject, htmlBody: form.htmlBody, textBody: form.textBody, attachments: (form.attachments || []).map((a) => ({ filename: a.filename, storedName: a.storedName })),
    sendMode: form.sendMode, schedulingMode: form.schedulingMode, campaignTimeZone: form.campaignTimeZone,
    startDate: form.startDate, startTime: form.schedulingMode === 'recipient_timezone' ? form.localSendTime : form.startTime, localSendTime: form.localSendTime,
    batchSize: form.batchSize, batchIntervalMinutes: form.batchIntervalMinutes, dailyLimit: form.dailyLimit,
    allowedDays: form.allowedDays, allowedStartTime: form.allowedStartTime, allowedEndTime: form.allowedEndTime, repeat: form.repeat,
  }), [form]);

  // live recipient estimate & schedule preview
  const probe = useDebounce(JSON.stringify([payload.recipientLists, payload.filters, payload.recipientLimit, payload.skipPreviouslyEmailed]), 400);
  const [est, setEst] = useState(null);
  useEffect(() => {
    if (!payload.recipientLists.length) return setEst(null);
    api.post('/campaigns/estimate', payload).then((r) => setEst(r.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probe]);

  const [plan, setPlan] = useState(null);
  const [planErr, setPlanErr] = useState('');
  useEffect(() => {
    if (step < 4) return;
    setPlan(null); setPlanErr('');
    api.post('/campaigns/preview-schedule', payload).then((r) => setPlan(r.data)).catch((e) => setPlanErr(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const pickTemplate = (tid) => {
    const t = tpls?.data.find((x) => x._id === tid);
    set(t ? { templateId: tid, subject: t.subject || form.subject, htmlBody: t.htmlBody, textBody: t.textBody, attachments: t.attachments || [] } : { templateId: '', attachments: [] });
  };

  const validateStep = (s) => {
    const sch = stepSchemas[s];
    if (sch) { const r = sch.safeParse(form); if (!r.success) { toast.error(r.error.issues[0].message); return false; } }
    if (s === 3) {
      if (form.sendMode === 'scheduled' && !form.startDate) { toast.error('Choose a start date'); return false; }
      if (form.allowedStartTime >= form.allowedEndTime) { toast.error('Allowed start time must be before end time'); return false; }
    }
    return true;
  };
  const next = () => validateStep(step) && setStep((s) => Math.min(5, s + 1));

  const persist = async () => {
    const r = campaignId ? await api.put(`/campaigns/${campaignId}`, payload) : await api.post('/campaigns', payload);
    setCampaignId(r.data.data._id);
    return r.data.data._id;
  };

  const saveDraft = async () => {
    if (!form.name.trim()) return toast.error('Give the campaign a name first');
    setSaving(true);
    try { await persist(); toast.success('Draft saved'); nav('/campaigns'); } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  const launch = async () => {
    setSaving(true);
    try {
      const cid = await persist();
      await api.post(`/campaigns/${cid}/start`, { mode: launchMode });
      toast.success(launchMode === 'now' ? 'Campaign started' : 'Campaign scheduled');
      nav(`/campaigns/${cid}`);
    } catch (e) { toast.error(errMsg(e)); setConfirm(false); } finally { setSaving(false); }
  };

  const saveAsTemplate = async () => {
    const name = window.prompt('Template name');
    if (!name) return;
    const r = await act(() => api.post('/templates', { name, subject: form.subject, htmlBody: form.htmlBody, textBody: form.textBody, category: form.category, attachments: (form.attachments || []).map((a) => ({ filename: a.filename, storedName: a.storedName })) }), 'Saved as new template');
    if (r) set({ templateId: r.data.data._id });
  };

  if (loading) return <div className="grid place-items-center h-64"><Spinner /></div>;
  const recip = form.schedulingMode === 'recipient_timezone';
  const accountOk = (accts?.data || []).some((a) => a.enabled);
  const tpl = tpls?.data.find((t) => t._id === form.templateId);
  const acct = accts?.data.find((a) => a._id === form.accountId) || accts?.data.find((a) => a.isDefault && a.enabled);

  return (
    <>
      <Link to="/campaigns" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink mb-2"><ArrowLeft size={14} /> Campaigns</Link>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h1>{id ? 'Edit campaign' : 'Create campaign'}</h1>
        <button className="btn-outline" disabled={saving} onClick={saveDraft}><Save size={14} /> Save draft</button>
      </div>

      <ol className="flex flex-wrap gap-1.5 mb-4">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button onClick={() => i <= step && setStep(i)} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-medium border ${i === step ? 'bg-primary text-white border-primary' : i < step ? 'bg-primary-50 text-primary border-primary/30' : 'bg-white text-muted border-line'}`}>
              <span className={`h-4 w-4 rounded-full grid place-items-center text-[10px] ${i === step ? 'bg-white/25' : i < step ? 'bg-primary text-white' : 'bg-slate-100'}`}>{i < step ? <Check size={10} /> : i + 1}</span>{s}
            </button>
          </li>
        ))}
      </ol>

      <div className="card p-4 sm:p-5">
        {step === 0 && (
          <div className="grid gap-4 max-w-2xl">
            <Field label="Campaign name *"><input className="input" autoFocus value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Spring promotion – India" /></Field>
            <Field label="Internal description"><textarea rows="3" className="input" value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Only visible to your team" /></Field>
            <Field label="Category"><select className="input" value={form.category} onChange={(e) => set({ category: e.target.value })}>{['General', 'Promotion', 'Newsletter', 'Outreach', 'Onboarding', 'Announcement'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
        )}

        {step === 1 && (
          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <div>
                <div className="label">Contact lists *</div>
                {lists?.data.length === 0 && <p className="text-[13px] text-muted">No lists yet. <Link className="text-primary" to="/lists">Create one</Link> and import contacts first.</p>}
                <div className="grid sm:grid-cols-2 gap-2">
                  {lists?.data.map((l) => {
                    const on = form.recipientLists.includes(l._id);
                    return (
                      <button type="button" key={l._id} onClick={() => set({ recipientLists: on ? form.recipientLists.filter((x) => x !== l._id) : [...form.recipientLists, l._id] })}
                        className={`text-left rounded-lg border p-3 ${on ? 'border-primary bg-primary-50 ring-2 ring-primary/15' : 'border-line hover:bg-slate-50'}`}>
                        <div className="flex justify-between font-medium text-[13px]">{l.name}{on && <Check size={15} className="text-primary" />}</div>
                        <div className="text-[12px] text-muted">{fmtNum(l.contactCount)} contacts · {fmtNum(l.eligibleCount)} eligible</div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Only contacts with any of these tags" hint="Optional"><TagPicker value={form.filters.tags} options={tags?.data || []} onChange={(v) => set({ filters: { ...form.filters, tags: v } })} /></Field>
                <Field label="Exclude contacts with these tags" hint="Optional"><TagPicker value={form.filters.excludeTags} options={tags?.data || []} onChange={(v) => set({ filters: { ...form.filters, excludeTags: v } })} /></Field>
              </div>
              <div className="rounded-lg border border-line p-3 space-y-3">
                <div>
                  <div className="label">How many to send to</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-line overflow-hidden text-[13px]">
                      <button type="button" onClick={() => set({ recipientLimit: 0 })} className={`px-3 py-1.5 ${!form.recipientLimit ? 'bg-primary text-white' : 'hover:bg-slate-50'}`}>All eligible</button>
                      <button type="button" onClick={() => set({ recipientLimit: form.recipientLimit || 20 })} className={`px-3 py-1.5 border-l border-line ${form.recipientLimit ? 'bg-primary text-white' : 'hover:bg-slate-50'}`}>Only the first…</button>
                    </div>
                    {!!form.recipientLimit && <><input type="number" min="1" className="input w-28" value={form.recipientLimit} onChange={(e) => set({ recipientLimit: Math.max(1, parseInt(e.target.value, 10) || 1) })} /><span className="text-[13px] text-muted">contacts</span></>}
                  </div>
                </div>
                <label className="flex items-start gap-2 text-[13px] cursor-pointer">
                  <input type="checkbox" className="mt-0.5" checked={!!form.skipPreviouslyEmailed} onChange={(e) => set({ skipPreviouslyEmailed: e.target.checked })} />
                  <span><b>Skip contacts I have already emailed</b><br /><span className="text-muted">Anyone who got a mail from an earlier campaign is left out, so each new campaign continues with the next people. No one is mailed twice.</span></span>
                </label>
              </div>
              <p className="text-[12px] text-muted">Each email address is used once. Unsubscribed, bounced, complained, suppressed and no-consent contacts are always excluded automatically.</p>
            </div>
            <div className="card p-4 h-fit bg-slate-50/60">
              <div className="text-[11px] uppercase font-semibold text-muted">Estimated recipients</div>
              <div className="text-3xl font-semibold my-1">{est ? fmtNum(est.eligible) : '—'}</div>
              {est && <ul className="text-[12px] text-muted space-y-0.5"><li>{fmtNum(est.total)} contacts in selected lists</li>{!!est.alreadyEmailed && <li>{fmtNum(est.alreadyEmailed)} already emailed (skipped)</li>}{!!form.recipientLimit && est.baseEligible - (est.alreadyEmailed || 0) > est.eligible && <li>Limited to the first {fmtNum(form.recipientLimit)}</li>}<li>{fmtNum(est.unsubscribed)} unsubscribed (excluded)</li><li>{fmtNum(est.bounced)} bounced / complained (excluded)</li><li>{fmtNum(est.noConsent)} without consent (excluded)</li></ul>}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid xl:grid-cols-2 gap-5">
            <div className="space-y-3">
              <Field label="Choose a template"><select className="input" value={form.templateId} onChange={(e) => pickTemplate(e.target.value)}><option value="">— Start from scratch —</option>{tpls?.data.map((t) => <option key={t._id} value={t._id}>{t.name} · {t.category}</option>)}</select></Field>
              <Field label="Subject *"><input className="input" value={form.subject} onChange={(e) => set({ subject: e.target.value })} placeholder="Hello {{firstName|there}}…" /></Field>
              <Field label="Email HTML *" hint="Edits here only change this campaign, not the saved template.">
                <textarea spellCheck={false} className="input font-mono text-[12px] leading-5 h-72" value={form.htmlBody} onChange={(e) => set({ htmlBody: e.target.value })} /></Field>
              <div className="flex flex-wrap items-center gap-1.5 text-[12px]"><span className="text-muted">Variables:</span>{VARIABLES.map((v) => <code key={v} className="badge bg-slate-100 text-slate-700">{`{{${v}}}`}</code>)}</div>
              <Field label="Attachments" hint="Optional. Sent with every email in this campaign."><AttachmentManager value={form.attachments || []} onChange={(a) => set({ attachments: a })} /></Field>
              <div className="flex gap-2"><button className="btn-outline btn-sm" onClick={saveAsTemplate} disabled={!form.htmlBody}>Save as new template</button><Link to="/templates/new" target="_blank" className="btn-ghost btn-sm">Create template in new tab ↗</Link></div>
            </div>
            <EmailPreview html={form.htmlBody} subject={form.subject} height={480} attachments={form.attachments} />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="max-w-md"><Field label="Send from"><select className="input" value={form.accountId} onChange={(e) => set({ accountId: e.target.value })}><option value="">Default account</option>{accts?.data.filter((a) => a.enabled).map((a) => <option key={a._id} value={a._id}>{a.name} ({a.provider}){a.provider === 'demo' ? ' — DEMO' : ''}</option>)}</select></Field>
              {accts && !accountOk && <p className="err flex items-center gap-1"><AlertTriangle size={12} /> No enabled email account. <Link to="/email-accounts" className="underline">Add one</Link></p>}</div>
            <SchedulingCard value={form} onChange={set} />
          </div>
        )}

        {step === 4 && (
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Review title="Campaign" rows={[['Name', form.name], ['Category', form.category], ['Description', form.description || '—']]} />
              <Review title="Recipients" rows={[['Lists', lists?.data.filter((l) => form.recipientLists.includes(l._id)).map((l) => l.name).join(', ')], ['Eligible recipients', plan ? fmtNum(plan.recipientCount) : est ? fmtNum(est.eligible) : '…'], ['Send to', `${form.recipientLimit ? `first ${fmtNum(form.recipientLimit)}` : 'all eligible'}${form.skipPreviouslyEmailed ? ' · skipping already emailed' : ''}`], ['Tag filters', [form.filters.tags.length ? `include: ${form.filters.tags.join(', ')}` : '', form.filters.excludeTags.length ? `exclude: ${form.filters.excludeTags.join(', ')}` : ''].filter(Boolean).join(' · ') || 'none']]} />
              <Review title="Template" rows={[['Template', tpl?.name || 'Custom content'], ['Subject', form.subject], ['Attachments', form.attachments?.length ? form.attachments.map((a) => a.filename).join(', ') : 'none'], ['Sender', acct ? `${acct.name} <${acct.senderEmail}>${acct.provider === 'demo' ? ' — DEMO (no delivery)' : ''}` : 'No account!']]} />
              <Review title="Schedule" rows={[
                ['Mode', recip ? 'Recipient local time' : 'Campaign time zone'], ['Time zone', `${form.campaignTimeZone}${recip ? ' (fallback)' : ''}`],
                ['Starts', form.sendMode === 'now' ? 'Immediately' : `${form.startDate} ${recip ? form.localSendTime : form.startTime}`],
                ['Batches', `${form.batchSize} emails every ${form.batchIntervalMinutes} min · max ${form.dailyLimit}/day`],
                ['Allowed window', `${form.allowedStartTime}–${form.allowedEndTime}, ${form.allowedDays.length === 7 ? 'every day' : form.allowedDays.map((d) => ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d]).join(', ')}`],
                ['Repeat', form.repeat.enabled ? `every ${form.repeat.everyDays} days × ${form.repeat.times}` : 'No'],
              ]} />
            </div>
            <div className="space-y-3">
              <div className="card p-4">
                <h2 className="mb-2">Time zone schedule (UTC is what the server executes)</h2>
                {planErr && <p className="err">{planErr}</p>}
                {!plan && !planErr && <div className="flex items-center gap-2 text-muted text-[13px]"><Spinner /> Calculating…</div>}
                {plan && plan.recipientCount === 0 && <p className="text-[13px] text-red-600">No eligible recipients. Check lists, consent and subscription status.</p>}
                {plan && plan.recipientCount > 0 && (
                  <>
                    <div className="overflow-x-auto"><table className="w-full text-[12px]"><thead><tr><th className="th">Time zone</th><th className="th">Recipients</th><th className="th">First send (local)</th><th className="th">First send (UTC)</th><th className="th">Last send (local)</th></tr></thead>
                      <tbody>{plan.groups.map((g) => <tr key={g.timeZone}><td className="td font-medium">{g.timeZone} <span className="text-muted">{g.abbreviation}</span></td><td className="td">{fmtNum(g.count)}</td><td className="td">{g.firstSendLocal.replace('T', ' ')}</td><td className="td">{fmtUtc(g.firstSendUTC)}</td><td className="td">{g.lastSendLocal.replace('T', ' ')}</td></tr>)}</tbody></table></div>
                    <p className="text-[12px] mt-3"><b>Estimated completion:</b> {fmtDateTime(plan.estimatedCompletionUTC, form.campaignTimeZone)} ({form.campaignTimeZone}) · {fmtUtc(plan.estimatedCompletionUTC)}</p>
                    {plan.notes.map((n, i) => <p key={i} className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2 flex gap-2"><AlertTriangle size={14} className="shrink-0 mt-0.5" />{n}</p>)}
                  </>
                )}
              </div>
              <EmailPreview html={form.htmlBody} subject={form.subject} height={300} attachments={form.attachments} />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="max-w-2xl space-y-3">
            <h2>How would you like to proceed?</h2>
            {[
              { v: 'draft', icon: Save, title: 'Save as draft', text: 'Nothing is sent. Come back and launch whenever you are ready.' },
              { v: 'schedule', icon: CalendarClock, title: 'Schedule campaign', text: 'Emails go out at the configured date/time and time zone. You can close the browser.' },
              { v: 'now', icon: Zap, title: 'Send immediately', text: 'Start sending right away (still respecting batches, daily limit and the allowed sending window).' },
            ].map((o) => (
              <button key={o.v} type="button" onClick={() => { setLaunchMode(o.v); if (o.v === 'now') set({ sendMode: 'now' }); if (o.v === 'schedule') set({ sendMode: 'scheduled' }); }}
                className={`w-full text-left rounded-lg border p-3.5 flex gap-3 ${launchMode === o.v ? 'border-primary bg-primary-50 ring-2 ring-primary/15' : 'border-line hover:bg-slate-50'}`}>
                <o.icon size={18} className={launchMode === o.v ? 'text-primary' : 'text-muted'} /><div><div className="font-medium">{o.title}</div><div className="text-[12px] text-muted">{o.text}</div></div>
              </button>
            ))}
            {acct?.provider === 'demo' && <p className="text-[12px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2">This campaign uses the <b>Demo provider</b>: emails are processed and logged (flagged DEMO) but nothing is delivered.</p>}
          </div>
        )}
      </div>

      <div className="flex justify-between mt-4">
        <button className="btn-outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}><ChevronLeft size={14} /> Back</button>
        {step < 5 ? <button className="btn-primary" onClick={next}>Next <ChevronRight size={14} /></button> : (
          <button className="btn-primary" disabled={saving} onClick={() => (launchMode === 'draft' ? saveDraft() : setConfirm(true))}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}{launchMode === 'draft' ? 'Save draft' : launchMode === 'now' ? 'Send now' : 'Schedule campaign'}
          </button>
        )}
      </div>

      <Confirm open={confirm} busy={saving} title="Confirm campaign launch" confirmText={launchMode === 'now' ? 'Start sending' : 'Schedule'} onClose={() => setConfirm(false)} onConfirm={launch}
        message={`${launchMode === 'now' ? 'Start sending' : 'Schedule'} "${form.name}" to ${fmtNum(plan?.recipientCount ?? est?.eligible)} recipient(s)? ${launchMode === 'now' ? 'Emails begin immediately.' : ''} You can pause or cancel at any time.`} />
    </>
  );
}

const Review = ({ title, rows }) => (
  <div className="card"><div className="px-4 py-2 border-b border-line text-[12px] font-semibold uppercase tracking-wide text-muted">{title}</div>
    <dl className="px-4 py-2 text-[13px]">{rows.map(([k, v]) => <div key={k} className="flex gap-3 py-1"><dt className="w-36 shrink-0 text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl></div>
);

function TagPicker({ value, options, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5 min-h-[34px]">
      {options.length === 0 && <span className="text-xs text-muted">No tags yet</span>}
      {options.map((t) => <button type="button" key={t} onClick={() => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t])}
        className={`rounded-full border px-2.5 py-1 text-xs ${value.includes(t) ? 'border-primary bg-primary-50 text-primary' : 'border-line text-muted hover:bg-slate-50'}`}>{t}</button>)}
    </div>
  );
}
