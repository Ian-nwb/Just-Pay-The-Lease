import React, { useEffect } from 'react';
import { X, Sun, Moon, LogOut, ChevronRight } from 'lucide-react';
import { HelpLink } from './HelpLink';

export const MobileNavDrawer = ({
  isOpen,
  onClose,
  user,
  roleTitle: _roleTitle = 'Resident',
  metaInfo = '',
  items = [],
  activeKey,
  onSelect,
  onLogout,
  guide,
  theme,
  toggleTheme,
}) => {
  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const displayName = user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'User';
  const email = user?.email || '';
  const initials = displayName.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'U';

  return (
    <div className="fixed inset-0 z-50 md:hidden flex flex-col justify-end">
      {/* ─── BACKDROP ─── */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        aria-hidden="true"
      />

      {/* ─── BOTTOM SHEET CONTAINER ─── */}
      <div
        className="relative z-10 w-full max-h-[85vh] bg-white dark:bg-surface border-t border-slate-200 dark:border-slate-800 rounded-t-3xl shadow-2xl overflow-hidden flex flex-col bottom-sheet-enter"
        style={{
          boxShadow: '0 -10px 40px -10px rgba(0,0,0,0.3)',
        }}
      >
        {/* ─── DRAG HANDLE PILL ─── */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* ─── DRAWER HEADER ─── */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-sm font-extrabold font-grotesk overflow-hidden shadow-md shadow-indigo-600/30">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                initials
              )}
            </div>
            <div className="overflow-hidden">
              <h3 className="title-card truncate">
                {displayName}
              </h3>
              <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate">
                {metaInfo && metaInfo !== 'Unassigned' ? metaInfo : ''}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn btn-ghost btn-icon shrink-0"
            aria-label="Close sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ─── SCROLLABLE MENU ITEMS ─── */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeKey === item.key;

            return (
              <button
                key={item.key}
                onClick={() => {
                  onSelect(item.key);
                  onClose();
                }}
                className={`nav-item w-full ${isActive ? 'is-active' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl ${isActive ? 'bg-surface text-cta' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-grotesk text-sm">{item.label}</span>
                </div>

                <div className="flex items-center gap-2">
                  {item.badge && (
                    <span className="badge badge-info font-mono">
                      {item.badge}
                    </span>
                  )}
                  <ChevronRight className={`w-4 h-4 ${isActive ? 'text-cta' : 'text-slate-400'}`} />
                </div>
              </button>
            );
          })}
        </div>

        {/* ─── FOOTER CONTROLS ─── */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2 bg-slate-50/50 dark:bg-surface pb-[max(env(safe-area-inset-bottom,0px),16px)]">
          {/* Quick Theme Toggle */}
          <div className="card flex items-center justify-between px-3.5 py-2.5">
            <span className="text-xs font-semibold font-grotesk text-slate-700 dark:text-slate-300 flex items-center gap-2">
              {theme === 'dark' ? <Moon className="w-4 h-4 text-indigo-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
              Appearance
            </span>
            <button
              onClick={toggleTheme}
              className="btn btn-secondary btn-sm"
            >
              {theme === 'dark' ? 'Dark' : 'Light'}
            </button>
          </div>

          {guide && <HelpLink guide={guide} className="btn btn-secondary w-full" />}

          {/* Log Out */}
          <button
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="btn btn-danger-soft w-full"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobileNavDrawer;
