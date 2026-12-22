import React, { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Camera, Clock, IdCard, ShieldAlert, X } from 'lucide-react';
import { verificationApi } from '../../services/api';

const MAX_MB = 8;
const ACCEPT = 'image/jpeg,image/png,image/webp';

/** A photo slot with a preview. `capture` opens the right camera on phones. */
function PhotoPicker({ id, label, hint, file, onChange, capture, optional = false }) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <div>
      <label htmlFor={id} className="label">{label}{optional && <span className="font-normal text-ink-muted"> (optional)</span>}</label>
      <div className="relative flex aspect-[3/2] items-center justify-center overflow-hidden rounded-lg border border-dashed border-line bg-surface-sunken">
        {preview ? (
          <>
            <img src={preview} alt={`${label} preview`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface/90 text-ink shadow" aria-label={`Remove ${label.toLowerCase()}`}>
              <X className="h-4 w-4" />
            </button>
          </>
        ) : (
          <label htmlFor={id} className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-ink-muted">
            <Camera className="h-5 w-5" aria-hidden="true" />
            <span className="font-medium text-ink">Take or choose a photo</span>
            <span>{hint}</span>
          </label>
        )}
        <input
          id={id}
          type="file"
          accept={ACCEPT}
          capture={capture}
          className="sr-only"
          onChange={(event) => { onChange(event.target.files?.[0] || null); event.target.value = ''; }}
        />
      </div>
    </div>
  );
}

const STATUS = {
  approved: { icon: BadgeCheck, badge: 'badge-success', label: 'Verified' },
  pending: { icon: Clock, badge: 'badge-warning', label: 'Under review' },
  rejected: { icon: ShieldAlert, badge: 'badge-danger', label: 'Not approved' },
  none: { icon: IdCard, badge: 'badge-neutral', label: 'Not verified' },
};

/**
 * Host ID check for Settings: a photo of a government ID and a selfie holding it. JPTL reviews it
 * by hand, and listings can only go public once it is approved.
 */
export const IdentityVerification = ({ id = 'identity-verification', onChange }) => {
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ idType: '', legalName: '', idFront: null, idBack: null, selfie: null, consent: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => verificationApi.getMine()
    .then((res) => { setState(res.data); setLoadError(''); })
    .catch((err) => setLoadError(err.message || 'Could not load your verification status.'));
  useEffect(() => { load(); }, []);

  if (loadError) {
    return (
      <div id={id} className="card flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-danger-ink" role="alert">
        {loadError}
        <button type="button" onClick={load} className="btn btn-secondary btn-sm">Try again</button>
      </div>
    );
  }
  if (!state) return <div id={id} className="card h-40 p-6 motion-safe:animate-pulse" aria-busy="true" />;
  if (!state.canSubmit) return null;

  const status = STATUS[state.status] || STATUS.none;
  const StatusIcon = status.icon;
  const canSend = state.status === 'none' || state.status === 'rejected';
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const pickPhoto = (key) => (file) => {
    if (file && file.size > MAX_MB * 1024 * 1024) { setError(`Each photo must be ${MAX_MB} MB or smaller.`); return; }
    setError('');
    set(key)(file);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.idType) return setError('Choose the type of ID.');
    if (form.legalName.trim().length < 3) return setError('Enter your full name exactly as it appears on the ID.');
    if (!form.idFront) return setError('Add a photo of the front of your ID.');
    if (!form.selfie) return setError('Add a selfie holding your ID.');
    if (!form.consent) return setError('Agree to let JPTL check your ID before sending it.');
    setBusy(true);
    try {
      const res = await verificationApi.submit(form);
      setState(res.data);
      onChange?.(res.data);
      setForm({ idType: '', legalName: '', idFront: null, idBack: null, selfie: null, consent: false });
    } catch (err) {
      setError(err.message || 'Could not send your ID. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id={id} className="card space-y-5 p-6 text-sm" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-prose">
          <h2 id={`${id}-title`} className="title-card flex items-center gap-2"><IdCard className="h-4 w-4 text-brand" aria-hidden="true" /> Identity verification</h2>
          <p className="text-xs text-ink-muted">
            Before your listings go public, JPTL checks that you are who you say you are. Send a photo of a government ID and a selfie holding it. A person at JPTL compares them; nobody else sees them.
          </p>
        </div>
        <span className={`badge ${status.badge} inline-flex items-center gap-1`}><StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />{status.label}</span>
      </div>

      {state.status === 'approved' && (
        <p className="rounded-lg border border-success-line bg-success-bg p-4 text-success-ink">
          You’re verified{state.verifiedAt ? ` since ${new Date(state.verifiedAt).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}` : ''}. You can publish listings, and they show a Verified host badge.
        </p>
      )}
      {state.status === 'pending' && (
        <p className="rounded-lg border border-warning-line bg-warning-bg p-4 text-warning-ink">
          We got your {state.latest?.idTypeLabel || 'ID'} and selfie{state.latest?.submittedAt ? ` on ${new Date(state.latest.submittedAt).toLocaleDateString('en-PH', { month: 'long', day: 'numeric' })}` : ''}. JPTL usually reviews it within one business day, and you’ll get a notification. Hosting opens as soon as it’s approved.
        </p>
      )}
      {state.status === 'rejected' && (
        <p className="rounded-lg border border-danger-line bg-danger-bg p-4 text-danger-ink">
          Your last ID check wasn’t approved{state.rejectReason ? `: ${state.rejectReason}` : '.'} Send new photos below.
        </p>
      )}

      {canSend && (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-type`} className="label">Type of ID</label>
              <select id={`${id}-type`} className="input w-full" value={form.idType} onChange={(e) => set('idType')(e.target.value)}>
                <option value="">Choose one</option>
                {state.idTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-name`} className="label">Full name on the ID</label>
              <input id={`${id}-name`} className="input w-full" autoComplete="name" maxLength={160} value={form.legalName} onChange={(e) => set('legalName')(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <PhotoPicker id={`${id}-front`} label="Front of ID" hint="All four corners, no glare" file={form.idFront} onChange={pickPhoto('idFront')} capture="environment" />
            <PhotoPicker id={`${id}-back`} label="Back of ID" hint="If it has details on the back" file={form.idBack} onChange={pickPhoto('idBack')} capture="environment" optional />
            <PhotoPicker id={`${id}-selfie`} label="Selfie holding the ID" hint="Face and ID both clear" file={form.selfie} onChange={pickPhoto('selfie')} capture="user" />
          </div>
          <p className="text-xs text-ink-muted">JPG, PNG or WebP, up to {MAX_MB} MB each. Take them in good light, without filters.</p>

          <label className="flex items-start gap-3 text-xs text-ink-soft">
            <input type="checkbox" className="checkbox mt-0.5 shrink-0" checked={form.consent} onChange={(e) => set('consent')(e.target.checked)} />
            <span>I agree that JPTL may store these photos privately and use them only to confirm my identity, as described in the <a href="/privacy" className="underline underline-offset-2">Privacy Policy</a>. If my check isn’t approved, the photos are deleted.</span>
          </label>

          {error && <p role="alert" className="text-danger-ink">{error}</p>}
          <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Sending…' : 'Send for review'}</button>
        </form>
      )}
    </section>
  );
};

/** A short notice for hosts who still need the ID check, with a link to Settings. Hidden once verified. */
export const VerifyIdentityNotice = ({ onOpenSettings }) => {
  const [state, setState] = useState(null);
  useEffect(() => { verificationApi.getMine().then((res) => setState(res.data)).catch(() => {}); }, []);
  if (!state?.required || !state.canSubmit || state.status === 'approved') return null;
  const pending = state.status === 'pending';
  const text = pending
    ? 'Your ID check is being reviewed. You can prepare listings now; they go public once JPTL approves it.'
    : state.status === 'rejected'
      ? `Your ID check wasn’t approved${state.rejectReason ? `: ${state.rejectReason}` : '.'} Send new photos to publish listings.`
      : 'Verify your identity to publish listings. It takes a photo of a government ID and a selfie.';
  return (
    <div role="status" className={`card flex flex-wrap items-center justify-between gap-3 p-4 text-sm ${pending ? 'text-warning-ink' : 'text-ink'}`}>
      <span className="flex items-center gap-2">{pending ? <Clock className="h-4 w-4 shrink-0" aria-hidden="true" /> : <IdCard className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}{text}</span>
      {!pending && <button type="button" onClick={onOpenSettings} className="btn btn-primary btn-sm">Verify now</button>}
    </div>
  );
};
