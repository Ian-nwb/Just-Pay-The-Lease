import React, { useEffect, useState } from 'react';
import { landApi } from '../../services/api';
import { useDebounce } from '../../hooks/useDebounce';
import { PaidFields } from './BillSheet';
import { LandLeaseNote } from './LandLeaseNote';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { FREQUENCY, UTILITIES, ZONING, day, peso, sqm } from './landFormat';

const options = (map) => Object.entries(map).map(([value, label]) => <option key={value} value={value}>{label}</option>);

export const SiteForm = ({ site, onClose, onSaved }) => {
  const form = useLandForm(site || { zoning: 'commercial', utilities: {} }, async (values) => {
    await (site ? landApi.updateSite(site.id, values) : landApi.createSite(values));
    await onSaved(site ? 'Site updated.' : 'Site added. Now split it into parcels.');
  });
  const { bind, values, setValues } = form;
  return (
    <LandDialog wide title={site ? 'Edit site' : 'Add a site'} description="One titled lot that you own." onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Site name" required maxLength={120} placeholder="e.g. Calamba Crossing" {...bind('name')} />
          <Field label="Lot area (sqm)" required type="number" min="0.01" step="0.01" {...bind('areaSqm')} />
          <Field label="Address" required maxLength={300} className="sm:col-span-2" {...bind('address')} />
          <Field label="City or municipality" required maxLength={120} {...bind('city')} />
          <Field label="Province" maxLength={120} {...bind('province')} />
          <Field label="Title number (TCT/OCT)" maxLength={80} {...bind('titleNumber')} />
          <Field label="Tax declaration number" maxLength={80} {...bind('taxDeclarationNumber')} />
          <Field label="Zoning" as="select" {...bind('zoning')}>{options(ZONING)}</Field>
          <Field label="Road frontage (m)" type="number" min="0" step="0.01" {...bind('roadFrontageM')} />
          <Field label="Latitude" type="number" min="-90" max="90" step="any" placeholder="14.2006" {...bind('latitude')} />
          <Field label="Longitude" type="number" min="-180" max="180" step="any" placeholder="121.1566" {...bind('longitude')} />
        </div>
        <fieldset>
          <legend className="label">Utilities at the lot</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {Object.entries(UTILITIES).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="checkbox" checked={Boolean(values.utilities?.[key])} onChange={(e) => setValues((v) => ({ ...v, utilities: { ...v.utilities, [key]: e.target.checked } }))} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Notes" as="textarea" rows={2} maxLength={2000} {...bind('notes')} />
        <FormFooter {...form} label={site ? 'Save site' : 'Add site'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};

export const ParcelForm = ({ site, parcel, onClose, onSaved }) => {
  const free = site.areaSqm - site.allocatedSqm + (parcel?.areaSqm || 0);
  const form = useLandForm(parcel || { label: '', areaSqm: '' }, async (values) => {
    await (parcel ? landApi.updateParcel(parcel.id, values) : landApi.createParcel(site.id, values));
    await onSaved(parcel ? 'Parcel updated.' : 'Parcel added.');
  });
  return (
    <LandDialog title={parcel ? 'Edit parcel' : 'Add a parcel'} description={`${site.name} · ${sqm(free)} free`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <Field label="Parcel name" required maxLength={80} placeholder="e.g. Parcel A" {...form.bind('label')} />
        <Field label="Area (sqm)" required type="number" min="0.01" step="0.01" hint={parcel ? 'Existing leases keep the area that was agreed.' : undefined} {...form.bind('areaSqm')} />
        <Field label="Notes" as="textarea" rows={2} maxLength={1000} {...form.bind('notes')} />
        <FormFooter {...form} label={parcel ? 'Save parcel' : 'Add parcel'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};

export const BusinessForm = ({ business, onClose, onSaved }) => {
  const form = useLandForm(business || {}, async (values) => {
    const { data } = await (business ? landApi.updateBusiness(business.id, values) : landApi.createBusiness(values));
    await onSaved(business ? 'Company updated.' : 'Company added.', data);
  });
  const { bind } = form;
  return (
    <LandDialog wide title={business ? 'Edit company' : 'Add a company'} description="A business that leases land from you." onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Registered company name" required maxLength={200} {...bind('legalName')} />
          <Field label="Trade or brand name" maxLength={200} {...bind('tradeName')} />
          <Field label="Industry" maxLength={120} placeholder="e.g. Fuel station" {...bind('industry')} />
          <Field label="TIN" maxLength={30} placeholder="000-000-000-00000" {...bind('tin')} />
          <Field label="SEC, DTI or CDA number" maxLength={80} {...bind('registrationNumber')} />
          <Field label="Contact person" required maxLength={120} {...bind('contactName')} />
          <Field label="Contact email" type="email" maxLength={254} {...bind('contactEmail')} />
          <Field label="Contact phone" type="tel" maxLength={40} {...bind('contactPhone')} />
          <Field label="Business address" maxLength={300} className="sm:col-span-2" {...bind('address')} />
        </div>
        <FormFooter {...form} label={business ? 'Save company' : 'Add company'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};

export const ScheduleTable = ({ schedule }) => (
  <div className="overflow-x-auto rounded-lg border border-line">
    <table className="w-full text-sm">
      <thead className="bg-surface-sunken text-left text-ink-muted">
        <tr><th className="px-3 py-2 font-medium">Period</th><th className="px-3 py-2 text-right font-medium">Monthly rent</th><th className="px-3 py-2 text-right font-medium">Period total</th></tr>
      </thead>
      <tbody className="divide-y divide-line tabular-nums">
        {schedule.map((step) => (
          <tr key={step.from}>
            <td className="whitespace-nowrap px-3 py-2">{day(step.from)} – {day(step.to)}</td>
            <td className="px-3 py-2 text-right">{step.monthlyRent ? peso(step.monthlyRent) : 'Rent-free'}</td>
            <td className="px-3 py-2 text-right">{peso(step.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const PREVIEW_FIELDS = ['startDate', 'termMonths', 'rentBasis', 'rentRate', 'escalationPercent', 'escalationEveryMonths', 'rentFreeMonths', 'vatPercent', 'withholdingPercent'];

/** The schedule comes from the server, so the preview always matches what is saved. */
function useSchedulePreview(values) {
  const ready = values.parcelId && values.startDate && Number(values.termMonths) > 0 && Number(values.rentRate) > 0;
  const query = useDebounce(ready ? JSON.stringify(Object.fromEntries(['parcelId', ...PREVIEW_FIELDS].map((key) => [key, values[key]]))) : '', 300);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!query) { setPreview(null); return undefined; }
    let current = true;
    landApi.previewLease(JSON.parse(query))
      .then(({ data }) => { if (current) setPreview({ data }); })
      .catch((err) => { if (current) setPreview({ error: err.message }); });
    return () => { current = false; };
  }, [query]);
  return preview;
}

export const LeaseForm = ({ lease, parcelId, prefill, sites, businesses, onCompanyAdded, onClose, onSaved }) => {
  const [companies, setCompanies] = useState(businesses);
  const [addingCompany, setAddingCompany] = useState(false);
  const form = useLandForm(lease || {
    parcelId: parcelId || '', businessId: '', startDate: '', termMonths: 60, rentBasis: 'per_sqm', rentRate: '', billingFrequency: 'monthly',
    escalationPercent: 5, escalationEveryMonths: 12, rentFreeMonths: 0, vatPercent: 12, withholdingPercent: 5, depositAmount: 0, renewalYears: 0, renewalNoticeDays: 180, ...prefill,
  }, async (values) => {
    await (lease ? landApi.updateLease(lease.id, values) : landApi.createLease(values));
    await onSaved(lease ? 'Lease updated.' : 'Lease created.');
  });
  const { bind, values, setValues } = form;
  const preview = useSchedulePreview(values);

  return (
    <>
      <LandDialog wide title={lease ? 'Edit lease' : 'New lease'} description="The lease runs for whole months from its start date." onClose={onClose}>
        <form onSubmit={form.submit} className="space-y-5">
          <LandLeaseNote />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Parcel" as="select" required disabled={Boolean(lease)} {...bind('parcelId')}>
              <option value="">Choose a parcel</option>
              {sites.map((site) => (
                <optgroup key={site.id} label={site.name}>
                  {site.parcels.map((parcel) => <option key={parcel.id} value={parcel.id}>{parcel.label} · {sqm(parcel.areaSqm)}</option>)}
                </optgroup>
              ))}
            </Field>
            <div>
              <Field label="Company" as="select" required {...bind('businessId')}>
                <option value="">Choose a company</option>
                {companies.map((business) => <option key={business.id} value={business.id}>{business.tradeName || business.legalName}</option>)}
              </Field>
              <button type="button" onClick={() => setAddingCompany(true)} className="btn-link mt-1 text-sm">Add a new company</button>
            </div>
            <Field label="Start date" required type="date" {...bind('startDate')} />
            <Field label="Term (months)" required type="number" min="1" max="1188" step="1" hint="60 months is 5 years" {...bind('termMonths')} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Rent is" as="select" {...bind('rentBasis')}>
              <option value="per_sqm">Per sqm, each month</option>
              <option value="fixed">A fixed amount each month</option>
            </Field>
            <Field label={values.rentBasis === 'per_sqm' ? 'Rent per sqm a month (₱)' : 'Monthly rent (₱)'} required type="number" min="0.01" step="0.01" {...bind('rentRate')} />
            <Field label="Rent increase (%)" type="number" min="0" max="50" step="0.01" {...bind('escalationPercent')} />
            <Field label="Increase every (months)" type="number" min="1" max="120" step="1" {...bind('escalationEveryMonths')} />
            <Field label="Rent-free months at the start" type="number" min="0" step="1" hint="For construction or fit-out" {...bind('rentFreeMonths')} />
            <Field label="Billed" as="select" {...bind('billingFrequency')}>{options(FREQUENCY)}</Field>
            <Field label="VAT added to rent (%)" type="number" min="0" max="30" step="0.01" hint="Set to 0 if you aren’t VAT-registered" {...bind('vatPercent')} />
            <Field label="Withholding tax (%)" type="number" min="0" max="32" step="0.01" hint="Kept back by the company and paid to the BIR" {...bind('withholdingPercent')} />
            <Field label="Create bills from" type="date" hint="If empty: today, or the start date if it’s later" {...bind('billingFrom')} />
          </div>

          <section aria-live="polite" className="space-y-2">
            <h3 className="title-card">Rent schedule</h3>
            {!preview && <p className="text-sm text-ink-muted">Choose a parcel, start date, term and rent to see every increase.</p>}
            {preview?.error && <p className="text-sm text-danger-ink">{preview.error}</p>}
            {preview?.data && (
              <>
                <p className="text-sm text-ink-muted">Ends {day(preview.data.endDate)} · {peso(preview.data.totalRent)} in total, before taxes</p>
                <p className="text-sm">First bill: {peso(preview.data.firstBill.rent)} rent{preview.data.firstBill.vat > 0 && ` + ${peso(preview.data.firstBill.vat)} VAT`}{preview.data.firstBill.withholding > 0 && ` − ${peso(preview.data.firstBill.withholding)} withheld`} = <span className="font-medium text-ink-strong">{peso(preview.data.firstBill.amountDue)}</span></p>
                <ScheduleTable schedule={preview.data.schedule} />
              </>
            )}
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deposit (₱)" type="number" min="0" step="0.01" {...bind('depositAmount')} />
            <Field label="Permitted use" maxLength={300} placeholder="e.g. Drive-through restaurant" {...bind('permittedUse')} />
            <Field label="Renewal option (years)" type="number" min="0" max="99" step="1" hint="0 if there is none" {...bind('renewalYears')} />
            {Number(values.renewalYears) > 0 && <Field label="Renewal notice (days before the end)" type="number" min="0" max="1825" step="1" {...bind('renewalNoticeDays')} />}
            <Field label="Notes" as="textarea" rows={2} maxLength={2000} className="sm:col-span-2" {...bind('notes')} />
          </div>
          <FormFooter {...form} label={lease ? 'Save lease' : 'Create lease'} onClose={onClose} />
        </form>
      </LandDialog>
      {addingCompany && (
        <BusinessForm
          onClose={() => setAddingCompany(false)}
          onSaved={(_, business) => {
            setCompanies((list) => [...list, business]);
            setValues((v) => ({ ...v, businessId: business.id }));
            setAddingCompany(false);
            onCompanyAdded();
          }}
        />
      )}
    </>
  );
};

export const EndLeaseForm = ({ lease, onClose, onSaved }) => {
  const request = (v) => ({ lastDay: v.lastDay, reason: v.reason, refundPercent: v.refunds === 'yes' ? v.share : 0 });
  const form = useLandForm({ lastDay: '', refunds: 'no', share: 100, reason: '' }, async (values) => {
    await landApi.terminateLease(lease.id, request(values));
    await onSaved('Early end date saved.');
  });
  const { values, bind, setValues } = form;
  const query = useDebounce(values.lastDay ? JSON.stringify({ ...request(values), reason: '' }) : '', 300);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!query) { setPreview(null); return undefined; }
    let current = true;
    landApi.previewTermination(lease.id, JSON.parse(query))
      .then(({ data }) => { if (current) setPreview({ data }); })
      .catch((err) => { if (current) setPreview({ error: err.message }); });
    return () => { current = false; };
  }, [query, lease.id]);

  return (
    <LandDialog title="End lease early" description={`${lease.businessName} · ${lease.parcelLabel}`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <p className="text-sm text-ink-muted">The parcel is free again the day after the last day. This can’t be undone, and the lease can’t be edited afterwards.</p>
        <Field label="Last day of the lease" required type="date" min={lease.startDate} max={lease.endDate} {...bind('lastDay')} />
        <fieldset className="space-y-2 text-sm">
          <legend className="label">Rent already billed for days after that</legend>
          {[['no', 'No refund', 'The company pays the current bill in full.'], ['yes', 'Give back unused rent', 'Taken off the bill, or refunded if it was already paid.']].map(([value, label, hint]) => (
            <label key={value} className="flex items-start gap-2">
              <input type="radio" name="refunds" className="mt-1" checked={values.refunds === value} onChange={() => setValues((v) => ({ ...v, refunds: value }))} />
              <span><span className="font-medium text-ink-strong">{label}</span><span className="block text-ink-muted">{hint}</span></span>
            </label>
          ))}
          {values.refunds === 'yes' && <Field label="Share to give back (%)" required type="number" min="1" max="100" step="0.01" {...bind('share')} />}
        </fieldset>
        {preview?.error && <p className="text-sm text-danger-ink">{preview.error}</p>}
        {preview?.data && (
          <dl aria-live="polite" className="divide-y divide-line rounded-lg border border-line text-sm tabular-nums">
            <div className="flex justify-between gap-4 px-3 py-2"><dt>You refund</dt><dd className="font-semibold text-ink-strong">{peso(preview.data.refund)}</dd></div>
            <div className="flex justify-between gap-4 px-3 py-2"><dt>Company still owes on the bills affected</dt><dd className="font-semibold text-ink-strong">{peso(preview.data.stillOwed)}</dd></div>
            {preview.data.cancelledBills > 0 && <div className="flex justify-between gap-4 px-3 py-2"><dt>Later bills cancelled</dt><dd>{preview.data.cancelledBills}</dd></div>}
          </dl>
        )}
        {lease.depositAmount > 0 && <p className="text-sm text-ink-muted">The {peso(lease.depositAmount)} deposit is separate. You can settle it after the last day.</p>}
        <Field label="Reason" as="textarea" rows={3} required maxLength={500} {...bind('reason')} />
        <FormFooter {...form} danger label="End lease early" onClose={onClose} />
      </form>
    </LandDialog>
  );
};

export const DepositForm = ({ lease, today, onClose, onSaved }) => {
  const form = useLandForm({ amount: lease.depositAmount, paidOn: today, method: 'bank_transfer', reference: '', note: '' }, async ({ paidOn, ...values }) => {
    await landApi.returnDeposit(lease.id, { ...values, returnedOn: paidOn });
    await onSaved('Deposit settled.');
  });
  const kept = lease.depositAmount - Number(form.values.amount || 0);
  return (
    <LandDialog title="Settle deposit" description={`${lease.businessName} · ${peso(lease.depositAmount)} held`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount returned (₱)" required type="number" min="0" max={lease.depositAmount} step="0.01" hint={kept > 0 ? `You keep ${peso(kept)}` : undefined} {...form.bind('amount')} />
          <PaidFields form={form} today={today} dateLabel="Date returned" />
        </div>
        {kept > 0 && <Field label="Why are you keeping part of it?" required maxLength={500} hint="The company can see this." {...form.bind('note')} />}
        <FormFooter {...form} label="Settle deposit" onClose={onClose} />
      </form>
    </LandDialog>
  );
};
