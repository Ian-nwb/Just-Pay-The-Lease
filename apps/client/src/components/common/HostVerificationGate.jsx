import React, { useEffect, useState } from 'react';
import { LogOut, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { verificationApi } from '../../services/api';
import { AppBrand } from './AppBrand';
import { IdentityVerification } from './IdentityVerification';

/**
 * Hosting stays locked until JPTL approves the host's ID check: an unverified landlord sees only
 * the verification form (the API refuses landlord requests too). Other roles pass straight through.
 */
export const HostVerificationGate = ({ children, onNavigate }) => {
  const { user, logout } = useAuth();
  const isHost = user?.role === 'landlord';
  const [state, setState] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isHost) return undefined;
    let alive = true;
    verificationApi.getMine()
      .then((res) => { if (alive) setState(res.data); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [isHost, user?.id]);

  // The server enforces the lock as well, so failing open here only shows a dashboard that can't load.
  if (!isHost || failed) return children;
  if (!state) {
    return <div className="flex min-h-screen items-center justify-center bg-app text-sm text-ink-muted" role="status">Checking your account…</div>;
  }
  if (!state.required || state.status === 'approved') return children;

  const canRent = (user?.roles || []).some((role) => role === 'tenant');
  const heading = state.status === 'pending' ? 'We’re checking your ID' : 'Verify your identity to start hosting';
  const intro = state.status === 'pending'
    ? 'Hosting opens as soon as JPTL approves your ID check. We’ll send you a notification.'
    : 'To keep renters safe, every host on JPTL is checked before they can set up properties or publish listings. It takes a photo of a government ID and a selfie.';

  return (
    <div className="min-h-screen bg-app">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <AppBrand />
          <div className="flex items-center gap-2">
            {canRent && (
              <button type="button" onClick={() => onNavigate('/market')} className="btn btn-secondary btn-sm"><Store className="h-4 w-4" aria-hidden="true" />Go to Market</button>
            )}
            <button type="button" onClick={logout} className="btn btn-ghost btn-sm"><LogOut className="h-4 w-4" aria-hidden="true" />Log out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
        <div>
          <h1 className="title-page">{heading}</h1>
          <p className="mt-1 max-w-prose text-sm text-ink-muted">{intro}</p>
        </div>
        <IdentityVerification onChange={setState} />
      </main>
    </div>
  );
};
