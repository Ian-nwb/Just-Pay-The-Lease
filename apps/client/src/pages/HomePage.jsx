import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, House } from 'lucide-react';
import { HOME_TYPES, bathroomsOf, bedroomsOf } from '../components/homes/homeFormat';
import { Field, FormFooter, useLandForm } from '../components/land/LandDialog';
import { peso, sqm } from '../components/land/landFormat';
import { Gallery } from '../components/public/Gallery';
import { PublicLink } from '../components/public/PublicLink';
import { PublicPage } from '../components/public/PublicPage';
import { homeApi } from '../services/api';

const Sent = ({ inquiryKey, listing, onNavigate }) => {
  const [copied, setCopied] = useState(false);
  const path = `/inquiry/${inquiryKey}`;
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.origin + path); setCopied(true); } catch { /* the link is on screen too */ } };
  return (
    <div role="status" className="space-y-3 text-sm">
      <CheckCircle2 className="h-6 w-6 text-[var(--l-positive)]" />
      <h2 className="title-section">Message sent</h2>
      <p className="text-ink-muted">{listing.listedBy} will answer in your private conversation. <strong className="text-ink-strong">Save this link</strong>, because it’s the only way back to it:</p>
      <p className="break-all rounded-lg border border-line bg-surface-sunken p-2 text-xs">{window.location.origin + path}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onNavigate(path)} className="btn btn-primary">Open conversation</button>
        <button type="button" onClick={copy} className="btn btn-secondary">{copied ? 'Copied' : 'Copy link'}</button>
      </div>
    </div>
  );
};

const AskForm = ({ listing, onNavigate }) => {
  const [sent, setSent] = useState(null);
  const form = useLandForm({ website: '', message: 'Hi, is this still available?' }, async (values) => setSent((await homeApi.inquire(listing.id, values)).data));
  const { bind } = form;
  if (sent) return <Sent inquiryKey={sent.key} listing={listing} onNavigate={onNavigate} />;
  return (
    <form onSubmit={form.submit} className="space-y-4">
      <div><h2 className="title-section">Ask about this home</h2><p className="mt-1 text-sm text-ink-muted">Goes straight to {listing.listedBy}. No account needed.</p></div>
      <Field label="Your name" required maxLength={120} autoComplete="name" {...bind('name')} />
      <Field label="Email" type="email" required maxLength={254} autoComplete="email" {...bind('email')} />
      <Field label="Phone (optional)" type="tel" maxLength={40} autoComplete="tel" {...bind('phone')} />
      <Field label="Move-in date (optional)" type="date" {...bind('moveIn')} />
      <Field label="Message" as="textarea" required rows={4} maxLength={2000} {...bind('message')} />
      <div hidden><Field label="Website" tabIndex={-1} autoComplete="off" {...bind('website')} /></div>
      <p className="text-xs text-ink-muted">Your details are shared with this landlord and their property managers. See our <PublicLink href="/privacy" onNavigate={onNavigate} className="underline">Privacy Policy</PublicLink>.</p>
      <FormFooter {...form} label="Send message" />
    </form>
  );
};

export const HomePage = ({ id, onNavigate }) => {
  const [{ listing, error }, setState] = useState({});
  useEffect(() => {
    let current = true;
    setState({});
    homeApi.get(id)
      .then(({ data }) => { if (current) setState({ listing: data }); })
      .catch((err) => { if (current) setState({ error: err.message || 'Could not load this home.' }); });
    return () => { current = false; };
  }, [id]);
  return (
    <PublicPage title={listing?.headline} onNavigate={onNavigate}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <PublicLink href="/homes" onNavigate={onNavigate} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink-strong"><ArrowLeft className="h-4 w-4" />All homes for rent</PublicLink>
        {!listing && !error && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading…</p>}
        {error && <p role="alert" className="card p-10 text-center text-sm">{error}</p>}
        {listing && (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <article className="space-y-6">
              <Gallery listing={listing} icon={House} />
              <div>
                <h1 className="font-grotesk text-2xl font-semibold tracking-tight text-ink-strong sm:text-3xl">{listing.headline}</h1>
                <p className="mt-2 text-ink-muted">{[listing.address, listing.city].filter(Boolean).join(', ')}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 text-sm sm:grid-cols-3">
                {[
                  ['Rent', `${peso(listing.monthlyRent)} a month`],
                  ['Type', HOME_TYPES[listing.homeType]],
                  ['Rooms', `${bedroomsOf(listing)}, ${bathroomsOf(listing)}`],
                  listing.areaSqm && ['Size', sqm(listing.areaSqm)],
                  ['Pets', listing.petsAllowed ? 'Allowed' : 'Not allowed'],
                  ['Parking', listing.hasParking ? (listing.parkingFee ? `${peso(listing.parkingFee)} a month` : 'Included') : 'None'],
                  ['Listed by', listing.listedBy],
                ].filter(Boolean).map(([label, value]) => <div key={label}><dt className="text-ink-muted">{label}</dt><dd className="mt-0.5 font-medium text-ink-strong">{value}</dd></div>)}
              </dl>
              {listing.description && <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{listing.description}</p>}
              <p className="rounded-lg border border-warning-line bg-warning-bg p-4 text-sm text-warning-ink"><strong>Before you pay anything:</strong> JPTL has not verified this landlord or the home. Visit it first, and don’t send a deposit or reservation fee before you’ve seen it and signed a contract.</p>
            </article>
            <aside className="card p-5 lg:sticky lg:top-20"><AskForm key={listing.id} listing={listing} onNavigate={onNavigate} /></aside>
          </div>
        )}
      </div>
    </PublicPage>
  );
};
