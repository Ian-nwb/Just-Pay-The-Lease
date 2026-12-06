import React from 'react';
import { Building2, Sun, Moon } from 'lucide-react';

/** Navy side panel used by the sign-in, sign-up, recovery and onboarding pages. */
export const AUTH_PANEL_CLASS = 'bg-[#0F172A] dark:bg-surface border-white/10 dark:border-line';

/** Logo (same mark as the landing page) and theme toggle for the auth side panel. */
export function AuthBrandBar({ theme, onToggleTheme, onNavigate }) {
  return (
    <div className="flex w-full items-center justify-between">
      <a
        href="/"
        onClick={(e) => { e.preventDefault(); onNavigate('/'); }}
        className="flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        aria-label="JPTL home"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#F6F7F9] text-[#0F172A]">
          <Building2 className="h-4 w-4" />
        </span>
        <span className="text-lg font-semibold tracking-tight text-white">JPTL</span>
      </a>
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className="rounded-md p-2 text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    </div>
  );
}
