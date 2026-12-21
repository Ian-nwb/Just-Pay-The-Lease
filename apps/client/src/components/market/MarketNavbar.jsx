import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Hotel, LayoutDashboard, LogOut, Moon, Newspaper, Sun } from 'lucide-react';
import { AppBrand } from '../common/AppBrand';
import { MarketToggleButton } from '../common/MarketToggleButton';
import { SpaceList } from '../common/SpaceSwitcher';
import { Avatar } from './MarketUI';
import { useMarket } from './MarketContext';
import { dashboardFor } from '../../utils/roles';

const TABS = [
  { value: 'stays', label: 'Stays & Rentals', icon: Hotel },
  { value: 'feed', label: 'Feed', icon: Newspaper },
];

function Tabs({ tab, onChange, className = '' }) {
  return (
    <div role="tablist" aria-label="Market sections" className={`flex items-center gap-1 ${className}`}>
      {TABS.map(({ value, label, icon: Icon }) => {
        const active = tab === value;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="market-main"
            onClick={() => onChange(value)}
            className={`relative inline-flex h-11 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors ${active ? 'text-ink-strong' : 'text-ink-muted hover:bg-surface-hover hover:text-ink-strong'}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
            <span className={`absolute inset-x-3 -bottom-[5px] h-0.5 rounded-full bg-ink-strong transition-opacity md:-bottom-[11px] ${active ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

function AccountMenu() {
  const market = useMarket();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const user = market.user;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Account';
  const roleLabel = ({ landlord: 'Landlord', tenant: 'Tenant', business: 'Company', superadmin: 'Superadmin' })[user?.role]
    || (user?.role === 'staff' ? (user.staffType === 'technician' ? 'Technician' : 'Property manager') : user?.role);
  const hasWorkspace = user?.role !== 'superadmin';
  const workspaceLabel = { tenant: 'Resident portal', staff: 'Staff portal', business: 'Company portal' }[user?.role] || 'Dashboard';

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} aria-label={`Account menu for ${name}`} className="flex h-11 items-center gap-2 rounded-full pl-1 pr-1.5 hover:bg-surface-hover sm:pr-2.5">
        <Avatar size="sm" name={name} src={user?.avatarUrl} />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[10rem] truncate text-xs font-semibold text-ink-strong">{name}</span>
          <span className="block text-xs text-ink-muted">{roleLabel}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-ink-muted sm:block" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="card-pop absolute right-0 top-12 z-50 w-72 py-1">
          <div className="border-b border-line px-3.5 py-2.5">
            <p className="truncate text-sm font-semibold text-ink-strong">{name}</p>
            <p className="truncate text-xs text-ink-muted">{user?.email}</p>
          </div>
          {hasWorkspace && user?.role !== 'staff' && <SpaceList onNavigate={market.navigate} onDone={() => setOpen(false)} />}
          {user?.role === 'staff' && (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); market.navigate(dashboardFor(user?.role)); }} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-hover">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> {workspaceLabel}
            </button>
          )}
          <div className="my-1 border-t border-line" />
          <button type="button" role="menuitem" onClick={() => { setOpen(false); market.signOut(); }} className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-ink hover:bg-surface-hover">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Top bar: brand, Quick Stays | Feed, theme, then the green Dashboard button next to the account menu. */
export function MarketNavbar({ tab, onTabChange, theme, onToggleTheme }) {
  const market = useMarket();
  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-3 sm:px-6">
        <a href="/" onClick={(event) => { event.preventDefault(); market.navigate('/'); }} className="shrink-0 rounded-md" aria-label="JPTL home">
          <AppBrand label="Market" />
        </a>
        <Tabs tab={tab} onChange={onTabChange} className="ml-4 hidden md:flex" />

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel} className="btn btn-ghost btn-icon h-10 w-10">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {market.isAuthenticated ? (
            <>
              {market.role !== 'superadmin' && <MarketToggleButton to="dashboard" dashboardPath={dashboardFor(market.user?.role)} onNavigate={market.navigate} />}
              <AccountMenu />
            </>
          ) : (
            <>
              <button type="button" onClick={() => market.openAuth({ mode: 'signin' })} className="btn btn-ghost btn-sm h-10">Sign in</button>
              <button type="button" onClick={() => market.openAuth({ mode: 'signup' })} className="btn btn-brand btn-sm h-10">Sign up</button>
            </>
          )}
        </div>
      </div>
      <Tabs tab={tab} onChange={onTabChange} className="justify-center border-t border-line px-3 py-1 md:hidden" />
    </header>
  );
}
