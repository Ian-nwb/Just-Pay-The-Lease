import React from 'react';
import { HOME_TYPES } from '../components/homes/homeFormat';
import { Field } from '../components/land/LandDialog';
import { HomeCard } from '../components/public/ListingCard';
import { ListingResults, useListingSearch } from '../components/public/ListingResults';
import { PublicPage } from '../components/public/PublicPage';
import { homeApi } from '../services/api';

const EMPTY = { q: '', homeType: '', bedrooms: '', maxRent: '' };

/** Public search of vacant homes that landlords are offering for rent. */
export const HomesPage = ({ onNavigate }) => {
  const search = useListingSearch(homeApi.search, EMPTY);
  const { bind } = search;
  return (
    <PublicPage title="Homes for rent" onNavigate={onNavigate}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="font-grotesk text-3xl font-semibold tracking-tight text-ink-strong sm:text-4xl">Homes for rent</h1>
          <p className="mt-2 text-ink-muted">Apartments, houses and rooms that are free now. Message the landlord directly, no account needed.</p>
        </div>
        <form role="search" onSubmit={(event) => event.preventDefault()} className="card grid grid-cols-2 gap-3 p-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Field label="City or keyword" type="search" maxLength={100} className="col-span-2 lg:col-span-1" {...bind('q')} />
          <Field label="Type" as="select" className="col-span-2 lg:col-span-1" {...bind('homeType')}>
            <option value="">Any</option>
            {Object.entries(HOME_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Field>
          <Field label="Bedrooms" as="select" {...bind('bedrooms')}>
            <option value="">Any</option>
            {[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value} or more</option>)}
          </Field>
          <Field label="Rent up to (₱)" type="number" min="0" {...bind('maxRent')} />
        </form>
        <ListingResults search={search} noneText="No homes are listed right now. Please check again soon." noMatchText="No homes match your search." Card={HomeCard} onNavigate={onNavigate} />
      </div>
    </PublicPage>
  );
};
