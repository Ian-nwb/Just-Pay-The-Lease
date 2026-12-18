import React, { useState } from 'react';
import { Download, ReceiptText } from 'lucide-react';
import { landApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { BillBadge, BillSheet, PaidFields } from './BillSheet';
import { FileButton } from './FileButton';
import { Field, FormFooter, useLandForm } from './LandDialog';
import { METHODS, day, peso } from './landFormat';

const FILTERS = [['unpaid', 'Unpaid'], ['paid', 'Paid'], ['all', 'All']];
const matches = { unpaid: (bill) => bill.balance > 0 || bill.refundDue > 0, paid: (bill) => bill.status === 'paid', all: () => true };

export const BillList = ({ data, onOpen }) => {
  const toast = useToast();
  const [filter, setFilter] = useState('unpaid');
  const { summary, bills, leases, proofs } = data;
  const toReview = new Set(proofs.filter((proof) => proof.status === 'pending').map((proof) => proof.billId));
  const shown = bills.filter(matches[filter]);

  const download = async () => {
    try {
      const { blob, filename } = await landApi.exportBills();
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: filename }).click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message || 'Could not download the bills.');
    }
  };

  if (!bills.length) {
    return (
      <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
        <ReceiptText className="h-6 w-6 text-ink-muted" />
        <div><h3 className="title-card">No bills yet</h3><p className="mt-1 max-w-sm text-sm text-ink-muted">Each lease’s bills appear here on their own, 14 days before they are due.</p></div>
      </div>
    );
  }
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          <span className="font-medium text-ink-strong">{peso(summary.outstanding)}</span> unpaid
          {summary.overdueCount > 0 && <> · <span className="font-medium text-danger-ink">{peso(summary.overdue)}</span> overdue</>}
          {' '}· {peso(summary.collectedThisMonth)} collected this month
          {summary.refundsDue > 0 && ` · ${peso(summary.refundsDue)} to refund`}
          {summary.missingInvoices > 0 && ` · ${summary.missingInvoices} without a BIR invoice number`}
          {summary.missingCertificates > 0 && ` · ${summary.missingCertificates} paid without a Form 2307`}
        </p>
        <button type="button" onClick={download} className="btn btn-secondary btn-sm"><Download className="h-3.5 w-3.5" />Download CSV</button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Filter bills">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`btn btn-sm ${filter === key ? 'btn-primary' : 'btn-secondary'}`}>{label}</button>
        ))}
      </div>
      {shown.length === 0 ? <p className="card p-6 text-center text-sm text-ink-muted">{filter === 'unpaid' ? 'Everything is paid.' : 'No bills here.'}</p> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line bg-surface-sunken text-left text-ink-muted">
              <tr>{['Company', 'Period', 'Due', 'Amount due', 'Balance', 'Status'].map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((bill) => {
                const lease = leases.find((l) => l.id === bill.leaseId);
                return (
                  <tr key={bill.id}>
                    <td className="px-4 py-3"><button type="button" onClick={() => onOpen(bill.id)} className="btn-link text-left">{lease.businessName}</button><span className="block text-xs text-ink-muted">{lease.parcelLabel}, {lease.siteName}</span></td>
                    <td className="whitespace-nowrap px-4 py-3">{day(bill.periodStart)} – {day(bill.periodEnd)}</td>
                    <td className="whitespace-nowrap px-4 py-3">{day(bill.dueDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{peso(bill.netDue)}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{bill.refundDue > 0 ? `Refund ${peso(bill.refundDue)}` : peso(bill.balance)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><BillBadge bill={bill} />{toReview.has(bill.id) && <span className="badge badge-warning ml-1">Payment to review</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const PaymentForm = ({ bill, today, onSaved }) => {
  const form = useLandForm({ amount: bill.balance, paidOn: today, method: 'bank_transfer', reference: '' }, async (values) => {
    await landApi.addBillPayment(bill.id, values);
    await onSaved('Payment recorded.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-4 border-t border-line pt-4">
      <h3 className="title-card">Record a payment</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount received (₱)" required type="number" min="0.01" max={bill.balance} step="0.01" {...form.bind('amount')} />
        <PaidFields form={form} today={today} dateLabel="Date received" />
      </div>
      <FormFooter {...form} label="Record payment" />
    </form>
  );
};

const RefundForm = ({ bill, today, onSaved }) => {
  const form = useLandForm({ paidOn: today, method: 'bank_transfer', reference: '' }, async (values) => {
    await landApi.recordRefund(bill.id, values);
    await onSaved('Refund recorded.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-4 border-t border-line pt-4">
      <h3 className="title-card">Refund {peso(bill.refundDue)} to the company</h3>
      <div className="grid gap-4 sm:grid-cols-2"><PaidFields form={form} today={today} dateLabel="Date refunded" /></div>
      <FormFooter {...form} label="Mark as refunded" />
    </form>
  );
};

const InvoiceForm = ({ bill, today, onSaved }) => {
  const form = useLandForm({ number: bill.invoiceNumber, date: bill.invoiceDate || (bill.dueDate < today ? bill.dueDate : today) }, async (values) => {
    await landApi.setBillInvoice(bill.id, values);
    await onSaved('Invoice number saved.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-3 border-t border-line pt-4">
      <div>
        <h3 className="title-card">Your BIR invoice</h3>
        <p className="text-ink-muted">Issue your own registered invoice when you bill, then note its number here. JPTL doesn’t issue BIR invoices.</p>
      </div>
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Invoice number" maxLength={60} {...form.bind('number')} />
        <Field label="Invoice date" type="date" {...form.bind('date')} />
        <button disabled={form.busy} className="btn btn-secondary">Save</button>
      </div>
      {form.error && <p role="alert" className="text-danger-ink">{form.error}</p>}
    </form>
  );
};

const ProofReview = ({ proof, onSaved }) => {
  const [rejecting, setRejecting] = useState(false);
  const form = useLandForm({ reason: '' }, async (values) => {
    await landApi.reviewProof(proof.id, rejecting ? { accept: false, reason: values.reason } : { accept: true });
    await onSaved(rejecting ? 'Payment rejected. The company was told why.' : 'Payment accepted and recorded.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-3 rounded-lg border border-warning-line bg-warning-bg p-4 text-warning-ink">
      <h3 className="font-semibold">The company says it paid {peso(proof.amount)}</h3>
      <p>{day(proof.paidOn)}, {METHODS[proof.method].toLowerCase()}{proof.reference && `, reference ${proof.reference}`}. Check your account before you accept.</p>
      {rejecting && <Field label="Why are you not accepting it?" required maxLength={300} {...form.bind('reason')} />}
      {form.error && <p role="alert" className="font-medium">{form.error}</p>}
      <div className="flex flex-wrap gap-2">
        {proof.hasReceipt && <FileButton load={() => landApi.getProofReceipt(proof.id)} />}
        <button type="button" onClick={() => setRejecting((value) => !value)} className="btn btn-secondary btn-sm">{rejecting ? 'Go back' : 'Don’t accept…'}</button>
        <button disabled={form.busy} className={`btn btn-sm ${rejecting ? 'btn-danger' : 'btn-primary'}`}>{rejecting ? 'Reject payment' : 'Accept payment'}</button>
      </div>
    </form>
  );
};

const CancelForm = ({ bill, onBack, onSaved }) => {
  const form = useLandForm({ reason: '' }, async (values) => {
    await landApi.cancelBill(bill.id, values);
    await onSaved('Bill cancelled.');
  });
  return (
    <form onSubmit={form.submit} className="space-y-4 border-t border-line pt-4">
      <Field label="Why are you cancelling this bill?" required maxLength={300} hint="You can create it again later with the lease’s current terms." {...form.bind('reason')} />
      <FormFooter {...form} danger label="Cancel bill" closeLabel="Go back" onClose={onBack} />
    </form>
  );
};

/** The statement with everything the owner can do about the bill. */
export const BillDetail = ({ bill, lease, business, lessor, proof, today, onClose, onSaved, reload }) => {
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const refresh = async (message) => { await reload(); toast.success(message); };
  const run = async (action, message) => {
    setBusy(true);
    try {
      await action();
      await refresh(message);
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const live = bill.status !== 'cancelled';

  return (
    <BillSheet bill={bill} lease={lease} business={business} lessor={lessor} onClose={onClose} onRemovePayment={(payment) => !busy && run(() => landApi.removeBillPayment(bill.id, payment.id), 'Payment removed.')}>
      <div className="space-y-5 print:hidden">
        {live && proof && <ProofReview key={proof.id} proof={proof} onSaved={refresh} />}
        {live && bill.withholding > 0 && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="checkbox" disabled={busy} checked={Boolean(bill.certificateReceivedOn)} onChange={(e) => run(() => landApi.setBillCertificate(bill.id, e.target.checked), 'Saved.')} />
            Form 2307 received{bill.certificateReceivedOn && ` on ${day(bill.certificateReceivedOn)}`}
          </label>
        )}
        {bill.refundDue > 0 && <RefundForm bill={bill} today={today} onSaved={refresh} />}
        {bill.balance > 0 && !cancelling && <PaymentForm key={bill.balance} bill={bill} today={today} onSaved={refresh} />}
        {live && !cancelling && <InvoiceForm bill={bill} today={today} onSaved={refresh} />}
        {live && cancelling && <CancelForm bill={bill} onBack={() => setCancelling(false)} onSaved={onSaved} />}
        <div className="flex justify-end">
          {!live && <button type="button" disabled={busy} onClick={() => run(() => landApi.reissueBill(bill.id), 'Bill created again.')} className="btn btn-secondary">Create this bill again</button>}
          {bill.refund && <button type="button" disabled={busy} onClick={() => run(() => landApi.undoRefund(bill.id), 'Refund undone.')} className="btn btn-danger-soft">Undo refund</button>}
          {live && !bill.payments.length && !cancelling && <button type="button" onClick={() => setCancelling(true)} className="btn btn-danger-soft">Cancel this bill…</button>}
        </div>
      </div>
    </BillSheet>
  );
};
