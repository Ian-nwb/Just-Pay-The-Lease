import React, { useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { tenantApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export const AdvancePaymentModal = ({ isOpen, onClose, onInvoiceCreated = () => {}, tenant, unit, payments = [] }) => {
  const toast = useToast();
  const [months, setMonths] = useState('1');
  const [busy, setBusy] = useState(false);
  if (!isOpen) return null;
  const monthlyRent = Number(tenant?.monthlyRent || unit?.monthlyRent || 0);
  const parkingFee = Boolean(tenant?.hasParking ?? unit?.hasParking) ? Number(tenant?.parkingFee ?? unit?.parkingFee ?? 0) : 0;
  const monthlyTotal = monthlyRent + parkingFee + 45;
  const latestDueDate = payments.reduce((latest, payment) => {
    if (payment?.status === 'draft' || (payment?.isAdvancePayment && payment?.status !== 'paid' && !payment?.submittedAt)) return latest;
    const due = payment?.dueDate ? new Date(payment.dueDate) : null;
    return due && !Number.isNaN(due.getTime()) && (!latest || due > latest) ? due : latest;
  }, null);
  const firstMonth = latestDueDate ? new Date(latestDueDate.getFullYear(), latestDueDate.getMonth() + 1, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const lastMonth = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + Number(months) - 1, 1);
  const monthLabel = (date) => date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const submit = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      const response = await tenantApi.createAdvanceRentInvoice(Number(months));
      onInvoiceCreated(response?.data);
      onClose();
    } catch (error) { toast.error(error.message || 'Could not create an advance rent invoice'); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="advance-rent-title" className="card w-full max-w-md space-y-4 p-6">
      <div className="flex items-start justify-between"><div><CalendarPlus className="mb-2 text-indigo-500" /><h2 id="advance-rent-title" className="title-section">Pay Rent in Advance</h2><p className="mt-1 text-sm text-slate-500">Choose the number of months to prepare. Nothing is sent to your landlord unless you submit a receipt or report an onsite payment.</p></div><button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon"><X size={18} /></button></div>
      <label className="label">Months (1–12)<select min="1" max="12" required value={months} onChange={(event) => setMonths(event.target.value)} className="input mt-1 w-full">{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} month{index ? 's' : ''}</option>)}</select></label>
      <div className="card-inset p-3"><p className="text-xs text-slate-500">Estimated total for {months} month{Number(months) === 1 ? '' : 's'}</p><p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">₱{(monthlyTotal * Number(months)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Coverage: {monthLabel(firstMonth)}{Number(months) > 1 ? ` – ${monthLabel(lastMonth)}` : ''}</p><p className="mt-1 text-[11px] text-slate-500">Final invoice amount and coverage are confirmed by the server.</p></div>
      <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Continue opens your payment form. Your landlord will only see the advance payment after you submit transfer proof or notify them about an onsite payment.</p>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button><button disabled={busy} className="btn btn-brand">{busy ? 'Preparing payment…' : 'Continue to payment'}</button></div>
    </form>
  </div>;
};
