import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { Reveal } from './Reveal';
import { FileSignature, LandPlot, ReceiptText, UsersRound, Wrench } from 'lucide-react';

const POINTS = [
  [ReceiptText, 'Know who’s paid', 'Your rent roll shows paid, partial and late. Residents upload their bank or QR Ph receipt and you approve it.'],
  [Wrench, 'Repairs with photos', 'Residents report from their phone. Assign it to your technician and see when it’s fixed.'],
  [FileSignature, 'Leases and renewals', 'Sign online. Get a heads-up before a lease ends or the rent goes up.'],
  [LandPlot, 'Land, too', 'Lease parcels to businesses, with VAT, withholding tax and Form 2307 on every bill.'],
  [UsersRound, 'Bring your team', 'Property managers see only their buildings. Technicians see only their jobs.'],
];

// Example rows for the preview only.
const RENT_ROLL = [
  ['Unit 14B', 'Sophia Lim', '₱18,000', 'Paid', 'paid'],
  ['Loft 304', 'Paolo Reyes', '₱6,000 left', 'Partial', 'partial'],
  ['Apt 2A', 'Mika Santos', '₱15,500', 'Receipt to check', 'review'],
  ['Studio 5', 'Jun Dela Cruz', '₱12,000', '3 days late', 'late'],
];
const STATUS = {
  paid: 'bg-[var(--l-accent-soft)] text-[var(--l-accent)]',
  partial: 'bg-[var(--l-warn-soft)] text-[var(--l-warn)]',
  review: 'bg-[var(--l-band)] text-[var(--l-ink-soft)]',
  late: 'bg-[var(--l-danger-soft)] text-[var(--l-danger)]',
};

const COLLECTED = 51500;

/** Counts up to the collected amount the first time the preview scrolls into view. */
function CountUp({ to, start }) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!start || reduce) return undefined;
    const controls = animate(0, to, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setValue(Math.round(v / 100) * 100) });
    return () => controls.stop();
  }, [start, to, reduce]);
  return <>₱{value.toLocaleString('en-PH')}</>;
}

const RentRollPreview = () => {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -15% 0px' });
  const reduce = useReducedMotion();
  return (
  <div ref={ref} className="rounded-[2rem] bg-[var(--l-band)] p-3 sm:p-5" role="img" aria-label="Example of a December rent roll in JPTL">
    <div className="rounded-3xl bg-[var(--l-card)] p-5 sm:p-6 [box-shadow:var(--l-shadow)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--l-ink)]">December rent</p>
          <p className="mt-0.5 text-[13px] text-[var(--l-faint)]">Narra Residences</p>
        </div>
        <div className="text-right">
          <p className="font-grotesk text-2xl font-semibold tabular-nums tracking-tight text-[var(--l-ink)]"><CountUp to={COLLECTED} start={inView} /></p>
          <p className="text-[13px] text-[var(--l-faint)]">of ₱69,500 collected</p>
        </div>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--l-band)]">
        <motion.div
          className="h-full rounded-full bg-[var(--l-accent)]"
          initial={{ width: reduce ? '74%' : '0%' }}
          animate={inView ? { width: '74%' } : undefined}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <Reveal as="ul" className="mt-5 space-y-2" delay={0.2} stagger={0.12}>
        {RENT_ROLL.map(([unit, name, amount, label, tone]) => (
          <Reveal.Item as="li" key={unit} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--l-bg)] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--l-ink)]">{unit}, {name}</p>
              <p className="text-[13px] tabular-nums text-[var(--l-faint)]">{amount}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS[tone]}`}>{label}</span>
          </Reveal.Item>
        ))}
      </Reveal>
    </div>
  </div>
  );
};

export const ForOwners = ({ onNavigate = () => {} }) => (
  <section id="roles" className="scroll-mt-20 px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
    <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2 lg:gap-20">
      <Reveal>
        <h2 className="max-w-xl font-grotesk text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--l-ink)] [text-wrap:balance]">
          List it once. Run it after someone moves in.
        </h2>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-[var(--l-muted)]">
          Your listing goes on the Market for free. When a renter signs, the same account keeps the lease, the rent and the repairs. No more notebook, GCash screenshots and Messenger threads.
        </p>
        <Reveal as="ul" className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2" delay={0.15}>
          {POINTS.map(([Icon, title, text]) => (
            <Reveal.Item as="li" key={title} className="flex gap-4">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--l-accent)]" aria-hidden="true" />
              <div>
                <h3 className="font-semibold text-[var(--l-ink)]">{title}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-[var(--l-muted)]">{text}</p>
              </div>
            </Reveal.Item>
          ))}
        </Reveal>
        <button type="button" onClick={() => onNavigate('/register')} className="landing-cta mt-10">
          List your property
        </button>
      </Reveal>
      <RentRollPreview />
    </div>
  </section>
);
