import React, { useState } from 'react';
import { useDialog } from '../../context/DialogContext';
import { Megaphone, Plus, Pin, Calendar, User, Search, Trash2 } from 'lucide-react';

export const AnnouncementsTab = ({
  announcements = [],
  onOpenNewAnnouncement,
  onDeleteAnnouncement,
}) => {
  const dialog = useDialog();
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAnnouncements = announcements.filter((a) => {
    const text = `${a.title || ''} ${a.body || a.content || ''}`.toLowerCase();
    const matchesSearch = text.includes(searchQuery.toLowerCase());
    if (categoryFilter !== 'all' && (a.category || 'General').toLowerCase() !== categoryFilter.toLowerCase()) {
      return false;
    }
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="title-page">Workspace Announcements</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Post system broadcasts, maintenance updates, and policy notices for tenants and staff.</p>
        </div>

        <button
          type="button"
          onClick={onOpenNewAnnouncement}
          className="btn btn-brand shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Announcement</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="segmented overflow-x-auto">
          {['all', 'System', 'Maintenance', 'Policy', 'General'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`tab capitalize ${categoryFilter.toLowerCase() === cat.toLowerCase() ? 'is-active' : ''}`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search announcements..."
            className="input w-full pl-9 pr-3"
          />
        </div>
      </div>

      {/* Announcements List */}
      <div className="space-y-4">
        {filteredAnnouncements.length === 0 ? (
          <div className="card p-12 text-center text-slate-500 dark:text-slate-400 text-xs space-y-2">
            <Megaphone className="w-8 h-8 text-indigo-500/50 mx-auto" />
            <h4 className="font-bold text-slate-700 dark:text-slate-300">No announcements yet</h4>
            <p className="text-xs font-mono">
              {announcements.length === 0
                ? "Click 'New Announcement' above to publish updates to your residents and staff."
                : 'No announcements match the active filter or search query.'}
            </p>
          </div>
        ) : (
          filteredAnnouncements.map((a) => (
            <div
              key={a.id || a._id}
              className={`card p-6 transition-all space-y-3 ${
                a.isPinned
                  ? 'border-line-strong bg-surface-sunken'
                  : 'border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  {a.isPinned && (
                    <span className="badge badge-info font-mono flex items-center gap-1">
                      <Pin className="w-3 h-3" /> Pinned Broadcast
                    </span>
                  )}
                  <span className="badge badge-neutral">
                    {a.category || 'General'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-indigo-400" /> {
                        typeof a.author === 'object' && a.author !== null
                          ? ([a.author.firstName, a.author.lastName].filter(Boolean).join(' ') || a.author.name || 'Landlord')
                          : (a.author || a.creatorName || 'Landlord')
                      }
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> {a.date || (a.createdAt ? new Date(a.createdAt).toLocaleDateString() : 'Recent')}
                    </span>
                  </div>

                  {onDeleteAnnouncement && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await dialog.confirm({ title: `Delete “${a.title}”?`, message: 'Residents and staff will no longer see this announcement.', confirmLabel: 'Delete', danger: true })) {
                          onDeleteAnnouncement(a.id || a._id);
                        }
                      }}
                      title="Delete announcement"
                      className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <h3 className="title-section">
                {a.title}
              </h3>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                {a.body || a.content}
              </p>
            </div>
          ))
        )}
      </div>

    </div>
  );
};
