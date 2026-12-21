import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, BedDouble, Briefcase, Building2, Check, ChevronDown, Home, Loader2, Plus, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDialog } from '../../context/DialogContext';
import { MARKET_PATH } from '../../utils/roles';

/**
 * One account, several roles: Market for everyone, plus My home (resident), Hosting (landlord) and
 * Company (business) for the roles the account holds. Switching changes the session's active role.
 * "List your property" adds hosting to a renter or resident account.
 */
const SPACES = [
  { key: 'market', label: 'Market', hint: 'Stays, rentals, parking and land', path: MARKET_PATH, role: null, icon: Store },
  { key: 'stays', label: 'Quick Stays', hint: 'Your trips, guests and stays', path: '/stays', role: null, icon: BedDouble, combinableOnly: true },
  { key: 'home', label: 'My home', hint: 'Rent, repairs and your lease', path: '/tenant', role: 'tenant', icon: Home },
  { key: 'hosting', label: 'Hosting', hint: 'Your properties, tenants and listings', path: '/dashboard', role: 'landlord', icon: Building2 },
  { key: 'company', label: 'Company', hint: 'Leases, bills and documents', path: '/company', role: 'business', icon: Briefcase },
];
const COMBINABLE = ['tenant', 'landlord', 'business'];

const currentSpace = (path = window.location.pathname) => {
  if (path.startsWith('/market')) return 'market';
  if (path.startsWith('/stays')) return 'stays';
  if (path.startsWith('/tenant')) return 'home';
  if (path.startsWith('/company')) return 'company';
  if (path.startsWith('/dashboard')) return 'hosting';
  return '';
};

export function useSpaces() {
  const { user } = useAuth();
  const roles = user?.roles?.length ? user.roles : [user?.role].filter(Boolean);
  const combinable = roles.length > 0 && roles.every((role) => COMBINABLE.includes(role));
  const spaces = SPACES.filter((space) => (space.combinableOnly ? combinable : !space.role || roles.includes(space.role)))
    // Hosting that hasn't been set up yet leads back to setup instead of the dashboard.
    .map((space) => (space.key === 'hosting' && user?.hostingPending
      ? { ...space, label: 'Finish hosting setup', hint: 'Add your first property, or cancel', path: '/onboarding' }
      : space));
  const canStartHosting = roles.length > 0 && roles.every((role) => COMBINABLE.includes(role)) && !roles.includes('landlord');
  return { roles, spaces, canStartHosting };
}

/** The list itself; `onDone` closes whatever menu contains it. */
export function SpaceList({ onNavigate, onDone = () => {} }) {
  const { user, switchRole, startHosting } = useAuth();
  const toast = useToast();
  const dialog = useDialog();
  const { spaces, canStartHosting } = useSpaces();
  const [busy, setBusy] = useState('');
  const here = currentSpace();

  const go = async (space) => {
    if (space.key === here) { onDone(); return; }
    setBusy(space.key);
    try {
      if (space.role && user?.role !== space.role) await switchRole(space.role);
      onDone();
      onNavigate(space.path);
    } catch (error) {
      toast.error(error.message || 'Could not switch.');
    } finally {
      setBusy('');
    }
  };
  const host = async () => {
    onDone();
    const go = await dialog.confirm({
      title: 'Set up hosting?',
      message: 'You’ll pick what you’re listing and add your first property. It’s free on the Starter plan, and you can cancel before you finish.',
      confirmLabel: 'Start setup',
      cancelLabel: 'Not now',
    });
    if (!go) return;
    setBusy('host');
    try {
      await startHosting();
      onDone();
      toast.success('Let’s set up hosting. It’s free on Starter, and you can cancel before you finish.');
      onNavigate('/onboarding');
    } catch (error) {
      toast.error(error.message || 'Could not start hosting.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div role="group" aria-label="Switch to">
      <p className="px-3.5 pb-1 pt-2 text-[11px] font-semibold text-ink-muted">Switch to</p>
      {spaces.map((space) => {
        const Icon = space.icon;
        const active = space.key === here;
        return (
          <button key={space.key} type="button" role="menuitem" disabled={Boolean(busy)} onClick={() => go(space)}
            className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm hover:bg-surface-hover disabled:opacity-60 ${active ? 'font-semibold text-ink-strong' : 'text-ink'}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${active ? 'border-cta-fill bg-[var(--success-bg)] text-cta-fill' : 'border-line bg-surface-sunken text-ink-muted'}`}>
              {busy === space.key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{space.label}</span>
              <span className="block truncate text-xs font-normal text-ink-muted">{space.hint}</span>
            </span>
            {active && <Check className="h-4 w-4 text-cta-fill" aria-hidden="true" />}
          </button>
        );
      })}
      {canStartHosting && (
        <button type="button" role="menuitem" disabled={Boolean(busy)} onClick={host} className="flex w-full items-center gap-2.5 border-t border-line px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-hover disabled:opacity-60">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-dashed border-line-strong text-ink-muted">
            {busy === 'host' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          </span>
          <span><span className="block">List your property</span><span className="block text-xs text-ink-muted">Add hosting to this account</span></span>
        </button>
      )}
    </div>
  );
}

/** Header button with the switch menu, for the dashboards. Hidden when there is nothing to switch to. */
export function SpaceSwitcher({ onNavigate }) {
  const { spaces, canStartHosting } = useSpaces();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  if (spaces.length < 3 && !canStartHosting) return null; // only Market plus one space: the green button covers it
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} className="btn btn-secondary btn-sm h-9 rounded-full px-3">
        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Switch</span>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="card-pop absolute right-0 top-11 z-50 w-72 py-1">
          <SpaceList onNavigate={onNavigate} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
