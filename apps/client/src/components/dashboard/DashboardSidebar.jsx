import React from 'react';
import { LayoutDashboard, Building2, Users, Wrench, DollarSign, Settings, LogOut, ChevronLeft, ChevronRight, Megaphone, CalendarClock, FileCheck, ShieldAlert, ClipboardList, MessageCircle, FileSpreadsheet } from 'lucide-react';
import { AppBrand } from '../common/AppBrand';

const NAV_ITEMS = [
  { key: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'announcements', label: 'Announcements', icon: Megaphone },
  { key: 'payments', label: 'Rent Roll', icon: DollarSign },
  { key: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { key: 'tickets', label: 'Maintenance', icon: Wrench },
  { key: 'units', label: 'Properties & Units', icon: Building2 },
  { key: 'tenants', label: 'Tenants Directory', icon: Users },
  { key: 'documents', label: 'Documents & Verification', icon: FileCheck },
  { key: 'lease-extensions', label: 'Lease Extensions', icon: CalendarClock },
  { key: 'eviction-notices', label: 'Eviction Notices', icon: ShieldAlert },
  { key: 'inventory', label: 'Unit Inventory', icon: ClipboardList },
  { key: 'messages', label: 'Messages', icon: MessageCircle },
  { key: 'staff', label: 'Staff', icon: Users },
];

const BOTTOM_ITEMS = [
  { key: 'settings', label: 'Settings', icon: Settings },
];

export const DashboardSidebar = ({
  activeView,
  onChangeView,
  collapsed,
  onToggleCollapse,
  onLogout,
  onNavigate,
  pendingDocCount = 0,
}) => {
  return (
    <aside
      className={`
        sticky top-0 z-30 h-screen hidden md:flex flex-col
        bg-surface
        border-r border-line
        transition-all duration-200
        ${collapsed ? 'w-[68px]' : 'w-[240px]'}
      `}
      style={{ transitionTimingFunction: 'var(--ease-out)' }}
    >
      {/* ─── LOGO + COLLAPSE TOGGLE ─── */}
      <div className={`flex items-center justify-between px-3.5 py-4 border-b border-line ${collapsed ? 'justify-center' : ''}`}>
        {!collapsed && (
          <AppBrand />
        )}

        <button
          onClick={onToggleCollapse}
          className="btn btn-ghost btn-icon shrink-0"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* ─── MAIN NAV ─── */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.key;
          const isDocItem = item.key === 'documents';

          return (
            <button
              key={item.key}
              onClick={() => onChangeView(item.key)}
              title={collapsed ? (isDocItem && pendingDocCount > 0 ? `${item.label} (${pendingDocCount} pending)` : item.label) : undefined}
              className={`
                group w-full flex items-center gap-3 py-2.5 rounded-md text-sm font-medium transition-colors relative
                ${collapsed ? 'justify-center px-0' : 'px-3'}
                ${isActive
                  ? 'bg-surface-hover text-ink-strong'
                  : 'text-ink-muted hover:bg-surface-hover hover:text-ink-strong'
                }
              `}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cta' : 'text-ink-muted group-hover:text-ink-strong'}`} />

              {!collapsed && (
                <span className="whitespace-nowrap">{item.label}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ─── BOTTOM NAV ─── */}
      <div className="px-3 py-4 border-t border-line space-y-1">
        {BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => onChangeView(item.key)}
              title={collapsed ? item.label : undefined}
              className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-ink-muted hover:bg-surface-hover hover:text-ink-strong transition-colors"
            >
              <Icon className="w-4 h-4 shrink-0 text-ink-muted group-hover:text-ink-strong" />
              {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}

        {/* Log Out */}

        <button
          onClick={onLogout}
          title={collapsed ? 'Log out' : undefined}
          className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-ink-muted hover:bg-surface-hover hover:text-danger-ink transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0 text-ink-muted group-hover:text-danger-ink" />
          {!collapsed && <span className="whitespace-nowrap">Log out</span>}
        </button>
      </div>
    </aside>
  );
};
