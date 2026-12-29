import React, { useCallback, useEffect, useState } from 'react';
import { Building, CalendarClock, LandPlot, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { landApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { LeaseBadge, LeaseFacts } from './LeaseFacts';
import { BillDetail, BillList } from './LandBills';
import { LandPermits } from './LandPermits';
import { LandDocuments, SignDialog, toSign } from './LandDocuments';
import { InquiryDetail, InquiryForm, InquiryList } from './LandInquiries';
import { ListingForm } from './LandListingForm';
import { LandLeaseNote } from './LandLeaseNote';
import { LandLogins } from './LandLogins';
import { BusinessForm, DepositForm, EndLeaseForm, LeaseForm, ParcelForm, SiteForm } from './LandForms';
import { LISTING_TYPES, UTILITIES, ZONING, day, isOpenLease, permitName, peso, sqm, tin } from './landFormat';

const VIEWS = [['sites', 'Sites'], ['inquiries', 'Inquiries'], ['leases', 'Leases'], ['bills', 'Bills'], ['companies', 'Companies']];
const KEY_DATES = { lease_start: 'Lease starts', rent_increase: 'Rent increases', renewal_notice: 'Renewal notice due', lease_end: 'Lease ends', permit_expiry: 'Permit expires', deposit_return: 'Deposit to settle' };

const Empty = ({ icon: Icon, title, children, action }) => (
  <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
    <Icon className="h-6 w-6 text-ink-muted" />
    <div><h3 className="title-card">{title}</h3><p className="mt-1 max-w-sm text-sm text-ink-muted">{children}</p></div>
    {action}
  </div>
);

export const LandTab = () => {
  const toast = useToast();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState(() => (new URLSearchParams(window.location.search).get('view') === 'inquiries' ? 'inquiries' : 'sites'));
  const [dialog, setDialog] = useState(null); // { type, ...props }
  const [signing, setSigning] = useState(null);
  const [confirming, setConfirming] = useState(null); // { title, description, confirmText, run, success }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await landApi.getPortfolio();
      setData(response.data);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load your land.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const close = () => setDialog(null);
  const saved = async (message) => { await load(); close(); toast.success(message); };
  const confirm = async () => {
    setBusy(true);
    try {
      await confirming.run();
      await load();
      close();
      toast.success(confirming.success);
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };

  if (!data) {
    return error
      ? <Empty icon={LandPlot} title="Couldn’t load your land" action={<button type="button" onClick={load} className="btn btn-secondary">Try again</button>}>{error}</Empty>
      : <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading your land…</p>;
  }

  const { summary, sites, leases, businesses } = data;
  const hasParcels = sites.some((site) => site.parcels.length);
  const openLeases = leases.filter(isOpenLease);
  const percent = summary.totalSqm ? Math.round((summary.leasedSqm / summary.totalSqm) * 100) : 0;
  const detail = dialog?.type === 'detail' ? leases.find((lease) => lease.id === dialog.leaseId) : null;

  const openInquiry = dialog?.type === 'inquiry' ? data.inquiries.find((inquiry) => inquiry.id === dialog.inquiryId) : null;
  const leaseInquiry = async (inquiry, businessId) => {
    await load();
    const offer = Object.fromEntries(Object.entries(inquiry.offer || {}).filter(([, value]) => value !== null));
    setDialog({ type: 'lease', prefill: { ...offer, parcelId: inquiry.parcelId, businessId, permittedUse: inquiry.intendedUse, inquiryId: inquiry.id } });
  };
  const listingSite = dialog?.type === 'listing' && sites.find((site) => site.parcels.some((parcel) => parcel.id === dialog.parcelId));
  const openBill = dialog?.type === 'bill' ? data.bills.find((bill) => bill.id === dialog.billId) : null;
  const billLease = openBill && leases.find((lease) => lease.id === openBill.leaseId);

  const addButton = {
    sites: <button type="button" onClick={() => setDialog({ type: 'site' })} className="btn btn-primary"><Plus className="h-4 w-4" />Add site</button>,
    inquiries: hasParcels && <button type="button" onClick={() => setDialog({ type: 'new-inquiry' })} className="btn btn-primary"><Plus className="h-4 w-4" />Add inquiry</button>,
    leases: hasParcels && <button type="button" onClick={() => setDialog({ type: 'lease' })} className="btn btn-primary"><Plus className="h-4 w-4" />New lease</button>,
    companies: <button type="button" onClick={() => setDialog({ type: 'business' })} className="btn btn-primary"><Plus className="h-4 w-4" />Add company</button>,
  }[view];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="title-page">Land</h1><p className="mt-1 text-sm text-ink-muted">Lots you own and lease to businesses.</p></div>
        {addButton}
      </header>
      <LandLeaseNote />
      {error && <p role="alert" className="rounded-lg border border-warning-line bg-warning-bg px-4 py-3 text-sm text-warning-ink">Couldn’t refresh: {error}</p>}

      {toSign(data.documents, 'owner').length > 0 && (
        <section className="card p-4">
          <h2 className="title-card">Waiting for your signature</h2>
          <ul className="mt-2 divide-y divide-line text-sm">
            {toSign(data.documents, 'owner').map((doc) => <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium text-ink-strong">{doc.name}</span> · {leases.find((lease) => lease.id === doc.leaseId)?.businessName}</span><button type="button" onClick={() => setSigning(doc)} className="btn btn-primary btn-sm">Sign</button></li>)}
          </ul>
        </section>
      )}

      {sites.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Monthly rent', peso(summary.monthlyRent), `${summary.activeLeases} active ${summary.activeLeases === 1 ? 'lease' : 'leases'}, before taxes`],
            ['Unpaid', peso(summary.outstanding), summary.overdueCount ? `${peso(summary.overdue)} overdue` : 'Nothing overdue'],
            ['Leased area', sqm(summary.leasedSqm), `${percent}% of your land`],
            ['Not leased', sqm(summary.totalSqm - summary.leasedSqm), `Across ${sites.length} ${sites.length === 1 ? 'site' : 'sites'}`],
          ].map(([label, value, note]) => (
            <div key={label} className="card p-4">
              <dt className="text-sm text-ink-muted">{label}</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums text-ink-strong">{value}</dd>
              <dd className="text-xs text-ink-muted">{note}</dd>
            </div>
          ))}
        </dl>
      )}

      {data.keyDates.length > 0 && (
        <section className="card p-4">
          <h2 className="title-card flex items-center gap-2"><CalendarClock className="h-4 w-4 text-ink-muted" />Coming up</h2>
          <ul className="mt-2 divide-y divide-line">
            {data.keyDates.map((item) => {
              const lease = leases.find((l) => l.id === item.leaseId);
              return (
                <li key={`${item.permitId || item.leaseId}-${item.type}`}>
                  <button type="button" onClick={() => setDialog({ type: 'detail', leaseId: item.leaseId })} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-left text-sm hover:text-ink-strong">
                    <span><span className="font-medium text-ink-strong">{item.type === 'permit_expiry' && item.date < data.today ? 'Permit expired' : KEY_DATES[item.type]}</span>{item.permitId && `: ${permitName({ type: item.permitType, name: item.name })}`}{item.type === 'rent_increase' && ` to ${peso(item.amount)} a month`}{item.type === 'deposit_return' && `: ${peso(item.amount)}`} · {lease.businessName}, {lease.parcelLabel}</span>
                    <span className="tabular-nums text-ink-muted">{day(item.date)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="segmented" role="group" aria-label="Land view">
        {VIEWS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`tab ${view === key ? 'is-active' : ''}`}>{label}{key === 'inquiries' && summary.newInquiries > 0 && ` (${summary.newInquiries} new)`}</button>
        ))}
      </div>

      {view === 'sites' && (sites.length === 0
        ? <Empty icon={LandPlot} title="Add your first site">Start with one titled lot. You can then split it into parcels and lease each one to a different business.</Empty>
        : <div className="grid gap-4 xl:grid-cols-2">{sites.map((site) => (
          <SiteCard
            key={site.id}
            site={site}
            documentCount={data.documents.filter((doc) => doc.siteId === site.id && !doc.leaseId).length}
            leases={openLeases}
            open={setDialog}
            onRemoveSite={() => setConfirming({ title: `Remove ${site.name}?`, description: 'Its parcels are removed too. Past leases stay in your records.', confirmText: 'Remove site', run: () => landApi.removeSite(site.id), success: 'Site removed.' })}
            onRemoveParcel={(parcel) => setConfirming({ title: `Remove ${parcel.label}?`, description: 'Its area becomes free to split again. Past leases stay in your records.', confirmText: 'Remove parcel', run: () => landApi.removeParcel(parcel.id), success: 'Parcel removed.' })}
            onUnmarkSold={(parcel) => setConfirming({ title: `Unmark ${parcel.label} as sold?`, description: 'The parcel will become available to list or lease again.', confirmText: 'Unmark sold', run: () => landApi.unmarkParcelSold(parcel.id), success: `${parcel.label} is available again.` })}
          />
        ))}</div>)}

      {view === 'inquiries' && <InquiryList inquiries={data.inquiries} onOpen={(inquiryId) => setDialog({ type: 'inquiry', inquiryId })} />}

      {view === 'leases' && (leases.length === 0
        ? <Empty icon={CalendarClock} title="No leases yet">{hasParcels ? 'Create a lease to see its rent increases and key dates here.' : 'Add a site and split it into parcels first. Then you can lease a parcel to a business.'}</Empty>
        : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line bg-surface-sunken text-left text-ink-muted">
                <tr>{['Company', 'Parcel', 'Term', 'Rent now', 'Next bill', 'Status'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {leases.map((lease) => (
                  <tr key={lease.id}>
                    <td className="px-4 py-3"><button type="button" onClick={() => setDialog({ type: 'detail', leaseId: lease.id })} className="btn-link text-left">{lease.businessName}</button></td>
                    <td className="px-4 py-3">{lease.parcelLabel}<span className="block text-xs text-ink-muted">{lease.siteName}</span></td>
                    <td className="whitespace-nowrap px-4 py-3">{day(lease.startDate)} – {day(lease.occupiedUntil)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{lease.state !== 'active' ? '—' : lease.currentMonthlyRent ? `${peso(lease.currentMonthlyRent)}/mo` : 'Rent-free'}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{lease.nextBill ? <>{peso(lease.nextBill.amount)}<span className="block text-xs text-ink-muted">{day(lease.nextBill.date)}</span></> : '—'}</td>
                    <td className="px-4 py-3"><LeaseBadge lease={lease} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {view === 'bills' && <BillList data={data} onOpen={(billId) => setDialog({ type: 'bill', billId })} />}

      {view === 'companies' && (businesses.length === 0
        ? <Empty icon={Building} title="No companies yet">Add the businesses that lease from you, with their contact person and tax details.</Empty>
        : (
          <ul className="grid gap-3 md:grid-cols-2">
            {businesses.map((business) => {
              const count = openLeases.filter((lease) => lease.businessId === business.id).length;
              return (
                <li key={business.id} className="card flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1 text-sm">
                    <h3 className="title-card">{business.tradeName || business.legalName}</h3>
                    {business.tradeName && <p className="text-ink-muted">{business.legalName}</p>}
                    <p>{[business.industry, `${count} open ${count === 1 ? 'lease' : 'leases'}`].filter(Boolean).join(' · ')}</p>
                    <p className="break-words text-ink-muted">{[business.contactName, business.contactPhone, business.contactEmail].filter(Boolean).join(' · ')}</p>
                    {business.tin && <p className="text-ink-muted">TIN {tin(business.tin)}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={() => setDialog({ type: 'logins', business })} className="btn btn-secondary btn-sm">Logins ({data.logins.filter((login) => login.businessId === business.id).length})</button>
                  <button type="button" onClick={() => setDialog({ type: 'business', business })} aria-label={`Edit ${business.tradeName || business.legalName}`} className="btn btn-ghost btn-icon"><Pencil className="h-4 w-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        ))}

      {dialog?.type === 'site' && <SiteForm site={dialog.site} onClose={close} onSaved={saved} />}
      {dialog?.type === 'documents' && (
        <LandDialog wide title="Site documents" description={dialog.site.name} onClose={close}>
          <LandDocuments siteId={dialog.site.id} documents={data.documents.filter((doc) => doc.siteId === dialog.site.id && !doc.leaseId)} reload={load} />
        </LandDialog>
      )}
      {dialog?.type === 'parcel' && <ParcelForm site={dialog.site} parcel={dialog.parcel} onClose={close} onSaved={saved} />}
      {dialog?.type === 'business' && <BusinessForm business={dialog.business} onClose={close} onSaved={saved} />}
      {dialog?.type === 'lease' && <LeaseForm lease={dialog.lease} parcelId={dialog.parcelId} prefill={dialog.prefill} sites={sites} businesses={businesses} onCompanyAdded={load} onClose={close} onSaved={saved} />}
      {dialog?.type === 'end' && <EndLeaseForm lease={dialog.lease} onClose={close} onSaved={saved} />}
      {dialog?.type === 'new-inquiry' && <InquiryForm sites={sites} onClose={close} onSaved={saved} />}
      {listingSite && <ListingForm key={dialog.parcelId} site={listingSite} parcel={listingSite.parcels.find((parcel) => parcel.id === dialog.parcelId)} reload={load} onClose={close} onSaved={saved} />}
      {openInquiry && !confirming && (
        <InquiryDetail
          inquiry={openInquiry}
          canLease={sites.some((site) => site.parcels.some((parcel) => parcel.id === openInquiry.parcelId && !parcel.soldAt))}
          reload={load}
          onClose={close}
          onLease={(businessId) => leaseInquiry(openInquiry, businessId)}
          onMarkSold={() => {
            const site = sites.find((s) => s.parcels.some((p) => p.id === openInquiry.parcelId));
            const parcel = site?.parcels.find((p) => p.id === openInquiry.parcelId);
            if (parcel) setDialog({ type: 'sold', site, parcel, inquiry: openInquiry });
          }}
          onOpenLease={(leaseId) => setDialog({ type: 'detail', leaseId })}
          onDelete={() => setConfirming({ title: `Delete the inquiry from ${openInquiry.companyName}?`, description: 'Their contact details and your notes are deleted for good. A lease made from it stays.', confirmText: 'Delete inquiry', run: () => landApi.removeInquiry(openInquiry.id), success: 'Inquiry deleted.' })}
        />
      )}
      {dialog?.type === 'sold' && <SoldForm site={dialog.site} parcel={dialog.parcel} inquiry={dialog.inquiry} onClose={close} onSaved={saved} />}
      {openBill && (
        <BillDetail
          bill={openBill}
          lease={billLease}
          business={businesses.find((business) => business.id === billLease.businessId)}
          lessor={data.lessor}
          proof={data.proofs.find((proof) => proof.billId === openBill.id && proof.status === 'pending')}
          today={data.today}
          onClose={close}
          onSaved={saved}
          reload={load}
        />
      )}
      {dialog?.type === 'deposit' && <DepositForm lease={dialog.lease} today={data.today} onClose={close} onSaved={saved} />}
      {dialog?.type === 'logins' && !confirming && (
        <LandLogins
          key={data.logins.length}
          business={dialog.business}
          logins={data.logins.filter((login) => login.businessId === dialog.business.id)}
          onClose={close}
          onInvited={async (message) => { await load(); toast.success(message); }}
          onRemove={(login) => setConfirming({ title: `Remove ${login.name}’s login?`, description: 'They can no longer see this company’s leases and bills.', confirmText: 'Remove login', run: () => landApi.removeLogin(login.id), success: 'Login removed.' })}
        />
      )}
      {detail && !confirming && (
        <LeaseDetail
          lease={detail}
          permits={data.permits.filter((permit) => permit.leaseId === detail.id)}
          documents={data.documents.filter((doc) => doc.leaseId === detail.id)}
          onSign={setSigning}
          reload={load}
          onClose={close}
          onEdit={() => setDialog({ type: 'lease', lease: detail })}
          onDeposit={() => setDialog({ type: 'deposit', lease: detail })}
          onUndoDeposit={() => setConfirming({ title: 'Undo the deposit settlement?', description: 'The deposit goes back to “to settle”. This only changes your records.', confirmText: 'Undo', run: () => landApi.undoDepositReturn(detail.id), success: 'Deposit settlement undone.' })}
          onEnd={() => setDialog({ type: 'end', lease: detail })}
          onCancel={() => setConfirming({ title: 'Cancel this lease?', description: `${detail.businessName} on ${detail.parcelLabel} hasn’t started yet. The lease is deleted and the parcel is free again.`, confirmText: 'Cancel lease', run: () => landApi.cancelLease(detail.id), success: 'Lease cancelled.' })}
        />
      )}
      {signing && <SignDialog key={signing.id} document={signing} api={landApi} signerName={`${user?.firstName || ''} ${user?.lastName || ''}`.trim()} onClose={() => setSigning(null)} onSigned={async (message) => { await load(); setSigning(null); toast.success(message); }} />}
      <ConfirmationModal isOpen={Boolean(confirming)} onClose={() => setConfirming(null)} onConfirm={confirm} loading={busy} title={confirming?.title} description={confirming?.description} confirmText={confirming?.confirmText} cancelText="Go back" />
    </div>
  );
};

const SiteCard = ({ site, documentCount, leases, open, onRemoveSite, onRemoveParcel, onUnmarkSold }) => {
  const free = Math.round((site.areaSqm - site.allocatedSqm) * 100) / 100;
  const utilities = Object.entries(UTILITIES).filter(([key]) => site.utilities?.[key]).map(([, label]) => label);
  const leaseOn = (parcel, state) => leases.find((lease) => lease.parcelId === parcel.id && lease.state === state);
  return (
    <article className="card space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="title-card">{site.name}</h3>
          <p className="text-sm text-ink-muted">{[site.address, site.city, site.province].filter(Boolean).join(', ')}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => open({ type: 'documents', site })} className="btn btn-secondary btn-sm">Documents ({documentCount})</button>
          <button type="button" onClick={() => open({ type: 'site', site })} aria-label={`Edit ${site.name}`} className="btn btn-ghost btn-icon"><Pencil className="h-4 w-4" /></button>
          <button type="button" onClick={onRemoveSite} aria-label={`Remove ${site.name}`} className="btn btn-ghost btn-ghost-danger btn-icon"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-medium text-ink-strong">{sqm(site.areaSqm)}</span>
        <span>{ZONING[site.zoning]}</span>
        {site.roadFrontageM > 0 && <span>{site.roadFrontageM} m frontage</span>}
        {site.titleNumber && <span>Title {site.titleNumber}</span>}
        {utilities.length > 0 && <span>{utilities.join(', ')}</span>}
        {site.latitude != null && <a href={`https://www.google.com/maps/search/?api=1&query=${site.latitude},${site.longitude}`} target="_blank" rel="noreferrer" className="btn-link inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />Map</a>}
      </div>

      <ul className="divide-y divide-line rounded-lg border border-line">
        {site.parcels.map((parcel) => {
          const lease = leaseOn(parcel, 'active') || leaseOn(parcel, 'upcoming');
          const [typeLabel, typeBadge] = LISTING_TYPES[parcel.listing.listingType || 'rent'] || LISTING_TYPES.rent;
          return (
            <li key={parcel.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-ink-strong">
                  {parcel.label} <span className="font-normal text-ink-muted">· {sqm(parcel.areaSqm)}</span>
                  {parcel.soldAt && <span className="badge badge-success ml-2">Sold</span>}
                  {!parcel.soldAt && parcel.listing.published && <span className={`badge ${typeBadge} ml-2`}>{typeLabel}</span>}
                </p>
                {parcel.soldAt ? (
                  <p className="text-ink-muted">
                    Sold{parcel.buyerName ? ` to ${parcel.buyerName}` : ''}{parcel.soldPrice ? ` for ${peso(parcel.soldPrice)}` : ''} on {day(parcel.soldAt)}
                  </p>
                ) : lease ? (
                  <button type="button" onClick={() => open({ type: 'detail', leaseId: lease.id })} className="btn-link">{lease.businessName} · {lease.state === 'upcoming' ? `from ${day(lease.startDate)}` : `until ${day(lease.occupiedUntil)}`}</button>
                ) : (
                  <p className="text-ink-muted">{parcel.listing.published ? <a href={`/land/${parcel.id}`} target="_blank" rel="noreferrer" className="btn-link">Listed publicly</a> : 'Available, not listed'}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                {parcel.soldAt ? (
                  <button type="button" onClick={() => onUnmarkSold(parcel)} className="btn btn-secondary btn-sm">Unmark sold</button>
                ) : (
                  <>
                    {!lease && <button type="button" onClick={() => open({ type: 'listing', parcelId: parcel.id })} className="btn btn-secondary btn-sm">{parcel.listing.published ? 'Edit listing' : 'List it'}</button>}
                    {!lease && <button type="button" onClick={() => open({ type: 'lease', parcelId: parcel.id })} className="btn btn-secondary btn-sm">Lease it</button>}
                    {!lease && <button type="button" onClick={() => open({ type: 'sold', site, parcel })} className="btn btn-secondary btn-sm">Mark sold</button>}
                  </>
                )}
                <button type="button" onClick={() => open({ type: 'parcel', site, parcel })} aria-label={`Edit ${parcel.label}`} className="btn btn-ghost btn-sm btn-icon"><Pencil className="h-4 w-4" /></button>
                {!lease && <button type="button" onClick={() => onRemoveParcel(parcel)} aria-label={`Remove ${parcel.label}`} className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"><Trash2 className="h-4 w-4" /></button>}
              </div>
            </li>
          );
        })}
        <li className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-ink-muted">
          <span>{free > 0 ? `${sqm(free)} not split yet` : 'The whole lot is split into parcels'}</span>
          {free > 0 && <button type="button" onClick={() => open({ type: 'parcel', site })} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" />Add parcel</button>}
        </li>
      </ul>
    </article>
  );
};

const SoldForm = ({ site, parcel, inquiry, onClose, onSaved }) => {
  const form = useLandForm({
    buyerName: inquiry?.companyName || inquiry?.contactName || '',
    soldPrice: inquiry?.offer?.salePrice || (parcel.listing.salePriceBasis === 'per_sqm' && parcel.listing.salePrice ? Math.round(parcel.listing.salePrice * parcel.areaSqm) : parcel.listing.salePrice) || '',
  }, async (values) => {
    await landApi.markParcelSold(parcel.id, { ...values, ...(inquiry ? { inquiryId: inquiry.id } : {}) });
    await onSaved(`${parcel.label} marked as sold.`);
  });
  const { bind } = form;
  return (
    <LandDialog title={`Mark ${parcel.label} as sold`} description={`${site.name} · ${sqm(parcel.areaSqm)}`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <p className="text-sm text-ink-muted">This takes the public listing down and prevents new leases on this parcel. You can undo it later if needed.</p>
        <Field label="Buyer name (optional)" maxLength={200} {...bind('buyerName')} />
        <Field label="Final sale price (₱, optional)" type="number" min="1" step="0.01" {...bind('soldPrice')} />
        <FormFooter {...form} label="Mark as sold" onClose={onClose} />
      </form>
    </LandDialog>
  );
};

const LeaseDetail = ({ lease, permits, documents, onSign, reload, onClose, onEdit, onEnd, onCancel, onDeposit, onUndoDeposit }) => (
  <LandDialog wide title={lease.businessName} description={`${lease.parcelLabel}, ${lease.siteName}`} onClose={onClose}>
    <div className="space-y-5">
      <LeaseFacts lease={lease} />
      <LandDocuments leaseId={lease.id} documents={documents} reload={reload} onSign={onSign} />
      <LandPermits lease={lease} permits={permits} reload={reload} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4 empty:hidden">
        {!isOpenLease(lease) && lease.depositAmount > 0 && (lease.depositReturn
          ? <button type="button" onClick={onUndoDeposit} className="btn btn-danger-soft">Undo deposit settlement</button>
          : <button type="button" onClick={onDeposit} className="btn btn-primary">Settle deposit</button>)}
        {isOpenLease(lease) && !lease.terminatedOn && (
          <>
            {lease.state === 'upcoming'
              ? <button type="button" onClick={onCancel} className="btn btn-danger-soft">Cancel lease</button>
              : <button type="button" onClick={onEnd} className="btn btn-danger-soft">End early…</button>}
            <button type="button" onClick={onEdit} className="btn btn-secondary">Edit lease</button>
          </>
        )}
      </div>
    </div>
  </LandDialog>
);
