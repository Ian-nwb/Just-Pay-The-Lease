import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppBrand } from '../components/common/AppBrand';

/*
 * Local preview only. App.jsx loads this page behind `import.meta.env.DEV`,
 * so it exists on `npm run dev` and is left out of every production build.
 * It signs in with the seeded demo accounts (`npm run seed:full`).
 */
const PASSWORD = 'Password123!';

const GROUPS = [
  {
    title: 'Landlord and staff',
    portal: 'landlord',
    accounts: [
      { email: 'landlord@jptl.dev', name: 'Rafael Dizon', role: 'Landlord', home: '/dashboard-overview' },
      { email: 'pm@jptl.dev', name: 'Kristine Bautista', role: 'Property manager', home: '/staff' },
      { email: 'pm2@jptl.dev', name: 'Joaquin Villanueva', role: 'Property manager', home: '/staff' },
      { email: 'tech@jptl.dev', name: 'Ramil Tolentino', role: 'Technician', home: '/staff' },
      { email: 'tech2@jptl.dev', name: 'Arnel Pascual', role: 'Technician', home: '/staff' },
      { email: 'hotel@jptl.dev', name: 'Marisol Cruz', role: 'Hotel host (npm run seed:market)', home: '/market' },
    ],
  },
  {
    title: 'Companies leasing land',
    portal: 'landlord',
    accounts: [
      { email: 'company@jptl.dev', name: 'Aileen Robles', role: 'Overdue, payment in review', home: '/company' },
      { email: 'company2@jptl.dev', name: 'Teresa Gomez', role: 'Partly paid, payment not accepted', home: '/company' },
    ],
  },
  {
    title: 'Residents',
    portal: 'tenant',
    accounts: [
      { email: 'andrea@jptl.dev', name: 'Andrea Reyes', role: 'Aircon repair in progress', home: '/tenant-overview' },
      { email: 'paolo@jptl.dev', name: 'Paolo Mendoza', role: 'Receipt waiting for review', home: '/tenant-overview' },
      { email: 'camille@jptl.dev', name: 'Camille Garcia', role: 'Lease ends this month', home: '/tenant-overview' },
      { email: 'jerome@jptl.dev', name: 'Jerome Santos', role: 'Partly paid and overdue', home: '/tenant-overview' },
      { email: 'miguel@jptl.dev', name: 'Miguel Aquino', role: 'IOU request pending', home: '/tenant-overview' },
      { email: 'jasmine@jptl.dev', name: 'Jasmine Flores', role: 'Electrical repair', home: '/tenant-overview' },
      { email: 'danica@jptl.dev', name: 'Danica Torres', role: 'Invited, no unit yet', home: '/tenant-overview' },
      { email: 'guest@jptl.dev', name: 'Lia Santos', role: 'Market-only tenant (npm run seed:market)', home: '/market' },
    ],
  },
];

const PUBLIC_PAGES = [
  ['/', 'Landing page'],
  ['/market', 'Market (guest)'],
  ['/login', 'Landlord and staff sign in'],
  ['/tenant-login', 'Resident sign in'],
  ['/register', 'Landlord sign up'],
  ['/forgot-password', 'Forgot password'],
];

export default function DevPreviewPage({ onNavigate }) {
  const { login, logout, isAuthenticated, user } = useAuth();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const openAs = async (account, portal) => {
    setBusy(account.email);
    setError('');
    try {
      if (isAuthenticated) await logout().catch(() => {});
      const res = await login(account.email, PASSWORD, portal);
      if (res?.twoFactorRequired) throw new Error('This account has two-factor sign-in turned on.');
      onNavigate(account.home);
    } catch (err) {
      setError(`${account.email}: ${err.message || 'Could not sign in'}. Is the API running and the demo data seeded?`);
      setBusy('');
    }
  };

  const openPublic = async (path) => {
    if (isAuthenticated) await logout().catch(() => {});
    onNavigate(path);
  };

  return (
    <main className="min-h-screen bg-app px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <AppBrand label="Local preview" />
            <h1 className="title-page">Open the app as anyone</h1>
            <p className="max-w-xl text-sm text-ink-muted">
              One click signs in with a seeded demo account and opens its home page. Use the
              “Switch account” button at the bottom left to come back here. This page only exists on the local dev server.
            </p>
          </div>
          {isAuthenticated && (
            <p className="text-sm text-ink-muted">Signed in as <span className="font-medium text-ink-strong">{user?.email}</span></p>
          )}
        </header>

        {error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-4 py-3 text-sm text-danger-ink">{error}</p>}

        {GROUPS.map((group) => (
          <section key={group.title} className="space-y-3">
            <h2 className="title-card">{group.title}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {group.accounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => openAs(account, group.portal)}
                  className="card card-hover flex items-center justify-between gap-3 px-4 py-3 text-left disabled:opacity-60"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-ink-strong">{account.name}</span>
                    <span className="block truncate text-sm text-ink-muted">{account.role} · {account.email}</span>
                  </span>
                  {busy === account.email ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ink-muted" /> : <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted" />}
                </button>
              ))}
            </div>
          </section>
        ))}

        <section className="space-y-3">
          <h2 className="title-card">Public pages</h2>
          <div className="flex flex-wrap gap-2">
            {PUBLIC_PAGES.map(([path, label]) => (
              <button key={path} type="button" onClick={() => openPublic(path)} className="btn btn-secondary btn-sm">{label}</button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">Superadmin runs separately at http://localhost:5174 and needs its own password and authenticator.</p>
        </section>
      </div>
    </main>
  );
}
