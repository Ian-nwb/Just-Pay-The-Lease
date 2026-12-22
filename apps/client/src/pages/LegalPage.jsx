import React from 'react';
import { CONTACT_EMAIL } from '../components/common/Footer';
import { PublicPage } from '../components/public/PublicPage';

/* Drafts that describe what the app does today. Have a lawyer review them, and add the
   registered business name and data protection officer, before launch. */
const PAGES = {
  '/privacy': {
    title: 'Privacy Policy',
    updated: 'December 22, 2026',
    intro: 'What personal information JPTL collects, why we use it, who can see it, and the choices you have. It covers the JPTL website, resident app and Market.',
    sections: [
      ['Information you give us', [
        'Your account: name, email, password, and, if you add them, phone, company and profile photo. Passwords are stored only in hashed form.',
        'Renting a home: lease dates and terms, rent and utility bills, payments, receipts and references, repair requests and photos, documents you upload (which may include a government ID), vehicle model and plate number, and an emergency contact. Ask your emergency contact before you add their details.',
        'Hosting: property, unit and land details, listings and photos, and the bank, e-wallet or QR details residents use to pay you.',
        'Leasing land: company and contact details, tax identification (TIN) and registration numbers, contracts, permits and billing records.',
        'Host identity checks: your legal name, a photo of a government ID, and a selfie holding it.',
        'Electronic signatures: your signature image, name and the time you signed. Land lease signatures also record your position, email and IP address.',
        'Market: posts, votes, bookmarks, booking requests and messages.',
        'Inquiries sent without an account: your name, email, phone, company, move-in date or planned use, and message.',
      ]],
      ['Information from others or collected automatically', [
        'Your landlord, their staff or a landowner may add your details, for example when they set up your account, lease or bills.',
        'When you sign in, we record the time, your IP address and your browser or device type. We also log important actions, such as approvals and account changes.',
        'When you’re signed in to the Market, we record the posts you open and the places you search for, to order your feed.',
        'If you turn on push notifications, we store the address your browser gives us to deliver them.',
      ]],
      ['Why we use it', [
        'To provide the service you or your landlord asked for: accounts, leases, bills, payments, repairs, documents, bookings, messages and notifications.',
        'To deliver your inquiry or booking request to the right host or landowner.',
        'To check that hosts are who they say they are. We ask for your consent before you send an ID and selfie. JPTL staff compare the photos by eye; we don’t use facial recognition.',
        'To protect accounts, prevent misuse and keep a record of changes.',
        'To suggest Market posts, using your views, searches, votes, bookmarks, messages and bookings. This only changes the order of the “For you” feed. Choose New or Top for an order that isn’t personal to you.',
        'To meet legal duties, and to handle disputes and legal claims.',
      ]],
      ['Who can see it', [
        'Landlords see the residents of their own properties. Property managers see the buildings they’re assigned to, and technicians see the repairs they’re assigned to.',
        'Landowners see the companies that lease from them or contact them. Companies see their own leases and bills.',
        'Hosts see the name, message and booking details of people who contact them or ask to book.',
        'Everyone can see what hosts publish: listings and posts, photos, the host’s or company’s name, and any contact person they add. Title numbers aren’t shown on land listings, and unit numbers aren’t shown on home listings.',
        'JPTL administrators can see account and activity records to support and secure the service, and review ID checks.',
        'Authorities, when the law requires it.',
      ]],
      ['Companies that help us run JPTL', [
        'We use service providers for app hosting, our database, file and photo storage (Cloudinary), email, and push notifications (through your browser’s provider). They receive the information needed to do that work.',
        'Your browser loads fonts from Google and may load a list of country codes from CountriesNow. Those services receive your IP address. Map links open Google Maps, which has its own privacy policy.',
        'Rent is paid straight to your landlord’s bank, e-wallet or QR account. Your bank or e-wallet handles that payment under its own policy.',
        'Some providers may store or process information outside the Philippines.',
      ]],
      ['Storage on your device', [
        'We use your browser’s storage to keep you signed in, load pages faster, and remember choices such as dark mode and posts you hide. We don’t use advertising cookies or third-party analytics.',
      ]],
      ['How long we keep it', [
        'Market views and searches: 120 days, then they’re deleted automatically.',
        'ID photos and selfies: deleted if the check isn’t approved. If it’s approved, we keep them until your account is deleted.',
        'Account, lease, billing, payment and activity records: while your account is active, and afterwards for as long as they’re needed for tax, legal, security or dispute reasons.',
        'An account linked to a property or lease history may be deactivated instead of deleted, so the other party’s records stay complete.',
      ]],
      ['How we protect it', [
        'Access is limited by role and property, passwords are hashed, and you can turn on two-factor sign-in. ID checks are kept in private storage.',
        'No system is completely secure. If a breach puts your information at risk, we’ll notify you and the National Privacy Commission as the law requires.',
      ]],
      ['Your choices and rights', [
        'In Settings, you can update your details and notification choices. Residents can also hide their phone number, emergency contact and vehicles from their landlord.',
        'Under the Data Privacy Act of 2012 (Republic Act No. 10173), you can ask what we hold about you, get a copy, correct it, object to its use, withdraw consent, or ask us to block or delete it. You may also claim compensation for damage caused by misuse of your information.',
        `To make a request, email ${CONTACT_EMAIL} from the address on your account. We may need to confirm who you are first. For records your landlord added, we may need to involve them.`,
        'You can also complain to the National Privacy Commission at privacy.gov.ph.',
      ]],
      ['Children', [
        `JPTL accounts are meant for adults. If you think a child has given us personal information, email ${CONTACT_EMAIL}.`,
      ]],
      ['Changes and contact', [
        'If we change this policy, we’ll post the new version here and update the date at the top.',
        `Questions about your privacy: ${CONTACT_EMAIL}.`,
      ]],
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
        <header><h1 className="font-grotesk text-3xl font-semibold tracking-tight text-ink-strong">{page.title}</h1><p className="mt-2 text-ink-muted">{page.intro}</p>{page.updated && <p className="mt-2 text-sm text-ink-muted">Last updated: {page.updated}</p>}</header>
        {page.sections.map(([heading, points]) => (
          <section key={heading} className="space-y-3"><h2 className="title-section">{heading}</h2><ul className="list-disc space-y-2 pl-5 leading-relaxed">{points.map((point) => <li key={point}>{point}</li>)}</ul></section>
        ))}
      </article>
    </PublicPage>
  );
};
