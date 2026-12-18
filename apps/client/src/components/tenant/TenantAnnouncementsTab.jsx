import React, { useState } from 'react';
import { Pin, Calendar, User, Search } from 'lucide-react';

export const TenantAnnouncementsTab = ({
  announcements = [],
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const filtered = (announcements || []).filter((a) => {
    const title = (a.title || '').toLowerCase();
    const content = (a.body || a.content || '').toLowerCase();
    const matchesSearch =
      title.includes(searchQuery.toLowerCase()) ||
      content.includes(searchQuery.toLowerCase());
    if (categoryFilter !== 'all' && a.category?.toLowerCase() !== categoryFilter.toLowerCase()) return false;
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="">
        <h1 className="title-page">Community Notices & Alerts</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">Official property updates, amenity schedules, and maintenance notices from property management.</p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="segmented overflow-x-auto">
          {['all', 'System', 'Maintenance', 'Policy', 'General'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`tab capitalize ${categoryFilter === cat ? 'is-active' : ''}`}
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
            placeholder="Search notices..."
            className="input w-full pl-9 pr-3"
          />
        </div>
      </div>

      {/* Notices List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="card p-12 text-center text-slate-500 dark:text-slate-400 text-xs font-mono">
            No notices match the search criteria.
          </div>
        ) : (
          filtered.map((a) => (
            <div
              key={a.id}
              className={`card p-6 transition-all space-y-3 ${
                a.isPinned
                  ? 'border-line-strong bg-surface-sunken'
                  : 'border-slate-200 dark:border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  {a.isPinned && (
                    <span className="badge badge-info font-mono flex items-center gap-1">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  <span className="badge badge-neutral">
                    {a.category}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-indigo-400" /> {
                      typeof a.author === 'object' && a.author !== null
                        ? ([a.author.firstName, a.author.lastName].filter(Boolean).join(' ') || a.author.name || 'Management')
                        : (a.author || 'Management')
                    }
                  </span>
                  <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {a.date || (a.createdAt ? new Date(a.createdAt).toLocaleDateString() : 'Recent')}</span>
                </div>
              </div>

              <h3 className="title-section">{a.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">{a.body}</p>
            </div>
          ))
        )}
      </div>

    </div>
  );
};
