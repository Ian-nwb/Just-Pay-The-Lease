import React from 'react';
import { Check } from 'lucide-react';
import { Reveal } from './Reveal';

const TIERS = [
  {
    id: 'starter',
    name: 'Free',
    who: 'For an owner with a unit or two.',
    price: '₱0',
    period: 'forever',
    features: [
      'Market listings, stays and parking',
      'Land listings, inquiries and leases',
      'Up to 3 rental properties',
      '5 repair requests a month',
      'Resident app for your tenants',
      'Email notifications',
    ],
    cta: 'Start for free',
  },
  {
    id: 'pro',
    name: 'Professional',
    who: 'For landlords with a few buildings.',
    price: '₱500',
    period: 'a month',
    features: [
      'Everything in Free',
      'Up to 10 rental properties and 20 units',
      'Unlimited repair requests',
      'Rent payment tracking and receipt review',
      'Live dashboard of rent and occupancy',
      'Push and email notifications',
      'Priority support',
    ],
    cta: 'Start Professional',
    featured: true,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    who: 'For property management companies.',
    priceLabel: 'Coming soon',
    features: [
      'Unlimited properties',
      'Several landlords under one company',
      'Connect your own systems',
      'Single sign-on and seat management',
      'Help moving your records over',
    ],
    cta: 'Coming soon',
    comingSoon: true,
  },
];

export const PricingSection = ({ onNavigate = () => {} }) => (
  <section id="pricing" className="scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
    <div className="mx-auto max-w-7xl">
      <Reveal className="max-w-2xl">
        <h2 className="font-grotesk text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--l-ink)] [text-wrap:balance]">
          Free to list. Pay when you grow.
        </h2>
        <p className="mt-5 text-lg leading-relaxed text-[var(--l-muted)]">
          Posting on the Market and leasing land are free on every plan. Plans only change how many rental homes you can run.
        </p>
      </Reveal>

      <Reveal className="mt-14 grid items-stretch gap-4 lg:grid-cols-3" stagger={0.12}>
        {TIERS.map((tier) => {
          const dark = tier.featured;
          return (
            <Reveal.Item
              key={tier.id}
              whileHover={tier.comingSoon ? undefined : { y: -6 }}
              className={`flex flex-col rounded-[2rem] p-8 sm:p-9 ${dark ? 'bg-[#2A3488] text-white' : 'bg-[var(--l-band)] text-[var(--l-ink)]'} ${tier.comingSoon ? 'opacity-75' : ''}`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">{tier.name}</h3>
                {dark && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">Best for growing landlords</span>}
              </div>
              <p className={`mt-1 text-[15px] ${dark ? 'text-[#E3E5F5]' : 'text-[var(--l-muted)]'}`}>{tier.who}</p>

              <p className="mt-8 flex items-baseline gap-2">
                {tier.price ? (
                  <>
                    <span className="font-grotesk text-5xl font-semibold tracking-[-0.03em] tabular-nums">{tier.price}</span>
                    <span className={`text-[15px] ${dark ? 'text-[#E3E5F5]' : 'text-[var(--l-muted)]'}`}>{tier.period}</span>
                  </>
                ) : (
                  <span className="font-grotesk text-4xl font-semibold tracking-[-0.03em]">{tier.priceLabel}</span>
                )}
              </p>

              <ul className="mt-8 flex-1 space-y-3">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex gap-3 text-[15px] leading-snug">
                    <Check className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? 'text-[#F2F1E8]' : 'text-[var(--l-accent)]'}`} aria-hidden="true" />
                    <span className={dark ? 'text-white/90' : 'text-[var(--l-ink-soft)]'}>{feature}</span>
                  </li>
                ))}
              </ul>

              {tier.comingSoon ? (
                <button type="button" disabled className="mt-10 h-12 rounded-full bg-[var(--l-card)] text-[15px] font-semibold text-[var(--l-faint)]">
                  {tier.cta}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className={dark ? 'landing-cta-light mt-10 w-full' : 'mt-10 h-12 rounded-full bg-[var(--l-ink)] text-[15px] font-semibold text-[var(--l-bg)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--l-ink)]'}
                >
                  {tier.cta}
                </button>
              )}
            </Reveal.Item>
          );
        })}
      </Reveal>
    </div>
  </section>
);
