import React from 'react';
import { Reveal } from './Reveal';
import { CalendarCheck, MessagesSquare, Search, Sparkles } from 'lucide-react';

const STEPS = [
  {
    icon: Search,
    title: 'Search by area',
    text: 'Stays by the night. Homes, parking and land by the month. Filter by price, dates and type, and see what’s actually free.',
  },
  {
    icon: MessagesSquare,
    title: 'Ask the owner directly',
    text: 'Chat in the app and send photos. You don’t have to post your number in a comment thread to get an answer.',
  },
  {
    icon: CalendarCheck,
    title: 'Book it or move in',
    text: 'Request dates for a stay and the host confirms. Renting long-term? Your lease, rent and repairs move to My home once you’re in.',
  },
];

export const HowItWorks = () => (
  <section id="features" className="scroll-mt-20 px-4 py-6 sm:px-6 lg:px-8">
    {/* The band itself is always visible: the hero's house stands on its top edge. */}
    <div className="mx-auto max-w-7xl rounded-[2rem] bg-[var(--l-band)] px-6 py-16 sm:px-10 lg:rounded-[4rem] lg:px-16 lg:py-24">
      <Reveal>
        <h2 className="max-w-2xl font-grotesk text-[clamp(2rem,4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--l-ink)] [text-wrap:balance]">
          Finding a place shouldn’t take five group chats.
        </h2>
        <Reveal as="ul" className="mt-12 grid gap-4 md:grid-cols-3" stagger={0.12}>
          {STEPS.map(({ icon: Icon, title, text }) => (
            <Reveal.Item as="li" key={title} className="rounded-3xl bg-[var(--l-card)] p-7" whileHover={{ y: -4 }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--l-accent-soft)] text-[var(--l-accent)]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-6 text-lg font-semibold text-[var(--l-ink)]">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-[var(--l-muted)]">{text}</p>
            </Reveal.Item>
          ))}
        </Reveal>
        <p className="mt-8 flex max-w-2xl items-start gap-3 text-[15px] leading-relaxed text-[var(--l-muted)]">
          <Sparkles className="mt-1 h-4 w-4 shrink-0 text-[var(--l-accent)]" aria-hidden="true" />
          <span>
            <span className="font-medium text-[var(--l-ink)]">The Feed learns what you like.</span>{' '}
            Owners post new units, promos and lots there. Yours puts the areas and kinds of places you look at first.
          </span>
        </p>
      </Reveal>
    </div>
  </section>
);
