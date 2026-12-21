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
  // Who pays the chosen utility at the chosen property, unit by unit.
  const [setup, setSetup] = useState({ units: [], loading: false });
  const [edits, setEdits] = useState({});
  const loadSetup = async (propertyId = form.propertyId, utilityType = form.utilityType) => {
    if (!propertyId) { setSetup({ units: [], loading: false }); return; }
    setSetup((s) => ({ ...s, loading: true }));
    try {
      const res = await landlordApi.getUtilitySetup(propertyId, utilityType);
      setSetup({ units: res?.data?.units || [], loading: false });
      setEdits({});
    } catch (error) {
      setSetup({ units: [], loading: false });
      toast.error(error.message || 'Could not load the unit settings');
    }
  };
  useEffect(() => { loadSetup(); }, [form.propertyId, form.utilityType]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowValue = (unit) => ({ mode: unit.mode, monthlyShare: unit.mode === 'shared_actual' && !unit.monthlyShare ? 1 : unit.monthlyShare, ...edits[unit.unitId] });
  const saveUnit = (unit) => {
    const value = rowValue(unit);
    run(`unit-${unit.unitId}`, async () => {
      await landlordApi.setUnitUtilityMode(unit.unitId, { utilityType: form.utilityType, mode: value.mode, monthlyShare: value.monthlyShare });
      await loadSetup();
    }, `${unit.label} updated. Bills and rent invoices from now on use this setting.`);
  };
  const included = setup.units.filter((u) => u.mode === 'shared_actual' && u.occupied);
  const excluded = setup.units.filter((u) => !(u.mode === 'shared_actual' && u.occupied));
  const whyExcluded = (u) => (u.mode === 'own_meter' ? 'own meter' : u.mode === 'shared_fixed' ? 'fixed in rent' : u.mode === 'none' ? 'not billed' : 'vacant');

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
      <section className="card p-5 space-y-4">
        <div>
          <h3 className="font-bold">Who pays this utility</h3>
          <p className="text-sm text-slate-500">Set each unit once. Only units set to <b>Split from building bill</b> are charged when you post a bill below; units with their own meter or a fixed amount in rent are never touched.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">Property<select value={form.propertyId} onChange={(e) => setForm({ ...form, propertyId: e.target.value })} className={field}><option value="">Select a property</option>{propertyOptions}</select></label>
          <label className="label">Utility<select value={form.utilityType} onChange={(e) => setForm({ ...form, utilityType: e.target.value })} className={field}>{UTILITIES.map((u) => <option key={u} value={u}>{u.charAt(0).toUpperCase() + u.slice(1)}</option>)}</select></label>
        </div>
        {!form.propertyId ? null : setup.loading ? (
          <p className="text-sm text-slate-500">Loading units…</p>
        ) : setup.units.length === 0 ? (
          <p className="text-sm text-slate-500">This property has no units yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-2 pr-3 font-medium">Unit</th><th className="py-2 pr-3 font-medium">How it pays</th><th className="py-2 pr-3 font-medium">Share or amount</th><th className="py-2" /></tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {setup.units.map((unit) => {
                  const value = rowValue(unit);
                  const changed = value.mode !== unit.mode || Number(value.monthlyShare || 0) !== Number(unit.monthlyShare || 0) && value.mode !== 'own_meter' && value.mode !== 'none';
                  const setRow = (patch) => setEdits((all) => ({ ...all, [unit.unitId]: { ...value, ...patch } }));
                  return (
                    <tr key={unit.unitId}>
                      <td className="py-2 pr-3"><span className="font-medium">{unit.label}</span><span className="block text-xs text-slate-500">{unit.tenantName || 'Vacant'}</span></td>
                      <td className="py-2 pr-3">
                        <select value={value.mode} onChange={(e) => setRow({ mode: e.target.value, monthlyShare: e.target.value === 'shared_actual' ? 1 : e.target.value === 'shared_fixed' ? '' : 0 })} className="input w-full" aria-label={`How ${unit.label} pays`}>
                          <option value="shared_actual">Split from building bill</option>
                          <option value="shared_fixed">Fixed amount in rent</option>
                          <option value="own_meter">Own meter (pays separately)</option>
                          <option value="none">Not billed</option>
                        </select>
                      </td>
                      <td className="py-2 pr-3">
                        {value.mode === 'shared_actual' && <label className="flex items-center gap-2 text-xs text-slate-500"><input type="number" min="0" step="0.5" value={value.monthlyShare} onChange={(e) => setRow({ monthlyShare: e.target.value })} className="input w-20" aria-label={`${unit.label} share`} /> share{Number(value.monthlyShare) === 1 ? '' : 's'}</label>}
                        {value.mode === 'shared_fixed' && <label className="flex items-center gap-2 text-xs text-slate-500">₱<input type="number" min="0" step="0.01" value={value.monthlyShare} onChange={(e) => setRow({ monthlyShare: e.target.value })} className="input w-28" aria-label={`${unit.label} monthly amount`} /> a month</label>}
                        {(value.mode === 'own_meter' || value.mode === 'none') && <span className="text-xs text-slate-500">{value.mode === 'own_meter' ? 'Their bill is never touched here' : '—'}</span>}
                      </td>
                      <td className="py-2 text-right"><button type="button" disabled={!changed || busy === `unit-${unit.unitId}`} onClick={() => saveUnit(unit)} className="btn btn-secondary btn-sm">Save</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-5 space-y-3">
        <div>
          <h3 className="font-bold">Enter a building bill</h3>
          <p className="text-sm text-slate-500">{form.propertyId ? `For the ${form.utilityType} bill of the property chosen above.` : 'Choose a property above first.'}</p>
        </div>
        {form.propertyId && !setup.loading && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-900/40">
            {included.length ? <p><b>Split among {included.length}:</b> {included.map((u) => u.label).join(', ')}</p> : <p className="text-amber-700 dark:text-amber-300">No occupied unit is set to “Split from building bill”, so there is nobody to charge.</p>}
            {excluded.length > 0 && <p className="mt-1 text-slate-500"><b>Not charged:</b> {excluded.map((u) => `${u.label} (${whyExcluded(u)})`).join(', ')}</p>}
          </div>
        )}
        <form onSubmit={createDraft} className="grid gap-3 sm:grid-cols-3">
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
