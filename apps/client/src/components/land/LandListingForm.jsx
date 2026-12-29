import React from 'react';
import { ExternalLink } from 'lucide-react';
import { landApi } from '../../services/api';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { ListingPhotos } from './ListingPhotos';
import { TITLE_STATUSES, ZONING, peso, sqm } from './landFormat';

/** The public advert for one parcel (for rent, for sale, or both). */
export const ListingForm = ({ site, parcel, reload, onClose, onSaved }) => {
  const { listing } = parcel;
  const form = useLandForm({
    published: listing.published,
    listingType: listing.listingType || 'rent',
    description: listing.description,
    askingRate: listing.askingRate,
    salePrice: listing.salePrice,
    salePriceBasis: listing.salePriceBasis || 'total',
    negotiable: listing.negotiable ?? true,
    titleStatus: listing.titleStatus || 'clean_title',
    showAddress: listing.showAddress,
    headline: listing.headline || `${sqm(parcel.areaSqm)} ${ZONING[site.zoning].toLowerCase()} land in ${site.city}`,
  }, async (values) => {
    await landApi.saveListing(parcel.id, values);
    await onSaved(values.published ? 'Your land is listed.' : 'Saved. This land is not public.');
  });
  const { bind, values, setValues } = form;
  const offersRent = values.listingType === 'rent' || values.listingType === 'rent_or_sale';
  const offersSale = values.listingType === 'sale' || values.listingType === 'rent_or_sale';
  const toggle = (name) => ({ type: 'checkbox', className: 'checkbox mt-0.5', checked: values[name], onChange: (event) => setValues((v) => ({ ...v, [name]: event.target.checked })) });
  const saleHint = Number(values.salePrice) > 0
    ? (values.salePriceBasis === 'per_sqm'
      ? `${peso(Math.round(values.salePrice * parcel.areaSqm))} total for the whole parcel`
      : `${peso(Math.round(values.salePrice / parcel.areaSqm))} per sqm`)
    : 'Leave empty to show “Ask for price”';
  return (
    <LandDialog wide title="Public listing" description={`${parcel.label}, ${site.name}`} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-5">
        {listing.blockedReason && <p role="alert" className="rounded-lg border border-warning-line bg-warning-bg p-3 text-sm text-warning-ink"><strong>JPTL took this listing down.</strong> {listing.blockedReason} Contact us to publish it again.</p>}
        <label className="flex items-start gap-2 rounded-lg border border-line bg-surface-sunken p-3 text-sm">
          <input {...toggle('published')} />
          <span><span className="font-medium text-ink-strong">Show this land to the public</span><span className="block text-ink-muted">Anyone can see it and send you an inquiry. It comes down automatically when leased or marked sold.</span></span>
        </label>
        <Field label="Offer type" as="select" {...bind('listingType')}>
          <option value="rent">For rent / lease</option>
          <option value="sale">For sale (buy &amp; sell)</option>
          <option value="rent_or_sale">For rent or sale</option>
        </Field>
        <Field label="Headline" required={values.published} maxLength={120} {...bind('headline')} />
        <Field label="Description" as="textarea" rows={5} maxLength={3000} placeholder="Access, what’s nearby, minimum term or payment terms, what you’re willing to build or allow" {...bind('description')} />
        {offersRent && (
          <Field label="Asking rent per sqm a month (₱)" type="number" min="0.01" step="0.01" hint={Number(values.askingRate) > 0 ? `${peso(Math.round(values.askingRate * parcel.areaSqm))} a month for the whole parcel` : 'Leave empty to show “Ask for price”'} {...bind('askingRate')} />
        )}
        {offersSale && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Sale price is" as="select" {...bind('salePriceBasis')}>
              <option value="total">Total price for the parcel</option>
              <option value="per_sqm">Price per sqm</option>
            </Field>
            <Field label={values.salePriceBasis === 'per_sqm' ? 'Asking sale price per sqm (₱)' : 'Asking sale price (₱)'} type="number" min="1" step="0.01" hint={saleHint} {...bind('salePrice')} />
            <Field label="Title status" as="select" {...bind('titleStatus')}>
              {Object.entries(TITLE_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Field>
            <label className="flex items-start gap-2 self-end pb-2 text-sm">
              <input {...toggle('negotiable')} />
              <span>Price is negotiable</span>
            </label>
          </div>
        )}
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
