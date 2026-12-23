import React, { useCallback, useEffect, useState } from 'react';
import { Bell, LogOut, Moon, Sun } from 'lucide-react';
import { HelpLink } from '../components/common/HelpLink';
import { AppBrand } from '../components/common/AppBrand';
import { MarketToggleButton } from '../components/common/MarketToggleButton';
import { SpaceSwitcher } from '../components/common/SpaceSwitcher';
import { RightNotificationSidebar } from '../components/dashboard/RightNotificationSidebar';
import { BillBadge, BillSheet, PaidFields } from '../components/land/BillSheet';
import { Field, FormFooter, LandDialog, useLandForm } from '../components/land/LandDialog';
import { CompanyLeases } from '../components/land/CompanyLeases';
import { LeaseBadge, LeaseFacts } from '../components/land/LeaseFacts';
import { FileButton } from '../components/land/FileButton';
import { DocumentRow, SignDialog, toSign } from '../components/land/LandDocuments';
import { METHODS, PERMIT_STATUS, day, permitName, peso } from '../components/land/landFormat';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../hooks/useTheme';
import { authApi, companyApi } from '../services/api';
import { IdentityVerification } from '../components/common/IdentityVerification';

const VIEWS = [['bills', 'Bills'], ['leases', 'Leases'], ['pay', 'How to pay'], ['account', 'Account']];
const PROOF_STATUS = { pending: ['Waiting for review', 'badge-warning'], accepted: ['Accepted', 'badge-success'], rejected: ['Not accepted', 'badge-danger'] };

const Note = ({ children }) => <p className="card p-6 text-center text-sm text-ink-muted">{children}</p>;

const ProofForm = ({ bill, today, onSent }) => {
  const [file, setFile] = useState(null);
  const form = useLandForm({ amount: bill.balance, paidOn: today, method: 'bank_transfer', reference: '' }, async (values) => {
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.append(key, value));
    if (file) body.append('receipt', file);
    await companyApi.sendProof(bill.id, body);
    await onSent('Sent. You’ll be notified when it’s reviewed.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-4 border-t border-line pt-4">
      <div><h3 className="title-card">Send proof of payment</h3><p className="text-ink-muted">Pay first, then send the details. The bill is updated once they’re accepted.</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount paid (₱)" required type="number" min="0.01" max={bill.balance} step="0.01" {...form.bind('amount')} />
        <PaidFields form={form} today={today} dateLabel="Date paid" />
        <Field label="Receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="sm:col-span-2" hint="PNG, JPG, WebP or PDF up to 8 MB. Optional if you enter a reference number." onChange={(event) => setFile(event.target.files[0] || null)} />
      </div>
      <FormFooter {...form} label="Send for review" />
    </form>
  );
};

const PasswordForm = () => {
  const toast = useToast();
  const form = useLandForm({ currentPassword: '', newPassword: '' }, async (values) => {
    await authApi.changePassword(values);
    form.reset();
    toast.success('Password changed.');
  });
  return (
    <form onSubmit={form.submit} className="card space-y-4 p-5">
      <h2 className="title-card">Change password</h2>
      <Field label="Current password" type="password" required autoComplete="current-password" {...form.bind('currentPassword')} />
      <Field label="New password" type="password" required minLength={8} autoComplete="new-password" hint="At least 8 characters, with a number" {...form.bind('newPassword')} />
      <FormFooter {...form} label="Change password" />
    </form>
  );
};

const CompanyForm = ({ business, lessorName, onSaved }) => {
  const form = useLandForm(business, async (values) => {
    await companyApi.updateCompany(business.id, values);
    await onSaved('Company details saved.');
  });
  return (
    <form onSubmit={form.submit} className="card space-y-4 p-5">
      <div><h2 className="title-card">{business.legalName}</h2><p className="text-sm text-ink-muted">{[business.tin && `TIN ${business.tin}`, business.registrationNumber && `SEC, DTI or CDA ${business.registrationNumber}`].filter(Boolean).join(' · ')}</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Trade or brand name" maxLength={200} {...form.bind('tradeName')} />
        <Field label="Industry" maxLength={120} {...form.bind('industry')} />
        <Field label="Contact person" required maxLength={120} {...form.bind('contactName')} />
        <Field label="Contact phone" type="tel" maxLength={40} {...form.bind('contactPhone')} />
        <Field label="Contact email" type="email" maxLength={254} {...form.bind('contactEmail')} />
        <Field label="Business address" maxLength={300} {...form.bind('address')} />
      </div>
      <p className="text-xs text-ink-muted">{lessorName} is told when you change these. To correct the registered name, TIN or registration number, ask {lessorName}, because they appear on your bills and contract.</p>
      <FormFooter {...form} label="Save company" />
    </form>
  );
};

const ProfileForm = ({ user, onSaved }) => {
  const form = useLandForm({ firstName: user.firstName, lastName: user.lastName, phone: user.phone }, async (values) => {
    await authApi.updateProfile(values);
    await onSaved('Your details were saved.', values);
  });
  return (
    <form onSubmit={form.submit} className="card space-y-4 p-5">
      <div><h2 className="title-card">Your details</h2><p className="text-sm text-ink-muted">Signed in as {user.email}</p></div>
      <Field label="First name" required maxLength={80} autoComplete="given-name" {...form.bind('firstName')} />
      <Field label="Last name" required maxLength={80} autoComplete="family-name" {...form.bind('lastName')} />
      <Field label="Phone" type="tel" maxLength={40} autoComplete="tel" {...form.bind('phone')} />
      <FormFooter {...form} label="Save your details" />
    </form>
  );
};

const PaymentOptions = ({ lessor }) => (
  <section className="card space-y-4 p-5">
    <div><h2 className="title-card">{lessor.name}</h2><p className="text-sm text-ink-muted">{[lessor.phone, lessor.email].filter(Boolean).join(' · ')}</p></div>
    {lessor.paymentOptions.length === 0 && <p className="text-sm text-ink-muted">No payment details were added yet. Ask {lessor.name} how to pay.</p>}
    <ul className="grid gap-4 sm:grid-cols-2">
      {lessor.paymentOptions.map((option) => (
        <li key={option.id} className="rounded-lg border border-line p-4 text-sm">
          <p className="font-medium text-ink-strong">{option.name}</p>
          {[option.provider, option.branch, option.accountHolder].filter(Boolean).map((line) => <p key={line}>{line}</p>)}
          {option.accountNumber && <p className="font-medium tabular-nums text-ink-strong">{option.accountNumber}</p>}
          {option.qrImageUrl && <img src={option.qrImageUrl} alt={`QR code for ${option.name}`} className="mt-3 w-48 rounded-lg border border-line bg-white" />}
          {option.instructions && <p className="mt-2 whitespace-pre-line text-ink-muted">{option.instructions}</p>}
        </li>
      ))}
    </ul>
  </section>
);

/** What a company that leases land sees: its bills, leases and permits, from every owner it leases from. */
export const CompanyPortalPage = ({ onNavigate = () => {} }) => {
  const { user, logout, updateUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState('bills');
  const [open, setOpen] = useState(null); // { bill: id } or { lease: id }
  const [signing, setSigning] = useState(null);
  const [saves, setSaves] = useState(0); // a new number gives the saved form fresh values
  const [showNotifications, setShowNotifications] = useState(false);

  const load = useCallback(async () => {
    try {
      setData((await companyApi.getPortal()).data);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load your leases.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const saved = async (message) => { await load(); setSaves((count) => count + 1); toast.success(message); };
  const signOut = async () => { await logout(); onNavigate('/login'); };
  const bill = data?.bills.find((item) => item.id === open?.bill);
  const lease = data?.leases.find((item) => item.id === (bill?.leaseId || open?.lease));
  const billProofs = bill ? data.proofs.filter((proof) => proof.billId === bill.id) : [];

  return (
    <div className="min-h-screen bg-app text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          {/* Phones have no room for the label next to the buttons */}
          <div className="shrink-0 max-sm:[&_.text-xs]:hidden"><AppBrand label="Company portal" /></div>
          <div className="flex items-center sm:gap-1">
            <HelpLink guide="company" compact className="btn btn-ghost btn-sm" />
            <button type="button" onClick={() => setShowNotifications(true)} aria-label="Notifications" className="btn btn-ghost btn-icon"><Bell className="h-4 w-4" /></button>
            <button type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} className="btn btn-ghost btn-icon">{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
            <SpaceSwitcher onNavigate={onNavigate} />
            <MarketToggleButton to="market" onNavigate={onNavigate} />
            <button type="button" onClick={signOut} aria-label="Sign out" className="btn btn-secondary btn-sm"><LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-4 py-3 text-sm text-danger-ink">{error} <button type="button" onClick={load} className="btn-link">Try again</button></p>}
        {!data && !error && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading your leases…</p>}
        {data && (
          <>
            <div>
              <h1 className="title-page">{data.businesses.map((b) => b.tradeName || b.legalName).join(', ') || `Hello, ${user?.firstName}`}</h1>
              <p className="mt-1 text-sm text-ink-muted">
                {data.summary.toPay > 0 ? <><span className="font-medium text-ink-strong">{peso(data.summary.toPay)}</span> to pay</> : 'Nothing to pay right now'}
                {data.summary.overdue > 0 && <> · <span className="font-medium text-danger-ink">{peso(data.summary.overdue)} overdue</span></>}
              </p>
            </div>
            {toSign(data.documents, 'company').length > 0 && (
              <section className="card p-4 text-sm">
                <h2 className="title-card">Waiting for your signature</h2>
                <ul className="mt-2 divide-y divide-line">{toSign(data.documents, 'company').map((doc) => <DocumentRow key={doc.id} document={doc} api={companyApi} party="company" onSign={setSigning} />)}</ul>
              </section>
            )}
            <div className="segmented" role="group" aria-label="Portal view">
              {VIEWS.map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`tab ${view === key ? 'is-active' : ''}`}>{label}</button>)}
            </div>

            {view === 'bills' && (data.bills.length === 0 ? <Note>No bills yet. They appear here 14 days before they’re due.</Note> : (
              <ul className="card divide-y divide-line">
                {data.bills.map((item) => {
                  const itemLease = data.leases.find((l) => l.id === item.leaseId);
                  const waiting = data.proofs.some((proof) => proof.billId === item.id && proof.status === 'pending');
                  return (
                    <li key={item.id}>
                      <button type="button" onClick={() => setOpen({ bill: item.id })} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-left text-sm hover:bg-surface-hover">
                        <span><span className="block font-medium text-ink-strong">{day(item.periodStart)} – {day(item.periodEnd)}</span><span className="text-ink-muted">{itemLease.parcelLabel}, {itemLease.siteName} · due {day(item.dueDate)}</span></span>
                        <span className="flex items-center gap-2">{waiting ? <span className="badge badge-warning">Waiting for review</span> : <BillBadge bill={item} />}<span className="font-medium tabular-nums text-ink-strong">{peso(item.balance || item.netDue)}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ))}

            {view === 'leases' && data.leases.length > 0 && (
              <ul className="grid gap-4 md:grid-cols-2">
                {data.leases.map((item) => (
                  <li key={item.id} className="card space-y-3 p-5 text-sm">
                    <div className="flex items-start justify-between gap-3"><div><h2 className="title-card">{item.parcelLabel}, {item.siteName}</h2><p className="text-ink-muted">{item.siteAddress}</p></div><LeaseBadge lease={item} /></div>
                    <p>{day(item.startDate)} – {day(item.occupiedUntil)} · {data.lessors.find((l) => l.id === item.lessorId)?.name}</p>
                    <ul className="space-y-1">
                      {data.permits.filter((permit) => permit.leaseId === item.id).map((permit) => (
                        <li key={permit.id} className="flex flex-wrap items-center gap-2">{permitName(permit)} <span className={`badge ${PERMIT_STATUS[permit.status][1]}`}>{PERMIT_STATUS[permit.status][0]}</span>{permit.expiresOn && <span className="text-ink-muted">{day(permit.expiresOn)}</span>}</li>
                      ))}
                    </ul>
                    <button type="button" onClick={() => setOpen({ lease: item.id })} className="btn btn-secondary btn-sm">View terms{data.documents.some((doc) => doc.leaseId === item.id) && ' and documents'}</button>
                  </li>
                ))}
              </ul>
            )}
            {view === 'leases' && <CompanyLeases leases={data.ownLeases} onSaved={saved} />}

            {view === 'pay' && (data.lessors.length === 0 ? <Note>No landowner on JPTL has leased land to you yet.</Note> : data.lessors.map((lessor) => <PaymentOptions key={lessor.id} lessor={lessor} />))}
            {view === 'account' && (
              <div className="space-y-4">
                {data.businesses.map((business) => <CompanyForm key={`${business.id}-${saves}`} business={business} lessorName={data.lessors.find((lessor) => lessor.id === business.lessorId)?.name || 'your landowner'} onSaved={saved} />)}
                <IdentityVerification />
                <div className="grid items-start gap-4 md:grid-cols-2">{user && <ProfileForm key={`user-${saves}`} user={user} onSaved={async (message, values) => { updateUser(values); await saved(message); }} />}<PasswordForm /></div>
              </div>
            )}
          </>
        )}
      </main>

      {bill && (
        <BillSheet bill={bill} lease={lease} business={data.businesses.find((b) => b.id === lease.businessId)} lessor={data.lessors.find((l) => l.id === lease.lessorId)} onClose={() => setOpen(null)}>
          <div className="space-y-5 print:hidden">
            {billProofs.length > 0 && (
              <ul className="divide-y divide-line rounded-lg border border-line">
                {billProofs.map((proof) => (
                  <li key={proof.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <div><p className="font-medium text-ink-strong">You sent {peso(proof.amount)} <span className={`badge ml-1 ${PROOF_STATUS[proof.status][1]}`}>{PROOF_STATUS[proof.status][0]}</span></p><p className="text-ink-muted">{[day(proof.paidOn), METHODS[proof.method], proof.reference].filter(Boolean).join(' · ')}</p>{proof.rejectReason && <p className="text-danger-ink">{proof.rejectReason}</p>}</div>
                    {proof.hasReceipt && <FileButton load={() => companyApi.getProofReceipt(proof.id)} />}
                  </li>
                ))}
              </ul>
            )}
            {bill.balance > 0 && !billProofs.some((proof) => proof.status === 'pending') && <ProofForm key={billProofs.length} bill={bill} today={data.today} onSent={async (message) => { await load(); toast.success(message); }} />}
          </div>
        </BillSheet>
      )}
      {!bill && lease && <LandDialog wide title={`${lease.parcelLabel}, ${lease.siteName}`} description={lease.siteAddress} onClose={() => setOpen(null)}><div className="space-y-5"><LeaseFacts lease={lease} />{data.documents.some((doc) => doc.leaseId === lease.id) && <section className="space-y-2 text-sm"><h3 className="title-card">Documents</h3><ul className="divide-y divide-line rounded-lg border border-line">{data.documents.filter((doc) => doc.leaseId === lease.id).map((doc) => <DocumentRow key={doc.id} document={doc} api={companyApi} party="company" onSign={setSigning} />)}</ul></section>}</div></LandDialog>}
      {signing && <SignDialog key={signing.id} document={signing} api={companyApi} signerName={`${user?.firstName || ''} ${user?.lastName || ''}`.trim()} onClose={() => setSigning(null)} onSigned={async (message) => { await load(); setSigning(null); toast.success(message); }} />}
      <RightNotificationSidebar isOpen={showNotifications} onClose={() => setShowNotifications(false)} onNavigate={() => { setView('bills'); load(); }} />
    </div>
  );
};
