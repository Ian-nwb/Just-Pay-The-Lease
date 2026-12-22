import React, { useEffect, useState } from 'react';
import { verificationsApi } from '../services/superadminApi';

const FILTERS = { pending: 'To review', approved: 'Approved', rejected: 'Rejected' };
const PHOTO_LABELS = { idFront: 'Front of ID', idBack: 'Back of ID', selfie: 'Selfie holding the ID' };
const REJECT_REASONS = [
  'The ID photo is blurry or cut off.',
  'The selfie doesn’t clearly show your face and the ID.',
  'The face in the selfie doesn’t match the ID.',
  'The name doesn’t match the ID.',
  'The ID is expired.',
];
const date = (value) => (value ? new Date(value).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** One private photo, loaded with the superadmin token and shown from memory. Click opens it full size. */
function PrivatePhoto({ id, kind }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl = '';
    let alive = true;
    verificationsApi.photo(id, kind)
      .then((blob) => { if (!alive) return; objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id, kind]);
  return (
    <figure className="space-y-1.5">
      <figcaption className="text-xs font-medium text-ink-soft">{PHOTO_LABELS[kind]}</figcaption>
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-sunken">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="block h-full w-full" aria-label={`Open ${PHOTO_LABELS[kind].toLowerCase()} full size`}>
            <img src={url} alt={PHOTO_LABELS[kind]} className="h-full w-full object-contain" />
          </a>
        ) : <span className="text-xs text-ink-muted">{failed ? 'Could not load the photo.' : 'Loading…'}</span>}
      </div>
    </figure>
  );
}

function Review({ item, onDone }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const decide = async (decision) => {
    setBusy(true);
    setError('');
    try {
      await verificationsApi.review(item.id, decision === 'approve' ? { decision } : { decision, reason });
      onDone(item.id);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <PrivatePhoto id={item.id} kind="idFront" />
        {item.hasIdBack && <PrivatePhoto id={item.id} kind="idBack" />}
        <PrivatePhoto id={item.id} kind="selfie" />
      </div>
      <p className="text-xs text-ink-muted">Check: the face in the selfie matches the ID, the name on the ID matches “{item.legalName}”, the ID isn’t expired, and the photos aren’t edited or of a screen.</p>
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      {rejecting ? (
        <form onSubmit={(event) => { event.preventDefault(); decide('reject'); }} className="space-y-2">
          <label className="label" htmlFor={`reason-${item.id}`}>Reason, shown to the host</label>
          <div className="flex flex-wrap gap-1.5">
            {REJECT_REASONS.map((text) => <button key={text} type="button" onClick={() => setReason(text)} className={`btn btn-sm ${reason === text ? 'btn-secondary' : 'btn-ghost'}`}>{text}</button>)}
          </div>
          <input id={`reason-${item.id}`} required maxLength={250} value={reason} onChange={(event) => setReason(event.target.value)} className="input w-full" />
          <div className="flex gap-2">
            <button disabled={busy || !reason.trim()} className="btn btn-danger btn-sm">Reject and delete photos</button>
            <button type="button" onClick={() => setRejecting(false)} className="btn btn-secondary btn-sm">Cancel</button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => decide('approve')} className="btn btn-primary btn-sm">Approve</button>
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className="btn btn-danger-soft btn-sm">Reject…</button>
        </div>
      )}
    </div>
  );
}

/** Host ID + selfie checks. A host's listings stay private until one is approved here. */
export const VerificationsTab = () => {
  const [filter, setFilter] = useState('pending');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');

  useEffect(() => {
    let alive = true;
    setItems(null);
    setError('');
    verificationsApi.list(filter).then((list) => { if (alive) setItems(list); }).catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [filter]);

  const done = (id) => { setItems((list) => list.filter((item) => item.id !== id)); setOpen(''); };

  return (
    <div className="space-y-4 text-sm">
      <div>
        <h2 className="title-section">Host verification</h2>
        <p className="text-ink-muted">Hosts send a government ID and a selfie holding it. Their listings can’t go public until you approve. Rejecting deletes the photos and tells the host why.</p>
      </div>
      <div className="segmented max-w-full overflow-x-auto" role="group" aria-label="Show">
        {Object.entries(FILTERS).map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`tab ${filter === key ? 'is-active' : ''}`}>{label}</button>)}
      </div>
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      {!items && !error && <p className="text-ink-muted">Loading…</p>}
      {items && (
        <ul className="card divide-y divide-line">
          {items.length === 0 && <li className="p-6 text-center text-ink-muted">{filter === 'pending' ? 'Nothing to review right now.' : 'None yet.'}</li>}
          {items.map((item) => (
            <li key={item.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink-strong">{item.user?.name || 'Deleted account'} <span className="font-normal text-ink-muted">· {item.idTypeLabel}</span></p>
                  <p className="text-ink-muted">{[item.user?.email, item.user?.phone, item.user?.company, item.user?.memberSince && `member since ${new Date(item.user.memberSince).getFullYear()}`].filter(Boolean).join(' · ')}</p>
                  <p className="text-ink-muted">Name on ID: <span className="text-ink-soft">{item.legalName}</span> · sent {date(item.submittedAt)}</p>
                  {item.status !== 'pending' && <p className="text-ink-muted">{item.status === 'approved' ? 'Approved' : 'Rejected'} {date(item.reviewedAt)}{item.reviewedBy && ` by ${item.reviewedBy}`}{item.rejectReason && `: ${item.rejectReason}`}</p>}
                </div>
                {item.status === 'pending' && (
                  <button type="button" onClick={() => setOpen(open === item.id ? '' : item.id)} aria-expanded={open === item.id} className="btn btn-secondary btn-sm">
                    {open === item.id ? 'Close' : 'Review'}
                  </button>
                )}
              </div>
              {open === item.id && <Review item={item} onDone={done} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
