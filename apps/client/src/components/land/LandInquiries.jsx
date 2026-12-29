import React, { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { landApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { INQUIRY_INTENTS, INQUIRY_STAGE, day, duration, peso } from './landFormat';

const StageBadge = ({ stage, intent }) => {
  const [label, cls] = stage === 'won' ? [intent === 'buy' ? 'Sold' : 'Leased', 'badge-success'] : INQUIRY_STAGE[stage];
  return <span className={`badge ${cls}`}>{label}</span>;
};
const IntentBadge = ({ intent }) => {
  const [label, cls] = INQUIRY_INTENTS[intent || 'rent'] || INQUIRY_INTENTS.rent;
  return <span className={`badge ${cls}`}>{label}</span>;
};
const sentOn = (timestamp) => new Date(timestamp).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' });
const offerText = (offer, intent) => (intent === 'buy'
  ? [offer.salePrice && peso(offer.salePrice), offer.paymentTerms].filter(Boolean).join(' · ')
  : [
    `${peso(offer.rentRate)} ${offer.rentBasis === 'per_sqm' ? 'per sqm a month' : 'a month'}`,
    offer.termMonths && duration(offer.termMonths),
    offer.startDate && `from ${day(offer.startDate)}`,
  ].filter(Boolean).join(', '));

const nextStep = (inquiry) => {
  if (inquiry.stage === 'visit') return `Visit on ${day(inquiry.visitOn)}`;
  if (inquiry.stage === 'offer' && inquiry.offer) return offerText(inquiry.offer, inquiry.intent);
  if (inquiry.stage === 'lost') return inquiry.lostReason;
  return inquiry.intendedUse;
};

const FILTERS = [['open', 'Open'], ['won', 'Won'], ['lost', 'Lost']];
const groupOf = (stage) => (stage === 'won' || stage === 'lost' ? stage : 'open');

export const InquiryList = ({ inquiries, onOpen }) => {
  const [filter, setFilter] = useState('open');
  const shown = inquiries.filter((inquiry) => groupOf(inquiry.stage) === filter);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter inquiries">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`btn btn-sm ${filter === key ? 'btn-primary' : 'btn-secondary'}`}>{label} ({inquiries.filter((inquiry) => groupOf(inquiry.stage) === key).length})</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <MessageSquare className="h-6 w-6 text-ink-muted" />
          <div><h3 className="title-card">{filter === 'open' ? 'No open inquiries' : 'Nothing here yet'}</h3><p className="mt-1 max-w-sm text-sm text-ink-muted">{filter === 'open' ? 'List a free parcel so buyers or companies can find it, or add one yourself after a call.' : 'Inquiries move here when they’re finished.'}</p></div>
        </div>
      ) : (
        <ul className="card divide-y divide-line">
          {shown.map((inquiry) => (
            <li key={inquiry.id}>
              <button type="button" onClick={() => onOpen(inquiry.id)} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-left text-sm hover:bg-surface-hover">
                <span className="min-w-0"><span className="block font-medium text-ink-strong">{inquiry.companyName}</span><span className="text-ink-muted">{inquiry.parcelLabel}, {inquiry.siteName} · {sentOn(inquiry.createdAt)}</span></span>
                <span className="flex flex-wrap items-center gap-2"><span className="text-ink-muted">{nextStep(inquiry)}</span><IntentBadge intent={inquiry.intent} /><StageBadge stage={inquiry.stage} intent={inquiry.intent} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** For companies or buyers that called or visited instead of using the public form. */
export const InquiryForm = ({ sites, onClose, onSaved }) => {
  const form = useLandForm({ parcelId: '', intent: 'rent' }, async (values) => {
    await landApi.createInquiry(values);
    await onSaved('Inquiry added.');
  });
  const { bind, values } = form;
  const isBuy = values.intent === 'buy';
  return (
    <LandDialog wide title="Add an inquiry" description="A buyer or company that called, messaged or visited." onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Parcel" as="select" required {...bind('parcelId')}>
            <option value="">Choose a parcel</option>
            {sites.map((site) => <optgroup key={site.id} label={site.name}>{site.parcels.map((parcel) => <option key={parcel.id} value={parcel.id}>{parcel.label}</option>)}</optgroup>)}
          </Field>
          <Field label="Inquiry type" as="select" {...bind('intent')}>
            <option value="rent">Rent / lease</option>
            <option value="buy">Buy (purchase)</option>
          </Field>
          <Field label={isBuy ? 'Company or buyer name (optional)' : 'Company or brand'} required={!isBuy} maxLength={200} {...bind('companyName')} />
          <Field label="Contact person" required maxLength={120} {...bind('contactName')} />
          <Field label="Email" type="email" maxLength={254} hint="Email or phone is needed" {...bind('email')} />
          <Field label="Phone" type="tel" maxLength={40} {...bind('phone')} />
          <Field label="Planned use" maxLength={300} className="sm:col-span-2" {...bind('intendedUse')} />
          <Field label="Details" as="textarea" rows={3} maxLength={2000} className="sm:col-span-2" {...bind('message')} />
        </div>
        <FormFooter {...form} label="Add inquiry" onClose={onClose} />
      </form>
    </LandDialog>
  );
};

const StageForm = ({ inquiry, onSaved }) => {
  const isBuy = inquiry.intent === 'buy';
  const form = useLandForm({ stage: inquiry.stage, visitOn: inquiry.visitOn, lostReason: inquiry.lostReason, rentBasis: 'per_sqm', ...inquiry.offer }, async ({ stage, visitOn, lostReason, ...offer }) => {
    await landApi.updateInquiry(inquiry.id, { stage, visitOn, lostReason, offer });
    await onSaved('Inquiry updated.');
  });
  const { bind, values } = form;
  return (
    <form onSubmit={form.submit} className="space-y-4 border-t border-line pt-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Stage" as="select" {...bind('stage')}>{Object.entries(INQUIRY_STAGE).filter(([key]) => key !== 'won').map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}</Field>
        {values.stage === 'visit' && <Field label="Visit date" type="date" required {...bind('visitOn')} />}
        {values.stage === 'lost' && <Field label="Why was it lost?" required maxLength={300} {...bind('lostReason')} />}
        {values.stage === 'offer' && (isBuy ? (
          <>
            <Field label="Purchase price offered (₱)" type="number" required min="1" step="0.01" {...bind('salePrice')} />
            <Field label="Payment terms" maxLength={300} placeholder="e.g. Cash, bank financing, 30% down" {...bind('paymentTerms')} />
          </>
        ) : (
          <>
            <Field label="Rent is" as="select" {...bind('rentBasis')}><option value="per_sqm">Per sqm, each month</option><option value="fixed">A fixed amount each month</option></Field>
            <Field label={values.rentBasis === 'per_sqm' ? 'Rent per sqm a month (₱)' : 'Monthly rent (₱)'} type="number" required min="0.01" step="0.01" {...bind('rentRate')} />
            <Field label="Term (months)" type="number" min="1" max="1188" step="1" {...bind('termMonths')} />
            <Field label="Start date" type="date" {...bind('startDate')} />
            <Field label="Rent increase a year (%)" type="number" min="0" max="50" step="0.01" {...bind('escalationPercent')} />
            <Field label="Rent-free months" type="number" min="0" step="1" {...bind('rentFreeMonths')} />
            <Field label="Deposit (₱)" type="number" min="0" step="0.01" {...bind('depositAmount')} />
          </>
        ))}
      </div>
      <FormFooter {...form} label="Save" />
    </form>
  );
};

const NoteForm = ({ inquiry, onSaved }) => {
  const form = useLandForm({ text: '' }, async (values) => {
    await landApi.addInquiryNote(inquiry.id, values);
    await onSaved('Note added.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-2">
      <div className="flex items-end gap-2">
        <Field label="Add a note" required maxLength={1000} className="flex-1" {...form.bind('text')} />
        <button disabled={form.busy} className="btn btn-secondary">Add</button>
      </div>
      {form.error && <p role="alert" className="text-sm text-danger-ink">{form.error}</p>}
    </form>
  );
};

export const InquiryDetail = ({ inquiry, canLease, reload, onClose, onLease, onMarkSold, onOpenLease, onDelete }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const isBuy = inquiry.intent === 'buy';
  const refresh = async (message) => { await reload(); toast.success(message); };
  const makeLease = async () => {
    setBusy(true);
    try {
      await onLease((await landApi.companyFromInquiry(inquiry.id)).data.businessId);
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
      setBusy(false);
    }
  };
  return (
    <LandDialog wide title={inquiry.companyName} description={`${inquiry.parcelLabel}, ${inquiry.siteName}`} onClose={onClose}>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center gap-2"><IntentBadge intent={inquiry.intent} /><StageBadge stage={inquiry.stage} intent={inquiry.intent} /><span className="text-ink-muted">{inquiry.source === 'listing' ? 'From your public listing' : 'Added by you'}, {sentOn(inquiry.createdAt)}</span></div>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div><dt className="text-ink-muted">Contact</dt><dd className="font-medium text-ink-strong">{inquiry.contactName}</dd></div>
          {inquiry.email && <div><dt className="text-ink-muted">Email</dt><dd className="break-all"><a className="btn-link" href={`mailto:${inquiry.email}`}>{inquiry.email}</a></dd></div>}
          {inquiry.phone && <div><dt className="text-ink-muted">Phone</dt><dd><a className="btn-link" href={`tel:${inquiry.phone}`}>{inquiry.phone}</a></dd></div>}
          {inquiry.intendedUse && <div><dt className="text-ink-muted">Planned use</dt><dd>{inquiry.intendedUse}</dd></div>}
          {inquiry.offer && <div><dt className="text-ink-muted">Offer</dt><dd>{offerText(inquiry.offer, inquiry.intent)}</dd></div>}
        </dl>
        {inquiry.message && <p className="whitespace-pre-line break-words rounded-lg border border-line bg-surface-sunken p-3">{inquiry.message}</p>}
        {inquiry.leaseId ? <button type="button" onClick={() => onOpenLease(inquiry.leaseId)} className="btn btn-secondary">Open the lease</button> : (inquiry.stage !== 'won' && <StageForm key={inquiry.stage} inquiry={inquiry} onSaved={refresh} />)}
        <section className="space-y-3 border-t border-line pt-4">
          <h3 className="title-card">Notes</h3>
          {inquiry.notes.length > 0 && <ul className="space-y-2">{inquiry.notes.map((note) => <li key={note.id}><p className="whitespace-pre-line break-words">{note.text}</p><p className="text-xs text-ink-muted">{sentOn(note.createdAt)}</p></li>)}</ul>}
          <NoteForm key={inquiry.notes.length} inquiry={inquiry} onSaved={refresh} />
        </section>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onDelete} className="btn btn-danger-soft">Delete inquiry</button>
          {!inquiry.leaseId && inquiry.stage !== 'lost' && inquiry.stage !== 'won' && canLease && (
            isBuy
              ? <button type="button" onClick={onMarkSold} className="btn btn-primary">Mark parcel sold</button>
              : <button type="button" disabled={busy} onClick={makeLease} className="btn btn-primary">Create lease</button>
          )}
        </div>
      </div>
    </LandDialog>
  );
};
