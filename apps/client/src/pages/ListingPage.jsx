import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, MapPin } from 'lucide-react';
import { Field, FormFooter, useLandForm } from '../components/land/LandDialog';
import { LandLeaseNote } from '../components/land/LandLeaseNote';
import { LISTING_TYPES, TITLE_STATUSES, UTILITIES, ZONING, peso, saleTotal, sqm } from '../components/land/landFormat';
import { Gallery } from '../components/public/Gallery';
import { monthlyRent, placeOf } from '../components/public/ListingCard';
import { PublicLink } from '../components/public/PublicLink';
import { PublicPage } from '../components/public/PublicPage';
import { listingApi } from '../services/api';

const InquiryForm = ({ listing, onNavigate }) => {
  const [sent, setSent] = useState(false);
  const type = listing.listingType || 'rent';
  const defaultIntent = type === 'sale' ? 'buy' : 'rent';
  const form = useLandForm({ website: '', intent: defaultIntent }, async (values) => {
    await listingApi.inquire(listing.id, values);
    setSent(true);
  });
  const { bind, values } = form;
  const isBuy = values.intent === 'buy';
  if (sent) {
    return (
      <div role="status" className="space-y-2 text-sm">
        <CheckCircle2 className="h-6 w-6 text-[var(--l-positive)]" />
        <h2 className="title-section">Inquiry sent</h2>
        <p className="text-ink-muted">{listing.listedBy} has your details and can contact you directly.</p>
      </div>
    );
  }
  return (
    <form onSubmit={form.submit} className="space-y-4">
      <div>
        <h2 className="title-section">{isBuy ? 'Inquire to buy this land' : 'Ask about this land'}</h2>
        <p className="mt-1 text-sm text-ink-muted">Goes straight to {listing.listedBy}.</p>
      </div>
      {type === 'rent_or_sale' && (
        <Field label="I want to" as="select" {...bind('intent')}>
          <option value="rent">Rent / lease this land</option>
          <option value="buy">Buy this land</option>
        </Field>
      )}
      <Field label={isBuy ? 'Company or buyer name (optional)' : 'Company or brand'} required={!isBuy} maxLength={200} autoComplete="organization" {...bind('companyName')} />
      <Field label="Your name" required maxLength={120} autoComplete="name" {...bind('contactName')} />
      <Field label="Email" type="email" required maxLength={254} autoComplete="email" {...bind('email')} />
      <Field label="Phone" type="tel" maxLength={40} autoComplete="tel" {...bind('phone')} />
      <Field label="What will you use it for?" maxLength={300} placeholder={isBuy ? 'e.g. Residential build, investment, commercial lot' : 'e.g. Drive-through restaurant'} {...bind('intendedUse')} />
      <Field label="Message" as="textarea" rows={4} maxLength={2000} placeholder={isBuy ? 'Questions about title, site viewing, or your offer' : ''} {...bind('message')} />
      <div hidden><Field label="Website" tabIndex={-1} autoComplete="off" {...bind('website')} /></div>
      <p className="text-xs text-ink-muted">Your details are shared with this landowner. See our <PublicLink href="/privacy" onNavigate={onNavigate} className="underline">Privacy Policy</PublicLink>.</p>
      <FormFooter {...form} label={isBuy ? 'Send purchase inquiry' : 'Send inquiry'} />
    </form>
  );
};

export const ListingPage = ({ id, onNavigate }) => {
  const [state, setState] = useState({});
  useEffect(() => {
    let current = true;
    setState({});
    listingApi.get(id)
      .then(({ data }) => { if (current) setState({ listing: data }); })
      .catch((err) => { if (current) setState({ error: err.message || 'Could not load this land.' }); });
    return () => { current = false; };
  }, [id]);
  const { listing, error } = state;
  const utilities = listing && Object.entries(UTILITIES).filter(([key]) => listing.utilities?.[key]).map(([, label]) => label);
  const type = listing?.listingType || 'rent';
  const [typeLabel, typeBadge] = LISTING_TYPES[type] || LISTING_TYPES.rent;
  const offersRent = type === 'rent' || type === 'rent_or_sale';
  const offersSale = type === 'sale' || type === 'rent_or_sale';
  const salePriceText = listing && saleTotal(listing);
  const salePerSqm = listing?.salePrice && listing.areaSqm
    ? peso(Math.round(listing.salePriceBasis === 'per_sqm' ? listing.salePrice : listing.salePrice / listing.areaSqm))
    : null;

  return (
    <PublicPage title={listing?.headline} onNavigate={onNavigate}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <PublicLink href="/land" onNavigate={onNavigate} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink-strong"><ArrowLeft className="h-4 w-4" />All land listings</PublicLink>
        {!listing && !error && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading…</p>}
        {error && <p role="alert" className="card p-10 text-center text-sm">{error}</p>}
        {listing && (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <article className="space-y-6">
              <Gallery listing={listing} />
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className={`badge ${typeBadge}`}>{typeLabel}</span>
                  {offersSale && listing.negotiable && <span className="badge badge-neutral">Negotiable</span>}
                </div>
                <h1 className="font-grotesk text-2xl font-semibold tracking-tight text-ink-strong sm:text-3xl">{listing.headline}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-muted">
                  {[listing.address, placeOf(listing)].filter(Boolean).join(', ')}
                  {listing.latitude != null && <a href={`https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline"><MapPin className="h-4 w-4" />Map</a>}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 text-sm sm:grid-cols-3">
                {[
                  offersSale && ['Asking sale price', salePriceText ? `${salePriceText}${listing.negotiable ? ' (Negotiable)' : ''}` : 'Ask for price'],
                  offersSale && salePerSqm && ['Sale price per sqm', `${salePerSqm} / sqm`],
                  offersSale && ['Title status', TITLE_STATUSES[listing.titleStatus] || TITLE_STATUSES.clean_title],
                  offersRent && ['Asking rent', monthlyRent(listing) ? `${monthlyRent(listing)} a month` : 'Ask for price'],
                  offersRent && listing.askingRate && ['Rent per sqm', `${peso(listing.askingRate)} a month`],
                  ['Area', sqm(listing.areaSqm)],
                  ['Zoning', ZONING[listing.zoning]],
                  listing.roadFrontageM > 0 && ['Road frontage of the site', `${listing.roadFrontageM} m`],
                  ['Utilities at the site', utilities.join(', ') || 'Ask the owner'],
                  ['Listed by', listing.listedBy],
                ].filter(Boolean).map(([label, value]) => <div key={label}><dt className="text-ink-muted">{label}</dt><dd className="mt-0.5 font-medium text-ink-strong">{value}</dd></div>)}
              </dl>
              {listing.description && <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{listing.description}</p>}
              <LandLeaseNote />
              <p className="rounded-lg border border-warning-line bg-warning-bg p-4 text-sm text-warning-ink"><strong>Before you pay anything:</strong> JPTL has not verified this owner or the land. Visit the site, check the title at the Registry of Deeds, and confirm the zoning with the city or municipality.</p>
            </article>
            <aside className="card p-5 lg:sticky lg:top-20"><InquiryForm key={listing.id} listing={listing} onNavigate={onNavigate} /></aside>
          </div>
        )}
      </div>
    </PublicPage>
  );
};
