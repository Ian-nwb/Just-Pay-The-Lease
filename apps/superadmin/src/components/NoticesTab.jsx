import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { sendNotice } from '../services/superadminApi';

const AUDIENCES = { all: 'Everyone', landlord: 'Landlords and landowners', staff: 'Staff', tenant: 'Residents', business: 'Companies leasing land' };
const EMPTY = { audience: 'all', title: '', body: '' };

export const NoticesTab = () => {
  const [form, setForm] = useState(EMPTY);
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState({});
  const bind = (key) => ({ value: form[key], onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setConfirming(false); setState({}); } });
  const submit = async (event) => {
    event.preventDefault();
    if (!confirming) return setConfirming(true);
    setState({ busy: true });
    try {
      const { sent } = await sendNotice(form);
      setForm({ ...EMPTY, audience: form.audience });
      setState({ done: `Sent to ${sent} ${sent === 1 ? 'person' : 'people'}.` });
    } catch (error) { setState({ error: error.message }); }
    return setConfirming(false);
  };
  return (
    <form onSubmit={submit} className="card max-w-xl space-y-4 p-6 text-sm">
      <div><h2 className="title-section">Send a notice</h2><p className="text-ink-muted">Appears under the bell in each person’s account. It isn’t emailed and can’t be taken back.</p></div>
      <label className="block"><span className="label">Send to</span><select className="input w-full" {...bind('audience')}>{Object.entries(AUDIENCES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="block"><span className="label">Title</span><input required maxLength={120} className="input w-full" {...bind('title')} /></label>
      <label className="block"><span className="label">Message</span><textarea required rows={4} maxLength={1000} className="input w-full" {...bind('body')} /></label>
      {state.error && <p role="alert" className="text-danger-ink">{state.error}</p>}
      {state.done && <p role="status" className="text-success-ink">{state.done}</p>}
      <button disabled={state.busy} className="btn btn-primary"><Send className="h-4 w-4" />{confirming ? `Send to ${AUDIENCES[form.audience].toLowerCase()}?` : 'Send notice'}</button>
    </form>
  );
};
