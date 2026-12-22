import React from 'react';
import { CONTACT_EMAIL } from '../components/common/Footer';
import { PublicPage } from '../components/public/PublicPage';

/* Drafts that describe what the app does today. Have a lawyer review them, and add the
   registered business name and data protection officer, before launch. */
const PAGES = {
  '/privacy': {
    title: 'Privacy Policy',
    intro: 'What personal information JPTL collects, why, and who can see it.',
    sections: [
      ['What we collect', ['Account details: name, email, phone and password (stored only in hashed form).', 'Records you or your landlord enter: leases, bills, payments, receipts, TINs, documents and messages.', 'Electronic signatures: your signature image, name, position, email, IP address and the time you signed.', 'Inquiries about land: company, name, email, phone, planned use and message.', 'Sign-in and activity records, including IP address and browser, used for security.', 'For hosts: a photo of a government ID and a selfie holding it, used only to confirm your identity before your listings go public. They are stored privately, seen only by JPTL staff who review them, and deleted if the check is not approved.']],
      ['Why we use it', ['To run leases, billing, repairs, listings and notifications.', 'To pass a land inquiry to the landowner it was sent to.', 'To protect accounts and keep a record of changes.']],
      ['Who can see it', ['Landowners see the companies that lease from them or contact them. Companies see only their own leases and bills.', 'Landlords and their assigned staff see the residents of their own properties.', 'JPTL administrators, when needed to support or secure the service.', 'Service providers that host the app, store files, send email and process payments for us.', 'Public land listings show the land details and the owner’s name or company. They don’t show title numbers, email or phone.']],
      ['Your rights', [`Under the Data Privacy Act of 2012, you can ask to see, correct or delete your information, object to how it’s used, or complain to the National Privacy Commission. Write to ${CONTACT_EMAIL}.`, 'Some records, such as invoices and payments, may have to be kept for tax or legal reasons.']],
    ],
  },
  '/terms': {
    title: 'Terms of Service',
    intro: 'The rules for using JPTL.',
    sections: [
      ['What JPTL does', ['JPTL is software for listing land, and for managing leases, bills and homes. We are not a broker, a bank or a party to any lease.', 'Statements made in JPTL are not BIR invoices, and nothing in the app is legal or tax advice.']],
      ['Land listings', ['Land offered or leased through JPTL is a land lease, not a rental lease. It covers the land only, not a house, apartment or building. Homes managed in JPTL are separate.', 'List only land you own or are authorized to lease out, and keep the details true.', 'We don’t verify owners, titles, zoning or companies. Check them yourself before you sign or pay.', 'We may remove listings or suspend accounts that are false, unlawful or harmful.']],
      ['Your account', ['Keep your password private and your details correct. You’re responsible for what is done with your account.', 'Upload only content you have the right to use.']],
      ['Payments between users', ['Rent, deposits and refunds are between the landowner or landlord and the tenant. Any dispute about them is settled between those parties.']],
      ['Contact', [`Questions about these terms: ${CONTACT_EMAIL}.`]],
    ],
  },
};

export const LegalPage = ({ path, onNavigate }) => {
  const page = PAGES[path];
  return (
    <PublicPage title={page.title} onNavigate={onNavigate}>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
        <header><h1 className="font-grotesk text-3xl font-semibold tracking-tight text-ink-strong">{page.title}</h1><p className="mt-2 text-ink-muted">{page.intro}</p></header>
        {page.sections.map(([heading, points]) => (
          <section key={heading} className="space-y-3"><h2 className="title-section">{heading}</h2><ul className="list-disc space-y-2 pl-5 leading-relaxed">{points.map((point) => <li key={point}>{point}</li>)}</ul></section>
        ))}
      </article>
    </PublicPage>
  );
};
