import React from 'react';
import { Smartphone } from 'lucide-react';
import { PublicLink } from '../public/PublicLink';
import { AppScreen } from './AppScreen';
import { Reveal } from './Reveal';

export const GetTheApp = ({ onNavigate = () => {} }) => (
  <section id="app" className="pt-16 lg:pt-24">
    <Reveal className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:px-8 lg:grid-cols-2 lg:gap-20">
      <div>
        <h2 className="max-w-xl font-grotesk text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--l-ink)] [text-wrap:balance]">
          Take JPTL with you.
        </h2>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-[var(--l-muted)]">
          Send your rent receipt, report a repair with a photo, or check who has paid, right from your phone. It uses the same account as the website.
        </p>
        <PublicLink href="/download" onNavigate={onNavigate} className="landing-cta mt-10">
          <Smartphone className="h-4 w-4" aria-hidden="true" /> Download the app
        </PublicLink>
        <p className="mt-4 text-sm text-[var(--l-muted)]">Free, for Android phones.</p>
      </div>
      {/* The phones run off the bottom edge, so the section stays short. */}
      <div className="flex h-[19rem] justify-center gap-5 overflow-hidden px-2 sm:h-[30rem] sm:gap-8">
        <AppScreen name="resident" alt="A resident’s home screen: the rent due, a repair in progress and building news" className="h-fit w-1/2 max-w-[17rem]" />
        <AppScreen name="landlord" alt="A landlord’s screen: rent still to come, and payments and repairs to check" className="mt-14 h-fit w-1/2 max-w-[17rem]" />
      </div>
    </Reveal>
  </section>
);
