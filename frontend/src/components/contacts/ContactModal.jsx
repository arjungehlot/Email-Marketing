import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import api from '../../services/api.js';
import { act } from '../../hooks/index.js';
import { Field, Modal } from '../common/ui.jsx';
import TimeZoneSelect from '../scheduler/TimeZoneSelect.jsx';
import { useState } from 'react';
import { Building2, Globe2, Mail, Phone, ShieldCheck, Tag, User } from 'lucide-react';

const schema = z.object({
  firstName: z.string().max(100).optional(), lastName: z.string().max(100).optional(),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  company: z.string().max(160).optional(), phone: z.string().max(40).optional(), country: z.string().max(80).optional(),
  tags: z.string().optional(), consentGranted: z.boolean().optional(),
});

export default function ContactModal({ contact, lists, onClose, onSaved }) {
  const editing = !!contact?._id;
  const [tz, setTz] = useState(contact?.timeZone || '');
  const [listIds, setListIds] = useState(contact?.lists || []);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { ...contact, tags: (contact?.tags || []).join(', '), consentGranted: contact?.consentStatus === 'granted' },
  });

  const submit = async (v) => {
    const body = { ...v, tags: (v.tags || '').split(',').map((t) => t.trim()).filter(Boolean), timeZone: tz, lists: listIds, consentSource: 'manual entry' };
    const r = await act(() => (editing ? api.put(`/contacts/${contact._id}`, body) : api.post('/contacts', body)), editing ? 'Contact updated' : 'Contact added');
    if (r) { onSaved(); onClose(); }
  };

  const ico = 'z-10 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none';
  const Sec = ({ children }) => <div className="sm:col-span-2 flex items-center gap-3 pt-1"><span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{children}</span><span className="h-px flex-1 bg-line" /></div>;
  const In = ({ icon: Icon, ...p }) => <div className="relative"><Icon size={15} className={ico} /><input className="input pl-9" {...p} /></div>;
  return (
    <Modal open onClose={onClose} title={editing ? 'Edit contact' : 'Add contact'} width="max-w-2xl"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={isSubmitting} onClick={handleSubmit(submit)}>{editing ? 'Save changes' : 'Add contact'}</button></>}>
      <form className="grid sm:grid-cols-2 gap-x-3 gap-y-3" onSubmit={handleSubmit(submit)}>
        <Sec>Basic info</Sec>
        <Field label="First name"><In icon={User} placeholder="Jane" {...register('firstName')} /></Field>
        <Field label="Last name"><In icon={User} placeholder="Doe" {...register('lastName')} /></Field>
        <div className="sm:col-span-2"><Field label="Email *" error={errors.email?.message}><In icon={Mail} type="email" placeholder="jane@mailconnect.com" {...register('email')} /></Field></div>
        <Sec>Details</Sec>
        <Field label="Company"><In icon={Building2} placeholder="Company name" {...register('company')} /></Field>
        <Field label="Phone"><In icon={Phone} placeholder="+1 555 000 0000" {...register('phone')} /></Field>
        <Field label="Country"><In icon={Globe2} placeholder="United States" {...register('country')} /></Field>
        <Field label="Tags"><In icon={Tag} placeholder="vip, newsletter" {...register('tags')} /></Field>
        <div className="sm:col-span-2"><Field label="Time zone" hint="Used for recipient-local-time campaigns. Leave empty to use the campaign fallback."><TimeZoneSelect value={tz} onChange={setTz} allowEmpty emptyLabel="Not set (use campaign fallback)" /></Field></div>
        <Sec>Lists &amp; consent</Sec>
        <div className="sm:col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {lists.length === 0 && <span className="text-xs text-muted">No lists yet. Create one under Contact Lists.</span>}
            {lists.map((l) => (
              <button type="button" key={l._id} onClick={() => setListIds((x) => (x.includes(l._id) ? x.filter((y) => y !== l._id) : [...x, l._id]))}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${listIds.includes(l._id) ? 'border-blue-400/60 bg-blue-500/15 text-blue-300' : 'border-line text-muted hover:bg-white/5'}`}>{l.name}</button>
            ))}
          </div>
        </div>
        <label className="sm:col-span-2 flex items-start gap-3 rounded-xl border border-line bg-white/[.03] p-3 cursor-pointer">
          <ShieldCheck size={18} className="mt-0.5 text-teal-400 shrink-0" />
          <span className="flex-1 text-[12.5px] text-muted leading-snug"><b className="text-ink font-medium">Marketing consent.</b> This person agreed to receive marketing emails. Contacts without recorded consent are never included in campaigns.</span>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-blue-600" {...register('consentGranted')} />
        </label>
      </form>
    </Modal>
  );
}
