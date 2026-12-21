import React, { useEffect, useState } from 'react';
import { Building2, CalendarCheck, Loader2, Zap } from 'lucide-react';
import { useMarket } from './MarketContext';
import { FieldError, MarketModal, ModalHeader, Segmented } from './MarketUI';
import { PhotoPicker } from './PhotoPicker';
import { ChoiceCard, Dropdown, Stepper, TIME_OPTIONS } from './MarketControls';
import { LocationInput } from './LocationInput';
import { AMENITIES, MAX_STAY_PHOTOS, STAY_TYPE_LABELS } from './marketUtils';
import { marketApi } from '../../services/marketApi';
import { landlordApi } from '../../services/api';
import { stayTypeForCategory } from '../../utils/propertyTypes';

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

  // A new stay can start from one of the host's vacant units: rent it by the night while it's empty.
  const [vacant, setVacant] = useState([]);
  const [unitId, setUnitId] = useState('');
  const [copyingPhotos, setCopyingPhotos] = useState(false);
  const fromUnit = vacant.find(({ unit }) => String(unit._id || unit.id) === unitId) || null;
  useEffect(() => {
    if (editing) return undefined;
    let alive = true;
    landlordApi.getProperties()
      .then((res) => {
        if (!alive) return;
        const rows = (res?.data || []).flatMap((property) => (property.units || [])
          .filter((unit) => !unit.tenant && (unit.status || 'vacant') === 'vacant' && unit.isActive !== false && stayTypeForCategory(property.category))
          .map((unit) => ({ unit, property })));
        setVacant(rows);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [editing]);

  const pickUnit = async (id) => {
    setUnitId(id);
    const row = vacant.find(({ unit }) => String(unit._id || unit.id) === id);
    if (!row) return;
    const { unit, property } = row;
    setForm((current) => ({
      ...current,
      // The stay type follows the building: a unit in a hotel is a hotel room, and so on.
      stayType: stayTypeForCategory(property.category) || 'condo',
      title: unit.listing?.headline || `${property.name} ${unit.label}`,
      location: [property.address, property.city].filter(Boolean).join(', '),
      bedrooms: unit.bedrooms != null ? String(unit.bedrooms) : current.bedrooms,
      description: current.description || unit.listing?.description || '',
    }));
    // Copy the unit's listing photos into this stay as new uploads (the unit keeps its own).
    const urls = (unit.listing?.photos || []).map((photo) => photo.url).slice(0, MAX_STAY_PHOTOS);
    if (!urls.length) return;
    setCopyingPhotos(true);
    try {
      const copies = await Promise.all(urls.map(async (url, index) => {
        const blob = await (await fetch(url)).blob();
        return new File([blob], `unit-photo-${index + 1}.jpg`, { type: blob.type || 'image/jpeg' });
      }));
      setFiles((current) => [...current, ...copies].slice(0, MAX_STAY_PHOTOS));
    } catch {
      market.toast.error('The unit’s photos couldn’t be copied. Add photos below.');
    } finally {
      setCopyingPhotos(false);
    }
  };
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
    if (!editing && unitId) data.append('unitId', unitId);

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
          {!editing && vacant.length > 0 && (
            <div className="rounded-xl border border-line bg-surface-sunken p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-ink-strong"><Building2 className="h-4 w-4" aria-hidden="true" /> Start from a vacant unit <span className="font-normal text-ink-muted">(optional)</span></p>
              <p className="mt-0.5 text-xs text-ink-muted">Rent an empty unit by the night. We fill in the title, address and photos for you to check.</p>
              <div className="mt-2">
                <Dropdown
                  label="Vacant unit"
                  value={unitId}
                  onChange={pickUnit}
                  placeholder="Choose a vacant unit"
                  groups={Object.values(vacant.reduce((acc, { unit, property }) => {
                    const key = String(property._id || property.id);
                    acc[key] = acc[key] || { label: property.name, items: [] };
                    acc[key].items.push({ value: String(unit._id || unit.id), label: unit.label, hint: unit.monthlyRent ? `₱${Number(unit.monthlyRent).toLocaleString()} a month now` : property.city, icon: Building2 });
                    return acc;
                  }, {}))}
                />
              </div>
              {copyingPhotos && <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Copying the unit’s photos…</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span id="stay-type-label" className="text-sm font-medium text-ink-strong">Type</span>
            {fromUnit ? (
              <span className="text-sm text-ink-muted"><b className="text-ink-strong">{STAY_TYPE_LABELS[form.stayType]}</b> · set by {fromUnit.property.name} ({fromUnit.property.category})</span>
            ) : (
              <Segmented label="Stay type" size="md" value={form.stayType} onChange={(stayType) => setForm((current) => ({ ...current, stayType }))} options={Object.entries(STAY_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
            )}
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
            <div>
              <span id="stay-guests-label" className="text-sm font-medium text-ink-strong">Maximum guests <span className="text-danger-ink">*</span></span>
              <div className="mt-1"><Stepper labelledBy="stay-guests-label" unit="guests" value={form.maxGuests} onChange={(maxGuests) => setForm((current) => ({ ...current, maxGuests: String(maxGuests) }))} /></div>
              <FieldError>{errors.maxGuests}</FieldError>
            </div>
            <div>
              <span className="text-sm font-medium text-ink-strong">Bedrooms</span>
              <Dropdown
                label="Bedrooms"
                className="mt-1"
                value={form.bedrooms}
                onChange={(bedrooms) => setForm((current) => ({ ...current, bedrooms }))}
                groups={[{ items: [{ value: '', label: 'Not specified' }, { value: '0', label: 'Studio' }, ...[1, 2, 3, 4, 5, 6].map((count) => ({ value: String(count), label: `${count} bedroom${count === 1 ? '' : 's'}` }))] }]}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[['checkInTime', 'Check-in'], ['checkOutTime', 'Check-out']].map(([key, label]) => (
                <div key={key}>
                  <span className="text-sm font-medium text-ink-strong">{label}</span>
                  <Dropdown
                    label={`${label} time`}
                    className="mt-1"
                    value={form[key]}
                    onChange={(time) => setForm((current) => ({ ...current, [key]: time }))}
                    groups={[{ items: TIME_OPTIONS }]}
                  />
                </div>
              ))}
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
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              <ChoiceCard name="booking-mode" value="request" checked onChange={() => {}} icon={CalendarCheck} title="Request to Book" hint="You approve or decline each request." />
              <ChoiceCard name="booking-mode" value="instant" checked={false} disabled onChange={() => {}} icon={Zap} title="Instant Book" hint="With payment. Coming in a later release." />
            </div>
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
