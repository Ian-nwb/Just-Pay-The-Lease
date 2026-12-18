import React, { useState } from 'react';
import { ExternalLink, Trash2, Upload } from 'lucide-react';
import { landApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { ZONING, peso, sqm } from './landFormat';

const MAX_PHOTOS = 8;

const Photos = ({ parcel, reload }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { photos } = parcel.listing;
  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const add = (event) => {
    const files = [...event.target.files].slice(0, MAX_PHOTOS - photos.length);
    event.target.value = '';
    return run(async () => { for (const file of files) await landApi.addListingPhoto(parcel.id, file); });
  };
  return (
    <section className="space-y-2">
      <h3 className="title-card">Photos</h3>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <img src={photo.url} alt={`Parcel ${index + 1}`} className="aspect-[4/3] w-full rounded-lg border border-line object-cover" />
              <button type="button" disabled={busy} onClick={() => run(() => landApi.removeListingPhoto(parcel.id, photo.id))} aria-label={`Remove photo ${index + 1}`} className="btn btn-secondary btn-sm btn-icon absolute right-1 top-1"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < MAX_PHOTOS && (
        <label className={`btn btn-secondary btn-sm cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <Upload className="h-3.5 w-3.5" />{busy ? 'Uploading…' : 'Add photos'}
          <input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={add} disabled={busy} className="sr-only" />
        </label>
      )}
      <p className="text-xs text-ink-muted">Up to {MAX_PHOTOS}, 8 MB each. They’re saved right away. The first one is the cover.</p>
    </section>
  );
};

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
        <Photos parcel={parcel} reload={reload} />
        <p className="text-xs text-ink-muted">Also public: area, zoning, frontage, utilities and your name or company. Your title number, notes, email and phone are never shown.</p>
        {listing.published && <a href={`/land/${parcel.id}`} target="_blank" rel="noreferrer" className="btn-link inline-flex items-center gap-1 text-sm"><ExternalLink className="h-3.5 w-3.5" />View the public page</a>}
        <FormFooter {...form} label={values.published ? 'Save and publish' : 'Save'} onClose={onClose} />
      </form>
    </LandDialog>
  );
};
