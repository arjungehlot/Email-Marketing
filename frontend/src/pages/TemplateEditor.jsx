import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Code2, Paperclip, PenLine, Save, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errMsg } from '../services/api.js';
import { act } from '../hooks/index.js';
import { Confirm, Field, Modal, PageHeader, Spinner } from '../components/common/ui.jsx';
import EmailPreview, { VARIABLES } from '../components/templates/EmailPreview.jsx';
import RichTextEditor from '../components/templates/RichTextEditor.jsx';
import { AttachmentManager } from '../components/templates/Attachments.jsx';
import { DEFAULT_VISUAL, wrapVisual } from '../utils/emailShell.js';

const CATEGORIES = ['General', 'Outreach', 'Promotion', 'Newsletter', 'Onboarding', 'Transactional'];
const SNIPPETS = {
  Heading: '<h2 style="margin:0 0 12px;font-family:Arial,sans-serif;font-size:20px;color:#0F172A;">Your heading</h2>\n',
  Paragraph: '<p style="margin:0 0 14px;font-family:Arial,sans-serif;font-size:15px;line-height:24px;color:#334155;">Write your message here.</p>\n',
  Button: '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#2563EB;border-radius:8px;"><a href="https://example.com" style="display:inline-block;padding:12px 22px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Click here</a></td></tr></table>\n',
  Image: '<img src="https://via.placeholder.com/560x200" alt="Describe the image" width="560" style="display:block;max-width:100%;height:auto;border:0;">\n',
  Divider: '<hr style="border:0;border-top:1px solid #E2E8F0;margin:20px 0;">\n',
};
const BLANK = { name: '', subject: '', category: 'General', status: 'active', editorMode: 'visual', visualBody: DEFAULT_VISUAL, htmlBody: wrapVisual(DEFAULT_VISUAL), textBody: '', attachments: [] };

const Step = ({ n, title, hint, children, right }) => (
  <section className="card">
    <header className="flex items-start gap-3 px-4 pt-4 pb-3">
      <span className="h-6 w-6 shrink-0 rounded-full bg-primary text-white text-[12px] font-semibold grid place-items-center mt-0.5">{n}</span>
      <div className="flex-1 min-w-0"><h2 className="text-[14px] font-semibold leading-6">{title}</h2>{hint && <p className="text-[12px] text-muted">{hint}</p>}</div>
      {right}
    </header>
    <div className="px-4 pb-4">{children}</div>
  </section>
);

function ModeCard({ active, onClick, icon: Icon, title, badge, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`text-left rounded-lg border-2 p-3 transition-colors flex gap-3 ${active ? 'border-primary bg-blue-50/60' : 'border-line hover:bg-slate-50'}`}>
      <span className={`h-9 w-9 shrink-0 rounded-lg grid place-items-center ${active ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}><Icon size={17} /></span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-[13.5px] font-semibold">{title}{badge && <span className="badge bg-green-50 text-green-700 text-[10.5px]">{badge}</span>}</span>
        <span className="block text-[12px] text-muted mt-0.5">{children}</span>
      </span>
    </button>
  );
}

export default function TemplateEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const [t, setT] = useState(BLANK);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState(false);
  const [to, setTo] = useState('');
  const [switchTo, setSwitchTo] = useState(false);
  const area = useRef(null);
  const subj = useRef(null);
  const [accounts, setAccounts] = useState([]);
  const [acc, setAcc] = useState('');

  useEffect(() => {
    if (id) api.get(`/templates/${id}`).then((r) => { const d = r.data.data; setT({ ...BLANK, ...d, attachments: d.attachments || [], htmlBody: d.editorMode === 'visual' && d.visualBody ? wrapVisual(d.visualBody) : d.htmlBody }); }).catch((e) => { toast.error(errMsg(e)); nav('/templates'); }).finally(() => setLoading(false));
    api.get('/email-accounts').then((r) => { setAccounts(r.data.data.filter((a) => a.enabled)); }).catch(() => {});
  }, [id, nav]);

  const set = (p) => setT((s) => ({ ...s, ...p }));
  const setVisual = (frag) => setT((s) => ({ ...s, visualBody: frag, htmlBody: wrapVisual(frag) }));
  const isVisual = t.editorMode === 'visual';

  const insertHtml = (text) => {
    const el = area.current;
    if (!el) return set({ htmlBody: t.htmlBody + text });
    const s = el.selectionStart, e = el.selectionEnd;
    set({ htmlBody: t.htmlBody.slice(0, s) + text + t.htmlBody.slice(e) });
    setTimeout(() => { el.focus(); el.selectionStart = el.selectionEnd = s + text.length; }, 0);
  };
  const insertSubject = (v) => {
    const el = subj.current;
    const s = el?.selectionStart ?? t.subject.length, e = el?.selectionEnd ?? t.subject.length;
    set({ subject: t.subject.slice(0, s) + v + t.subject.slice(e) });
    setTimeout(() => { el?.focus(); if (el) el.selectionStart = el.selectionEnd = s + v.length; }, 0);
  };

  const chooseMode = (m) => {
    if (m === t.editorMode) return;
    if (m === 'html') return set({ editorMode: 'html' });
    const generated = t.htmlBody === wrapVisual(t.visualBody);
    if (t.htmlBody.trim() && !generated) setSwitchTo(true); // custom HTML would be replaced
    else set({ editorMode: 'visual' });
  };
  const confirmVisual = () => { setSwitchTo(false); setT((s) => ({ ...s, editorMode: 'visual', visualBody: DEFAULT_VISUAL, htmlBody: wrapVisual(DEFAULT_VISUAL) })); };

  const files = () => t.attachments.map((a) => ({ filename: a.filename, storedName: a.storedName }));
  const save = async (status) => {
    if (!t.name.trim()) return toast.error('Please give the template a name');
    if (!t.htmlBody.trim() || (isVisual && !t.visualBody.trim())) return toast.error('The message is empty');
    setSaving(true);
    const body = { name: t.name, subject: t.subject, category: t.category, htmlBody: t.htmlBody, textBody: t.textBody, status: status || t.status, editorMode: t.editorMode, visualBody: t.visualBody, attachments: files() };
    const r = await act(() => (id ? api.put(`/templates/${id}`, body) : api.post('/templates', body)), status === 'draft' ? 'Draft saved' : 'Template saved');
    setSaving(false);
    if (r && !id) nav(`/templates/${r.data.data._id}`, { replace: true });
    if (r) setT({ ...BLANK, ...r.data.data, attachments: r.data.data.attachments || [] });
    return r;
  };

  const sendTest = async () => {
    let tid = id;
    if (!tid) { const r = await save(); if (!r) return; tid = r.data.data._id; }
    const r = await act(() => api.post(`/templates/${tid}/test`, { to, accountId: acc || undefined, subject: t.subject, htmlBody: t.htmlBody, textBody: t.textBody, attachments: files() }), (x) => x.data.message);
    if (r) setTest(false);
  };

  if (loading) return <div className="grid place-items-center h-64"><Spinner /></div>;

  return (
    <>
      <Link to="/templates" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink mb-2"><ArrowLeft size={14} /> Templates</Link>
      <PageHeader title={id ? 'Edit template' : 'New template'}>
        <button className="btn-outline" onClick={() => setTest(true)}><Send size={14} /> Send test</button>
        <button className="btn-outline" disabled={saving} onClick={() => save('draft')}>Save draft</button>
        <button className="btn-primary" disabled={saving} onClick={() => save('active')}><Save size={14} /> Save & activate</button>
      </PageHeader>

      <div className="grid xl:grid-cols-2 gap-4 items-start">
        <div className="space-y-3 min-w-0">
          <Step n="1" title="Name & subject" hint="Only you see the name. The subject is what people see in their inbox.">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Template name *"><input className="input" placeholder="e.g. Welcome email" value={t.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="Category"><input className="input" list="cats" value={t.category} onChange={(e) => set({ category: e.target.value })} /><datalist id="cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
              <div className="sm:col-span-2">
                <Field label="Subject line"><input ref={subj} className="input" value={t.subject} onChange={(e) => set({ subject: e.target.value })} placeholder="Hello {{firstName|there}}, …" /></Field>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[12px]">
                  <span className="text-muted">Personalise:</span>
                  {VARIABLES.map((v) => <button key={v} type="button" className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 font-mono" onClick={() => insertSubject(`{{${v}}}`)}>{`{{${v}}}`}</button>)}
                </div>
              </div>
            </div>
          </Step>

          <Step n="2" title="Write your message" hint="Choose how you want to create the email. You can switch any time.">
            <div className="grid sm:grid-cols-2 gap-2.5 mb-3">
              <ModeCard active={isVisual} onClick={() => chooseMode('visual')} icon={PenLine} title="Write message" badge="Easy">
                Type like in Word. Make text bold, change size and colour, add links, buttons and images. No coding.
              </ModeCard>
              <ModeCard active={!isVisual} onClick={() => chooseMode('html')} icon={Code2} title="HTML design">
                For ready-made designs: paste or write your own HTML email code and see the result live.
              </ModeCard>
            </div>

            <div className="border border-line rounded-card">
              {isVisual ? (
                <RichTextEditor value={t.visualBody} onChange={setVisual} variables={VARIABLES} height={360} />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-line bg-slate-50 rounded-t-card">
                    <span className="text-[11px] font-semibold uppercase text-muted mr-1">Add block</span>
                    {Object.entries(SNIPPETS).map(([k, v]) => <button key={k} type="button" className="btn-outline btn-sm" onClick={() => insertHtml(v)}>{k}</button>)}
                    <span className="text-[11px] font-semibold uppercase text-muted ml-3 mr-1">Personalise</span>
                    {VARIABLES.map((v) => <button key={v} type="button" className="btn-outline btn-sm font-mono" onClick={() => insertHtml(`{{${v}}}`)}>{`{{${v}}}`}</button>)}
                  </div>
                  <textarea ref={area} spellCheck={false} className="w-full h-[360px] p-3 font-mono text-[12px] leading-5 outline-none resize-y rounded-b-card" value={t.htmlBody} onChange={(e) => set({ htmlBody: e.target.value })} aria-label="HTML code" placeholder="Paste your HTML email here…" />
                </>
              )}
            </div>
            <p className="text-[11.5px] text-muted mt-2">
              {isVisual ? 'The email is built for you with a clean, mobile-friendly layout. Select text to format it.' : 'Use inline styles and tables for best results in Gmail and Outlook. The preview on the right updates as you type.'}
            </p>
          </Step>

          <Step n="3" title="Attachments" hint="Optional. Files are sent with every email that uses this template." right={t.attachments.length > 0 && <span className="badge bg-slate-100 text-slate-600 inline-flex items-center gap-1"><Paperclip size={11} />{t.attachments.length}</span>}>
            <AttachmentManager value={t.attachments} onChange={(a) => set({ attachments: a })} />
          </Step>

          <details className="card">
            <summary className="px-4 py-3 text-[13px] font-medium cursor-pointer select-none">Advanced: plain-text version <span className="text-muted font-normal">(optional)</span></summary>
            <div className="px-4 pb-4"><Field label="Plain text body" hint="Shown by email apps that can't display HTML. If empty, it is created from your message automatically.">
              <textarea rows="4" className="input font-mono" value={t.textBody} onChange={(e) => set({ textBody: e.target.value })} /></Field></div>
          </details>
        </div>

        <div className="xl:sticky xl:top-2 self-start min-w-0">
          <div className="text-[12px] font-semibold text-muted uppercase mb-1.5">Live preview</div>
          <EmailPreview html={t.htmlBody} subject={t.subject} height={560} attachments={t.attachments} />
          <p className="text-[11px] text-muted mt-2">Preview uses sample data (Alex Morgan, Acme Inc). A footer with your address and an unsubscribe link is added automatically when sending.</p>
        </div>
      </div>

      <Confirm open={switchTo} title="Switch to the simple editor?" confirmText="Replace with simple editor" danger onClose={() => setSwitchTo(false)} onConfirm={confirmVisual}
        message="This template uses custom HTML. The simple editor can't edit it, so your HTML will be replaced with a fresh message. Tip: duplicate the template first if you want to keep a copy." />

      <Modal open={test} onClose={() => setTest(false)} title="Send test email" width="max-w-md" footer={<><button className="btn-outline" onClick={() => setTest(false)}>Cancel</button><button className="btn-primary" disabled={!to} onClick={sendTest}>Send test</button></>}>
        <div className="space-y-3">
          <Field label="Send to"><input className="input" type="email" placeholder="you@company.com" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Email account"><select className="input" value={acc} onChange={(e) => setAcc(e.target.value)}><option value="">Default account</option>{accounts.map((a) => <option key={a._id} value={a._id}>{a.name}{a.provider === 'demo' ? ' (DEMO – nothing delivered)' : ''}</option>)}</select></Field>
          {t.attachments.length > 0 && <p className="text-xs text-muted">{t.attachments.length} attachment{t.attachments.length > 1 ? 's' : ''} will be included.</p>}
          {accounts.length === 0 && <p className="text-xs text-amber-700">Add an email account under Configuration first.</p>}
        </div>
      </Modal>
    </>
  );
}
