import React, { useEffect, useState } from 'react';
import { homeApi, listingApi } from '../../services/api';
import { HomeCard, ListingCard, StayCard } from '../public/ListingCard';
import { marketApi } from '../../services/marketApi';
import { PublicLink } from '../public/PublicLink';
import { ListingsEmpty, ListingsLoading } from './ListingsPlaceholder';

/** The three newest real listings. The section always shows: a placeholder while loading, a note when empty. */
const Latest = ({ request, title, href, linkText, empty, Card, onNavigate }) => {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let alive = true;
    request().then(({ data }) => { if (alive) setItems((data?.items || []).slice(0, 3)); }).catch(() => { if (alive) setItems([]); });
    return () => { alive = false; };
  }, [request]);
  return (
    <section className="landing-latest px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-grotesk text-2xl font-semibold tracking-[-0.02em] text-[var(--l-ink)] sm:text-3xl">{title}</h2>
          <PublicLink href={href} onNavigate={onNavigate} className="text-sm font-medium text-[var(--l-ink)] underline underline-offset-4 hover:text-[var(--l-muted)]">{linkText}</PublicLink>
        </div>
        {items === null && <ListingsLoading />}
        {items?.length === 0 && <ListingsEmpty message={empty} onNavigate={onNavigate} />}
        {items?.length > 0 && <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((listing) => <li key={listing.id}><Card listing={listing} onNavigate={onNavigate} /></li>)}</ul>}
      </div>
    </section>
  );
};

export const LatestLand = ({ onNavigate }) => <Latest request={listingApi.search} title="Land available now" empty="No land is listed right now. New lots show up here as soon as owners publish them." href="/land" linkText="See all land" Card={ListingCard} onNavigate={onNavigate} />;
export const LatestHomes = ({ onNavigate }) => <Latest request={homeApi.search} title="Homes available now" empty="No homes are listed right now. New homes show up here as soon as hosts publish them." href="/homes" linkText="See all homes" Card={HomeCard} onNavigate={onNavigate} />;

// Market stays come back in their own shape; map them to what the cards use.
const searchStays = () => marketApi.searchStays({ limit: 3 }).then((page) => ({
  data: { items: (page?.items || []).map((stay) => ({ ...stay, id: stay._id, headline: stay.title, photos: (stay.media || []).map((photo) => photo.url) })) },
}));
export const LatestStays = ({ onNavigate }) => <Latest request={searchStays} title="Stays available now" empty="No stays are listed right now. New stays show up here as soon as hosts publish them." href="/market" linkText="See all stays" Card={StayCard} onNavigate={onNavigate} />;
