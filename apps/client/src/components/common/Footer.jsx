import React from 'react';
import { Building2 } from 'lucide-react';
import { PublicLink } from '../public/PublicLink';
import { guideUrl } from './HelpLink';

export const CONTACT_EMAIL = 'inquiry@jptl.system';

const COLUMNS = [
  ['Rent', [['/market?type=all', 'Find a stay'], ['/homes', 'Find a home'], ['/market?type=parking', 'Find parking'], ['/signup', 'Create an account']]],
  ['Land', [['/land', 'Find land'], ['/register', 'List your land'], ['/login', 'Company sign in']]],
  ['JPTL', [['/download', 'Download the app'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service'], [`mailto:${CONTACT_EMAIL}`, 'Contact us']]],
];
const GUIDES = [['finding-a-place', 'Finding a place'], ['landlord', 'For landlords'], ['resident', 'For residents'], ['staff', 'For staff'], ['company', 'For companies']];
const linkClass = 'text-[var(--l-muted)] hover:text-[var(--l-ink)] hover:underline';

export const Footer = ({ onNavigate = () => {} }) => (
  <footer className="py-12 font-sans text-sm">
    <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 md:grid-cols-[2fr_3fr] lg:px-8">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--l-primary)] text-[var(--l-primary-ink)]"><Building2 className="h-4 w-4" /></span>
          <span className="font-grotesk text-lg font-semibold tracking-tight text-[var(--l-ink)]">JPTL</span>
        </div>
        <p className="max-w-sm leading-relaxed text-[var(--l-muted)]">For people who own property in the Philippines, and the people and businesses looking for it.</p>
        <p className="text-xs text-[var(--l-faint)]">&copy; {new Date().getFullYear()} JPTL</p>
      </div>
      <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
        {COLUMNS.map(([heading, links]) => (
          <div key={heading}>
            <h2 className="font-semibold text-[var(--l-ink)]">{heading}</h2>
            <ul className="mt-3 space-y-2.5">
              {links.map(([href, label]) => <li key={label}>{href.startsWith('/') ? <PublicLink href={href} onNavigate={onNavigate} className={linkClass}>{label}</PublicLink> : <a href={href} className={linkClass}>{label}</a>}</li>)}
            </ul>
          </div>
        ))}
        <div>
          <h2 className="font-semibold text-[var(--l-ink)]">User guides</h2>
          <ul className="mt-3 space-y-2.5">
            {GUIDES.map(([name, label]) => <li key={name}><a href={guideUrl(name)} target="_blank" rel="noopener noreferrer" className={linkClass}>{label}</a></li>)}
          </ul>
        </div>
      </nav>
    </div>
  </footer>
);
