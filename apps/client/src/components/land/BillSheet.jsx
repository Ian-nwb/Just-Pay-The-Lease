import React from 'react';
import { createPortal } from 'react-dom';
import { Printer, Trash2 } from 'lucide-react';
import { LAND_LEASE_NOTE } from './LandLeaseNote';
import { Field, LandDialog } from './LandDialog';
import { BILL_STATUS, METHODS, day, peso, sqm, tin } from './landFormat';

export const BillBadge = ({ bill }) => {
  const [label, tone] = BILL_STATUS[bill.status];
  return <span className={`badge ${tone}`}>{label}</span>;
};

/** Date, method and reference: asked for every time money changes hands. */
export const PaidFields = ({ form, today, dateLabel }) => (
  <>
    <Field label={dateLabel} required type="date" max={today} {...form.bind('paidOn')} />
    <Field label="Paid by" as="select" {...form.bind('method')}>{Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Field>
    <Field label="Reference or check number" maxLength={120} {...form.bind('reference')} />
  </>
);

/**
 * The billing statement that owners and companies both see and print. `children` holds each
 * side's own actions. Rendered straight into <body>, so printing can hide the rest of the app.
 */
export const BillSheet = ({ bill, lease, business, lessor, onClose, onRemovePayment, children }) => {
  const lines = [
    [`Rent, ${day(bill.periodStart)} – ${day(bill.periodEnd)}`, peso(bill.rent)],
    bill.vat > 0 && [`VAT (${bill.vatPercent}%)`, peso(bill.vat)],
    bill.withholding > 0 && [`Less withholding tax (${bill.withholdingPercent}%)`, `−${peso(bill.withholding)}`],
    bill.creditAmount > 0 && ['Less credit, lease ended early', `−${peso(bill.creditAmount)}`],
  ].filter(Boolean);
  const total = 'flex justify-between gap-4 px-3 py-2 font-semibold text-ink-strong';

  return createPortal(
    <LandDialog wide printable title={`Billing statement ${bill.number}`} description={`Due ${day(bill.dueDate)}`} onClose={onClose}>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <BillBadge bill={bill} />
          <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-sm"><Printer className="h-3.5 w-3.5" />Print or save PDF</button>
        </div>
        {bill.status === 'cancelled' && <p className="rounded-lg border border-line bg-surface-sunken px-3 py-2">Cancelled: {bill.cancelReason}</p>}
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div><p className="text-ink-muted">From</p><p className="font-medium text-ink-strong">{lessor.name}</p><p>{lessor.email}</p></div>
          <div>
            <p className="text-ink-muted">Bill to</p><p className="font-medium text-ink-strong">{business.legalName}</p>
            {business.address && <p>{business.address}</p>}
            {business.tin && <p>TIN {tin(business.tin)}</p>}
            <p>{business.contactName}</p>
          </div>
        </div>
        <p>{lease.parcelLabel}, {lease.siteName} ({sqm(lease.billedAreaSqm)})</p>
        <dl className="divide-y divide-line rounded-lg border border-line tabular-nums">
          {lines.map(([label, value]) => <div key={label} className="flex justify-between gap-4 px-3 py-2"><dt>{label}</dt><dd className="whitespace-nowrap">{value}</dd></div>)}
          <div className={total}><dt>Amount due</dt><dd>{peso(bill.netDue)}</dd></div>
          {bill.payments.map((payment) => (
            <div key={payment.id} className="flex items-center justify-between gap-4 px-3 py-2">
              <dt>Paid {day(payment.paidOn)}, {METHODS[payment.method].toLowerCase()}{payment.reference && ` (${payment.reference})`}</dt>
              <dd className="flex items-center gap-1 whitespace-nowrap">−{peso(payment.amount)}
                {onRemovePayment && !bill.refund && <button type="button" onClick={() => onRemovePayment(payment)} aria-label={`Remove payment of ${peso(payment.amount)}`} className="btn btn-ghost btn-ghost-danger btn-sm btn-icon print:hidden"><Trash2 className="h-4 w-4" /></button>}
              </dd>
            </div>
          ))}
          {bill.refund && <div className="flex justify-between gap-4 px-3 py-2"><dt>Refunded {day(bill.refund.paidOn)}, {METHODS[bill.refund.method].toLowerCase()}{bill.refund.reference && ` (${bill.refund.reference})`}</dt><dd className="whitespace-nowrap">{peso(bill.refund.amount)}</dd></div>}
          {bill.payments.length > 0 && <div className={total}><dt>{bill.refundDue > 0 ? 'To refund' : 'Balance'}</dt><dd>{peso(bill.refundDue || bill.balance)}</dd></div>}
        </dl>
        {bill.invoiceNumber && <p>BIR invoice {bill.invoiceNumber}, {day(bill.invoiceDate)}</p>}
        <p className="text-xs text-ink-muted">
          {LAND_LEASE_NOTE} This is a billing statement, not a BIR invoice. <strong>THIS DOCUMENT IS NOT VALID FOR CLAIM OF INPUT TAX.</strong>
          {bill.withholding > 0 && ' Please send BIR Form 2307 for the tax withheld.'}
        </p>
        {children}
      </div>
    </LandDialog>,
    document.body,
  );
};
