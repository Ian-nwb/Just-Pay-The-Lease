import React, { useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

const MAX_PHOTOS = 8;

/** Photos of a public listing. Each change is saved right away, then `reload` runs. */
export const ListingPhotos = ({ photos, onAdd, onRemove, reload }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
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
    return run(async () => { for (const file of files) await onAdd(file); });
  };
  return (
    <section className="space-y-2">
      <h3 className="title-card">Photos</h3>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <img src={photo.url} alt={`Photo ${index + 1}`} className="aspect-[4/3] w-full rounded-lg border border-line object-cover" />
              <button type="button" disabled={busy} onClick={() => run(() => onRemove(photo.id))} aria-label={`Remove photo ${index + 1}`} className="btn btn-secondary btn-sm btn-icon absolute right-1 top-1"><Trash2 className="h-3.5 w-3.5" /></button>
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
