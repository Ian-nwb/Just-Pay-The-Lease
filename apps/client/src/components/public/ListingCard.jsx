import React from 'react';
import { BedDouble, House, LandPlot } from 'lucide-react';
import { STAY_TYPE_LABELS } from '../market/marketUtils';
import { HOME_TYPES, bedroomsOf } from '../homes/homeFormat';
import { ZONING, peso, sqm } from '../land/landFormat';
import { PublicLink } from './PublicLink';

export const placeOf = (listing) => [listing.city, listing.province].filter(Boolean).join(', ');
export const monthlyRent = (listing) => (listing.askingRate ? peso(Math.round(listing.askingRate * listing.areaSqm)) : null);

export const ListingPhoto = ({ src, alt = '', className, icon: Icon = LandPlot }) => (src
  ? <img src={src} alt={alt} loading="lazy" className={`object-cover ${className}`} />
  : <div className={`flex items-center justify-center bg-surface-hover text-ink-muted ${className}`}><Icon className="h-8 w-8" aria-hidden="true" /></div>);

export const ListingCard = ({ listing, onNavigate }) => (
  <PublicLink href={`/land/${listing.id}`} onNavigate={onNavigate} className="card group flex h-full flex-col overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2">
    <ListingPhoto src={listing.photos[0]} className="aspect-[16/10] w-full" />
    <div className="flex flex-1 flex-col gap-2 p-4">
      <h3 className="title-card group-hover:underline">{listing.headline}</h3>
      <p className="text-sm text-ink-muted">{placeOf(listing)}</p>
      <p className="text-sm">{sqm(listing.areaSqm)} · {ZONING[listing.zoning]}</p>
      <p className="mt-auto pt-2 text-sm"><span className="text-base font-semibold text-ink-strong">{monthlyRent(listing) || 'Ask for price'}</span>{listing.askingRate && ` a month (${peso(listing.askingRate)} per sqm)`}</p>
    </div>
  </PublicLink>
);

export const HomeCard = ({ listing, onNavigate }) => (
  <PublicLink href={`/homes/${listing.id}`} onNavigate={onNavigate} className="card group flex h-full flex-col overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2">
    <ListingPhoto src={listing.photos[0]} icon={House} className="aspect-[16/10] w-full" />
    <div className="flex flex-1 flex-col gap-2 p-4">
      <h3 className="title-card group-hover:underline">{listing.headline}</h3>
      <p className="text-sm text-ink-muted">{listing.city}</p>
      <p className="text-sm">{[HOME_TYPES[listing.homeType], bedroomsOf(listing), listing.areaSqm && sqm(listing.areaSqm)].filter(Boolean).join(' · ')}</p>
      <p className="mt-auto pt-2 text-sm"><span className="text-base font-semibold text-ink-strong">{peso(listing.monthlyRent)}</span> a month</p>
    </div>
  </PublicLink>
);

/** A Quick Stay from the Market, in the same card as homes and land. Opens the stay on the Market. */
export const StayCard = ({ listing, onNavigate }) => (
  <PublicLink href={`/market?stay=${listing.id}`} onNavigate={onNavigate} className="card group flex h-full flex-col overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2">
    <ListingPhoto src={listing.photos[0]} icon={BedDouble} className="aspect-[16/10] w-full" />
    <div className="flex flex-1 flex-col gap-2 p-4">
      <h3 className="title-card group-hover:underline">{listing.headline}</h3>
      <p className="text-sm text-ink-muted">{listing.location}</p>
      <p className="text-sm">{[STAY_TYPE_LABELS[listing.stayType], listing.bedrooms === 0 ? 'Studio' : listing.bedrooms && `${listing.bedrooms} ${listing.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`, listing.maxGuests && `up to ${listing.maxGuests} guests`].filter(Boolean).join(' · ')}</p>
      <p className="mt-auto pt-2 text-sm"><span className="text-base font-semibold text-ink-strong">{peso(listing.pricePerNight)}</span> a night</p>
    </div>
  </PublicLink>
);
