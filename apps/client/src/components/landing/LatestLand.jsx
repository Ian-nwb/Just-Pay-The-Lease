import React, { useEffect, useState } from 'react';
import { listingApi } from '../../services/api';
import { ListingCard } from '../public/ListingCard';
import { PublicLink } from '../public/PublicLink';

/** The newest real listings. Shows nothing when there are none. */
export const LatestLand = ({ onNavigate }) => {
  const [items, setItems] = useState([]);
  useEffect(() => { listingApi.search().then(({ data }) => setItems(data.items.slice(0, 3))).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <section className="border-b border-[var(--l-line)] py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-grotesk text-2xl font-semibold tracking-tight text-[var(--l-ink)] sm:text-3xl">Land available now</h2>
          <PublicLink href="/land" onNavigate={onNavigate} className="text-sm font-medium text-[var(--l-ink)] underline">See all land</PublicLink>
        </div>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((listing) => <li key={listing.id}><ListingCard listing={listing} onNavigate={onNavigate} /></li>)}</ul>
      </div>
    </section>
  );
};
