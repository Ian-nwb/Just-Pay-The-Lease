import React from 'react';
import { X, Phone, Clock, Building2 } from 'lucide-react';
import { shortRef } from '../../utils/ref';

const initials = (name = '') => name.split(' ').filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || '—';

/** The technician the landlord assigned to this ticket, from the ticket itself. */
export const TechnicianDetailModal = ({ isOpen, onClose, ticket }) => {
  if (!isOpen || !ticket) return null;

  const tech = ticket.assignedTechnician || {};
  const name = tech.name || 'Not assigned yet';
  const phone = tech.phone || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="technician-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="card-pop w-full max-w-md p-6"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 id="technician-dialog-title" className="text-lg font-semibold text-ink-strong">Assigned technician</h2>
            <p className="mt-0.5 text-sm text-ink-muted">{ticket.title} · {shortRef(ticket.id)}</p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="mt-5 flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line bg-surface-hover text-sm font-semibold text-ink-strong">
            {initials(tech.name)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink-strong">{name}</p>
            {tech.company && <p className="text-sm text-ink-muted">{tech.company}</p>}
          </div>
        </div>

        <dl className="mt-5 divide-y divide-line rounded-lg border border-line text-sm">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="flex items-center gap-2 text-ink-muted"><Clock className="h-4 w-4" /> Arrival</dt>
            <dd className="text-right font-medium text-ink-strong">{tech.eta || 'Your landlord will confirm a time'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="flex items-center gap-2 text-ink-muted"><Building2 className="h-4 w-4" /> Unit</dt>
            <dd className="text-right font-medium text-ink-strong">{[ticket.propertyName, ticket.unitLabel].filter(Boolean).join(' · ') || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <dt className="flex items-center gap-2 text-ink-muted"><Phone className="h-4 w-4" /> Phone</dt>
            <dd className="text-right font-medium text-ink-strong">{phone || '—'}</dd>
          </div>
        </dl>

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">Close</button>
          {phone && <a href={`tel:${phone.replace(/\s+/g, '')}`} className="btn btn-primary"><Phone className="h-4 w-4" /> Call</a>}
        </div>
      </section>
    </div>
  );
};
