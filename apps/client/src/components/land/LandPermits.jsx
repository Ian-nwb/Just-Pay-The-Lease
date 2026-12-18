import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { landApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Field, FormFooter, useLandForm } from './LandDialog';
import { PERMITS, PERMIT_STATUS, day, permitName } from './landFormat';

const PermitForm = ({ permit, leaseId, onDone }) => {
  const form = useLandForm(permit || { type: 'business_permit' }, async (values) => {
    await (permit ? landApi.updatePermit(permit.id, values) : landApi.createPermit(leaseId, values));
    await onDone('Permit saved.');
  });
  const { bind, values } = form;
  return (
    <form onSubmit={form.submit} className="space-y-4 rounded-lg border border-line p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Permit" as="select" {...bind('type')}>{Object.entries(PERMITS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Field>
        {values.type === 'other' && <Field label="Permit name" required maxLength={120} {...bind('name')} />}
        <Field label="Permit number" maxLength={120} {...bind('reference')} />
        <Field label="Issued on" type="date" hint="Leave empty if the company still needs it" {...bind('issuedOn')} />
        <Field label="Expires on" type="date" min={values.issuedOn || undefined} {...bind('expiresOn')} />
      </div>
      <FormFooter {...form} label="Save permit" onClose={() => onDone()} />
    </form>
  );
};

export const LandPermits = ({ lease, permits, reload }) => {
  const toast = useToast();
  const [editing, setEditing] = useState(null); // 'new' or a permit id
  const done = async (message) => {
    if (message) { await reload(); toast.success(message); }
    setEditing(null);
  };
  const remove = async (permit) => {
    try {
      await landApi.removePermit(permit.id);
      await done('Permit removed.');
    } catch (err) {
      toast.error(err.message || 'Could not remove the permit.');
    }
  };
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="title-card">Permits and insurance</h3>
        {!editing && <button type="button" onClick={() => setEditing('new')} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" />Add permit</button>}
      </div>
      {permits.length === 0 && !editing && <p className="text-sm text-ink-muted">Add the permits this company needs. You’ll be reminded before they expire.</p>}
      {permits.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line text-sm">
          {permits.map((permit) => {
            const [label, tone] = PERMIT_STATUS[permit.status];
            if (editing === permit.id) return <li key={permit.id} className="p-2"><PermitForm permit={permit} onDone={done} /></li>;
            return (
              <li key={permit.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div>
                  <p className="font-medium text-ink-strong">{permitName(permit)} <span className={`badge ml-1 ${tone}`}>{label}</span></p>
                  <p className="text-ink-muted">{[permit.reference, permit.expiresOn ? `${permit.status === 'expired' ? 'Expired' : 'Expires'} ${day(permit.expiresOn)}` : permit.issuedOn && `Issued ${day(permit.issuedOn)}`].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setEditing(permit.id)} aria-label={`Edit ${permitName(permit)}`} className="btn btn-ghost btn-sm btn-icon"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => remove(permit)} aria-label={`Remove ${permitName(permit)}`} className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing === 'new' && <PermitForm leaseId={lease.id} onDone={done} />}
    </section>
  );
};
