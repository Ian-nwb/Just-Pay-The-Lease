import React from 'react';
import { Trash2 } from 'lucide-react';
import { landApi } from '../../services/api';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';

/** Who at the company can sign in to see its leases and send payments. */
export const LandLogins = ({ business, logins, onClose, onRemove, onInvited }) => {
  const [firstName, ...rest] = (business.contactName || '').split(' ');
  const form = useLandForm({ firstName: logins.length ? '' : firstName, lastName: logins.length ? '' : rest.join(' '), email: logins.length ? '' : business.contactEmail }, async (values) => {
    await landApi.inviteLogin(business.id, values);
    await onInvited('Invitation sent.');
  });
  return (
    <LandDialog title="Company logins" description={business.tradeName || business.legalName} onClose={onClose}>
      <div className="space-y-5">
        <p className="text-sm text-ink-muted">They see this company’s leases, bills and permits, and can send proof of payment. They don’t see your notes or other companies.</p>
        {logins.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line text-sm">
            {logins.map((login) => (
              <li key={login.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0"><p className="font-medium text-ink-strong">{login.name}</p><p className="break-all text-ink-muted">{login.email}</p></div>
                <button type="button" onClick={() => onRemove(login)} aria-label={`Remove login for ${login.name}`} className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={form.submit} className="space-y-4">
          <h3 className="title-card">Invite someone</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" required maxLength={80} {...form.bind('firstName')} />
            <Field label="Last name" required maxLength={80} {...form.bind('lastName')} />
            <Field label="Email" required type="email" maxLength={254} className="sm:col-span-2" hint="We’ll email them how to sign in." {...form.bind('email')} />
          </div>
          <FormFooter {...form} label="Send invitation" onClose={onClose} closeLabel="Close" />
        </form>
      </div>
    </LandDialog>
  );
};
