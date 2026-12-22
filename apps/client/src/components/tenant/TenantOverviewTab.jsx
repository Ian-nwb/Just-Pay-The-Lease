import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { DashboardHeading } from '../dashboard/DashboardHeading';
import { TENANT_TIPS } from '../../utils/dashboardTips';
import { formatPhp } from '../../utils/currency';
import { CreditCard, Wrench, Megaphone, CalendarPlus, Key, Wifi, Car, CheckCircle2, Clock, ArrowRight, UserCheck, BookOpen, House, Copy, Check, Store } from 'lucide-react';

import { humanize } from '../../utils/ref';
export const TenantOverviewTab = ({
  tenant,
  unit,
  property,
  landlord,
  lease,
  tickets = [],
  announcements = [],
  onPayRentClick,
  onPayAdvanceClick,
  onRequestRepairClick,
  onNavigateTab,
  onNavigate = () => {},
}) => {
  // Detect if tenant is pre-added (no unit assigned yet)
  const isPreAdded = !unit;

  // Compute lease remaining days (only when a unit is assigned)
  const today = new Date();
  const leaseEndDate = unit?.leaseEnd || tenant?.leaseEnd ? new Date(unit?.leaseEnd || tenant?.leaseEnd) : null;
  const diffDays = leaseEndDate ? Math.max(0, Math.ceil((leaseEndDate - today) / (1000 * 60 * 60 * 24))) : null;
  const resolvedLeaseType = lease?.leaseType || unit?.leaseType || tenant?.leaseType;
  const isIndefiniteLease = resolvedLeaseType === 'indefinite' || (!resolvedLeaseType && !isPreAdded && !leaseEndDate);

  // Active tickets for this tenant
  const tenantTickets = tickets.filter((t) => t.unitId === unit?.id || t.tenantName === tenant?.name);
  const activeTickets = tenantTickets.filter((t) => t.status !== 'resolved');

  // Monthly rent — only real data, no fallback
  const monthlyRent = unit?.monthlyRent ?? null;

  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  if (isPreAdded) {
    const email = tenant?.email || user?.email || '';
    const copyEmail = async () => {
      try {
        await navigator.clipboard.writeText(email);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch { /* Clipboard blocked: the email is on screen to copy by hand. */ }
    };
    return (
      <section className="card mx-auto flex max-w-xl flex-col items-center px-6 py-12 text-center sm:px-10" aria-labelledby="no-home-title">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-sunken text-brand"><House className="h-6 w-6" aria-hidden="true" /></span>
        <h1 id="no-home-title" className="title-page mt-5">No home linked yet</h1>
        <p className="mt-2 max-w-sm text-sm text-ink-muted">When your landlord adds you, your rent, lease and repair requests show up here.</p>
        {email && (
          <div className="mt-6 w-full max-w-sm rounded-lg border border-line bg-surface-sunken p-3 text-left">
            <p className="text-xs text-ink-muted">Your landlord adds you with this email</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-ink-strong">{email}</span>
              <button type="button" onClick={copyEmail} className="btn btn-secondary btn-sm shrink-0" aria-live="polite">
                {copied ? <><Check className="h-3.5 w-3.5" aria-hidden="true" />Copied</> : <><Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy</>}
              </button>
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-col items-center gap-2">
          <p className="text-xs text-ink-muted">Not renting yet?</p>
          <button type="button" onClick={() => onNavigate('/market')} className="btn btn-primary"><Store className="h-4 w-4" aria-hidden="true" />Find a place on the Market</button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeading tips={TENANT_TIPS} />

      {/* ─── 1. HERO RESIDENT LEASE BANNER ─── */}
      <div className="card relative overflow-hidden p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
        <div className="space-y-2 w-full md:w-auto">

          {isPreAdded ? (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-mono flex items-center gap-2 flex-wrap">
              <span className="badge badge-warning inline-flex items-center gap-1.5">
                <Clock className="w-3 h-3" /> Pending Unit Assignment
              </span>
              <span className="text-slate-500">Your unit will be assigned by your landlord.</span>
            </p>
          ) : (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 font-mono flex items-center gap-2 sm:gap-3 flex-wrap">
              <span className="text-ink-strong font-semibold">{[property?.name, unit?.label].filter(Boolean).join(' · ')}</span>
              <span>&bull;</span>
              <span>{unit?.bedrooms} Bed &bull; {unit?.bathrooms} Bath{unit?.sqft ? ` (${unit.sqft} sqft)` : ''}</span>
              {diffDays !== null && (
                <>
                  <span className="hidden sm:inline">&bull;</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold block sm:inline">{diffDays} days remaining on lease</span>
                </>
              )}
              {isIndefiniteLease && <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Indefinite lease</span>}
            </p>
          )}
        </div>

        {/* Action CTAs: 2-column full-width touch grid on mobile, inline flex on desktop */}
        {!isPreAdded && (
          <div className="grid grid-cols-2 gap-2.5 w-full md:w-auto md:flex md:items-center shrink-0">
            <button
              type="button"
              onClick={onRequestRepairClick}
              className="btn btn-secondary w-full sm:w-auto min-h-[44px]"
            >
              <Wrench className="w-4 h-4 text-amber-500" />
              <span>Report Repair</span>
            </button>

            <button
              type="button"
              onClick={onPayRentClick}
              className="btn btn-primary w-full sm:w-auto min-h-[44px]"
            >
              <CreditCard className="w-4 h-4" />
              <span>Pay Rent</span>
            </button>

            <button
              type="button"
              onClick={onPayAdvanceClick}
              disabled={!lease || lease.status === 'ended'}
              className="btn btn-secondary w-full sm:w-auto min-h-[44px]"
            >
              <CalendarPlus className="w-4 h-4" />
              <span>Pay in Advance</span>
            </button>
          </div>
        )}
      </div>

      {/* ─── 2. KEY STATS & ACTION WIDGETS ─── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* WIDGET 1: Rent Payment Card */}
        <div className="card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-emerald-500" /> Monthly Rent
              </span>
              {!isPreAdded && (
                <span className="badge badge-success font-mono">
                  Active Lease
                </span>
              )}
              {isPreAdded && (
                <span className="badge badge-neutral">
                  Not Assigned
                </span>
              )}
            </div>

            {isPreAdded ? (
              <>
                <h3 className="title-page mt-2">
                  —<span className="text-xs font-normal font-mono">/mo</span>
                </h3>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Rent amount will be set when a unit is assigned.
                </p>
              </>
            ) : (
              <>
                <h3 className="title-page mt-2">
                  {monthlyRent !== null ? formatPhp(monthlyRent) : '—'}<span className="text-xs font-normal text-slate-400 font-mono">/mo</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Contact your landlord for next payment details.
                </p>
              </>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
            {!isPreAdded ? (
              <>
                <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Lease Active
                </span>
                <button
                  onClick={onPayRentClick}
                  className="btn-link text-xs min-h-[36px]"
                >
                  Pay Rent <ArrowRight className="w-3 h-3" />
                </button>
              </>
            ) : (
              <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-400" /> Awaiting unit assignment
              </span>
            )}
          </div>
        </div>

        {/* WIDGET 2: Active Maintenance Tracker */}
        <div className="card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-500" /> Service Requests
              </span>
              {activeTickets.length > 0 ? (
                <span className="badge badge-warning font-mono">
                  {activeTickets.length} In Progress
                </span>
              ) : (
                <span className="badge badge-success font-mono">
                  All Good
                </span>
              )}
            </div>

            {activeTickets.length > 0 ? (
              <div className="mt-2 space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white font-grotesk">{activeTickets[0].title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{activeTickets[0].description}</p>
                <div className="flex items-center gap-2 pt-1 text-xs font-mono text-amber-500">
                  <Clock className="w-3 h-3" /> {activeTickets[0].assignedTechnician?.eta ? `Technician: ${activeTickets[0].assignedTechnician.eta}` : humanize(activeTickets[0].status)}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <h3 className="title-section">0 Active Issues</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Need a repair? Submit a request anytime.</p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between">
            <button
              onClick={onRequestRepairClick}
              className="btn-link text-xs min-h-[36px]"
            >
              + New Request
            </button>
            <button
              onClick={() => onNavigateTab('maintenance')}
              className="btn-link btn-link-muted text-xs min-h-[36px]"
            >
              History <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* WIDGET 3: Quick Building & Access Codes */}
        <div className="card p-4 sm:p-5 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-indigo-500" /> Unit &amp; Access Keys
              </span>
            </div>

            <div className="mt-3 space-y-2 text-xs font-mono">
              <div className="card-inset flex justify-between items-center p-2 gap-2">
                <span className="text-slate-400 flex items-center gap-1 text-xs shrink-0"><Key className="w-3 h-3" /> Gate / Front Code:</span>
                <strong className="text-slate-900 dark:text-white tracking-widest text-right">
                  {property?.accessCodes?.gateCode || '—'}
                </strong>
              </div>
              <div className="card-inset flex justify-between items-center p-2 gap-2">
                <span className="text-slate-400 flex items-center gap-1 text-xs shrink-0"><Car className="w-3 h-3" /> Assigned Parking:</span>
                {Boolean(tenant?.hasParking ?? unit?.hasParking) ? (
                  <strong className="text-indigo-500 truncate text-right">{tenant?.parkingSpot || unit?.parkingSpot || 'Assigned Slot'}</strong>
                ) : (
                  <span className="text-slate-400 font-mono italic text-xs">None assigned</span>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs font-mono text-slate-400 flex flex-wrap items-center justify-between gap-1">
            <span className="flex items-center gap-1">
              <Wifi className="w-3 h-3 text-indigo-400 shrink-0" />
              <span className="truncate max-w-[150px]">{property?.accessCodes?.wifiSsid || 'Wi-Fi not shared yet'}</span>
            </span>
            {property?.accessCodes?.wifiPassword ? (
              <span>Key: <strong className="text-slate-700 dark:text-slate-300">{property.accessCodes.wifiPassword}</strong></span>
            ) : (
              <span className="italic">—</span>
            )}
          </div>
        </div>

      </div>

      {/* ─── 2b. BUILDING RULES & POLICIES ─── */}
      {property?.buildingRules?.length > 0 && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-500" />
            <span className="text-sm font-bold font-grotesk text-slate-900 dark:text-white">Building Rules &amp; Policies</span>
            <span className="text-xs font-mono text-slate-400 ml-auto">Set by Property Management</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {property.buildingRules.map((rule, i) => (
              <div
                key={i}
                className="card-inset flex items-start gap-2.5 p-3"
              >
                <span className="badge badge-info shrink-0 mt-0.5 w-5 h-5 font-mono flex items-center justify-center">
                  {i + 1}
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rule}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── 3. COMMUNITY BROADCASTS & RECENT UPDATES ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Announcements Preview */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="title-card flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-500" /> Community Broadcasts & Notices
            </h2>
            <button
              onClick={() => onNavigateTab('announcements')}
              className="btn-link text-xs"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-3">
            {announcements.slice(0, 2).map((a) => (
              <div
                key={a.id}
                className="card p-5 space-y-2 hover:border-indigo-500/30 transition-all"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="badge badge-info">
                    {a.category}
                  </span>
                  <span className="text-slate-400">{a.date}</span>
                </div>
                <h3 className="title-card">{a.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">{a.body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Landlord & Emergency Contacts */}
        <div className="space-y-3">
          <h2 className="title-card flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-500" /> Property Contacts
          </h2>

          <div className="card p-5 space-y-4 text-xs">
            <div className="space-y-1">
              <span className="text-xs font-mono text-slate-400 uppercase tracking-wider block">Landlord / Property Manager</span>
              <strong className="text-slate-900 dark:text-white block text-sm font-grotesk">
                {property?.landlordName || landlord?.name || 'Property Management'}
              </strong>
              <p className="text-slate-500 dark:text-slate-400 font-mono">
                {property?.landlordEmail || landlord?.email || '—'}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/60 space-y-1">
              <span className="text-xs font-medium text-ink-muted block">
                Urgent repairs
              </span>
              <strong className="text-slate-900 dark:text-white block font-mono text-sm">
                {property?.landlordPhone || landlord?.phone || landlord?.officePhone || '—'}
              </strong>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct phone line to landlord / property management for urgent leaks, fire hazards, or lockouts.
              </p>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
