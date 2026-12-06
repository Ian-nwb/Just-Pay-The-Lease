import React from 'react';
import { LayoutDashboard, CreditCard, Wrench, FileText, Megaphone, Settings, LogOut, ChevronLeft, ChevronRight, FileCheck, FileWarning, ClipboardList, MessageCircle } from 'lucide-react';
import { AppBrand } from '../common/AppBrand';

const NAV_ITEMS = [
  { key: 'overview', label: 'Home', icon: LayoutDashboard },
  { key: 'announcements', label: 'Announcements', icon: Megaphone },
  { key: 'payments', label: 'Rent & Payments', icon: CreditCard },
  { key: 'maintenance', label: 'Maintenance', icon: Wrench },
  { key: 'lease', label: 'My Lease', icon: FileText },
  { key: 'documents', label: 'Documents & Verification', icon: FileCheck },
  { key: 'notices', label: 'Notices', icon: FileWarning },
  { key: 'inventory', label: 'Unit Inventory', icon: ClipboardList },
  { key: 'messages', label: 'Messages', icon: MessageCircle },
];

const BOTTOM_ITEMS = [
  { key: 'settings', label: 'Settings', icon: Settings },
];

export const TenantSidebar = ({
  activeTab,
  onChangeTab,
  collapsed,
  onToggleCollapse,
  onLogout,
  tenant,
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
      {/* ─── HEADER: BRAND + COLLAPSE ─── */}
      <div className={`flex items-center justify-between px-3.5 py-4 border-b border-line ${collapsed ? 'justify-center' : ''}`}>
        {!collapsed && (
          <AppBrand label="Resident" />
        )}

        <button
          onClick={onToggleCollapse}
          className="btn btn-ghost btn-icon shrink-0"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* ─── NAVIGATION ITEMS ─── */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto overflow-x-hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;

          return (
            <button
              key={item.key}
              onClick={() => onChangeTab(item.key)}
              title={collapsed ? item.label : undefined}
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

      {/* ─── BOTTOM CONTROLS ─── */}
      <div className="px-3 py-4 border-t border-line space-y-1">
        {BOTTOM_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => onChangeTab(item.key)}
              title={collapsed ? item.label : undefined}
              className={`
                group w-full flex items-center gap-3 py-2.5 rounded-md text-sm font-medium text-ink-muted hover:bg-surface-hover hover:text-ink-strong transition-colors
                ${collapsed ? 'justify-center px-0' : 'px-3'}
              `}
            >
              <Icon className="w-4 h-4 shrink-0 text-slate-500 group-hover:text-indigo-500" />
              {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}

        <button
          onClick={onLogout}
          title={collapsed ? 'Log out' : undefined}
          className={`
            group w-full flex items-center gap-3 py-2.5 rounded-md text-sm font-medium text-ink-muted hover:bg-surface-hover hover:text-danger-ink transition-colors
            ${collapsed ? 'justify-center px-0' : 'px-3'}
          `}
        >
          <LogOut className="w-4 h-4 shrink-0 text-ink-muted group-hover:text-danger-ink" />
          {!collapsed && <span className="whitespace-nowrap">Log out</span>}
        </button>
      </div>
    </aside>
  );
};
