import React, { useEffect, useState } from 'react';
import { getOverview } from '../services/superadminApi';

const ROLES = { landlord: 'Landlords', staff: 'Staff', tenant: 'Residents', business: 'Companies', superadmin: 'Superadmins' };
const size = (bytes) => (bytes < 1e6 ? `${Math.round(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`);

const Group = ({ title, rows }) => (
  <section className="card p-6">
    <h2 className="title-card">{title}</h2>
    <dl className="mt-3 divide-y divide-line">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2"><dt className="text-ink-muted">{label}</dt><dd className="font-semibold tabular-nums text-ink-strong">{value}</dd></div>)}</dl>
  </section>
);

export const OverviewTab = ({ maintenance, children }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { getOverview().then(setData).catch((err) => setError(err.message)); }, []);
  return (
    <div className="space-y-6 text-sm">
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      {!data && !error && <p className="text-ink-muted">Loading…</p>}
      {data && (
        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Group title="Active accounts" rows={[...Object.entries(ROLES).map(([role, label]) => [label, data.users[role] || 0]), ['Suspended', data.suspended]]} />
          <Group title="Land" rows={[['Sites', data.land.sites], ['Parcels', data.land.parcels], ['Listed publicly', data.land.listed], ['Current leases', data.land.leases], ['Companies on record', data.land.companies], ['New inquiries', data.land.newInquiries]]} />
          <Group title="Homes" rows={[['Properties', data.homes.properties], ['Units', data.homes.units], ['Occupied units', data.homes.occupied], ['Open repair tickets', data.homes.openTickets]]} />
          <Group title="System" rows={[['Maintenance mode', maintenance ? 'On' : 'Off'], ['Sign-ins in 7 days', data.signInsThisWeek], ['Database size', size(data.databaseBytes)]]} />
          <Group title="Connected services" rows={Object.entries(data.services).map(([name, ready]) => [name, <span className={`badge ${ready ? 'badge-success' : 'badge-warning'}`}>{ready ? 'Set up' : 'Not set up'}</span>])} />
        </div>
      )}
      {children}
    </div>
  );
};
