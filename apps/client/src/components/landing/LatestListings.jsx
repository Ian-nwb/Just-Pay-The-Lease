import React, { useEffect, useState } from 'react';
import { homeApi, listingApi } from '../../services/api';
import { HomeCard, ListingCard } from '../public/ListingCard';
import { PublicLink } from '../public/PublicLink';

/** The three newest real listings. Shows nothing when there are none. */
const Latest = ({ request, title, href, linkText, Card, onNavigate }) => {
  const [items, setItems] = useState([]);
  useEffect(() => { request().then(({ data }) => setItems(data.items.slice(0, 3))).catch(() => {}); }, [request]);
  if (!items.length) return null;
  return (
    <section className="landing-latest px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-grotesk text-2xl font-semibold tracking-[-0.02em] text-[var(--l-ink)] sm:text-3xl">{title}</h2>
          <PublicLink href={href} onNavigate={onNavigate} className="text-sm font-medium text-[var(--l-ink)] underline underline-offset-4 hover:text-[var(--l-muted)]">{linkText}</PublicLink>
        </div>
        <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((listing) => <li key={listing.id}><Card listing={listing} onNavigate={onNavigate} /></li>)}</ul>
      </div>
    </section>
  );
};

export const LatestLand = ({ onNavigate }) => <Latest request={listingApi.search} title="Land available now" href="/land" linkText="See all land" Card={ListingCard} onNavigate={onNavigate} />;
export const LatestHomes = ({ onNavigate }) => <Latest request={homeApi.search} title="Homes available now" href="/homes" linkText="See all homes" Card={HomeCard} onNavigate={onNavigate} />;
