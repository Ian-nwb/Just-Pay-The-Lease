import React, { useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { landApi } from '../../services/api';
import { SignaturePad } from '../common/SignaturePad';
import { FileButton } from './FileButton';
import { Field, FormFooter, LandDialog, useLandForm } from './LandDialog';
import { DOCUMENTS } from './landFormat';

const signedOn = (timestamp) => new Date(timestamp).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' });
const SIGNING = { waiting: ['Waiting for signatures', 'badge-warning'], signed: ['Signed by both', 'badge-success'] };

/** Documents this side still has to sign. `party` is 'owner' or 'company'. */
export const toSign = (documents, party) => documents.filter((doc) => doc.signing === 'waiting' && !doc.signatures.some((signature) => signature.party === party));

export const SignDialog = ({ document: doc, api, signerName = '', onClose, onSigned }) => {
  const [signatureImage, setSignatureImage] = useState('');
  const [agree, setAgree] = useState(false);
  const form = useLandForm({ name: signerName, title: '' }, async (values) => {
    if (!signatureImage) throw new Error('Draw or upload your signature first.');
    await api.signDocument(doc.id, { ...values, agree, signatureImage });
    await onSigned('Signed.');
  });
  return (
    <LandDialog title="Sign document" description={doc.name} onClose={onClose}>
      <form onSubmit={form.submit} className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-sunken p-3"><p>Read the whole document first.</p><FileButton load={() => api.getDocumentFile(doc.id)} label="Open document" /></div>
        <Field label="Full name" required maxLength={120} autoComplete="name" {...form.bind('name')} />
        <Field label="Position" required maxLength={120} placeholder="e.g. Owner, President, Authorized representative" {...form.bind('title')} />
        <div><p className="label">Signature</p><SignaturePad onChange={setSignatureImage} /></div>
        <label className="flex items-start gap-2"><input type="checkbox" required className="checkbox mt-0.5" checked={agree} onChange={(event) => setAgree(event.target.checked)} /><span>I read this document, I’m allowed to sign it, and I agree to sign it electronically.</span></label>
        <p className="text-xs text-ink-muted">Your name, position, email and the time are added on a signature page. This is not a notarization.</p>
        <FormFooter {...form} label="Sign" onClose={onClose} />
      </form>
    </LandDialog>
  );
};

const UploadForm = ({ leaseId, siteId, onClose, onSaved }) => {
  const [file, setFile] = useState(null);
  const [shared, setShared] = useState(Boolean(leaseId));
  const form = useLandForm({ name: '', kind: leaseId ? 'contract' : 'title' }, async (values) => {
    const body = new FormData();
    Object.entries({ ...values, shared, ...(leaseId ? { leaseId } : { siteId }) }).forEach(([key, value]) => body.append(key, value));
    body.append('file', file);
    await landApi.uploadDocument(body);
    await onSaved('Document added.');
  });
  const pick = (event) => {
    const picked = event.target.files[0] || null;
    setFile(picked);
    if (picked) form.setValues((values) => ({ ...values, name: values.name || picked.name.replace(/\.[^.]+$/, '') }));
  };
  return (
    <form onSubmit={form.submit} className="space-y-4 rounded-lg border border-line p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="File" type="file" required accept="application/pdf,image/png,image/jpeg,image/webp" className="sm:col-span-2" hint="PDF, PNG, JPG or WebP up to 10 MB. Only PDFs can be signed." onChange={pick} />
        <Field label="Name" required maxLength={200} {...form.bind('name')} />
        <Field label="Type" as="select" {...form.bind('kind')}>{Object.entries(DOCUMENTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Field>
      </div>
      {leaseId && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />The company can see it</label>}
      <FormFooter {...form} label="Add document" onClose={onClose} />
    </form>
  );
};

/** One document row. `actions` adds buttons after the ones both sides have. */
export const DocumentRow = ({ document: doc, api, party, onSign, actions }) => {
  const needsMe = toSign([doc], party).length > 0;
  const badge = SIGNING[doc.signing];
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5">
      <div className="min-w-0">
        <p className="break-words font-medium text-ink-strong">{doc.name} {badge && <span className={`badge ml-1 ${badge[1]}`}>{badge[0]}</span>}</p>
        <p className="text-ink-muted">{[DOCUMENTS[doc.kind], party === 'owner' && doc.leaseId && (doc.shared ? 'Company can see it' : 'Only you can see it')].filter(Boolean).join(' · ')}</p>
        {doc.signatures.map((signature) => <p key={signature.party} className="text-ink-muted">{signature.party === 'owner' ? 'Landowner' : 'Company'}: {signature.name}, {signature.title}, {signedOn(signature.signedAt)}</p>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {needsMe && <button type="button" onClick={() => onSign(doc)} className="btn btn-primary btn-sm">Sign</button>}
        {doc.signing === 'signed' && <FileButton load={() => api.getDocumentFile(doc.id, true)} label="Signed copy" />}
        <FileButton load={() => api.getDocumentFile(doc.id)} label={doc.signing === 'signed' ? 'Original' : 'Open'} />
        {actions}
      </div>
    </li>
  );
};

/** The owner's documents for one lease, or for a site when there is no leaseId. */
export const LandDocuments = ({ leaseId, siteId, documents, reload, onSign }) => {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(null); // { id, kind: 'remove' | 'withdraw' }
  const [busy, setBusy] = useState(false);
  const run = async (action, message) => {
    setBusy(true);
    try {
      await action();
      await reload();
      toast.success(message);
      setAsking(null);
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  const confirmButton = (doc, kind, label, question, action, message) => (asking?.id === doc.id && asking.kind === kind
    ? <button key={kind} type="button" disabled={busy} onClick={() => run(action, message)} className="btn btn-danger btn-sm">{question}</button>
    : <button key={kind} type="button" disabled={busy} onClick={() => setAsking({ id: doc.id, kind })} className="btn btn-danger-soft btn-sm">{label}</button>);
  return (
    <section className="space-y-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="title-card">Documents</h3>
        {!adding && <button type="button" onClick={() => setAdding(true)} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" />Add document</button>}
      </div>
      {documents.length === 0 && !adding && <p className="flex items-center gap-2 text-ink-muted"><FileText className="h-4 w-4 shrink-0" />{leaseId ? 'Keep the contract and permits here. Both sides can sign a PDF.' : 'Keep the title, tax declaration and lot plan here. Only you can see them.'}</p>}
      {documents.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              document={doc}
              api={landApi}
              party="owner"
              onSign={onSign}
              actions={(
                <>
                  {leaseId && doc.isPdf && doc.signing === 'none' && <button type="button" disabled={busy} onClick={() => run(() => landApi.requestSigning(doc.id), 'The company was asked to sign.')} className="btn btn-secondary btn-sm">Ask for signatures</button>}
                  {leaseId && doc.signing === 'none' && <button type="button" disabled={busy} onClick={() => run(() => landApi.updateDocument(doc.id, { name: doc.name, kind: doc.kind, shared: !doc.shared }), doc.shared ? 'Hidden from the company.' : 'The company can see it now.')} className="btn btn-secondary btn-sm">{doc.shared ? 'Hide' : 'Share'}</button>}
                  {doc.signing === 'waiting' && confirmButton(doc, 'withdraw', 'Stop signing', 'Stop and drop signatures?', () => landApi.withdrawSigning(doc.id), 'Signing stopped.')}
                  {doc.signing === 'none' && confirmButton(doc, 'remove', 'Delete', 'Delete for good?', () => landApi.removeDocument(doc.id), 'Document deleted.')}
                </>
              )}
            />
          ))}
        </ul>
      )}
      {adding && <UploadForm leaseId={leaseId} siteId={siteId} onClose={() => setAdding(false)} onSaved={async (message) => { await reload(); setAdding(false); toast.success(message); }} />}
      {leaseId && documents.some((doc) => doc.kind === 'contract') && <p className="text-xs text-ink-muted">Signing here is not notarization. Ask your lawyer about notarizing and registering the lease, then keep the notarized copy here.</p>}
    </section>
  );
};
