import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import api from '../../services/api.js';
import { act } from '../../hooks/index.js';
import { Field, Modal } from '../common/ui.jsx';
import TimeZoneSelect from '../scheduler/TimeZoneSelect.jsx';
import { useState } from 'react';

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

  return (
    <Modal open onClose={onClose} title={editing ? 'Edit contact' : 'Add contact'} width="max-w-xl"
      footer={<><button className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={isSubmitting} onClick={handleSubmit(submit)}>{editing ? 'Save changes' : 'Add contact'}</button></>}>
      <form className="grid sm:grid-cols-2 gap-3" onSubmit={handleSubmit(submit)}>
        <Field label="First name"><input className="input" {...register('firstName')} /></Field>
        <Field label="Last name"><input className="input" {...register('lastName')} /></Field>
        <div className="sm:col-span-2"><Field label="Email *" error={errors.email?.message}><input className="input" type="email" {...register('email')} /></Field></div>
        <Field label="Company"><input className="input" {...register('company')} /></Field>
        <Field label="Phone"><input className="input" {...register('phone')} /></Field>
        <Field label="Country"><input className="input" {...register('country')} /></Field>
        <Field label="Tags" hint="Comma separated"><input className="input" {...register('tags')} /></Field>
        <div className="sm:col-span-2"><Field label="Time zone" hint="Used for “recipient local time” campaigns. Leave empty to use the campaign's fallback."><TimeZoneSelect value={tz} onChange={setTz} allowEmpty emptyLabel="Not set (use campaign fallback)" /></Field></div>
        <div className="sm:col-span-2"><Field label="Lists">
          <div className="flex flex-wrap gap-1.5">
            {lists.length === 0 && <span className="text-xs text-muted">No lists yet</span>}
            {lists.map((l) => (
              <button type="button" key={l._id} onClick={() => setListIds((s) => (s.includes(l._id) ? s.filter((x) => x !== l._id) : [...s, l._id]))}
                className={`rounded-full border px-2.5 py-1 text-xs ${listIds.includes(l._id) ? 'border-primary bg-primary-50 text-primary' : 'border-line text-muted hover:bg-slate-50'}`}>{l.name}</button>
            ))}
          </div>
        </Field></div>
        <label className="sm:col-span-2 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-[12px] text-amber-900">
          <input type="checkbox" className="mt-0.5" {...register('consentGranted')} />
          <span>This person has given consent to receive marketing emails from us. Contacts without recorded consent are <b>never</b> included in campaigns.</span>
        </label>
      </form>
    </Modal>
  );
}
