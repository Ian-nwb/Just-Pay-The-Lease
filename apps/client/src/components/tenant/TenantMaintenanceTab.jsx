import React, { useState } from 'react';
import { Plus, Clock, UserCheck, Star, Paperclip, Trash2 } from 'lucide-react';
import { TechnicianDetailModal } from './TechnicianDetailModal';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { useToast } from '../../context/ToastContext';
import { shortRef, humanize } from '../../utils/ref';

import { tenantApi } from '../../services/api';
const ENTRY_OPTIONS = [
  { value: 'must_be_present', label: 'Call first, I want to be there' },
  { value: 'ok_if_not_home', label: 'Can enter if I’m away, after confirming with me' },
  { value: 'custom', label: 'Follow my note' },
];
const ENTRY_SHORT = {
  must_be_present: 'Call first, I want to be there',
  ok_if_not_home: 'Can enter if I’m away (visit confirmed first)',
  custom: 'Follow my note',
};
const CLOSED = ['resolved', 'closed', 'cancelled', 'rejected'];

/** Shows how the technician may enter, and lets the resident change it while the request is open. */
function EntryPermission({ ticket, onSaved }) {
  const toast = useToast();
  const id = ticket.id || ticket._id;
  const current = ticket.entryPreference || 'must_be_present';
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState(current);
  const [note, setNote] = useState(ticket.entryNote || '');
  const [saving, setSaving] = useState(false);
  const open = !CLOSED.includes(ticket.status);

  const save = async () => {
    setSaving(true);
    try {
      const res = await tenantApi.updateTicketAccess(id, { entryPreference: choice, entryNote: choice === 'custom' ? note.trim() : '' });
      onSaved(id, { entryPreference: res.data.entryPreference, entryNote: res.data.entryNote });
      toast.success('Entry permission updated. Your landlord has been told.');
      setEditing(false);
    } catch (error) {
      toast.error(error.message || 'Could not update entry permission');
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`h-2 w-2 rounded-full ${current === 'ok_if_not_home' ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
        <span>Entry: <strong className="font-medium text-ink-strong">{ENTRY_SHORT[current] || ENTRY_SHORT.must_be_present}</strong></span>
        {current === 'custom' && ticket.entryNote && <span className="text-ink-muted">“{ticket.entryNote}”</span>}
        {open && (
          <button type="button" onClick={() => { setChoice(current); setNote(ticket.entryNote || ''); setEditing(true); }} className="font-medium text-info-text hover:underline">
            Change
          </button>
        )}
      </div>
    );
  }

  return (
    <fieldset className="w-full max-w-md space-y-2 rounded-lg border border-line p-3">
      <legend className="px-1 text-xs font-medium text-ink-strong">How may the technician enter?</legend>
      {ENTRY_OPTIONS.map((option) => (
        <label key={option.value} className="flex cursor-pointer items-start gap-2 text-sm text-ink">
          <input type="radio" name={`entry-${id}`} value={option.value} checked={choice === option.value} onChange={() => setChoice(option.value)} className="mt-1" />
          {option.label}
        </label>
      ))}
      {choice === 'custom' && (
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="e.g. Key is with the guard; text me 30 minutes before."
          aria-label="Entry note"
          className="w-full rounded-lg border px-3 py-2 text-sm"
        />
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">Cancel</button>
        <button type="button" disabled={saving || (choice === 'custom' && !note.trim())} onClick={save} className="btn btn-primary btn-sm">{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </fieldset>
  );
}

export const TenantMaintenanceTab = ({
  tickets = [],
  tenant,
  unit,
  onRequestRepairClick,
  onDeleteTicket,
  onTicketUpdated = () => {},
}) => {
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTechTicket, setSelectedTechTicket] = useState(null);
  const [ratings, setRatings] = useState({});
  const [deletingTicket, setDeletingTicket] = useState(null);

  const tenantTickets = Array.isArray(tickets) ? tickets : [];

  const filteredTickets = tenantTickets.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    return true;
  });

  const handleRate = (ticketId, starCount) => {
    setRatings((prev) => ({ ...prev, [ticketId]: starCount }));
  };

  const getStepIndex = (status) => {
    switch (status) {
      case 'submitted':   return 1;
      case 'in_progress': return 2;
      case 'resolved':    return 3;
      default:            return 1;
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-strong">Maintenance & Repairs</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Report a repair and follow it until it’s fixed.</p>
        </div>

        <button
          type="button"
          onClick={onRequestRepairClick}
          className="px-5 py-3 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-grotesk font-bold text-xs shadow-lg shadow-amber-600/20 flex items-center gap-2 btn-press shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Report Repair</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs overflow-x-auto w-fit">
        {['all', 'submitted', 'in_progress', 'resolved'].map((filter) => (
          <button
            key={filter}
            onClick={() => setStatusFilter(filter)}
            className={`px-3 py-1.5 rounded-xl font-mono text-xs capitalize btn-press transition-all ${
              statusFilter === filter
                ? 'bg-brand text-brand-ink font-bold shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {filter.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Tickets List */}
      <div className="space-y-6">
        {filteredTickets.length === 0 ? (
          <div className="p-12 text-center rounded-3xl apple-glass top-shade border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-mono">
            No service requests found for this filter.
          </div>
        ) : (
          filteredTickets.map((t) => {
            const currentStep = getStepIndex(t.status);
            const isResolved = t.status === 'resolved';

            return (
              <div
                key={t.id}
                className="p-6 rounded-3xl apple-glass top-shade border border-slate-200 dark:border-slate-800/80 space-y-6"
              >
                {/* Header info */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {shortRef(t.id)}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono border ${
                        t.priority === 'high'
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                      }`}>
                        {humanize(t.priority)} priority
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        Submitted {new Date(t.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold font-grotesk text-slate-900 dark:text-white">{t.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">{t.description}</p>
                    {t.photoUrls && t.photoUrls.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap pt-2">
                        {t.photoUrls.map((url, i) => (
                          <a
                            key={i}
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 w-16 h-16 block hover:opacity-80 transition-opacity shrink-0"
                          >
                            <img src={url} alt={`Evidence ${i + 1}`} className="w-full h-full object-cover" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start">
                    <span className={`px-3.5 py-1 rounded-full text-xs font-bold font-mono border ${
                      isResolved
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : t.status === 'in_progress'
                        ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    }`}>
                      {isResolved ? 'Completed' : t.status === 'in_progress' ? 'Technician assigned' : 'Waiting for review'}
                    </span>
                    {onDeleteTicket && (
                      <button
                        type="button"
                        onClick={() => setDeletingTicket(t)}
                        title="Delete ticket"
                        className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500 hover:border-rose-500/30 btn-press transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* ─── 4-STEP PROGRESS STEPPER ─── */}
                <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-surface-sunken/80 border border-slate-200/60 dark:border-slate-800/60 space-y-3">
                  <span className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold block">
                    Progress
                  </span>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
                    {[
                      { step: 1, label: 'Submitted' },
                      { step: 2, label: 'Dispatched' },
                      { step: 3, label: 'Resolved' },
                    ].map((s) => (
                      <div key={s.step} className="space-y-1">
                        <div className={`h-2 rounded-full transition-all ${
                          currentStep >= s.step
                            ? 'bg-indigo-600 dark:bg-indigo-400 shadow-sm'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`} />
                        <span className={`block font-semibold ${
                          currentStep >= s.step
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-400'
                        }`}>
                          {s.step}. {s.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Technician Card (If Dispatched or In Progress) */}
                {(t.status === 'in_progress' || t.assignedTechnician) && (
                  <div className="p-4 rounded-2xl bg-surface-sunken border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-surface-hover border border-line text-ink-strong flex items-center justify-center font-semibold text-xs shrink-0">
                        {t.assignedTechnician?.name ? t.assignedTechnician.name.split(' ').map(n => n[0]).join('').slice(0, 2) : 'TC'}
                      </div>
                      <div className="text-xs">
                        <strong className="text-slate-900 dark:text-white font-grotesk block text-sm">
                          {t.assignedTechnician?.name || 'Technician Assigned'}
                          {t.assignedTechnician?.company ? ` — ${t.assignedTechnician.company}` : ''}
                        </strong>
                        <span className="text-ink-soft flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" /> ETA: {t.assignedTechnician?.eta || 'Pending dispatch confirmation'}
                        </span>
                        {t.assignedTechnician?.phone && (
                          <span className="text-ink-muted text-xs block mt-0.5">
                            Direct: {t.assignedTechnician.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedTechTicket(t)}
                      className="btn btn-secondary btn-sm shrink-0 self-start sm:self-auto"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Technician details</span>
                    </button>
                  </div>
                )}

                {/* 5-Star Rating Sign-off (If Resolved) */}
                {isResolved && (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <strong className="text-emerald-700 dark:text-emerald-300 font-grotesk block text-sm">Rate Technician Service</strong>
                      <span className="text-slate-500 dark:text-slate-400">How was the repair for “{t.title}”?</span>
                    </div>

                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => handleRate(t.id, star)}
                          className="p-1 text-amber-400 hover:scale-115 transition-transform"
                        >
                          <Star className={`w-5 h-5 ${
                            (ratings[t.id] || 5) >= star ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                          }`} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Event History & Attachments */}
                <div className="pt-3 border-t border-line flex flex-wrap items-start justify-between gap-3 text-xs text-ink-muted">
                  <EntryPermission ticket={t} onSaved={onTicketUpdated} />

                  {t.attachments && t.attachments.length > 0 && (
                    <span className="flex items-center gap-1 text-indigo-400">
                      <Paperclip className="w-3.5 h-3.5" /> {t.attachments.length} Attachment(s)
                    </span>
                  )}
                </div>

              </div>
            );
          })
        )}
      </div>

      {/* MODAL */}
      <TechnicianDetailModal
        isOpen={Boolean(selectedTechTicket)}
        onClose={() => setSelectedTechTicket(null)}
        ticket={selectedTechTicket}
      />

      {/* Delete Ticket Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(deletingTicket)}
        onClose={() => setDeletingTicket(null)}
        onConfirm={() => {
          if (deletingTicket) {
            onDeleteTicket(deletingTicket.id || deletingTicket._id);
            toast.success(`Maintenance ticket "${deletingTicket.title || deletingTicket.id}" deleted.`);
            setDeletingTicket(null);
          }
        }}
        title="Delete Repair Ticket?"
        description={`Are you sure you want to delete repair ticket "${deletingTicket?.title || deletingTicket?.id}"? This will cancel the maintenance request.`}
        confirmText="Delete Ticket"
        variant="danger"
      />

    </div>
  );
};
