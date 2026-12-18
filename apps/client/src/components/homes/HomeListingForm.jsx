import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { homeListingApi } from '../../services/api';
import { Field, FormFooter, LandDialog, useLandForm } from '../land/LandDialog';
import { ListingPhotos } from '../land/ListingPhotos';
import { peso } from '../land/landFormat';
import { HOME_TYPES } from './homeFormat';

const Form = ({ unit, listing, reload, onClose, onSaved }) => {
  const form = useLandForm({
    published: listing.published, homeType: listing.homeType, headline: listing.headline, description: listing.description, showAddress: listing.showAddress, areaSqm: listing.areaSqm,
  }, async (values) => onSaved((await homeListingApi.save(unit.id, values)).data));
  const { bind, values, setValues } = form;
  const toggle = (name) => ({ type: 'checkbox', className: 'checkbox mt-0.5', checked: values[name], onChange: (event) => setValues((v) => ({ ...v, [name]: event.target.checked })) });
  return (
    <form onSubmit={form.submit} className="space-y-5">
      {listing.blockedReason && <p role="alert" className="rounded-lg border border-warning-line bg-warning-bg p-3 text-sm text-warning-ink"><strong>JPTL took this listing down.</strong> {listing.blockedReason} Contact us to publish it again.</p>}
      <label className="flex items-start gap-2 rounded-lg border border-line bg-surface-sunken p-3 text-sm">
        <input {...toggle('published')} />
        <span><span className="font-medium text-ink-strong">Show this home to the public</span><span className="block text-ink-muted">Anyone can see it and ask about it. Their questions arrive in your Messages. It comes down by itself when you add a tenant.</span></span>
      </label>
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_3fr]">
        <Field label="Type" as="select" {...bind('homeType')}>{Object.entries(HOME_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Field>
        <Field label="Size (sqm)" type="number" min="1" max="100000" step="0.01" {...bind('areaSqm')} />
        <Field label="Headline" required={values.published} maxLength={120} placeholder="e.g. Bright one-bedroom near the MRT" {...bind('headline')} />
      </div>
      <Field label="Description" as="textarea" rows={5} maxLength={3000} placeholder="What’s included, deposit and advance, house rules, what’s nearby" {...bind('description')} />
      <label className="flex items-start gap-2 text-sm">
        <input {...toggle('showAddress')} />
        <span>Show the street address<span className="block text-ink-muted">If off, people only see the city.</span></span>
      </label>
      <ListingPhotos photos={listing.photos} onAdd={(file) => homeListingApi.addPhoto(unit.id, file)} onRemove={(id) => homeListingApi.removePhoto(unit.id, id)} reload={reload} />
      <p className="text-xs text-ink-muted">Also public: rent ({peso(unit.monthlyRent)} a month), bedrooms, bathrooms, size, pets, parking and your name or company. The unit number, building name, your email and phone are never shown.</p>
      {listing.published && <a href={`/homes/${unit.id}`} target="_blank" rel="noreferrer" className="btn-link inline-flex items-center gap-1 text-sm"><ExternalLink className="h-3.5 w-3.5" />View the public page</a>}
      <FormFooter {...form} label={values.published ? 'Save and publish' : 'Save'} onClose={onClose} />
    </form>
  );
};

/** The public advert for one vacant unit. */
export const HomeListingForm = ({ unit, onClose, onSaved }) => {
  const [listing, setListing] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => homeListingApi.get(unit.id).then(({ data }) => setListing(data)).catch((err) => setError(err.message || 'Could not load this listing.')), [unit.id]);
  useEffect(() => { reload(); }, [reload]);
  return (
    <LandDialog wide title="Public listing" description={`${unit.label}, ${unit.propertyName}`} onClose={onClose}>
      {error && <p role="alert" className="mb-4 text-sm text-danger-ink">{error}</p>}
      {listing ? <Form unit={unit} listing={listing} reload={reload} onClose={onClose} onSaved={onSaved} /> : !error && <p role="status" className="text-sm text-ink-muted">Loading…</p>}
    </LandDialog>
  );
};
