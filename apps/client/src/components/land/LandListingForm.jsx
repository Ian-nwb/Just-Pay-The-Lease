import React from 'react';
import { ExternalLink } from 'lucide-react';
import { landApi } from '../../services/api';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { ListingPhotos } from './ListingPhotos';
import { ZONING, peso, sqm } from './landFormat';

/** The public advert for one parcel. */
export const ListingForm = ({ site, parcel, reload, onClose, onSaved }) => {
  const { listing } = parcel;
  const form = useLandForm({
    published: listing.published, description: listing.description, askingRate: listing.askingRate, showAddress: listing.showAddress,
    headline: listing.headline || `${sqm(parcel.areaSqm)} ${ZONING[site.zoning].toLowerCase()} land in ${site.city}`,
  }, async (values) => {
    await landApi.saveListing(parcel.id, values);
    await onSaved(values.published ? 'Your land is listed.' : 'Saved. This land is not public.');
  });
  const { bind, values, setValues } = form;
  const toggle = (name) => ({ type: 'checkbox', className: 'checkbox mt-0.5', checked: values[name], onChange: (event) => setValues((v) => ({ ...v, [name]: event.target.checked })) });
  return (
    <LandDialog wide title="Public listing" description={`${parcel.label}, ${site.name}`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-5">
          {listing.blockedReason && <p role="alert" className="rounded-lg border border-warning-line bg-warning-bg p-3 text-sm text-warning-ink"><strong>JPTL took this listing down.</strong> {listing.blockedReason} Contact us to publish it again.</p>}
        <label className="flex items-start gap-2 rounded-lg border border-line bg-surface-sunken p-3 text-sm">
          <input {...toggle('published')} />
          <span><span className="font-medium text-ink-strong">Show this land to the public</span><span className="block text-ink-muted">Anyone can see it and send you an inquiry. It comes down by itself when you lease the parcel.</span></span>
        </label>
        <Field label="Headline" required={values.published} maxLength={120} {...bind('headline')} />
        <Field label="Description" as="textarea" rows={5} maxLength={3000} placeholder="Access, what’s nearby, minimum term, what you’re willing to build or allow" {...bind('description')} />
        <Field label="Asking rent per sqm a month (₱)" type="number" min="0.01" step="0.01" hint={Number(values.askingRate) > 0 ? `${peso(Math.round(values.askingRate * parcel.areaSqm))} a month for the whole parcel` : 'Leave empty to show “Ask for price”'} {...bind('askingRate')} />
        <label className="flex items-start gap-2 text-sm">
          <input {...toggle('showAddress')} />
          <span>Show the street address and map location<span className="block text-ink-muted">If off, people only see {[site.city, site.province].filter(Boolean).join(', ')}.</span></span>
        </label>
        <ListingPhotos photos={listing.photos} onAdd={(file) => landApi.addListingPhoto(parcel.id, file)} onRemove={(id) => landApi.removeListingPhoto(parcel.id, id)} reload={reload} />
        <p className="text-xs text-ink-muted">Also public: area, zoning, frontage, utilities and your name or company. Your title number, notes, email and phone are never shown.</p>
        {listing.published && <a href={`/land/${parcel.id}`} target="_blank" rel="noreferrer" className="btn-link inline-flex items-center gap-1 text-sm"><ExternalLink className="h-3.5 w-3.5" />View the public page</a>}
        <FormFooter {...form} label={values.published ? 'Save and publish' : 'Save'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};
