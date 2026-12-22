import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { PublicLink } from '../public/PublicLink';
import { Building2, Menu, X, Sun, Moon, Store } from 'lucide-react';

const LINKS = [
  ['features', 'How it works'],
  ['roles', 'For owners'],
  ['pricing', 'Pricing'],
];

export const Navbar = ({ theme, onToggleTheme, onNavigate = () => {} }) => {
  const [open, setOpen] = useState(false);

  const { isAuthenticated } = useAuth();
  const onLanding = window.location.pathname === '/';
  const links = onLanding ? LINKS : []; // these are sections of the landing page

  const go = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    setOpen(false);
  };

  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <header className="sticky top-0 z-50 bg-[var(--l-bg)]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => (onLanding ? window.scrollTo({ top: 0, behavior: 'smooth' }) : onNavigate('/'))}
          className="flex items-center gap-2.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-4"
          aria-label="JPTL home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--l-primary)] text-[var(--l-primary-ink)]">
            <Building2 className="h-4 w-4" />
          </span>
          <span className="font-grotesk text-lg font-semibold tracking-tight text-[var(--l-ink)]">JPTL</span>
        </button>

        <nav className="hidden flex-1 items-center gap-1 xl:flex" aria-label="Main">
          {/* Market: Quick Stays and the Feed; opens /market without signing in. */}
          <button type="button" onClick={() => onNavigate('/market')} className="btn btn-primary btn-sm mr-1">
            <Store className="h-4 w-4" aria-hidden="true" />
            Market
          </button>
          <PublicLink href="/market?type=all" onNavigate={onNavigate} className="btn btn-ghost btn-sm">Find a stay</PublicLink>
          <PublicLink href="/homes" onNavigate={onNavigate} className="btn btn-ghost btn-sm">Find a home</PublicLink>
          <PublicLink href="/land" onNavigate={onNavigate} className="btn btn-ghost btn-sm">Find land</PublicLink>
          {links.map(([id, label]) => (
            <button key={id} type="button" onClick={() => go(id)} className="btn btn-ghost btn-sm">
              {label}
            </button>
          ))}
        </nav>

        <div className="hidden items-center gap-1.5 xl:flex">
          <button type="button" onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel} className="btn btn-ghost btn-sm btn-icon">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {isAuthenticated ? <button type="button" onClick={() => onNavigate('/')} className="btn btn-brand btn-sm ml-1.5">Back to my account</button> : (
            <>
              <button type="button" onClick={() => onNavigate('/register')} className="btn btn-ghost btn-sm">List your property</button>
              <button type="button" onClick={() => onNavigate('/login')} className="btn btn-ghost btn-sm">Sign in</button>
              <button type="button" onClick={() => onNavigate('/signup')} className="btn btn-brand btn-sm ml-1.5">Sign up</button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 xl:hidden">
          <button type="button" onClick={() => onNavigate('/market')} className="btn btn-primary btn-sm">
            <Store className="h-4 w-4" aria-hidden="true" />
            Market
          </button>
          <button type="button" onClick={onToggleTheme} aria-label={themeLabel} className="btn btn-ghost btn-sm btn-icon">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'} className="btn btn-ghost btn-sm btn-icon">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="bg-[var(--l-bg)] px-4 pb-4 pt-2 xl:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            <PublicLink href="/market?type=all" onNavigate={(path) => { setOpen(false); onNavigate(path); }} className="rounded-xl px-3 py-3 text-left text-[15px] text-[var(--l-ink-soft)] hover:bg-[var(--l-band)]">Find a stay</PublicLink>
            <PublicLink href="/homes" onNavigate={(path) => { setOpen(false); onNavigate(path); }} className="rounded-xl px-3 py-3 text-left text-[15px] text-[var(--l-ink-soft)] hover:bg-[var(--l-band)]">Find a home</PublicLink>
            <PublicLink href="/land" onNavigate={(path) => { setOpen(false); onNavigate(path); }} className="rounded-xl px-3 py-3 text-left text-[15px] text-[var(--l-ink-soft)] hover:bg-[var(--l-band)]">Find land</PublicLink>
            <PublicLink href="/download" onNavigate={(path) => { setOpen(false); onNavigate(path); }} className="rounded-xl px-3 py-3 text-left text-[15px] text-[var(--l-ink-soft)] hover:bg-[var(--l-band)]">Download the app</PublicLink>
            {links.map(([id, label]) => (
              <button key={id} type="button" onClick={() => go(id)} className="rounded-xl px-3 py-3 text-left text-[15px] text-[var(--l-ink-soft)] hover:bg-[var(--l-band)]">
                {label}
              </button>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {isAuthenticated ? <button type="button" onClick={() => onNavigate('/')} className="btn btn-brand col-span-2">Back to my account</button> : (
              <>
                <button type="button" onClick={() => onNavigate('/login')} className="btn btn-secondary">Sign in</button>
                <button type="button" onClick={() => onNavigate('/signup')} className="btn btn-brand">Sign up</button>
                <button type="button" onClick={() => onNavigate('/register')} className="btn btn-ghost col-span-2">List your property</button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
