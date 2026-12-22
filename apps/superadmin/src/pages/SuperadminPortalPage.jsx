import React, { useState, useEffect } from 'react';
import { useDialog } from '../context/DialogContext';
import { DataTab } from '../components/DataTab';
import { HomesTab, LandTab } from '../components/LandTab';
import { NoticesTab } from '../components/NoticesTab';
import { OverviewTab } from '../components/OverviewTab';
import { SecurityTab } from '../components/SecurityTab';
import {
  ShieldCheck, Activity, Users, Building2, Layers,
  AlertTriangle, RefreshCw, HardDrive, LogOut, ExternalLink, Sliders, Power, ClipboardList, Sun, Moon, Database, House, LandPlot, Megaphone, BadgeCheck
} from 'lucide-react';
import { UserManagementTab } from '../components/UserManagementTab';
import { PropertiesTab } from '../components/PropertiesTab';
import { UnitsTab } from '../components/UnitsTab';
import { VerificationsTab } from '../components/VerificationsTab';
import { SessionMonitorTab } from '../components/SessionMonitorTab';
import { AuditTrailTab } from '../components/AuditTrailTab';
import { getMaintenanceStatus, setMaintenanceMode } from '../services/superadminApi';

export const SuperadminPortalPage = ({ onLogout = () => {}, theme = 'light', onToggleTheme = () => {} }) => {
  const dialog = useDialog();
  const [activeTab, setActiveTab] = useState('overview')
  const [maintenanceModeEnabled, setMaintenanceModeEnabled] = useState(false);
  const [togglingMaintenance, setTogglingMaintenance] = useState(false);

  useEffect(() => {
    getMaintenanceStatus()
      .then((res) => {
        if (res && res.enabled !== undefined) {
          setMaintenanceModeEnabled(res.enabled);
        }
      })
      .catch((err) => console.warn('Could not check maintenance status:', err.message));
  }, []);

  const handleToggleMaintenance = async () => {
    const nextState = !maintenanceModeEnabled;
    const confirmText = nextState
      ? 'Enable Maintenance Mode? Non-superadmin access (landlords & tenants) will be temporarily blocked with HTTP 503.'
      : 'Disable Maintenance Mode and restore full platform access for all users?';
    if (!await dialog.confirm({ title: 'Please confirm', message: confirmText, confirmLabel: 'Continue', danger: false })) return;

    try {
      setTogglingMaintenance(true);
      const res = await setMaintenanceMode(nextState);
      setMaintenanceModeEnabled(res.enabled);
    } catch (err) {
      await dialog.notice({ title: 'Maintenance mode wasn’t changed', message: err.message });
    } finally {
      setTogglingMaintenance(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-sunken text-ink-strong font-sans flex flex-col">
      
      {/* ─── TOP CONTROL HEADER ─── */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md border-b border-line px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand text-brand-ink">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h1 className="title-card">JPTL <span className="font-normal text-ink-muted">Superadmin</span></h1>
          </div>
        </div>

        {/* Global Controls & Logout */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          {/* Maintenance Mode Interactive Toggle */}
          <button
            onClick={handleToggleMaintenance}
            disabled={togglingMaintenance}
            className={`btn btn-sm ${maintenanceModeEnabled ? 'btn-warning-soft' : 'btn-secondary'}`}
            title="Toggle Platform Maintenance Mode (503 Gatekeeper)"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                maintenanceModeEnabled ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span>
              {togglingMaintenance
                ? 'Updating...'
                : maintenanceModeEnabled
                ? 'Maintenance: ON'
                : 'Maintenance: OFF'}
            </span>
          </button>

          {/* Swagger API Docs Quick Link */}
          <a
            href={`${import.meta.env.VITE_API_URL || '/api'}/docs`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
            title="Open Interactive Swagger Documentation"
          >
            <span>Swagger API Docs</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <a href="/guides/superadmin.pdf" target="_blank" rel="noopener noreferrer" title="Open the user guide (PDF)" className="btn btn-ghost btn-sm">Help</a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            className="btn btn-ghost btn-sm btn-icon"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={onLogout}
            className="btn btn-secondary btn-sm"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* ─── NAVIGATION MODULE TABS ─── */}
      <div className="bg-surface border-b border-line px-6 py-2 flex items-center gap-2 overflow-x-auto text-xs font-grotesk font-semibold">
        {[
          { key: 'overview', label: 'Overview', icon: HardDrive },
          { key: 'land', label: 'Land', icon: LandPlot },
          { key: 'homes', label: 'Homes', icon: House },
          { key: 'verifications', label: 'Host Verification', icon: BadgeCheck },
          { key: 'properties', label: 'Properties Registry', icon: Building2 },
          { key: 'units', label: 'Units Inventory', icon: Layers },
          { key: 'live-monitor', label: 'Live Login Monitor', icon: Activity },
          { key: 'users', label: 'User & Tenant Hierarchy', icon: Users },
          { key: 'audit-trail', label: 'Audit Trail', icon: ClipboardList },
          { key: 'notices', label: 'Notices', icon: Megaphone },
          { key: 'data', label: 'Data', icon: Database },
          { key: 'security', label: 'Security', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`tab shrink-0 ${isActive ? 'is-active' : ''}`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── MAIN CONTENT AREA ─── */}
      <main className="flex-1 p-6 space-y-6 max-w-7xl mx-auto w-full">

        {/* 1. PROPERTIES REGISTRY CRUD */}
        {activeTab === 'properties' && <PropertiesTab />}

        {/* 2. UNITS INVENTORY CRUD */}
        {activeTab === 'units' && <UnitsTab />}

        {/* 3. LIVE LOGIN MONITOR */}
        {activeTab === 'live-monitor' && <SessionMonitorTab />}

        {/* 4. USER & TENANT HIERARCHY */}
        {activeTab === 'users' && <UserManagementTab />}

        {/* 5. AUDIT TRAIL */}
        {activeTab === 'audit-trail' && <AuditTrailTab />}

        {activeTab === 'security' && <SecurityTab />}
        {activeTab === 'land' && <LandTab />}
        {activeTab === 'homes' && <HomesTab />}
        {activeTab === 'verifications' && <VerificationsTab />}
        {activeTab === 'notices' && <NoticesTab />}
        {activeTab === 'data' && <DataTab />}

        {activeTab === 'overview' && (
          <OverviewTab maintenance={maintenanceModeEnabled}>
            <div className="card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="title-card flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-400" /> Platform Maintenance Toggle
                </h2>
                <button
                  onClick={handleToggleMaintenance}
                  disabled={togglingMaintenance}
                  className={`btn ${maintenanceModeEnabled ? 'btn-warning-soft' : 'btn-secondary'}`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>
                    {togglingMaintenance
                      ? 'UPDATING...'
                      : maintenanceModeEnabled
                      ? 'MODE: ACTIVE (LOCKDOWN)'
                      : 'MODE: DISABLED (NORMAL)'}
                  </span>
                </button>
              </div>
              <p className="text-xs text-ink-muted font-sans">
                Controls maintenance lockdown state. In maintenance mode, non-admin logins can be suspended.
              </p>
            </div>
          </OverviewTab>
        )}

      </main>
    </div>
  );
};
export default SuperadminPortalPage;
