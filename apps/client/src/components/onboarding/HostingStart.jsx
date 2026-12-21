import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, LandPlot, Loader2, Moon, Sun } from 'lucide-react';
import { AppBrand } from '../common/AppBrand';
import { landApi } from '../../services/api';
import { ZONING } from '../land/landFormat';

/**
 * First screen of host setup: what is being listed. Homes continue to the usual setup steps;
 * land asks for the first lot and finishes setup in one go.
 */
const CHOICES = [
  {
    key: 'homes',
    icon: Building2,
    title: 'Homes, rooms or condos',
    text: 'Rent units to people by the month. Set up your plan, properties and tenants next.',
    points: ['Rent roll and receipts', 'Leases and renewals', 'Repairs from residents'],
  },
  {
    key: 'land',
    icon: LandPlot,
    title: 'Land for businesses',
    text: 'Lease lots, yards or farmland to companies. Add your first lot, and you’re done.',
    points: ['Listings and inquiries', 'Leases with VAT and withholding', 'Bills, permits and documents'],
  },
];

const fieldClass = 'h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink-strong placeholder:text-ink-muted focus:border-line-strong focus:outline-none focus:ring-2 focus:ring-[var(--focus)]';

function Field({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-strong">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function LandForm({ onBack, onDone }) {
  const [form, setForm] = useState({ name: '', address: '', city: '', province: '', areaSqm: '', zoning: 'commercial' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await landApi.createSite({ ...form, areaSqm: form.areaSqm === '' ? undefined : Number(form.areaSqm) });
      await onDone();
    } catch (err) {
      setError(err.message || 'The lot could not be saved.');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink-strong">Add your first lot</h2>
        <p className="mt-1.5 text-sm text-ink-muted">You can split it into parcels, list it and add leases from the Land dashboard.</p>
      </div>
      <Field id="land-name" label="Name" hint="What you call it, e.g. Highway lot or Farm in Lipa.">
        <input id="land-name" required maxLength={120} value={form.name} onChange={set('name')} className={fieldClass} />
      </Field>
      <Field id="land-address" label="Address">
        <input id="land-address" required maxLength={300} value={form.address} onChange={set('address')} placeholder="Street, barangay" className={fieldClass} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="land-city" label="City or municipality">
          <input id="land-city" required maxLength={120} value={form.city} onChange={set('city')} className={fieldClass} />
        </Field>
        <Field id="land-province" label="Province (optional)">
          <input id="land-province" maxLength={120} value={form.province} onChange={set('province')} className={fieldClass} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="land-area" label="Lot area (sqm)">
          <input id="land-area" required type="number" inputMode="decimal" min="1" step="any" value={form.areaSqm} onChange={set('areaSqm')} className={fieldClass} />
        </Field>
        <Field id="land-zoning" label="Zoning">
          <select id="land-zoning" value={form.zoning} onChange={set('zoning')} className={fieldClass}>
            {Object.entries(ZONING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>
      {error && <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger-ink">{error}</p>}
      <div className="flex items-center justify-between gap-3 pt-2">
        <button type="button" onClick={onBack} className="btn btn-ghost"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</button>
        <button type="submit" disabled={saving} className="btn btn-brand">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          Finish and open Land
        </button>
      </div>
    </form>
  );
}

export function HostingStart({ theme, onToggleTheme, onNavigate, onChooseHomes, onLandDone, onCancel, canCancel, cancelling }) {
  const [view, setView] = useState('choose');

  return (
    <div className="min-h-screen bg-app text-ink">
      <div className="mx-auto flex max-w-4xl flex-col px-5 py-6 sm:px-8">
        {/* The light-page header (the sign-in brand bar is styled for a dark panel). */}
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => onNavigate('/market')} className="rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4" aria-label="JPTL Market">
            <AppBrand label="Host setup" />
          </button>
          <button type="button" onClick={onToggleTheme} className="btn btn-ghost btn-icon btn-sm" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <main className="py-10 sm:py-16">
          {view === 'choose' ? (
            <>
              <h1 className="text-3xl font-semibold tracking-tight text-ink-strong sm:text-4xl">What are you listing?</h1>
              <p className="mt-2 max-w-xl text-ink-muted">Pick one to start. You can add the other later from your dashboard. Hosting is free on the Starter plan.</p>

              <div className="mt-8 grid gap-4 md:grid-cols-2">
                {CHOICES.map(({ key, icon: Icon, title, text, points }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => (key === 'homes' ? onChooseHomes() : setView('land'))}
                    className="group flex flex-col rounded-2xl border border-line bg-surface p-6 text-left transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--success-bg)] text-cta-fill">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="mt-5 text-lg font-semibold text-ink-strong">{title}</span>
                    <span className="mt-1.5 text-sm leading-relaxed text-ink-muted">{text}</span>
                    <ul className="mt-4 space-y-1.5">
                      {points.map((point) => (
                        <li key={point} className="flex items-center gap-2 text-sm text-ink"><Check className="h-4 w-4 text-cta-fill" aria-hidden="true" />{point}</li>
                      ))}
                    </ul>
                    <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-strong">
                      Continue <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="max-w-xl">
              <LandForm onBack={() => setView('choose')} onDone={onLandDone} />
            </div>
          )}

          {canCancel && (
            <p className="mt-10 text-sm text-ink-muted">
              Changed your mind?{' '}
              <button type="button" onClick={onCancel} disabled={cancelling} className="btn-link">{cancelling ? 'Cancelling…' : 'Cancel hosting setup'}</button>
              {' '}and go back to the Market.
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
