import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useMarket } from './MarketContext';
import { FieldError, MarketModal, ModalHeader, Segmented } from './MarketUI';
import { PhotoPicker } from './PhotoPicker';
import { LocationInput } from './LocationInput';
import { AMENITIES, MAX_STAY_PHOTOS } from './marketUtils';
import { marketApi } from '../../services/marketApi';

const inputClass = 'mt-1 w-full rounded-lg border px-3 py-2.5 text-sm';

/** Host composer for Quick Stays (condo units and hotel rooms). Request to Book only for now. */
export function CreateStayModal({ stay, onClose }) {
  const market = useMarket();
  const editing = Boolean(stay);
  const [form, setForm] = useState({
    title: stay?.title || '',
    stayType: stay?.stayType || 'condo',
    location: stay?.location || '',
    pricePerNight: stay?.pricePerNight != null ? String(stay.pricePerNight) : '',
    maxGuests: stay?.maxGuests != null ? String(stay.maxGuests) : '2',
    bedrooms: stay?.bedrooms != null ? String(stay.bedrooms) : '',
    checkInTime: stay?.checkInTime || '14:00',
    checkOutTime: stay?.checkOutTime || '12:00',
    description: stay?.description || '',
    houseRules: stay?.houseRules || '',
  });
  const [amenities, setAmenities] = useState(stay?.amenities || []);
  const [kept, setKept] = useState(stay?.media || []);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const toggleAmenity = (value) => setAmenities((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));

  const submit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const price = Number(form.pricePerNight);
    const guests = Number(form.maxGuests);
    if (!form.title.trim()) nextErrors.title = 'Add a title.';
    if (!form.location.trim()) nextErrors.location = 'Add the location.';
    if (!Number.isFinite(price) || price < 1) nextErrors.pricePerNight = 'Enter the nightly rate in pesos.';
    if (!Number.isInteger(guests) || guests < 1 || guests > 50) nextErrors.maxGuests = 'Enter 1 to 50 guests.';
    if (kept.length + files.length === 0) nextErrors.photos = 'Add at least one photo.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, String(value).trim()));
    data.append('amenities', JSON.stringify(amenities));
    if (editing) data.append('keepMedia', JSON.stringify(kept.map((photo) => photo._id)));
    files.forEach((file) => data.append('photos', file));

    setSaving(true);
    try {
      const saved = editing ? await marketApi.updateStay(stay._id, data) : await marketApi.createStay(data);
      market.onStaySaved(saved, { created: !editing });
      market.toast.success(editing ? 'Stay updated.' : 'Your stay is listed in Quick Stays.');
      onClose();
    } catch (error) {
      setErrors({ form: error.message || 'Could not save the stay.' });
      setSaving(false);
    }
  };

  return (
    <MarketModal open onClose={saving ? undefined : onClose} labelledBy="stay-composer-title" size="lg" closeOnBackdrop={false}>
      <ModalHeader id="stay-composer-title" title={editing ? 'Edit stay' : 'List a Quick Stay'} subtitle="Short stays for a few nights. Guests send a request; you approve or decline." onClose={saving ? undefined : onClose} />
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span id="stay-type-label" className="text-sm font-medium text-ink-strong">Type</span>
            <Segmented label="Stay type" size="md" value={form.stayType} onChange={(stayType) => setForm((current) => ({ ...current, stayType }))} options={[{ value: 'condo', label: 'Condo' }, { value: 'hotel', label: 'Hotel' }]} />
          </div>
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Title <span className="text-danger-ink">*</span></span>
            <input value={form.title} onChange={set('title')} maxLength={200} aria-invalid={Boolean(errors.title)} placeholder={form.stayType === 'hotel' ? 'e.g. Harbor View Hotel: Deluxe King' : 'e.g. Azure Urban Resort 1BR with pool view'} className={inputClass} />
            <FieldError>{errors.title}</FieldError>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-sm font-medium text-ink-strong">Location <span className="text-danger-ink">*</span></span>
              <LocationInput value={form.location} onChange={(location) => setForm((current) => ({ ...current, location }))} invalid={Boolean(errors.location)} placeholder="Start typing a city, e.g. Parañaque" className={inputClass} />
              <FieldError>{errors.location}</FieldError>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink-strong">Price per night (₱) <span className="text-danger-ink">*</span></span>
              <input inputMode="decimal" value={form.pricePerNight} onChange={(event) => setForm((current) => ({ ...current, pricePerNight: event.target.value.replace(/[^\d.]/g, '') }))} aria-invalid={Boolean(errors.pricePerNight)} placeholder="2800" className={inputClass} />
              <FieldError>{errors.pricePerNight}</FieldError>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink-strong">Maximum guests <span className="text-danger-ink">*</span></span>
              <input type="number" min={1} max={50} value={form.maxGuests} onChange={set('maxGuests')} aria-invalid={Boolean(errors.maxGuests)} className={inputClass} />
              <FieldError>{errors.maxGuests}</FieldError>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink-strong">Bedrooms</span>
              <select value={form.bedrooms} onChange={set('bedrooms')} className={inputClass}>
                <option value="">Not specified</option>
                <option value="0">Studio</option>
                {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={String(count)}>{count} bedroom{count === 1 ? '' : 's'}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm font-medium text-ink-strong">Check-in</span>
                <input type="time" value={form.checkInTime} onChange={set('checkInTime')} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-ink-strong">Check-out</span>
                <input type="time" value={form.checkOutTime} onChange={set('checkOutTime')} className={inputClass} />
              </label>
            </div>
          </div>

          <PhotoPicker
            id="stay-photos"
            label="Photos"
            required
            hint="The first photo is the cover."
            existing={kept}
            onRemoveExisting={(id) => setKept((current) => current.filter((photo) => photo._id !== id))}
            files={files}
            onFilesChange={setFiles}
            max={MAX_STAY_PHOTOS}
            error={errors.photos}
          />

          <fieldset>
            <legend className="text-sm font-medium text-ink-strong">Amenities</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {AMENITIES.map(({ value, icon: Icon }) => {
                const active = amenities.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAmenity(value)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors ${active ? 'border-ink-strong bg-ink-strong text-surface' : 'border-line bg-surface text-ink hover:border-line-strong'}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" /> {value}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Description</span>
            <textarea value={form.description} onChange={set('description')} maxLength={3000} rows={4} placeholder="The space, the view, what’s nearby" className={inputClass} />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">House rules</span>
            <textarea value={form.houseRules} onChange={set('houseRules')} maxLength={1000} rows={2} placeholder="e.g. No smoking. Quiet hours 10 PM to 7 AM." className={inputClass} />
          </label>

          <fieldset className="rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-medium text-ink-strong">Booking</legend>
            <label className="flex items-start gap-2.5 text-sm text-ink">
              <input type="radio" name="booking-mode" checked readOnly className="mt-1" />
              <span><span className="font-medium text-ink-strong">Request to Book.</span> You approve or decline each request.</span>
            </label>
            <label className="mt-2 flex items-start gap-2.5 text-sm text-ink-muted">
              <input type="radio" name="booking-mode" disabled className="mt-1" />
              <span>Instant Book with payment: coming in a later release.</span>
            </label>
          </fieldset>
          {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{errors.form}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : editing ? 'Save changes' : 'List stay'}
          </button>
        </div>
      </form>
    </MarketModal>
  );
}
