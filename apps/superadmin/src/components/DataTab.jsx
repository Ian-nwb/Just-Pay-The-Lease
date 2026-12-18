import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Upload } from 'lucide-react';
import { dataApi } from '../services/superadminApi';

const count = (value) => value.toLocaleString('en-PH');
const plural = (value, word) => `${count(value)} ${word}${value === 1 ? '' : 's'}`;

const Password = ({ value, onChange }) => (
  <label className="block max-w-sm"><span className="label">Your password</span><input type="password" required autoComplete="current-password" value={value} onChange={(event) => onChange(event.target.value)} className="input w-full" /></label>
);

const ExportCard = () => {
  const [password, setPassword] = useState('');
  const [state, setState] = useState({});
  const submit = async (event) => {
    event.preventDefault();
    setState({ busy: true });
    try {
      await dataApi.exportAll(password);
      setPassword('');
      setState({ done: 'Backup downloaded.' });
    } catch (error) {
      setState({ error: error.message });
    }
  };
  return (
    <form onSubmit={submit} className="card space-y-4 p-6 text-sm">
      <h2 className="title-section">Export all data</h2>
      <p className="text-ink-muted">Downloads every record in one backup file that you can import again later. Photos, receipts and contract files stay in Cloudinary and aren’t included.</p>
      <p className="rounded-lg border border-warning-line bg-warning-bg p-3 text-warning-ink">The file holds personal details, scrambled passwords and 2FA secrets. Keep it somewhere private.</p>
      <Password value={password} onChange={setPassword} />
      {state.error && <p role="alert" className="text-danger-ink">{state.error}</p>}
      {state.done && <p role="status" className="text-success-ink">{state.done}</p>}
      <button disabled={state.busy} className="btn btn-primary"><Download className="h-4 w-4" />{state.busy ? 'Preparing…' : 'Download backup'}</button>
    </form>
  );
};

const ResultTable = ({ tables, done }) => (
  <div className="max-h-80 overflow-auto rounded-lg border border-line">
    <table className="w-full text-left">
      <thead className="sticky top-0 bg-surface-sunken text-ink-muted"><tr>{['Table', 'In file', done ? 'Added' : 'Missing here', done ? 'Overwritten' : 'Different here', ...(done ? ['Skipped'] : [])].map((heading, i) => <th key={heading} className={`px-3 py-2 font-semibold ${i ? 'text-right' : ''}`}>{heading}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">
        {tables.map((table) => <tr key={table.name}><td className="px-3 py-2">{table.label}</td>{[table.total, table.added, table.changed, ...(done ? [table.conflicts] : [])].map((value, i) => <td key={i} className={`px-3 py-2 text-right tabular-nums ${i && value ? 'font-semibold text-ink-strong' : 'text-ink-muted'}`}>{count(value)}</td>)}</tr>)}
      </tbody>
    </table>
  </div>
);

const ImportCard = ({ onImported }) => {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('add');
  const [password, setPassword] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const pick = (event) => { setFile(event.target.files[0] || null); setPreview(null); setResult(null); setError(''); };
  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      if (!preview) return setPreview(await dataApi.preview(file));
      setResult(await dataApi.restore(file, mode, password));
      setPreview(null);
      setPassword('');
      return onImported();
    });
  };
  const nothingToDo = preview && !preview.added && !(mode === 'overwrite' && preview.changed);
  return (
    <form onSubmit={submit} className="card space-y-4 p-6 text-sm">
      <h2 className="title-section">Import data</h2>
      <p className="text-ink-muted">Restores a JPTL backup. You see what would change first, and nothing is ever deleted.</p>
      <label className="block"><span className="label">Backup file (.jsonl.gz, up to 100 MB)</span><input type="file" required accept=".gz,application/gzip" onChange={pick} className="input w-full" /></label>
      {preview && (
        <>
          <ResultTable tables={preview.tables} />
          <fieldset className="space-y-2">
            <legend className="label">What to do</legend>
            <label className="flex items-start gap-2"><input type="radio" name="mode" className="mt-1" checked={mode === 'add'} onChange={() => setMode('add')} /><span><strong className="text-ink-strong">Add missing records.</strong> {plural(preview.added, 'record')} added. Everything already here stays as it is.</span></label>
            <label className="flex items-start gap-2"><input type="radio" name="mode" className="mt-1" checked={mode === 'overwrite'} onChange={() => setMode('overwrite')} /><span><strong className="text-ink-strong">Add missing and overwrite different ones.</strong> Up to {plural(preview.changed, 'record')} go back to how they were in the file, and newer edits to them are lost. Needs maintenance mode. Your own account and the audit trail are never overwritten.</span></label>
          </fieldset>
          {nothingToDo ? <p role="status" className="text-ink-muted">Nothing to import with this option.</p> : <Password value={password} onChange={setPassword} />}
        </>
      )}
      {result && (
        <>
          <p role="status" className="text-success-ink">Import finished: {count(result.added)} added, {count(result.changed)} overwritten.</p>
          {result.conflicts > 0 && <p className="text-warning-ink">{plural(result.conflicts, 'record')} skipped because another record already uses the same email, number or other unique detail.</p>}
          <ResultTable done tables={result.tables} />
        </>
      )}
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      {!result && !nothingToDo && <button disabled={busy || !file} className={`btn ${preview && mode === 'overwrite' ? 'btn-danger' : 'btn-primary'}`}><Upload className="h-4 w-4" />{busy ? (preview ? 'Importing…' : 'Checking…') : !preview ? 'Check file' : mode === 'overwrite' ? 'Import and overwrite' : 'Import'}</button>}
    </form>
  );
};

export const DataTab = () => {
  const [tables, setTables] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => dataApi.tables().then((data) => { setTables(data); setError(''); }).catch((err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);
  const csv = (name) => dataApi.csv(name).catch((err) => setError(err.message));
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2"><ExportCard /><ImportCard onImported={load} /></div>
      <section className="card overflow-hidden text-sm">
        <div className="flex items-center justify-between gap-3 p-6">
          <div><h2 className="title-section">Tables</h2><p className="text-ink-muted">Download one table for Excel or Google Sheets. Passwords and 2FA secrets are left out.</p></div>
          <button type="button" onClick={load} aria-label="Refresh tables" className="btn btn-secondary btn-icon"><RefreshCw className="h-4 w-4" /></button>
        </div>
        {error && <p role="alert" className="px-6 pb-4 text-danger-ink">{error}</p>}
        {!tables ? !error && <p className="px-6 pb-6 text-ink-muted">Loading…</p> : (
          <ul className="divide-y divide-line border-t border-line">
            {tables.map((table) => <li key={table.name} className="flex items-center justify-between gap-3 px-6 py-2.5"><span><span className="font-medium text-ink-strong">{table.label}</span> <span className="text-ink-muted">{plural(table.count, 'record')}</span></span>{table.csv && table.count > 0 && <button type="button" aria-label={`Download ${table.label} as CSV`} onClick={() => csv(table.name)} className="btn btn-secondary btn-sm"><Download className="h-3.5 w-3.5" />CSV</button>}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
};
