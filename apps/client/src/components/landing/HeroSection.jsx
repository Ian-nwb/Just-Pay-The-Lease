import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Reveal } from './Reveal';
import { BedDouble, Building, LandPlot, MapPin, Search, SquareParking } from 'lucide-react';
import { marketApi } from '../../services/marketApi';
import { formatPeso } from '../market/marketUtils';

const HeroBlueprintCanvas = lazy(() =>
  import('./HeroBlueprintCanvas').then((m) => ({ default: m.HeroBlueprintCanvas })),
);

const KINDS = [
  { value: 'all', label: 'Stays', icon: BedDouble, placeholder: 'Where to? Try Makati or Cebu' },
  { value: 'home', label: 'Homes', icon: Building, placeholder: 'Which city? Try Quezon City' },
  { value: 'parking', label: 'Parking', icon: SquareParking, placeholder: 'Near where? Try BGC' },
  { value: 'land', label: 'Land', icon: LandPlot, placeholder: 'Which province or city?' },
];

const WORDS = ['condo', 'home', 'parking slot', 'lot'];

/** The thing being rented, changing every few seconds. Stays on "condo" for reduced motion. */
function RotatingWord() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduce) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % WORDS.length), 2400);
    return () => clearInterval(timer);
  }, [reduce]);
  return (
    // No overflow clipping here: it would move the word off the line's baseline.
    <span className="relative inline-block">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={WORDS[index]}
          initial={{ y: '0.35em', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '-0.35em', opacity: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block whitespace-nowrap text-[var(--l-accent)]"
        >
          {WORDS[index]}.
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** The newest stays on the Market, straight from the API. Renders nothing if there are none. */
function JustListed({ onNavigate }) {
  const [stays, setStays] = useState([]);
  useEffect(() => {
    let alive = true;
    marketApi.searchStays({ limit: 4 }).then((page) => { if (alive) setStays((page?.items || []).slice(0, 4)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!stays.length) return null;

  return (
    <div className="mt-20 lg:mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--l-ink)]">Just listed</h2>
        <button type="button" onClick={() => onNavigate('/market')} className="text-sm font-medium text-[var(--l-ink)] underline underline-offset-4 hover:text-[var(--l-muted)]">
          See everything on the Market
        </button>
      </div>
      <Reveal as="ul" className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-4">
        {stays.map((stay) => (
          <Reveal.Item as="li" key={stay._id}>
            <button type="button" onClick={() => onNavigate('/market')} className="group block w-full text-left focus-visible:outline-none">
              <span className="block aspect-[4/3] overflow-hidden rounded-lg bg-[var(--l-line-soft)] ring-offset-2 ring-offset-[var(--l-bg)] group-focus-visible:ring-2 group-focus-visible:ring-[var(--l-ink)]">
                {stay.media?.[0]?.url && (
                  <img src={stay.media[0].url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />
                )}
              </span>
              <span className="mt-2.5 block truncate text-sm font-medium text-[var(--l-ink)]">{stay.title}</span>
              <span className="mt-0.5 block truncate text-[13px] text-[var(--l-faint)]">{stay.location}</span>
              <span className="mt-1 block text-[13px] text-[var(--l-ink-soft)]">
                <span className="font-semibold tabular-nums text-[var(--l-ink)]">{formatPeso(stay.pricePerNight)}</span> a night
              </span>
            </button>
          </Reveal.Item>
        ))}
      </Reveal>
    </div>
  );
}

export const HeroSection = ({ onNavigate = () => {} }) => {
  const heroRef = useRef(null);
  const [kind, setKind] = useState(KINDS[0]);
  const [where, setWhere] = useState('');

  const search = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (where.trim()) params.set('where', where.trim());
    if (kind.value !== 'all') params.set('type', kind.value);
    const query = params.toString();
    onNavigate(`/market${query ? `?${query}` : ''}`);
  };

  return (
    <section ref={heroRef} className="relative overflow-x-clip">
      <Suspense fallback={null}>
        <HeroBlueprintCanvas heroRef={heroRef} />
      </Suspense>

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-14 pb-16 sm:px-6 lg:px-8 lg:pt-24 lg:pb-20">
        <h1 className="landing-rise max-w-4xl font-grotesk text-[clamp(2.6rem,7vw,5.75rem)] font-semibold leading-[0.98] tracking-[-0.035em] text-[var(--l-ink)] [text-wrap:balance]">
          <span className="sr-only">Rent a condo, home, parking slot or lot. Rent out yours.</span>
          <span aria-hidden="true">
            Rent a <RotatingWord />
            <br />
            Rent out yours.
          </span>
        </h1>
        <p className="landing-rise mt-6 max-w-[36rem] text-lg leading-relaxed text-[var(--l-muted)]" style={{ animationDelay: '80ms' }}>
          Condos for the weekend, apartments by the month, parking slots and land for your business. Posted by the people who own them, so you message the owner, not a reposter.
        </p>

        <form onSubmit={search} role="search" aria-label="Search the Market" className="landing-rise mt-10 max-w-3xl" style={{ animationDelay: '160ms' }}>
          <div role="radiogroup" aria-label="What are you looking for?" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            {KINDS.map((item) => {
              const active = item.value === kind.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setKind(item)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--l-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--l-bg)] ${active ? 'bg-[var(--l-ink)] text-[var(--l-bg)]' : 'text-[var(--l-muted)] hover:bg-[var(--l-line-soft)] hover:text-[var(--l-ink)]'}`}
                >
                  <item.icon className="h-4 w-4" aria-hidden="true" /> {item.label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-[var(--l-line)] bg-[var(--l-card)] p-2 pl-4 [box-shadow:var(--l-shadow)] focus-within:border-[var(--l-ink-soft)]">
            <MapPin className="h-5 w-5 shrink-0 text-[var(--l-faint)]" aria-hidden="true" />
            <label htmlFor="landing-where" className="sr-only">Location</label>
            <input
              id="landing-where"
              value={where}
              onChange={(event) => setWhere(event.target.value)}
              maxLength={100}
              placeholder={kind.placeholder}
              className="h-12 min-w-0 flex-1 bg-transparent text-base text-[var(--l-ink)] placeholder:text-[var(--l-faint)] focus:outline-none"
            />
            <button type="submit" className="landing-cta shrink-0 !rounded-xl !px-5">
              <Search className="h-4 w-4" aria-hidden="true" /> <span className="max-sm:sr-only">Search</span>
            </button>
          </div>
          <p className="mt-4 text-sm text-[var(--l-muted)]">
            Own a place that’s sitting empty?{' '}
            <button type="button" onClick={() => onNavigate('/register')} className="font-medium text-[var(--l-ink)] underline underline-offset-4 hover:text-[var(--l-muted)]">
              List it for free
            </button>
          </p>
        </form>

        <JustListed onNavigate={onNavigate} />
      </div>
    </section>
  );
};
