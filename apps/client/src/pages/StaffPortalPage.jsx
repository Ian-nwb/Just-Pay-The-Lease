import React, { useEffect, useState } from 'react';
import { Megaphone, DollarSign, Wrench, LogOut, Menu, X, LayoutDashboard, UserPlus, MessageCircle } from 'lucide-react';
import { MarketToggleButton } from '../components/common/MarketToggleButton';
import { useAuth } from '../context/AuthContext';
import { staffApi, landlordApi } from '../services/api';
import { PaymentsTab } from '../components/dashboard/PaymentsTab';
import { TicketsTab } from '../components/dashboard/TicketsTab';
import { AnnouncementsTab } from '../components/dashboard/AnnouncementsTab';
import { NewTicketModal } from '../components/dashboard/NewTicketModal';
import { NewAnnouncementModal } from '../components/dashboard/NewAnnouncementModal';
import { StaffTenantRequestPage } from '../components/dashboard/StaffTenantRequestPage';
import { WorkspaceMessagesTab } from '../components/common/WorkspaceMessagesTab';
import { UnreadCount } from '../components/common/UnreadCount';
import { useInbox } from '../services/inbox';
import { AppBrand } from '../components/common/AppBrand';
import { HelpLink } from '../components/common/HelpLink';

const STAFF_SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'payments', label: 'Rent Roll', Icon: DollarSign },
  { id: 'maintenance', label: 'Maintenance', Icon: Wrench },
  { id: 'announcements', label: 'Announcements', Icon: Megaphone },
  { id: 'tenant-requests', label: 'Tenant Requests', Icon: UserPlus },
  { id: 'messages', label: 'Messages', Icon: MessageCircle },
];

export const StaffPortalPage = ({ onNavigate = () => {} }) => {
  const { user, logout } = useAuth();
  const { unread: unreadMessages } = useInbox(user);
  const isTechnician = user?.staffType === 'technician';
  const sections = isTechnician ? STAFF_SECTIONS.filter((section) => ['dashboard', 'maintenance', 'messages'].includes(section.id)) : STAFF_SECTIONS;
  const [activeSection, setActiveSection] = useState('dashboard');
  const [dashboard, setDashboard] = useState({ payments: [], tickets: [], announcements: [], properties: [], units: [], dashboard: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isTicketOpen, setIsTicketOpen] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const refresh = async () => {
    const response = await staffApi.getDashboard();
    setDashboard((current) => ({ ...current, ...(response.data || {}) }));
  };

  useEffect(() => {
    let active = true;
    staffApi.getDashboard().then((response) => {
      if (active) setDashboard((current) => ({ ...current, ...(response.data || {}) }));
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Could not load staff workspace.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const createAnnouncement = async (draft) => {
    try {
      const response = await landlordApi.createAnnouncement({
        title: draft.title,
        content: draft.body || draft.content,
        category: draft.category,
        isPinned: false,
        propertyId: draft.propertyId,
      });
      const created = response.data || response;
      setDashboard((current) => ({ ...current, announcements: [created, ...current.announcements] }));
    } catch (requestError) {
      setError(requestError.message || 'Could not post announcement.');
    }
  };

  const handleTicketCreated = (ticket) => setDashboard((current) => ({ ...current, tickets: [ticket, ...current.tickets] }));
  const updateTicketStatus = async (id, status) => {
    try { await landlordApi.updateTicketStatus(id, status); }
    catch (requestError) { setError(requestError.message || 'Could not update maintenance request.'); }
  };
  const deleteTicket = async (id) => {
    try { await landlordApi.deleteTicket(id); setDashboard((current) => ({ ...current, tickets: current.tickets.filter((ticket) => (ticket.id || ticket._id) !== id) })); }
    catch (requestError) { setError(requestError.message || 'Could not remove maintenance request.'); }
  };
  const assignTechnician = async (id, data) => {
    try { await landlordApi.assignTechnician(id, data); }
    catch (requestError) { setError(requestError.message || 'Could not assign technician.'); }
  };

  const activeItem = sections.find((item) => item.id === activeSection);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-surface-sunken dark:text-slate-100 md:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-surface md:flex">
        <div className="border-b border-line px-4 py-4"><AppBrand label={isTechnician ? 'Technician' : 'Property manager'} /></div>
        <nav className="flex-1 space-y-1 p-3">{sections.map(({ id, label, Icon }) => <button key={id} onClick={() => setActiveSection(id)} className={`nav-item w-full ${activeSection === id ? 'is-active' : ''}`}><Icon size={16} className={activeSection === id ? 'text-cta' : ''} />{label}{id === 'messages' && <UnreadCount count={unreadMessages} className="ml-auto" />}</button>)}</nav>
        <div className="space-y-1 border-t border-line p-3">
          <HelpLink guide="staff" />
          <button onClick={() => { logout(); onNavigate('/login'); }} className="nav-item nav-item-danger w-full"><LogOut size={16} />Log out</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-surface md:px-7">
          <div className="flex items-center gap-3"><button className="btn btn-ghost btn-icon md:hidden" aria-label="Open staff menu" onClick={() => setMobileMenuOpen((open) => !open)}>{mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}</button><div><p className="text-xs text-slate-500">Staff Workspace</p><h1 className="font-bold">{activeItem?.label}</h1></div></div>
          <div className="flex items-center gap-3"><MarketToggleButton to="market" onNavigate={onNavigate} /><span className="hidden text-right sm:inline"><span className="block text-sm text-slate-700 dark:text-slate-200">{user?.firstName} {user?.lastName}</span><span className="block text-xs text-slate-500">{isTechnician ? 'Technician' : 'Property Manager'}</span></span><button onClick={() => { logout(); onNavigate('/login'); }} className="btn btn-secondary btn-sm"><LogOut size={15} />Log out</button></div>
        </header>
        {mobileMenuOpen && <nav className="space-y-1 border-b border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-surface md:hidden">{sections.map(({ id, label, Icon }) => <button key={id} onClick={() => { setActiveSection(id); setMobileMenuOpen(false); }} className="nav-item w-full"><Icon size={16} />{label}{id === 'messages' && <UnreadCount count={unreadMessages} className="ml-auto" />}</button>)}<HelpLink guide="staff" /></nav>}
        <div key={activeSection} className="view-enter mx-auto max-w-7xl space-y-4 p-4 md:p-7">
          {error && <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{error}<button className="btn btn-ghost btn-icon" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
          {loading ? <div className="rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 dark:border-slate-800">Loading staff workspace…</div> : <>
            {activeSection === 'dashboard' && <StaffDashboard data={dashboard.dashboard} />}
            {activeSection === 'payments' && <PaymentsTab payments={dashboard.payments} />}
            {activeSection === 'maintenance' && <TicketsTab tickets={dashboard.tickets} onOpenNewTicket={() => setIsTicketOpen(true)} onUpdateStatus={updateTicketStatus} onDeleteTicket={deleteTicket} onAssignTechnician={assignTechnician} />}
            {activeSection === 'announcements' && <AnnouncementsTab announcements={dashboard.announcements} onOpenNewAnnouncement={() => setIsAnnouncementOpen(true)} />}
            {activeSection === 'tenant-requests' && <StaffTenantRequestPage properties={dashboard.properties} units={dashboard.units} onSubmitted={refresh} />}
            {activeSection === 'messages' && <WorkspaceMessagesTab />}
          </>}
        </div>
      </main>

      <NewTicketModal isOpen={isTicketOpen} onClose={() => setIsTicketOpen(false)} properties={dashboard.properties} units={dashboard.units} onTicketCreated={handleTicketCreated} />
      <NewAnnouncementModal isOpen={isAnnouncementOpen} onClose={() => setIsAnnouncementOpen(false)} properties={dashboard.properties} onAnnouncementCreated={createAnnouncement} />
    </div>
  );
};

function StaffDashboard({ data }) {
  const kpi = data?.kpi || {};
  const cards = [
    ['Properties', kpi.totalProperties ?? 0],
    ['Units', kpi.totalUnits ?? 0],
    ['Occupied', kpi.occupiedUnits ?? 0],
    ['Open maintenance', kpi.pendingTickets ?? 0],
  ];
  return (
    <section className="space-y-5">
      <div>
        <h2 className="title-section">Portfolio overview</h2>
        <p className="mt-1 text-sm text-slate-500">Property and maintenance activity for your landlord’s portfolio.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => <div key={label} className="card p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>)}
      </div>
      <div className="card p-5">
        <h3 className="font-bold">Properties</h3>
        <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
          {(data?.propertyBreakdown || []).map((property) => <div key={property.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{property.name}</p><p className="text-xs text-slate-500">{property.address}{property.city ? ` · ${property.city}` : ''}</p></div><p className="text-slate-500">{property.occupiedUnits}/{property.totalUnits} occupied · {property.occupancyRate}%</p></div>)}
          {!data?.propertyBreakdown?.length && <p className="py-4 text-sm text-slate-500">No properties to show.</p>}
        </div>
      </div>
    </section>
  );
}
