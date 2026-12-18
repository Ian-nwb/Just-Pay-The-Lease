import React from 'react';
import { Field } from '../components/land/LandDialog';
import { LandLeaseNote } from '../components/land/LandLeaseNote';
import { ZONING } from '../components/land/landFormat';
import { ListingCard } from '../components/public/ListingCard';
import { PublicPage } from '../components/public/PublicPage';
import { ListingResults, useListingSearch } from '../components/public/ListingResults';
import { listingApi } from '../services/api';

const EMPTY = { q: '', zoning: '', minSqm: '', maxSqm: '' };

/** Public search of land that owners are offering for lease. */
export const ListingsPage = ({ onNavigate }) => {
  const search = useListingSearch(listingApi.search, EMPTY);
  const { bind } = search;

  return (
    <PublicPage title="Land for lease" onNavigate={onNavigate}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="font-grotesk text-3xl font-semibold tracking-tight text-ink-strong sm:text-4xl">Land for lease</h1>
          <p className="mt-2 text-ink-muted">Commercial lots, yards and pads in the Philippines, offered by their owners.</p>
        </div>
        <LandLeaseNote />
        <form role="search" onSubmit={(event) => event.preventDefault()} className="card grid grid-cols-2 gap-3 p-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Field label="City, province or keyword" type="search" maxLength={100} className="col-span-2 lg:col-span-1" {...bind('q')} />
          <Field label="Zoning" as="select" className="col-span-2 sm:col-span-2 lg:col-span-1" {...bind('zoning')}>
            <option value="">Any</option>
            {Object.entries(ZONING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Field>
          <Field label="From (sqm)" type="number" min="0" {...bind('minSqm')} />
          <Field label="Up to (sqm)" type="number" min="0" {...bind('maxSqm')} />
        </form>

        <ListingResults search={search} noneText="No land is listed right now. Please check again soon." noMatchText="No land matches your search." Card={ListingCard} onNavigate={onNavigate} />
      </div>
    </PublicPage>
  );
};
