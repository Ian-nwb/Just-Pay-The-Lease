import React from 'react';
import { CalendarClock, FileText, House, Megaphone, MessageSquare, ReceiptText, Split, UserCheck, Wrench } from 'lucide-react';

const LAND = [
  [Megaphone, 'List free parcels', 'Give each parcel a public page with photos, size, zoning and asking rent.'],
  [MessageSquare, 'Track every inquiry', 'Follow a company from first message to visit, offer and signed lease.'],
  [Split, 'Split a lot into parcels', 'Lease each part to a different business without overlapping dates or area.'],
  [CalendarClock, 'Never miss a key date', 'See rent increases, renewals, permits and lease ends before they happen.'],
  [ReceiptText, 'Bill rent with the taxes', 'VAT, withholding tax and Form 2307 are tracked on every bill.'],
  [UserCheck, 'Give companies a login', 'They see their lease and bills, sign documents and send proof of payment.'],
];
const HOMES = [
  [House, 'Public listings', 'Advertise a vacant unit. Renters’ questions arrive in your Messages.'],
  [FileText, 'Rent and leases', 'Rent roll, receipts, renewals and utility bills.'],
  [Wrench, 'Repairs', 'Residents report with photos. Technicians see what’s assigned to them.'],
];

export const Features = () => (
  <section id="features" className="border-b border-[var(--l-line)] py-20 sm:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <h2 className="max-w-2xl font-grotesk text-3xl font-semibold tracking-tight text-[var(--l-ink)] sm:text-4xl [text-wrap:balance]">From vacant to rent collected</h2>
      <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {LAND.map(([Icon, title, text]) => (
          <li key={title}>
            <Icon className="h-5 w-5 text-[var(--l-positive)]" aria-hidden="true" />
            <h3 className="mt-3 font-semibold text-[var(--l-ink)]">{title}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--l-muted)]">{text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-14 grid gap-6 rounded-xl border border-[var(--l-line)] bg-[var(--l-card)] p-6 md:grid-cols-2 lg:grid-cols-4">
        <div><h3 className="font-semibold text-[var(--l-ink)]">Renting out homes too?</h3><p className="mt-1.5 text-[15px] leading-relaxed text-[var(--l-muted)]">The same account runs your apartments and units.</p></div>
        {HOMES.map(([Icon, title, text]) => <div key={title} className="flex gap-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--l-faint)]" aria-hidden="true" /><div><h4 className="font-medium text-[var(--l-ink)]">{title}</h4><p className="mt-1 text-sm leading-relaxed text-[var(--l-muted)]">{text}</p></div></div>)}
      </div>
    </div>
  </section>
);
