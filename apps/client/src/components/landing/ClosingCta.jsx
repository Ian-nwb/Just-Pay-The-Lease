import React from 'react';
import { Reveal } from './Reveal';

export const ClosingCta = ({ onNavigate = () => {} }) => (
  <section className="px-4 pb-16 sm:px-6 lg:px-8">
    <Reveal className="mx-auto max-w-7xl rounded-[2rem] bg-[var(--l-band)] px-6 py-16 text-center sm:px-10 lg:py-24">
      <h2 className="mx-auto max-w-3xl font-grotesk text-[clamp(2rem,4.5vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-[var(--l-ink)] [text-wrap:balance]">
        Have a place sitting empty?
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-[var(--l-muted)]">
        Put it on the Market today. It’s free, and the lease and rent tools are there when someone moves in.
      </p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => onNavigate('/register')} className="landing-cta">List your property</button>
        <button
          type="button"
          onClick={() => onNavigate('/market')}
          className="inline-flex h-12 items-center rounded-full bg-[var(--l-card)] px-6 text-[15px] font-semibold text-[var(--l-ink)] transition-colors hover:bg-[var(--l-bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--l-ink)]"
        >
          Browse the Market
        </button>
      </div>
    </Reveal>
  </section>
);
