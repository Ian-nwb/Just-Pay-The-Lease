import React, { useEffect, useState } from 'react';
import { useDialog } from '../../context/DialogContext';
import { Mail, UserPlus, UserRound, UserX, UserCheck, ShieldCheck } from 'lucide-react';
import { landlordApi } from '../../services/api';

export const StaffManagementTab = () => {
  const dialog = useDialog();
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', staffType: 'property_manager', propertyIds: [] });
  const [properties, setProperties] = useState([]);
  const [editingStaff, setEditingStaff] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadStaff = async () => {
    try {
      const [response, propertyResponse] = await Promise.all([landlordApi.getStaff(), landlordApi.getProperties()]);
      setStaff(response.data || []);
      setProperties((propertyResponse.data || []).filter((property) => property.status !== 'inactive'));
    } catch (requestError) {
      setError(requestError.message || 'Could not load staff accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadStaff(); }, []);

  const invite = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = editingStaff
        ? await landlordApi.updateStaffAccess(editingStaff._id || editingStaff.id, form)
        : await landlordApi.inviteStaff(form);
      if (response.data) setStaff((current) => editingStaff
        ? current.map((entry) => (entry._id || entry.id) === (editingStaff._id || editingStaff.id) ? response.data : entry)
        : [response.data, ...current]);
      const wasEditing = Boolean(editingStaff);
      setEditingStaff(null);
      setForm({ firstName: '', lastName: '', email: '', staffType: 'property_manager', propertyIds: [] });
      setSuccess(wasEditing ? 'Staff access updated.' : `Invitation sent to ${response.data?.email || form.email}.`);
    } catch (requestError) {
      setError(requestError.message || 'Could not invite staff member.');
    } finally {
      setBusy(false);
    }
  };

  const editAccess = (member) => {
    setEditingStaff(member);
    setForm({
      firstName: member.firstName || '',
      lastName: member.lastName || '',
      email: member.email || '',
      staffType: member.staffType || 'property_manager',
      propertyIds: (member.propertyAssignments || []).map((property) => String(property._id || property.id)),
    });
    setError('');
    setSuccess('');
  };

  const deactivate = async (member) => {
    if (!await dialog.confirm({ title: `Deactivate ${member.firstName} ${member.lastName}?`, message: 'They lose access immediately.', confirmLabel: 'Deactivate', danger: true })) return;
    try {
      await landlordApi.deactivateStaff(member._id || member.id);
      setStaff((current) => current.map((entry) => (entry._id || entry.id) === (member._id || member.id) ? { ...entry, status: 'suspended' } : entry));
    } catch (requestError) {
      setError(requestError.message || 'Could not deactivate staff member.');
    }
  };

  const reactivate = async (member) => {
    try {
      const response = await landlordApi.reactivateStaff(member._id || member.id);
      setStaff((current) => current.map((entry) => (entry._id || entry.id) === (member._id || member.id) ? { ...entry, ...(response.data || {}), status: 'active' } : entry));
      setSuccess(`${member.firstName} ${member.lastName} can sign in again.`);
      setError('');
    } catch (requestError) {
      setError(requestError.message || 'Could not reactivate staff member.');
    }
  };

  return (
    <div className="space-y-5">
      <header className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-surface">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-indigo-500/10 p-3 text-indigo-500"><UserRound size={20} /></div>
          <div><h1 className="title-page">Staff</h1><p className="mt-1 text-sm text-slate-500">Invite staff to help with rent review, maintenance, and resident announcements.</p></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800"><ShieldCheck size={14} /> Access follows assigned properties</span>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800">Property Manager: Rent Roll</span>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800">Both roles: Maintenance</span>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 dark:bg-slate-800">Property Manager: Announcements</span>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <form onSubmit={invite} className="card space-y-4 p-6">
          <div><h2 className="title-section">{editingStaff ? 'Edit staff access' : 'Invite staff member'}</h2><p className="mt-1 text-xs text-slate-500">{editingStaff ? 'Change this account’s role and property access.' : 'We’ll email their sign-in address and a temporary password.'}</p></div>
          {!editingStaff && <><label className="label">First name<input required maxLength={80} value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} className="input mt-1 w-full" /></label>
          <label className="label">Last name<input required maxLength={80} value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} className="input mt-1 w-full" /></label>
          <label className="label">Email<input required type="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="input mt-1 w-full" /></label></>}
          <label className="label">Role<select value={form.staffType} onChange={(event) => setForm({ ...form, staffType: event.target.value })} className="input mt-1 w-full"><option value="property_manager">Property Manager</option><option value="technician">Technician</option></select></label>
          <fieldset className="space-y-2"><legend className="text-sm font-medium text-slate-700 dark:text-slate-300">Assigned properties</legend>{properties.length ? properties.map((property) => { const propertyId = String(property._id || property.id); const checked = form.propertyIds.includes(propertyId); return <label key={propertyId} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"><input type="checkbox" checked={checked} onChange={() => setForm((current) => ({ ...current, propertyIds: checked ? current.propertyIds.filter((id) => id !== propertyId) : [...current.propertyIds, propertyId] }))} /><span>{property.name}</span></label>; }) : <p className="text-xs text-amber-600">Create an active property before inviting staff.</p>}</fieldset>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          {success && <p role="status" className="text-sm text-emerald-600">{success}</p>}
          {editingStaff && <button type="button" onClick={() => { setEditingStaff(null); setForm({ firstName: '', lastName: '', email: '', staffType: 'property_manager', propertyIds: [] }); }} className="btn btn-secondary w-full">Cancel edit</button>}
          <button disabled={busy} className="btn btn-primary w-full"><UserPlus size={16} />{busy ? 'Saving…' : editingStaff ? 'Save access' : 'Invite and email credentials'}</button>
        </form>

        <section className="card p-6">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="title-section">Staff accounts</h2><p className="text-xs text-slate-500">{staff.filter((member) => member.status === 'active').length} active</p></div><Mail size={18} className="text-slate-400" /></div>
          {loading ? <p className="py-8 text-center text-sm text-slate-500">Loading staff…</p> : staff.length === 0 ? <p className="rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-slate-900">No staff invited yet.</p> : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {staff.map((member) => <div key={member._id || member.id} className="flex items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="truncate font-semibold text-slate-900 dark:text-white">{member.firstName} {member.lastName}</p><p className="truncate text-xs text-slate-500">{member.email}</p><p className="mt-1 text-xs text-indigo-600 dark:text-indigo-400">{member.staffType === 'technician' ? 'Technician' : 'Property Manager'}</p><p className="text-xs text-slate-500">{(member.propertyAssignments || []).map((property) => property.name || 'Property').join(', ') || 'No assigned properties'}</p><span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${member.status === 'active' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-200 text-slate-500 dark:bg-slate-800'}`}>{member.status}</span></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => editAccess(member)} className="btn btn-secondary btn-sm">Edit access</button>{member.status === 'active' ? <button type="button" onClick={() => deactivate(member)} aria-label={`Deactivate ${member.firstName}`} className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"><UserX size={16} /></button> : <button type="button" onClick={() => reactivate(member)} aria-label={`Reactivate ${member.firstName}`} className="btn btn-success-soft btn-sm btn-icon"><UserCheck size={16} /></button>}</div></div>)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
