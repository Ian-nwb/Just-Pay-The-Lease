import React, { useEffect, useState } from 'react';
import { useDialog } from '../../context/DialogContext';
import { landlordApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const UTILITIES = ['electricity', 'water', 'gas', 'internet', 'other'];
const peso = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const thisMonth = () => new Date().toISOString().slice(0, 7);
const field = 'input mt-1 w-full';

// Shared-meter utility billing: enter the real bill, review the split, then post one invoice per unit.
export const UtilityBillsTab = () => {
  const dialog = useDialog();
  const toast = useToast();
  const [properties, setProperties] = useState([]);
  const [bills, setBills] = useState([]);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ propertyId: '', utilityType: 'water', periodKey: thisMonth(), totalAmount: '', sourceReference: '', splitMethod: 'equal', dueDate: '' });
  const [modeForm, setModeForm] = useState({ propertyId: '', utilityType: 'water', chargeMode: 'actual_bill' });

  const load = async () => {
    const [p, b] = await Promise.all([landlordApi.getProperties(), landlordApi.getUtilityBills()]);
    const list = p?.data || p?.properties || [];
    setProperties(Array.isArray(list) ? list : []);
    setBills(b?.data || []);
  };
  useEffect(() => { load().catch((error) => toast.error(error.message || 'Could not load utility bills')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key, fn, success) => {
    setBusy(key);
    try { await fn(); if (success) toast.success(success); await load(); }
    catch (error) { toast.error(error.message || 'Something went wrong'); }
    finally { setBusy(''); }
  };

  const createDraft = (event) => {
    event.preventDefault();
    run('create', () => landlordApi.createUtilityBill({ ...form, totalAmount: Number(form.totalAmount) }), 'Draft created. Review the split, then post it.');
  };
  const adjust = async (bill, allocation) => {
    const amount = await dialog.prompt({ title: `New amount for ${allocation.unitLabel}`, label: 'Amount (₱)', inputType: 'number', defaultValue: String(allocation.amount ?? ''), required: true, confirmLabel: 'Next' });
    if (amount == null) return;
    const note = await dialog.prompt({ title: 'Reason for the adjustment', label: 'Reason', required: true, confirmLabel: 'Save adjustment' });
    if (!note) return;
    run(`adj-${allocation.id}`, () => landlordApi.adjustUtilityAllocation(bill.id, allocation.id, { amount: Number(amount), note }), 'Allocation updated.');
  };
  const voidBill = async (bill) => {
    const reason = await dialog.prompt({ title: 'Void this bill?', message: 'Tenants with posted invoices will see your reason.', label: 'Reason', required: true, confirmLabel: 'Void bill', danger: true });
    if (!reason) return;
    run(`void-${bill.id}`, () => landlordApi.voidUtilityBill(bill.id, reason), 'Bill voided.');
  };

  const propertyOptions = properties.map((p) => <option key={p._id || p.id} value={p._id || p.id}>{p.name}</option>);

  return (
    <div className="space-y-5">
      <section className="card p-5 space-y-3">
        <div>
          <h3 className="font-bold">How shared utilities are charged</h3>
          <p className="text-sm text-slate-500">"Fixed in rent" adds each unit's monthly share to its rent invoice. "Actual bill" charges units only from bills you post here, so the same utility is never charged both ways.</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); run('mode', async () => { const r = await landlordApi.setUtilityChargeMode(modeForm); toast.success(`${r?.data?.updated ?? 0} unit setting(s) updated.`); }); }} className="grid gap-3 sm:grid-cols-4 items-end">
          <label className="label">Property<select required value={modeForm.propertyId} onChange={(e) => setModeForm({ ...modeForm, propertyId: e.target.value })} className={field}><option value="">Select</option>{propertyOptions}</select></label>
          <label className="label">Utility<select value={modeForm.utilityType} onChange={(e) => setModeForm({ ...modeForm, utilityType: e.target.value })} className={field}>{UTILITIES.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
          <label className="label">Charge mode<select value={modeForm.chargeMode} onChange={(e) => setModeForm({ ...modeForm, chargeMode: e.target.value })} className={field}><option value="actual_bill">Actual bill</option><option value="fixed_in_rent">Fixed in rent</option></select></label>
          <button disabled={busy === 'mode'} className="btn btn-secondary">Apply</button>
        </form>
      </section>

      <section className="card p-5 space-y-3">
        <h3 className="font-bold">Enter a source bill</h3>
        <form onSubmit={createDraft} className="grid gap-3 sm:grid-cols-3">
          <label className="label">Property<select required value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })} className={field}><option value="">Select</option>{propertyOptions}</select></label>
          <label className="label">Utility<select value={form.utilityType} onChange={(e) => setForm({ ...form, utilityType: e.target.value })} className={field}>{UTILITIES.map((u) => <option key={u} value={u}>{u}</option>)}</select></label>
          <label className="label">Billing month<input required type="month" value={form.periodKey} onChange={(e) => setForm({ ...form, periodKey: e.target.value })} className={field} /></label>
          <label className="label">Bill total (₱)<input required type="number" min="0.01" step="0.01" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} className={field} /></label>
          <label className="label">Split<select value={form.splitMethod} onChange={(e) => setForm({ ...form, splitMethod: e.target.value })} className={field}><option value="equal">Equally between units</option><option value="by_share">By each unit's share setting</option></select></label>
          <label className="label">Due date<input required type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className={field} /></label>
          <label className="label sm:col-span-2">Bill / account reference<input maxLength={120} value={form.sourceReference} onChange={(e) => setForm({ ...form, sourceReference: e.target.value })} className={field} placeholder="e.g. Maynilad SOA 2026-11-0042" /></label>
          <div className="flex items-end"><button disabled={busy === 'create'} className="btn btn-primary w-full">Create draft</button></div>
        </form>
      </section>

      <section className="space-y-3">
        {bills.length === 0 && <p className="text-sm text-slate-500">No utility bills yet.</p>}
        {bills.map((bill) => (
          <article key={bill.id} className="card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <b className="capitalize">{bill.utilityType}</b> · {bill.periodName} · {bill.propertyName}
                <p className="text-xs text-slate-500">Total {peso(bill.totalAmount)} · allocated {peso(bill.allocatedAmount)} {bill.reconciled ? '· reconciled' : <span className="text-rose-600">· does not match total</span>}{bill.sourceReference ? ` · ref ${bill.sourceReference}` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${bill.status === 'posted' ? 'bg-emerald-500/10 text-emerald-600' : bill.status === 'void' ? 'bg-slate-500/10 text-slate-500' : 'bg-amber-500/10 text-amber-600'}`}>{bill.status}</span>
                {bill.status === 'draft' && <button disabled={!bill.reconciled || busy === `post-${bill.id}`} onClick={() => run(`post-${bill.id}`, () => landlordApi.postUtilityBill(bill.id), 'Bill posted. Tenants were notified.')} className="btn btn-primary btn-sm">Post invoices</button>}
                {bill.status !== 'void' && <button disabled={busy === `void-${bill.id}`} onClick={() => voidBill(bill)} className="btn btn-secondary btn-sm">Void</button>}
              </div>
            </div>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {bill.allocations.map((a) => (
                <li key={a.id} className="flex items-center justify-between py-1.5">
                  <span>{a.unitLabel}{bill.splitMethod === 'by_share' ? <span className="text-xs text-slate-500"> · share {a.weight}</span> : null}</span>
                  <span className="flex items-center gap-2">{peso(a.amount)}{a.paymentId && <span className="text-xs text-emerald-600">invoiced</span>}{bill.status === 'draft' && <button onClick={() => adjust(bill, a)} disabled={busy === `adj-${a.id}`} className="btn btn-secondary btn-sm">Adjust</button>}</span>
                </li>
              ))}
            </ul>
            {bill.voidReason && <p className="text-xs text-slate-500">Voided: {bill.voidReason}</p>}
          </article>
        ))}
      </section>
    </div>
  );
};
