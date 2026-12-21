import React, { useEffect, useState } from 'react';
import { Bike, Car, Loader2, Truck } from 'lucide-react';
import { useMarket } from './MarketContext';
import { FieldError, MarketModal, ModalHeader } from './MarketUI';
import { ChoiceCard, Dropdown, Toggle } from './MarketControls';
import { LocationInput } from './LocationInput';
import { PhotoPicker } from './PhotoPicker';
import { marketApi } from '../../services/marketApi';

const inputClass = 'mt-1 w-full rounded-lg border px-3 py-2.5 text-sm';
const MAX_PHOTOS = 6;

/** Host composer for a monthly parking slot, optionally tied to one of their buildings. */
export function CreateParkingModal({ space, onClose }) {
  const market = useMarket();
  const editing = Boolean(space);
  const [buildings, setBuildings] = useState([]);
  const [form, setForm] = useState({
    property: space?.property?._id || '',
    title: space?.title || '',
    label: space?.label || '',
    location: space?.location || '',
    vehicle: space?.vehicle || 'car',
    covered: space?.covered ?? true,
    monthlyRate: space?.monthlyRate != null ? String(space.monthlyRate) : '',
    description: space?.description || '',
  });
  const [kept, setKept] = useState(space?.media || []);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  useEffect(() => {
    marketApi.listMyBuildings().then((rows) => setBuildings(Array.isArray(rows) ? rows : [])).catch(() => setBuildings([]));
  }, []);

  const pickBuilding = (id) => {
    const building = buildings.find((item) => String(item._id) === id);
    set({ property: id, ...(building && !form.location ? { location: building.location } : {}), ...(building && !form.title ? { title: `Parking at ${building.name}` } : {}) });
  };

  const submit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!form.title.trim()) next.title = 'Add a title.';
    if (!form.location.trim()) next.location = 'Add the location.';
    if (!(Number(form.monthlyRate) >= 1)) next.monthlyRate = 'Enter the monthly rate in pesos.';
    setErrors(next);
    if (Object.keys(next).length) return;
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, typeof value === 'string' ? value.trim() : String(value)));
    if (editing) data.append('keepMedia', JSON.stringify(kept.map((photo) => photo._id)));
    files.forEach((file) => data.append('photos', file));
    setSaving(true);
    try {
      if (editing) await marketApi.updateParking(space._id, data);
      else await marketApi.createParking(data);
      market.onParkingSaved();
      market.toast.success(editing ? 'Parking space updated.' : 'Your parking space is listed on the Market.');
      onClose();
    } catch (error) {
      setErrors({ form: error.message || 'Could not save the parking space.' });
      setSaving(false);
    }
  };

  return (
    <MarketModal open onClose={saving ? undefined : onClose} labelledBy="parking-composer-title" size="lg" closeOnBackdrop={false}>
      <ModalHeader id="parking-composer-title" title={editing ? 'Edit parking space' : 'List a parking space'} subtitle="Rented by the month. People message you to rent it; mark it rented when it's taken." onClose={saving ? undefined : onClose} />
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <span className="text-sm font-medium text-ink-strong">Building</span>
            <Dropdown
              label="Building"
              className="mt-1"
              value={form.property}
              onChange={pickBuilding}
              placeholder="Not in one of my buildings"
              groups={[{ items: [{ value: '', label: 'Not in one of my buildings' }, ...buildings.map((building) => ({ value: String(building._id), label: building.name, hint: building.location }))] }]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
            <label className="block">
              <span className="text-sm font-medium text-ink-strong">Title <span className="text-danger-ink">*</span></span>
              <input value={form.title} onChange={(event) => set({ title: event.target.value })} maxLength={200} aria-invalid={Boolean(errors.title)} placeholder="e.g. Covered slot near the elevator" className={inputClass} />
              <FieldError>{errors.title}</FieldError>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-ink-strong">Slot number</span>
              <input value={form.label} onChange={(event) => set({ label: event.target.value })} maxLength={40} placeholder="B2-14" className={inputClass} />
            </label>
          </div>
          <div>
            <span className="text-sm font-medium text-ink-strong">Location <span className="text-danger-ink">*</span></span>
            <LocationInput value={form.location} onChange={(location) => set({ location })} invalid={Boolean(errors.location)} placeholder="Start typing a city" className={inputClass} />
            <FieldError>{errors.location}</FieldError>
          </div>
          <fieldset>
            <legend className="text-sm font-medium text-ink-strong">For</legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {[['car', 'Car', Car], ['motorcycle', 'Motorcycle', Bike], ['suv_van', 'SUV / van', Truck]].map(([value, title, Icon]) => (
                <ChoiceCard key={value} name="parking-vehicle" value={value} checked={form.vehicle === value} onChange={(vehicle) => set({ vehicle })} icon={Icon} title={title} />
              ))}
            </div>
          </fieldset>
          <Toggle checked={form.covered} onChange={(covered) => set({ covered })} label="Covered parking" description={form.covered ? 'Roofed or basement slot' : 'Open-air slot'} />
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Monthly rate (₱) <span className="text-danger-ink">*</span></span>
            <input inputMode="decimal" value={form.monthlyRate} onChange={(event) => set({ monthlyRate: event.target.value.replace(/[^\d.]/g, '') })} aria-invalid={Boolean(errors.monthlyRate)} placeholder="3500" className={inputClass} />
            <FieldError>{errors.monthlyRate}</FieldError>
          </label>
          <PhotoPicker id="parking-photos" label="Photos" existing={kept} onRemoveExisting={(id) => setKept((current) => current.filter((photo) => photo._id !== id))} files={files} onFilesChange={setFiles} max={MAX_PHOTOS} />
          <label className="block">
            <span className="text-sm font-medium text-ink-strong">Description</span>
            <textarea value={form.description} onChange={(event) => set({ description: event.target.value })} maxLength={2000} rows={3} placeholder="Access hours, height limit, who can use it" className={inputClass} />
          </label>
          {errors.form && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{errors.form}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn btn-primary">{saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : editing ? 'Save changes' : 'List parking space'}</button>
        </div>
      </form>
    </MarketModal>
  );
}
