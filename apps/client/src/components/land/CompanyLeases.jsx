import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { companyApi } from '../../services/api';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { LandLeaseNote } from './LandLeaseNote';
import { day, peso, sqm } from './landFormat';

const STATUS = { active: ['Active', 'badge-success'], upcoming: ['Upcoming', 'badge-info'], ended: ['Ended', 'badge-neutral'] };

const LeaseForm = ({ lease, onClose, onSaved }) => {
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState('');
  const form = useLandForm(lease || {}, async (values) => {
    await (lease ? companyApi.updateLease(lease.id, values) : companyApi.addLease(values));
    await onSaved(lease ? 'Lease updated.' : 'Lease added.');
  });
  const remove = async () => {
    if (!confirming) return setConfirming(true);
    try {
      await companyApi.removeLease(lease.id);
      return await onSaved('Lease deleted.');
    } catch (err) {
      setConfirming(false);
      return setRemoving(err.message || 'Could not delete the lease.');
    }
  };
  return (
    <LandDialog wide title={lease ? 'Edit lease' : 'Add a lease'} description="For land you lease from someone who isn’t on JPTL. Only you can see it." onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <LandLeaseNote />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location" required maxLength={300} placeholder="Lot, street, city" className="sm:col-span-2" {...form.bind('location')} />
          <Field label="Landowner" required maxLength={200} {...form.bind('landowner')} />
          <Field label="Landowner contact" maxLength={200} placeholder="Phone or email" {...form.bind('landownerContact')} />
          <Field label="Start date" type="date" required {...form.bind('startDate')} />
          <Field label="End date" type="date" required {...form.bind('endDate')} />
          <Field label="Monthly rent (₱)" type="number" min="0" step="0.01" {...form.bind('monthlyRent')} />
          <Field label="Area (sqm)" type="number" min="0.01" step="0.01" {...form.bind('areaSqm')} />
          <Field label="Notes" as="textarea" rows={3} maxLength={2000} className="sm:col-span-2" {...form.bind('notes')} />
        </div>
        {removing && <p role="alert" className="text-sm text-danger-ink">{removing}</p>}
        {lease && <button type="button" onClick={remove} className="btn btn-danger-soft btn-sm">{confirming ? 'Delete this lease for good?' : 'Delete lease'}</button>}
        <FormFooter {...form} label={lease ? 'Save lease' : 'Add lease'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};

/** Leases the company typed in itself. They have no bills or payments in JPTL. */
export const CompanyLeases = ({ leases, onSaved }) => {
  const [editing, setEditing] = useState(null); // a lease, or {} for a new one
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="title-card">Leases you added</h2><p className="text-sm text-ink-muted">Land you lease from owners who aren’t on JPTL. Bills aren’t created for these.</p></div>
        <button type="button" onClick={() => setEditing({})} className="btn btn-primary btn-sm"><Plus className="h-3.5 w-3.5" />Add a lease</button>
      </div>
      {leases.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {leases.map((lease) => (
            <li key={lease.id} className="card space-y-3 p-5 text-sm">
              <div className="flex items-start justify-between gap-3"><h3 className="title-card break-words">{lease.location}</h3><span className={`badge shrink-0 ${STATUS[lease.status][1]}`}>{STATUS[lease.status][0]}</span></div>
              <p>{day(lease.startDate)} – {day(lease.endDate)} · {lease.landowner}</p>
              <p className="text-ink-muted">{[lease.monthlyRent != null && `${peso(lease.monthlyRent)} a month`, lease.areaSqm && sqm(lease.areaSqm), lease.landownerContact].filter(Boolean).join(' · ')}</p>
              {lease.notes && <p className="whitespace-pre-line">{lease.notes}</p>}
              <button type="button" onClick={() => setEditing(lease)} aria-label={`Edit lease for ${lease.location}`} className="btn btn-secondary btn-sm">Edit</button>
            </li>
          ))}
        </ul>
      )}
      {editing && <LeaseForm lease={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={async (message) => { await onSaved(message); setEditing(null); }} />}
    </section>
  );
};
