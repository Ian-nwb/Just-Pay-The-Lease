import React, { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { Building2, Layers, Users, Megaphone, Rocket, Check, ArrowRight, ArrowLeft, Plus, Trash2, Key, DollarSign } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

import { AddPropertyOrUnitModal } from '../components/dashboard/AddPropertyOrUnitModal';
import { landlordApi } from '../services/api';
import { onlyDecimal, handleNumericKeyDown } from '../utils/numberSanitizers';
import { useAuth } from '../context/AuthContext';
import { AuthBrandBar } from '../components/common/AuthBrandBar';
import { HostingStart } from '../components/onboarding/HostingStart';

export const OnboardingPage = ({ onNavigate = () => {} }) => {
  const toast = useToast();
  const { theme, toggleTheme } = useTheme();
  const { user, stopHosting, updateUser } = useAuth();
  const [leaving, setLeaving] = useState(false);
  // Leaves an unfinished host setup started from "List your property": hosting comes off the account.
  const cancelHosting = async () => {
    setLeaving(true);
    try {
      await stopHosting();
      sessionStorage.removeItem('jptl_custom_properties');
      sessionStorage.removeItem('jptl_hosting_track');
      onNavigate('/market');
    } catch (error) {
      toast.error(error.message || 'Could not cancel hosting setup.');
      setLeaving(false);
    }
  };

  // Read URL query parameter for current step (1 to 4)
  const queryParams = new URLSearchParams(window.location.search);
  const initialStep = parseInt(queryParams.get('step') || '1', 10);
  const [step, setStep] = useState(initialStep);
  // What is being listed: '' shows the choice screen first; 'homes' runs the steps below.
  const [track, setTrackState] = useState(() => (initialStep > 1 ? 'homes' : sessionStorage.getItem('jptl_hosting_track') || ''));
  const setTrack = (value) => {
    if (value) sessionStorage.setItem('jptl_hosting_track', value); else sessionStorage.removeItem('jptl_hosting_track');
    setTrackState(value);
  };

  // Step 1: everyone starts on Starter. Professional is paid, so it can only be chosen by an
  // account that already has it; the server refuses to grant it without payment.
  const hasPro = user?.plan === 'pro';
  const [selectedTier, setSelectedTier] = useState(hasPro ? 'pro' : 'starter');

  // Properties & Units State (strictly real created/live items, no mock units for new users)
  const [propertiesList, setPropertiesList] = useState(() => {
    try {
      const savedProps = sessionStorage.getItem('jptl_custom_properties');
      if (savedProps) {
        const parsed = JSON.parse(savedProps);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [unitsList, setUnitsList] = useState(() => {
    try {
      const savedUnits = sessionStorage.getItem('jptl_custom_units');
      if (savedUnits) {
        const parsed = JSON.parse(savedUnits);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  // Load existing properties if already in backend
  React.useEffect(() => {
    async function loadPortfolio() {
      try {
        const res = await landlordApi.getProperties();
        if (res?.data?.length > 0) {
          setPropertiesList(res.data);
          const uList = res.data.flatMap((p) =>
            (p.units || []).map((u) => ({
              ...u,
              id: u._id || u.id,
              propertyId: p._id || p.id,
              propertyName: p.name,
              propertyAddress: p.address,
            }))
          );
          if (uList.length > 0) setUnitsList(uList);
        }
      } catch (err) {
        // quiet fallback
      }
    }
    loadPortfolio();
  }, []);

  // Modal State for Property / Unit Creation
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addModalTab, setAddModalTab] = useState('unit'); // 'unit' | 'property'
  const [activeMemberRowId, setActiveMemberRowId] = useState(null);

  // Step 2: Tenant list state — empty by default for new landlord
  const [tenantMembers, setTenantMembers] = useState([]);

  // Step 3: Announcement draft
  const [announcementSubject, setAnnouncementSubject] = useState('Welcome to our new resident portal');
  const [announcementBody, setAnnouncementBody] = useState(
    'We are thrilled to launch our new tenant and property management system. Please explore your dashboard and let us know if you have any questions.'
  );

  // Open modal handlers
  const handleOpenAddProperty = (memberId = null) => {
    setActiveMemberRowId(memberId);
    setAddModalTab('property');
    setIsAddModalOpen(true);
  };

  const handleOpenAddUnit = (memberId = null) => {
    setActiveMemberRowId(memberId);
    setAddModalTab('unit');
    setIsAddModalOpen(true);
  };

  // Callback when a new property is created
  const handlePropertyCreated = async (newProp) => {
    try {
      const res = await landlordApi.createProperty({
        name: newProp.name,
        address: newProp.address,
        city: newProp.city,
        category: newProp.category,
        image: newProp.image,
        timezone: newProp.timezone,
        petsAllowed: newProp.petsAllowed,
        parkingAvailable: newProp.parkingAvailable,
        accessCodes: newProp.accessCodes,
        buildingRules: newProp.buildingRules,
        utilityDefaults: newProp.utilityDefaults,
      });
      const created = res.data || newProp;
      const finalProp = { ...created, id: created._id || created.id };
      setPropertiesList((prev) => [...prev, finalProp]);
      return finalProp;
    } catch (e) {
      console.warn('Property created locally:', e.message);
      setPropertiesList((prev) => {
        const updated = [...prev, newProp];
        try {
          const customOnly = updated.filter((p) => String(p.id).startsWith('prop-custom-'));
          sessionStorage.setItem('jptl_custom_properties', JSON.stringify(customOnly));
        } catch (err) {
          console.error(err);
        }
        return updated;
      });
      return newProp;
    }
  };

  // Callback when a new unit is created
  const handleUnitCreated = async (newUnit, targetMemberId) => {
    let finalUnit = newUnit;
    const targetPropId = newUnit.propertyId || newUnit.property;
    const isMongoId = /^[0-9a-fA-F]{24}$/.test(String(targetPropId));
    if (isMongoId) {
      try {
        const res = await landlordApi.createUnit(targetPropId, {
          label: newUnit.label,
          monthlyRent: newUnit.monthlyRent,
          bedrooms: newUnit.bedrooms,
          bathrooms: newUnit.bathrooms,
          sqft: newUnit.sqft,
        });
        const created = res.data || newUnit;
        finalUnit = {
          ...created,
          id: created._id || created.id,
          propertyId: targetPropId,
        };
      } catch (err) {
        console.warn('Unit created locally:', err.message);
      }
    }
    setUnitsList((prev) => {
      const updated = [...prev, finalUnit];
      try {
        const customOnly = updated.filter((u) => String(u.id).startsWith('unit-custom-'));
        sessionStorage.setItem('jptl_custom_units', JSON.stringify(customOnly));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    if (targetMemberId) {
      handleUpdateMember(targetMemberId, 'unitId', finalUnit.id);
    }
    return finalUnit;
  };

  // Add new tenant row in Step 2
  const handleAddMember = () => {
    setTenantMembers((prev) => [
      ...prev,
      { id: String(Date.now()), firstName: '', middleName: '', lastName: '', name: '', email: '', unitId: 'pre_add_unassigned' },
    ]);
  };

  const handleUpdateMember = (id, field, value) => {
    setTenantMembers((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, [field]: value };
        if (['firstName', 'middleName', 'lastName'].includes(field)) {
          const first = field === 'firstName' ? value : updated.firstName || '';
          const middle = field === 'middleName' ? value : updated.middleName || '';
          const last = field === 'lastName' ? value : updated.lastName || '';
          updated.name = [first.trim(), middle.trim(), last.trim()].filter(Boolean).join(' ');
        }
        return updated;
      })
    );
  };

  const handleSelectUnitChange = (memberId, value) => {
    if (value === 'CREATE_NEW_UNIT') {
      handleOpenAddUnit(memberId);
    } else if (value === 'CREATE_NEW_PROPERTY') {
      handleOpenAddProperty(memberId);
    } else {
      const matched = unitsList.find((u) => u.id === value);
      const defaultDeposit = matched?.monthlyRent ? Math.round(matched.monthlyRent * 1.5) : 0;
      setTenantMembers((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? {
                ...m,
                unitId: value,
                securityDeposit: m.securityDeposit !== undefined && m.securityDeposit !== '' ? m.securityDeposit : defaultDeposit,
              }
            : m
        )
      );
    }
  };

  const handleRemoveMember = (id) => {
    setTenantMembers((prev) => prev.filter((m) => m.id !== id));
  };

  // Progress to next step or complete onboarding
  // Hosting needs something to host: past the properties step, at least one property is required.
  const needsProperty = step >= 2 && propertiesList.length === 0;
  const handleNextStep = async () => {
    if (needsProperty) {
      toast.error('Add at least one property to continue. Use “+ Add Property” above.');
      if (step !== 2) {
        setStep(2);
        window.history.pushState({}, '', '/onboarding?step=2');
      }
      return;
    }
    if (step < 4) {
      const nextStep = step + 1;
      setStep(nextStep);
      window.history.pushState({}, '', `/onboarding?step=${nextStep}`);
    } else {
      // Complete onboarding & store new tenants in sessionStorage for Dashboard
      const validNewTenants = tenantMembers
        .filter((m) => (m.firstName?.trim() || m.name?.trim()) && m.email.trim())
        .map((m) => {
          const matchedUnit = unitsList.find((u) => u.id === m.unitId);
          const computedName = m.name?.trim() || [m.firstName?.trim(), m.middleName?.trim(), m.lastName?.trim()].filter(Boolean).join(' ');
          const deposit = Number(m.securityDeposit) >= 0 ? Number(m.securityDeposit) : (matchedUnit?.monthlyRent ? Math.round(matchedUnit.monthlyRent * 1.5) : 0);
          return {
            id: `usr-tenant-${Date.now()}-${m.id}`,
            firstName: m.firstName?.trim() || '',
            middleName: m.middleName?.trim() || '',
            lastName: m.lastName?.trim() || '',
            name: computedName,
            email: m.email.trim(),
            propertyId: matchedUnit?.propertyId,
            propertyName: matchedUnit?.propertyName || 'Unassigned',
            unitId: matchedUnit ? m.unitId : undefined,
            unitLabel: matchedUnit?.label || 'Unassigned',
            monthlyRent: matchedUnit?.monthlyRent || 0,
            securityDeposit: deposit,
            status: matchedUnit ? 'active' : 'pre_added',
          };
        });

      try {
        await landlordApi.completeOnboarding({
          plan: selectedTier,
          tenants: validNewTenants.map((t) => ({
            firstName: t.firstName,
            middleName: t.middleName,
            lastName: t.lastName,
            email: t.email,
            unitId: t.unitId,
            securityDeposit: t.securityDeposit,
            tempPassword: 'jptl2026',
          })),
          announcement: {
            title: announcementSubject,
            content: announcementBody,
          },
        });
      } catch (err) {
        console.warn('Onboarding server persistence notice:', err.message);
      }

      sessionStorage.removeItem('jptl_onboarding_tenants');
      sessionStorage.setItem(
        'jptl_announcement',
        JSON.stringify({ subject: announcementSubject, body: announcementBody })
      );
      sessionStorage.removeItem('jptl_hosting_track');
      updateUser({ hostingPending: false, onboardingCompleted: true });

      onNavigate('/dashboard');
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      const prevStep = step - 1;
      setStep(prevStep);
      window.history.pushState({}, '', `/onboarding?step=${prevStep}`);
    }
  };

  // Vacant unit dropdown options
  const vacantUnits = unitsList.filter((u) => u.status === 'vacant');

  const stepBreadcrumbs = [
    { num: 1, label: 'Portfolio Plan' },
    { num: 2, label: 'Tenants & Leases' },
    { num: 3, label: 'Broadcast' },
    { num: 4, label: 'Setup Summary' },
  ];

  if (!track) {
    return (
      <HostingStart
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={onNavigate}
        onChooseHomes={() => setTrack('homes')}
        onLandDone={() => {
          sessionStorage.removeItem('jptl_hosting_track');
          updateUser({ hostingPending: false, onboardingCompleted: true });
          onNavigate('/dashboard-land');
        }}
        onCancel={cancelHosting}
        canCancel={Boolean(user?.hostingPending)}
        cancelling={leaving}
      />
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-slate-50 dark:bg-surface-sunken text-slate-900 dark:text-slate-100 font-sans selection:bg-indigo-600/30 selection:text-indigo-300">
      
      {/* LEFT PANEL: Split Screen Hero & Live Preview (~45% width) */}
      <div className="w-full md:w-[45%] lg:w-[42%] min-h-[360px] md:min-h-screen bg-[#0F172A] dark:bg-surface p-6 sm:p-10 md:p-12 flex flex-col justify-between relative overflow-hidden border-b md:border-b-0 md:border-r border-white/10 dark:border-line">

        {/* Top Logo & Theme Toggle */}
        <div className="relative z-10 flex items-center justify-between">
          <AuthBrandBar theme={theme} onToggleTheme={toggleTheme} onNavigate={onNavigate} />
        </div>

        {/* Dynamic Left Panel Content & Live Previews */}
        <div className="relative z-10 my-6 md:my-auto space-y-6">
          
          {/* Header Icon & Title */}
          <div>
            <div className="w-10 h-10 rounded-md bg-white/10 text-emerald-400 flex items-center justify-center mb-4">
              {step === 1 && <Layers className="w-6 h-6" />}
              {step === 2 && <Users className="w-6 h-6" />}
              {step === 3 && <Megaphone className="w-6 h-6" />}
              {step === 4 && <Rocket className="w-6 h-6" />}
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold text-white leading-tight tracking-[-0.02em] mb-2">
              {step === 1 && 'Select Portfolio Plan'}
              {step === 2 && 'Tenant & Lease Directory'}
              {step === 3 && 'Property Announcement'}
              {step === 4 && 'Portal Setup Complete'}
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 max-w-md leading-relaxed font-sans">
              {step === 1 && 'Choose the plan that fits your property count and operational needs.'}
              {step === 2 && 'Pre-register occupants and assign vacant units to populate your live tenant roster.'}
              {step === 3 && 'Draft a welcome message pinned to your landlord & tenant dashboard.'}
              {step === 4 && 'Review your configured workspace summary before launching into your portal.'}
            </p>
          </div>

          {/* LIVE CONTEXT CARDS ON LEFT PANEL */}
          {step === 1 && (
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-xs space-y-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-300 block">Plan Capability Summary</span>
              <div className="flex items-center justify-between text-white font-semibold">
                <span>Selected Plan:</span>
                <span className="text-indigo-400 capitalize">{selectedTier} Tier</span>
              </div>
              <p className="text-slate-300 text-xs leading-relaxed">
                {selectedTier === 'pro' && 'Up to 10 properties and 20 units, with rent payment tracking and review.'}
                {selectedTier === 'starter' && 'Includes up to 3 properties & tenant self-service portal.'}
                {selectedTier === 'enterprise' && 'Includes unlimited properties, custom API integrations, & SLA onboarding.'}
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-300">Live Roster Preview</span>
                <span className="badge badge-info">
                  {tenantMembers.filter((m) => m.name.trim()).length} Members
                </span>
              </div>

              <div className="space-y-1.5 pt-1">
                {tenantMembers.length === 0 ? (
                  <p className="text-slate-400 text-xs italic py-2">No members added yet.</p>
                ) : (
                  tenantMembers.map((m, idx) => (
                    <div key={m.id || idx} className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-white/5 text-xs">
                      <div className="truncate pr-2">
                        <strong className="text-white block truncate">{m.name || [m.firstName, m.lastName].filter(Boolean).join(' ') || 'Unnamed Tenant'}</strong>
                        <span className="text-slate-400 truncate block text-xs">{m.email || 'No email entered'}</span>
                      </div>
                      <span className="text-indigo-300 font-mono text-xs shrink-0">
                        {m.unitId === 'pre_add_unassigned' ? 'Unassigned' : 'Assigned'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-xs space-y-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-300 block">Live Broadcast Preview</span>
              <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
                <strong className="text-white block font-bold mb-1">{announcementSubject || 'Announcement Subject'}</strong>
                <p className="text-slate-300 text-xs line-clamp-3 leading-relaxed">{announcementBody || 'Message content preview...'}</p>
              </div>
            </div>
          )}

          {/* Fixed colours: this panel is always dark, so theme light/dark swaps must not touch it. */}
          {step === 4 && (
            <div className="p-4 rounded-2xl text-xs space-y-2" style={{ background: '#0B2E22', border: '1px solid #166534' }}>
              <div className="flex items-center gap-2 font-bold" style={{ color: '#6EE7B7' }}>
                <Check className="w-4 h-4" />
                <span>Ready to launch</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: '#D1FAE5' }}>
                Your plan, properties, tenants and welcome announcement are set up.
              </p>
            </div>
          )}

        </div>

        {/* High-Contrast Labeled Step Breadcrumbs */}
        <div className="relative z-10 space-y-3 pt-4 border-t border-white/10">
          <div className="grid grid-cols-4 gap-2">
            {stepBreadcrumbs.map((b) => (
              <div
                key={b.num}
                className={`flex flex-col gap-1 transition-all ${
                  b.num === step
                    ? 'text-white'
                    : b.num < step
                    ? 'text-indigo-300'
                    : 'text-slate-400'
                }`}
              >
                <div
                  className={`h-1.5 rounded-full ${
                    b.num === step
                      ? 'bg-indigo-400'
                      : b.num < step
                      ? 'bg-indigo-500/70'
                      : 'bg-white/20'
                  }`}
                />
                <span className="text-xs font-mono font-bold tracking-tight truncate hidden sm:inline">
                  {b.num}. {b.label}
                </span>
              </div>
            ))}
          </div>
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 block">
            Step {step} of 4 &bull; {stepBreadcrumbs[step - 1].label}
          </span>
        </div>

      </div>

      {/* RIGHT PANEL: Step Form Content (~55% width) */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 md:p-14 lg:p-16 max-w-3xl mx-auto w-full">
        
        {/* STEP 1: Select Your Tier (Matching Landing Page Pricing) */}
        {step === 1 && (
          <p className="mb-6 rounded-lg border border-line bg-surface-sunken px-4 py-3 text-sm">
            Setting up homes. Listing land instead? <button type="button" onClick={() => setTrack('')} className="btn-link">Go back and pick Land</button>
            {user?.hostingPending && (
              <>
                {' '}Changed your mind?{' '}
                <button type="button" onClick={cancelHosting} disabled={leaving} className="btn-link">{leaving ? 'Cancelling…' : 'Cancel hosting setup'}</button>
              </>
            )}
          </p>
        )}
        {step === 1 && (
          <div className="space-y-6 my-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Starter Tier (₱0/mo) */}
              <div
                onClick={() => setSelectedTier('starter')}
                className={`p-6 rounded-3xl border cursor-pointer transition-all flex flex-col justify-between ${
                  selectedTier === 'starter'
                    ? 'bg-slate-900 text-white border-indigo-500 ring-2 ring-indigo-500/50 shadow-xl'
                    : 'bg-white dark:bg-surface-hover text-slate-900 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                      STARTER
                    </span>
                    <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                  </div>
                  <h3 className="title-section mb-0.5">Starter</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-sans mb-3">For independent landlords</p>
                  <div className="text-3xl font-extrabold font-grotesk mb-3">₱0 <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">/mo</span></div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">Start managing your first properties with up to 3 properties & tenant portal.</p>
                </div>
                <div className={`py-2 px-3 rounded-xl text-xs font-semibold text-center transition-all ${selectedTier === 'starter' ? 'bg-brand text-brand-ink shadow-md' : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400'}`}>
                  {selectedTier === 'starter' ? 'Selected' : 'Select Starter'}
                </div>
              </div>

              {/* Professional Tier (₱500/mo) */}
              <div
                onClick={() => hasPro && setSelectedTier('pro')}
                aria-disabled={!hasPro}
                className={`p-6 rounded-3xl border transition-all flex flex-col justify-between ${hasPro ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'} ${
                  selectedTier === 'pro'
                    ? 'bg-slate-900 text-white border-indigo-500 ring-2 ring-indigo-500/50 shadow-xl'
                    : `bg-white dark:bg-surface-hover text-slate-900 dark:text-slate-200 border-slate-200 dark:border-slate-800 ${hasPro ? 'hover:border-indigo-400' : ''}`
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold tracking-wider uppercase text-orange-400">
                      {hasPro ? 'Your plan' : 'Paid plan'}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                  </div>
                  <h3 className="title-section mb-0.5">Professional</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-sans mb-3">For growing portfolios</p>
                  <div className="text-3xl font-extrabold font-grotesk mb-3">₱500 <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">/mo</span></div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">Up to 10 properties and 20 units total, with rent payment tracking and review.</p>
                </div>
                <div className={`py-2 px-3 rounded-xl text-xs font-semibold text-center transition-all ${selectedTier === 'pro' ? 'bg-brand text-brand-ink shadow-md' : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400'}`}>
                  {!hasPro ? 'Upgrade after setup' : selectedTier === 'pro' ? 'Selected' : 'Select Pro'}
                </div>
              </div>

              {/* Enterprise Tier (Coming Soon) */}
              <div
                className="p-6 rounded-3xl border opacity-75 bg-slate-50/50 dark:bg-surface text-slate-400 dark:text-slate-400 border-slate-200 dark:border-slate-800/80 cursor-not-allowed flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold tracking-wider uppercase text-emerald-500 dark:text-emerald-400">
                      COMING SOON
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <h3 className="title-section mb-0.5">Enterprise</h3>
                  <p className="text-xs text-slate-400 dark:text-slate-500 font-sans mb-3">For property management firms</p>
                  <div className="text-2xl font-extrabold font-grotesk mb-3 text-slate-400 dark:text-slate-400">Coming soon</div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 leading-relaxed mb-6">Multi-team administration, custom API integrations, & SLA onboarding.</p>
                </div>
                <button
                  type="button"
                  disabled
                  className="btn btn-secondary w-full"
                >
                  Coming Soon
                </button>
              </div>

            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 text-center">
              Professional turns on after payment, so everyone starts on Starter. You can upgrade later.
            </p>
          </div>
        )}

        {/* STEP 2: Bring Them Aboard — Add Members/Tenants */}
        {step === 2 && (
          <div className="space-y-4 my-auto">
            
            {/* Quick Actions Header */}
            <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-indigo-50 dark:bg-surface border border-indigo-100 dark:border-indigo-900/40">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Portfolio Setup & Roster
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAddProperty()}
                  className="btn btn-secondary btn-sm"
                >
                  <Building2 className="w-3.5 h-3.5" /> + Add Property
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAddUnit()}
                  className="btn btn-primary btn-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> + Add Unit
                </button>
              </div>
            </div>

            {/* The properties and units added so far, so the landlord can see what they've set up. */}
            {propertiesList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-amber-400/60 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                No properties yet. Add your first property to continue.
              </div>
            ) : (
              <ul className="space-y-2" aria-label="Your properties">
                {propertiesList.map((property) => {
                  const propertyId = String(property._id || property.id);
                  const propertyUnits = unitsList.filter((unit) => String(unit.propertyId) === propertyId);
                  return (
                    <li key={propertyId} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-surface-hover">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <Building2 className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{property.name}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{[property.address, property.city].filter(Boolean).join(', ') || 'No address yet'}</p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {propertyUnits.length} {propertyUnits.length === 1 ? 'unit' : 'units'}
                        </span>
                      </div>
                      {propertyUnits.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 pl-12">
                          {propertyUnits.map((unit) => (
                            <span key={unit.id} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-300">
                              {unit.label}
                              {unit.monthlyRent ? <span className="text-slate-400"> · ₱{Number(unit.monthlyRent).toLocaleString()}</span> : null}
                              {unit.status && unit.status !== 'vacant' ? <span className="text-slate-400"> · {unit.status}</span> : null}
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {tenantMembers.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-surface-hover border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-3">
                <Users className="w-8 h-8 text-indigo-500/60 mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400 font-sans">
                  No tenant members added yet. You can add them now or invite them later from your dashboard.
                </p>
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="btn btn-primary"
                >
                  <Plus className="w-4 h-4" /> Add Tenant Member
                </button>
              </div>
            ) : (
              <>
                {/* Column Headers */}
                <div className="hidden lg:grid grid-cols-[1.1fr_0.9fr_1.1fr_1.4fr_1.4fr_auto] gap-2.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <span>First Name</span>
                  <span>Middle Name</span>
                  <span>Last Name</span>
                  <span>Email Address</span>
                  <span>Property / Unit</span>
                  <span className="w-8"></span>
                </div>

                {/* Dynamic Member Rows */}
                <div className="space-y-3">
                  {tenantMembers.map((member) => (
                    <div
                      key={member.id}
                      className="card p-3.5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-[1fr_0.8fr_1fr_1.3fr_1.3fr_1fr_auto] items-center gap-2.5 w-full overflow-hidden"
                    >
                      <input
                        type="text"
                        value={member.firstName || ''}
                        onChange={(e) => handleUpdateMember(member.id, 'firstName', e.target.value)}
                        placeholder="First Name"
                        className="input w-full min-w-0"
                      />
                      <input
                        type="text"
                        value={member.middleName || ''}
                        onChange={(e) => handleUpdateMember(member.id, 'middleName', e.target.value)}
                        placeholder="Middle Name (Opt)"
                        className="input w-full min-w-0"
                      />
                      <input
                        type="text"
                        value={member.lastName || ''}
                        onChange={(e) => handleUpdateMember(member.id, 'lastName', e.target.value)}
                        placeholder="Last Name"
                        className="input w-full min-w-0"
                      />
                      <input
                        type="email"
                        value={member.email}
                        onChange={(e) => handleUpdateMember(member.id, 'email', e.target.value)}
                        placeholder="Email Address"
                        className="input w-full min-w-0"
                      />
                      
                      {/* Select Dropdown with Vacant Units + Quick Creation */}
                      <select
                        value={member.unitId}
                        onChange={(e) => handleSelectUnitChange(member.id, e.target.value)}
                        className="input w-full min-w-0 truncate"
                      >
                        <option value="pre_add_unassigned">Unassigned (Pre-add)</option>
                        {vacantUnits.length > 0 && (
                          <optgroup label="Available Vacant Units">
                            {vacantUnits.map((u) => (
                              <option key={u.id} value={u.id}>
                                ₱{u.monthlyRent}/mo &mdash; {u.label} ({u.propertyName})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Quick Create">
                          <option value="CREATE_NEW_UNIT">+ Create New Unit...</option>
                          <option value="CREATE_NEW_PROPERTY">+ Create New Property...</option>
                        </optgroup>
                      </select>

                      {/* Security Deposit Input */}
                      <input
                        type="text"
                        inputMode="decimal"
                        value={member.securityDeposit ?? ''}
                        onKeyDown={(e) => handleNumericKeyDown(e, true)}
                        onChange={(e) => handleUpdateMember(member.id, 'securityDeposit', onlyDecimal(e.target.value))}
                        placeholder="Deposit (₱)"
                        title="Security Deposit Amount"
                        className="input w-full min-w-0"
                      />

                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member.id)}
                        className="btn btn-ghost btn-ghost-danger btn-icon shrink-0 justify-self-center"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* + Add Another Member Button */}
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="btn btn-dashed w-full"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add another member</span>
                </button>
              </>
            )}

          </div>
        )}

        {/* STEP 3: Property Announcement */}
        {step === 3 && (
          <div className="space-y-4 my-auto">
            <div className="card p-6 space-y-4">
              <div>
                <label className="label">
                  Announcement Subject
                </label>
                <input
                  type="text"
                  value={announcementSubject}
                  onChange={(e) => setAnnouncementSubject(e.target.value)}
                  className="input w-full"
                />
              </div>

              <div>
                <label className="label">
                  Message Body
                </label>
                <textarea
                  rows={4}
                  value={announcementBody}
                  onChange={(e) => setAnnouncementBody(e.target.value)}
                  className="input w-full p-4 resize-none"
                />
              </div>

              <p className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 font-medium">
                <span>This will be pinned to your announcements as soon as you finish.</span>
              </p>
            </div>
          </div>
        )}

        {/* STEP 4: Setup Complete — Full Actionable Workspace Summary */}
        {step === 4 && (
          <div className="space-y-6 my-auto">
            <div className="card p-6 sm:p-8 space-y-6">
              
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 border-2 border-emerald-500/40 flex items-center justify-center shrink-0">
                  <Check className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="title-page">Workspace Setup Complete</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">Your landlord account and portal roster are configured and ready for dashboard launch.</p>
                </div>
              </div>

              {/* Actionable Summary Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                
                <div className="card-inset p-3.5 space-y-1">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Selected Plan</span>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="capitalize">{selectedTier} Tier ({selectedTier === 'pro' ? '₱500/mo' : selectedTier === 'starter' ? '₱0/mo' : 'Coming soon'})</span>
                  </div>
                </div>

                <div className="card-inset p-3.5 space-y-1">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Tenants Configured</span>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{tenantMembers.filter((m) => m.name.trim()).length} Members Added</span>
                  </div>
                </div>

              </div>

              {/* Added Tenant Roster Summary */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">Configured Roster</span>
                <div className="card-inset divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                  {tenantMembers.filter((m) => (m.name?.trim() || m.firstName?.trim() || m.email?.trim())).length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500 font-sans">
                      No tenants pre-registered. You can invite residents anytime from your dashboard.
                    </div>
                  ) : (
                    tenantMembers.filter((m) => (m.name?.trim() || m.firstName?.trim() || m.email?.trim())).map((m) => {
                      const unit = unitsList.find((u) => u.id === m.unitId);
                      const displayName = m.name?.trim() || [m.firstName?.trim(), m.lastName?.trim()].filter(Boolean).join(' ') || 'Unnamed Tenant';
                      return (
                        <div key={m.id} className="p-3 flex items-center justify-between text-xs">
                          <div>
                            <strong className="text-slate-900 dark:text-white block font-bold">{displayName}</strong>
                            <span className="text-slate-500 dark:text-slate-400 text-xs">{m.email}</span>
                          </div>
                          <span className="badge badge-info">
                            {unit ? `${unit.label} (₱${unit.monthlyRent}/mo)` : 'Pre-added (Unassigned)'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Temporary Passwords Auto-Generated Notice */}
              <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-xs flex items-center gap-2.5 text-indigo-900 dark:text-indigo-200">
                <Key className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>Default initial tenant password is set to 'jptl2026'. Tenants can update their password anytime upon sign-in.</span>
              </div>

            </div>
          </div>
        )}

        {/* STEP CONTROLS (Back / Continue Buttons) */}
        <div className="flex items-center justify-between pt-6 border-t border-slate-200 dark:border-slate-800/80">
          {step > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              className="btn btn-secondary btn-icon"
              aria-label="Previous step"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div />
          )}

          <div className="ml-auto flex items-center gap-3">
            {needsProperty && <span className="hidden text-xs text-ink-muted sm:inline">Add a property to continue</span>}
            <button
              type="button"
              onClick={handleNextStep}
              aria-disabled={needsProperty}
              className={`btn btn-brand ${needsProperty ? 'opacity-50' : ''}`}
            >
              <span>{step === 4 ? 'Launch Landlord Dashboard' : 'Continue'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

      </div>

      {/* CREATE PROPERTY / UNIT MODAL */}
      <AddPropertyOrUnitModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        initialTab={addModalTab}
        properties={propertiesList}
        defaultTimezone={user?.timezone || 'Asia/Manila'}
        targetMemberId={activeMemberRowId}
        onPropertyCreated={handlePropertyCreated}
        onUnitCreated={handleUnitCreated}
      />

    </div>
  );
};
