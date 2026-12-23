import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { landlordApi } from '../../services/api';
import { formatPhp } from '../../utils/currency';
import { manilaToday } from '../../utils/monthMoney';
import { Field, FormFooter, LandDialog, useLandForm } from '../land/LandDialog';

const CATEGORIES = { repairs: 'Repairs', utilities: 'Utilities', salaries: 'Salaries', supplies: 'Supplies', taxes: 'Taxes and fees', insurance: 'Insurance', other: 'Other' };
const shortDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

/** This month's business expenses: add one, or remove one. `onChanged` reloads the list. */
export function ExpensesDialog({ expenses, onChanged, onClose }) {
  const today = manilaToday();
  const [removing, setRemoving] = useState('');
  const [error, setError] = useState('');
  const form = useLandForm({ description: '', category: 'repairs', amount: '', spentOn: today }, async (values) => {
    await landlordApi.addExpense(values);
    await onChanged();
    form.reset();
  });
  const remove = async (id) => {
    setError('');
    try { await landlordApi.removeExpense(id); await onChanged(); } catch (err) { setError(err.message || 'Could not delete. Please try again.'); } finally { setRemoving(''); }
  };

  return (
    <LandDialog title="Business expenses" description={`${formatPhp(expenses.total)} spent this month. Only you can see these.`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What was it for?" {...form.bind('description')} required maxLength={160} placeholder="Aircon repair, Unit 22-01" className="sm:col-span-2" />
          <Field label="Amount (₱)" {...form.bind('amount')} type="number" min="0.01" step="0.01" inputMode="decimal" required />
          <Field label="Date" {...form.bind('spentOn')} type="date" max={today} required />
          <Field label="Category" as="select" {...form.bind('category')} className="sm:col-span-2">
            {Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Field>
        </div>
        <FormFooter error={form.error} busy={form.busy} label="Add expense" />
      </form>

      <h3 className="title-card mt-6">This month</h3>
      <p className="mt-0.5 text-xs text-ink-muted">Utility bills you post in Rent Roll are added automatically, so don’t enter them again here.</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger-ink">{error}</p>}
      {expenses.items.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Nothing added yet.</p> : (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line text-sm">
          {expenses.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium text-ink-strong">{item.description}</p>
                <p className="text-xs text-ink-muted">{item.fromUtilityBill ? 'Utility bill from Rent Roll, due' : `${CATEGORIES[item.category]} ·`} {shortDate(item.spentOn)}</p>
              </div>
              <span className="shrink-0 font-medium tabular-nums text-ink-strong">{formatPhp(item.amount)}</span>
              {item.fromUtilityBill ? null : removing === item.id
                ? <button type="button" autoFocus onClick={() => remove(item.id)} onBlur={() => setRemoving('')} className="btn btn-danger btn-sm">Delete?</button>
                : <button type="button" onClick={() => setRemoving(item.id)} aria-label={`Delete ${item.description}`} className="btn btn-ghost btn-sm btn-icon"><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
      )}
    </LandDialog>
  );
}
