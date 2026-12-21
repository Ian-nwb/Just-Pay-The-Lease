import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useMarket } from './MarketContext';
import { FieldError, MarketModal, ModalHeader } from './MarketUI';
import { PhotoPicker } from './PhotoPicker';
import { Dropdown } from './MarketControls';
import { LocationInput } from './LocationInput';
import { LISTING_TYPE_LABELS, MAX_POST_PHOTOS } from './marketUtils';
import { marketApi } from '../../services/marketApi';

const inputClass = 'mt-1 w-full rounded-lg border px-3 py-2.5 text-sm';

/** Host composer for feed posts. Title plus a description or photos; everything else is optional. */
export function CreatePostModal({ post, onClose }) {
  const market = useMarket();
  const editing = Boolean(post);
  const [form, setForm] = useState({
    title: post?.title || '',
    body: post?.body || '',
    listingType: post?.listingType || '',
    location: post?.location || '',
    size: post?.size || '',
    contactPerson: post?.contactPerson || '',
  });
  const [kept, setKept] = useState(post?.media || []);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = 'Add a title.';
    if (!form.body.trim() && kept.length + files.length === 0) nextErrors.body = 'Add a description or at least one photo.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value.trim()));
    if (editing) data.append('keepMedia', JSON.stringify(kept.map((photo) => photo._id)));
    files.forEach((file) => data.append('photos', file));

    setSaving(true);
    try {
      const saved = editing ? await marketApi.updatePost(post._id, data) : await marketApi.createPost(data);
      market.onPostSaved(saved, { created: !editing });
      market.toast.success(editing ? 'Post updated.' : 'Your post is live in the feed.');
      onClose();
    } catch (error) {
      setErrors({ form: error.message || 'Could not save the post.' });
      setSaving(false);
    }
  };

  return (
    <MarketModal open onClose={saving ? undefined : onClose} labelledBy="post-composer-title" size="lg" closeOnBackdrop={false}>
      <ModalHeader id="post-composer-title" title={editing ? 'Edit post' : 'Create a post'} subtitle="Shown in the public Market feed. People reply by private message; there are no public comments." onClose={saving ? undefined : onClose} />
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Title <span className="text-danger-ink">*</span></span>
            <input value={form.title} onChange={set('title')} maxLength={200} required aria-invalid={Boolean(errors.title)} placeholder="e.g. Sunny 1BR near Banawe, ready for January" className={inputClass} />
            <FieldError>{errors.title}</FieldError>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Description</span>
            <textarea value={form.body} onChange={set('body')} maxLength={3000} rows={4} aria-invalid={Boolean(errors.body)} placeholder="What’s included, move-in date, terms…" className={inputClass} />
            <FieldError>{errors.body}</FieldError>
          </label>
          <PhotoPicker
            id="post-photos"
            label="Photos"
            existing={kept}
            onRemoveExisting={(id) => setKept((current) => current.filter((photo) => photo._id !== id))}
            files={files}
            onFilesChange={setFiles}
            max={MAX_POST_PHOTOS}
          />

          <fieldset className="space-y-3 rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-medium text-ink-strong">Listing details <span className="font-normal text-ink-muted">(optional)</span></legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="block">
                <span id="post-type-label" className="text-xs font-medium text-ink-soft">Type</span>
                <Dropdown
                  label="Listing type"
                  className="mt-1"
                  value={form.listingType}
                  onChange={(listingType) => setForm((current) => ({ ...current, listingType }))}
                  groups={[{ items: [{ value: '', label: 'Not specified' }, ...Object.entries(LISTING_TYPE_LABELS).map(([value, label]) => ({ value, label }))] }]}
                />
              </div>
              <label className="block">
                <span className="text-xs font-medium text-ink-soft">Location</span>
                <LocationInput value={form.location} onChange={(location) => setForm((current) => ({ ...current, location }))} placeholder="e.g. Quezon City" className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink-soft">Size</span>
                <input value={form.size} onChange={set('size')} maxLength={60} placeholder="e.g. 45 sqm" className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-ink-soft">Person to contact</span>
                <input value={form.contactPerson} onChange={set('contactPerson')} maxLength={160} placeholder="Name and number" className={inputClass} />
              </label>
            </div>
            <p className="text-xs text-ink-muted">Contact details you add here are public. Leave them out to receive questions by message only.</p>
          </fieldset>
          {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{errors.form}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : editing ? 'Save changes' : 'Publish post'}
          </button>
        </div>
      </form>
    </MarketModal>
  );
}
