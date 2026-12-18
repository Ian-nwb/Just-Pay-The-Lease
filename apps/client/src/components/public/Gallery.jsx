import React, { useState } from 'react';
import { ListingPhoto } from './ListingCard';

export const Gallery = ({ listing, icon }) => {
  const [shown, setShown] = useState(0);
  return (
    <div className="space-y-2">
      <ListingPhoto icon={icon} src={listing.photos[shown]} alt={`${listing.headline}, photo ${shown + 1}`} className="aspect-[16/9] w-full rounded-xl border border-line" />
      {listing.photos.length > 1 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {listing.photos.map((src, index) => (
            <button key={src} type="button" onClick={() => setShown(index)} aria-label={`Show photo ${index + 1}`} aria-pressed={shown === index} className={`overflow-hidden rounded-lg border-2 ${shown === index ? 'border-ink-strong' : 'border-transparent'}`}><ListingPhoto icon={icon} src={src} className="aspect-[4/3] w-full" /></button>
          ))}
        </div>
      )}
    </div>
  );
};
