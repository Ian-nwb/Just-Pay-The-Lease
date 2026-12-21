import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Reveal } from './Reveal';
import { Briefcase, Check, Home, KeyRound, Store } from 'lucide-react';

// Mirrors the real "Switch to…" menu in the app.
const SPACES = [
  [Store, 'Market', 'Stays, rentals, parking and land'],
  [Home, 'My home', 'Rent, repairs and your lease'],
  [KeyRound, 'Hosting', 'Properties, tenants and listings'],
  [Briefcase, 'Company', 'Land leases and bills'],
];

/** The menu example: the highlight moves from space to space, as if someone were switching. */
function SwitchMenu() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (reduce) return undefined;
    const timer = setInterval(() => setActive((i) => (i + 1) % SPACES.length), 2200);
    return () => clearInterval(timer);
  }, [reduce]);
  return (
    <ul className="space-y-1">
      {SPACES.map(([Icon, name, hint], i) => {
        const on = i === active;
        return (
          <li key={name} className="relative flex items-center gap-3 rounded-2xl px-3 py-3">
            {on && <motion.span layoutId="landing-switch" className="absolute inset-0 rounded-2xl bg-[var(--l-band)]" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
            <span className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-300 ${on ? 'bg-[var(--l-accent)] text-white' : 'bg-[var(--l-band)] text-[var(--l-muted)]'}`}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className="block text-sm font-medium">{name}</span>
              <span className="block truncate text-[13px] text-[var(--l-faint)]">{hint}</span>
            </span>
            {on && <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative"><Check className="h-4 w-4 text-[var(--l-accent)]" aria-hidden="true" /></motion.span>}
          </li>
        );
      })}
    </ul>
  );
}

export const OneAccount = ({ onNavigate = () => {} }) => (
  <section className="px-4 py-6 sm:px-6 lg:px-8">
    <Reveal className="mx-auto grid max-w-7xl items-center gap-12 overflow-hidden rounded-[2rem] bg-[#053B2C] px-6 py-16 text-white sm:px-10 lg:grid-cols-[1.1fr_1fr] lg:gap-20 lg:px-16 lg:py-24">
      <div>
        <h2 className="max-w-xl font-grotesk text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] [text-wrap:balance]">
          One account for every side of renting.
        </h2>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#C9E9DB]">
          Book a condo this weekend. Pay rent on the unit you live in. List the parking slot you don’t use. It’s all one login, and you switch from the menu.
        </p>
        <button type="button" onClick={() => onNavigate('/signup')} className="landing-cta-light mt-10">
          Create a free account
        </button>
      </div>

      <div className="mx-auto w-full max-w-sm rounded-3xl bg-[var(--l-card)] p-3 text-[var(--l-ink)] shadow-2xl" role="img" aria-label="The Switch to menu in JPTL">
        <div className="flex items-center gap-3 px-3 pt-3 pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--l-accent-soft)] text-sm font-semibold text-[var(--l-accent)]">AR</span>
          <div>
            <p className="text-sm font-semibold">Andrea Ramos</p>
            <p className="text-[13px] text-[var(--l-faint)]">Switch to…</p>
          </div>
        </div>
        <SwitchMenu />
      </div>
    </Reveal>
  </section>
);
