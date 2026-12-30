import React, { useState, useEffect } from 'react';
import { useToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import { Building2, UserPlus, Users, Search, Home, LogOut, ArrowUpRight, Sun, Moon, Megaphone, Wrench, DollarSign, X, Bell, ArrowRight, CheckCircle2, Clock, Trash2, Layers, MapPin, Key, Camera, Eye } from 'lucide-react';
import { MarketToggleButton } from '../components/common/MarketToggleButton';
import { SpaceSwitcher } from '../components/common/SpaceSwitcher';
import { MARKET_HOST_ROLES } from '../utils/roles';
import { PropertyDetailsModal } from '../components/dashboard/PropertyDetailsModal';
import { LandTab } from '../components/land/LandTab';
import { ReportsTab } from '../components/dashboard/ReportsTab';
import { useTheme } from '../hooks/useTheme';

import { AddTenantModal } from '../components/dashboard/AddTenantModal';
import { AssignTenantModal } from '../components/dashboard/AssignTenantModal';
import { UnitDetailModal } from '../components/dashboard/UnitDetailModal';
import { KpiMetricsSection } from '../components/dashboard/KpiMetricsSection';
import { DashboardHeading } from '../components/dashboard/DashboardHeading';
import { RentDuePanel } from '../components/dashboard/RentDuePanel';
import { TicketsTab } from '../components/dashboard/TicketsTab';
import { LandlordPaymentsPage } from '../components/dashboard/LandlordPaymentsPage';
import { AnnouncementsTab } from '../components/dashboard/AnnouncementsTab';
import { CommandPaletteModal } from '../components/dashboard/CommandPaletteModal';
import { NewTicketModal } from '../components/dashboard/NewTicketModal';
import { NewAnnouncementModal } from '../components/dashboard/NewAnnouncementModal';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { RightNotificationSidebar } from '../components/dashboard/RightNotificationSidebar';
import { LandlordSettingsTab } from '../components/dashboard/LandlordSettingsTab';
import { LandlordDocumentsTab } from '../components/dashboard/LandlordDocumentsTab';
import { LeaseExtensionsTab } from '../components/dashboard/LeaseExtensionsTab';
import { EvictionNoticesTab } from '../components/dashboard/EvictionNoticesTab';
import { StaffManagementTab } from '../components/dashboard/StaffManagementTab';
import { InventoryTab } from '../components/dashboard/InventoryTab';
import { WorkspaceMessagesTab, FloatingWorkspaceMessages } from '../components/common/WorkspaceMessagesTab';
import { ListingsTab } from '../components/dashboard/ListingsTab';
import { HomeListingForm } from '../components/homes/HomeListingForm';
import { useInbox } from '../services/inbox';
import { DeletePropertyModal } from '../components/dashboard/DeletePropertyModal';
import { AddPropertyOrUnitModal } from '../components/dashboard/AddPropertyOrUnitModal';
import { MobileNavBar } from '../components/common/MobileNavBar';
import { MobileNavDrawer } from '../components/common/MobileNavDrawer';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { LandlordAskWidget } from '../components/dashboard/LandlordAskWidget';
import { LayoutDashboard, FileCheck, Settings, CalendarClock, ShieldAlert, LandPlot, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeLive } from '../services/liveStream';
import { useUnreadNotifications } from '../hooks/useUnreadNotifications';
import { landlordApi } from '../services/api';
import { DashboardSkeleton } from '../components/ui/SkeletonLoader';
import { shortRef, humanize } from '../utils/ref';
import { AppBrand } from '../components/common/AppBrand';
import { StayBookings } from '../components/stays/StayBookings';

const LANDLORD_VIEW_ROUTES = {
  overview: '/dashboard',
  announcements: '/dashboard-announcements',
  payments: '/dashboard-payments',
  tickets: '/dashboard-tickets',
  units: '/dashboard-units',
  tenants: '/dashboard-tenants',
  documents: '/dashboard-documents',
  reports: '/dashboard-reports',
  land: '/dashboard-land',
  listings: '/dashboard-listings',
  settings: '/dashboard-settings',
  'lease-extensions': '/dashboard-lease-extensions',
  'eviction-notices': '/dashboard-eviction-notices',
  staff: '/dashboard-staff',
  inventory: '/dashboard-inventory',
  messages: '/dashboard-messages',
  guests: '/dashboard-guests',
};

const QUICK_ACTIONS = [
  { view: 'units', icon: Building2, tint: 'bg-indigo-500/10 text-indigo-500', title: 'Browse Properties', text: 'View all units and assign tenants' },
  { view: 'tenants', icon: Users, tint: 'bg-emerald-500/10 text-emerald-500', title: 'Manage Tenants', text: 'View directory and add new tenants' },
  { view: 'announcements', icon: Megaphone, tint: 'bg-purple-500/10 text-purple-500', title: 'Post Broadcast', text: 'Publish announcements to all tenants' },
  { view: 'payments', icon: DollarSign, tint: 'bg-emerald-500/10 text-emerald-500', title: 'Open Rent Roll', text: 'Review payments and bills' },
];

function getViewFromPath(pathname) {
  const clean = (pathname || '').toLowerCase().split('?')[0].replace(/\/$/, '');
  if (clean === '/dashboard-announcements' || clean === '/dashboard/announcements' || clean === '/landlord-announcements' || clean === '/landlord/announcements') return 'announcements';
  if (clean === '/dashboard-payments' || clean === '/dashboard/payments' || clean === '/landlord-payments' || clean === '/landlord/payments' || clean === '/dashboard-rentroll' || clean === '/landlord-rentroll') return 'payments';
  if (clean === '/dashboard-tickets' || clean === '/dashboard/tickets' || clean === '/landlord-tickets' || clean === '/landlord/tickets' || clean === '/dashboard-maintenance' || clean === '/landlord-maintenance') return 'tickets';
  if (clean === '/dashboard-units' || clean === '/dashboard/units' || clean === '/landlord-units' || clean === '/landlord/units' || clean === '/dashboard-properties' || clean === '/landlord-properties') return 'units';
  if (clean === '/dashboard-tenants' || clean === '/dashboard/tenants' || clean === '/landlord-tenants' || clean === '/landlord/tenants') return 'tenants';
  if (clean === '/dashboard-reports' || clean === '/dashboard/reports') return 'reports';
  if (clean === '/dashboard-listings') return 'listings';
  if (clean === '/dashboard-land' || clean === '/dashboard/land') return 'land';
  if (clean === '/dashboard-documents' || clean === '/dashboard/documents' || clean === '/landlord-documents' || clean === '/landlord/documents') return 'documents';
  if (clean === '/dashboard-settings' || clean === '/dashboard/settings' || clean === '/landlord-settings' || clean === '/landlord/settings') return 'settings';
  if (clean === '/dashboard-lease-extensions' || clean === '/landlord-lease-extensions') return 'lease-extensions';
  if (clean === '/dashboard-eviction-notices' || clean === '/landlord-eviction-notices' || clean === '/dashboard/eviction-notices') return 'eviction-notices';
  if (clean === '/dashboard-staff' || clean === '/dashboard/staff') return 'staff';
  if (clean === '/dashboard-inventory' || clean === '/dashboard/inventory') return 'inventory';
  if (clean === '/dashboard-messages' || clean === '/dashboard/messages') return 'messages';
  if (clean === '/dashboard-guests' || clean === '/dashboard/guests') return 'guests';
  if (clean === '/dashboard-overview' || clean === '/dashboard/overview' || clean === '/landlord-overview' || clean === '/landlord/overview' || clean === '/dashboard' || clean === '/landlord') return 'overview';
  return 'overview';
}

function getCachedLandlordSnapshot(userId) {
  if (!userId) return null;
  try {
    const raw = sessionStorage.getItem(`jptl_dash_cache_${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const DashboardPage = ({ currentPath = window.location.pathname, onNavigate = () => { } }) => {
  const dialog = useDialog();
  const toast = useToast();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const userId = user?.id || user?._id;
  const initialCache = getCachedLandlordSnapshot(userId);

  const [activeView, setActiveView] = useState(() => getViewFromPath(currentPath || window.location.pathname));
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(() => !initialCache);

  // Sync activeView if browser navigation or URL change occurs
  useEffect(() => {
    const viewFromUrl = getViewFromPath(window.location.pathname);
    if (viewFromUrl && viewFromUrl !== activeView) {
      setActiveView(viewFromUrl);
    }
  }, [currentPath]);

  const handleViewChange = (view) => {
    setActiveView(view);
    setSearchQuery('');
    setFilterStatus('all');
    const targetUrl = LANDLORD_VIEW_ROUTES[view] || '/dashboard';
    if (window.location.pathname !== targetUrl) {
      onNavigate(targetUrl);
    }
  };

  const [properties, setProperties] = useState(() => {
    if (initialCache?.properties?.length) return initialCache.properties;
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

  const [units, setUnits] = useState(() => {
    if (initialCache?.units?.length) return initialCache.units;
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

  const [tenants, setTenants] = useState(() => initialCache?.tenants || []);
  const [reviewingTenantId, setReviewingTenantId] = useState(null);
  const [tickets, setTickets] = useState(() => initialCache?.tickets || []);
  const [payments, setPayments] = useState(() => initialCache?.payments || []);
  const [documents, setDocuments] = useState(() => initialCache?.documents || []);

  const [announcements, setAnnouncements] = useState(() => initialCache?.announcements || []);
  const [announcement, setAnnouncement] = useState(() => initialCache?.announcement || null);
  const [broadcastDismissed, setBroadcastDismissed] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Only reflect a review decision after the server has recorded it.
  const handleUpdateDocumentStatus = async (docId, status, rejectionReason) => {
    const response = await landlordApi.updateDocumentStatus(docId, status, rejectionReason);
    const saved = response?.document || response?.data?.document || {};
    setDocuments((prev) => prev.map((d) =>
      String(d.id || d._id) === String(docId) ? {
        ...d,
        status: saved.status || status,
        rejectionReason: saved.rejectionReason || '',
        verifiedAt: saved.verifiedAt || d.verifiedAt,
        reviewedBy: saved.reviewedBy || d.reviewedBy,
        reviewerName: saved.reviewerName || d.reviewerName || '',
      } : d
    ));
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modals & Drawers
  const [isAddTenantOpen, setIsAddTenantOpen] = useState(false);
  const [addTenantPropertyId, setAddTenantPropertyId] = useState('');
  const [addTenantUnitId, setAddTenantUnitId] = useState('');
  const [selectedUnitForDetail, setSelectedUnitForDetail] = useState(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [isNewAnnouncementOpen, setIsNewAnnouncementOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const unreadNotifications = useUnreadNotifications(isNotificationOpen);

  // Property / Unit Sub-Tab & Delete Property State
  const { unread: unreadMessages } = useInbox(user);
  const [listingUnit, setListingUnit] = useState(null); // the unit whose public advert is open
  const [propSubTab, setPropSubTab] = useState('properties'); // 'properties' | 'units'
  const [selectedPropertyForDelete, setSelectedPropertyForDelete] = useState(null);
  const [viewingPropertyId, setViewingPropertyId] = useState(null);
  const [imageUploadPropertyId, setImageUploadPropertyId] = useState(null);
  const [imageUploadingId, setImageUploadingId] = useState(null);
  const propertyImageInputRef = React.useRef(null);

  const chooseNewPropertyImage = (propertyId) => {
    setImageUploadPropertyId(propertyId);
    propertyImageInputRef.current?.click();
  };

  const handlePropertyImageSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const propertyId = imageUploadPropertyId;
    if (!file || !propertyId) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast.error('Choose a JPG, PNG, or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Images must be 5 MB or smaller.'); return; }
    setImageUploadingId(propertyId);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await landlordApi.updatePropertyImage(propertyId, formData);
      const image = res?.data?.image;
      if (image) setProperties((prev) => prev.map((p) => (String(p.id || p._id) === String(propertyId) ? { ...p, image } : p)));
    } catch (error) {
      toast.error(error.message || 'Could not update the property image.');
    } finally {
      setImageUploadingId(null);
    }
  };
  const [toastNotification, setToastNotification] = useState(null);

  // Property / Unit Creation Modal
  const [isAddPropUnitOpen, setIsAddPropUnitOpen] = useState(false);
  const [addPropUnitTab, setAddPropUnitTab] = useState('unit');
  const [addPropPreselectedPropertyId, setAddPropPreselectedPropertyId] = useState(null);

  // Tenant Assignment Modal State
  const [assigningTenant, setAssigningTenant] = useState(null);

  // Lease Duration Helper
  const getLeaseDuration = (start, end) => {
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return null;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return '0 Days';
    const diffMonths = Math.round(diffDays / 30.44);
    if (diffMonths >= 12) {
      const years = (diffMonths / 12).toFixed(diffMonths % 12 === 0 ? 0 : 1);
      return `${years} ${years === '1' ? 'Year' : 'Years'} (${diffMonths} mo)`;
    }
    return `${diffMonths} ${diffMonths === 1 ? 'Month' : 'Months'}`;
  };

  // Lease Expiration Helper
  const getLeaseExpirationInfo = (end) => {
    if (!end) return null;
    const e = new Date(end);
    if (isNaN(e.getTime())) return null;
    const now = new Date();
    const diffDays = Math.ceil((e.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const formattedDate = e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    if (diffDays < 0) {
      return {
        formattedDate,
        badgeText: `Expired ${Math.abs(diffDays)}d ago`,
        statusClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20',
      };
    }
    if (diffDays <= 30) {
      return {
        formattedDate,
        badgeText: `Expires in ${diffDays}d`,
        statusClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20',
      };
    }
    return {
      formattedDate,
      badgeText: `${diffDays} days left`,
      statusClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    };
  };

  const handleDashboardPropertyCreated = async (newProp) => {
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
      const finalProp = { ...created, id: created._id || created.id, units: [] };
      setProperties((prev) => [finalProp, ...prev]);
      setToastNotification(`Property "${finalProp.name}" created successfully!`);
      setTimeout(() => setToastNotification(null), 4000);
      return finalProp;
    } catch (err) {
      console.warn('Server createProperty fallback to local:', err.message);
      const fallback = { ...newProp, id: newProp.id || `prop-custom-${Date.now()}`, units: [] };
      setProperties((prev) => {
        const updated = [...prev, fallback];
        try {
          const customOnly = updated.filter((p) => String(p.id).startsWith('prop-custom-'));
          sessionStorage.setItem('jptl_custom_properties', JSON.stringify(customOnly));
        } catch (e) {
          console.error(e);
        }
        return updated;
      });
      setToastNotification(`Property "${newProp.name}" created!`);
      setTimeout(() => setToastNotification(null), 4000);
      return fallback;
    }
  };

  const handleDashboardUnitCreated = async (newUnit) => {
    try {
      const targetPropId = newUnit.propertyId || newUnit.property;
      const isMongoId = /^[0-9a-fA-F]{24}$/.test(String(targetPropId));
      if (!isMongoId) {
        console.warn('Property ID is not a MongoDB ObjectId, creating unit locally:', targetPropId);
        const fallbackUnit = { ...newUnit, id: newUnit.id || `unit-custom-${Date.now()}` };
        setUnits((prev) => [fallbackUnit, ...prev]);
        setToastNotification(`Unit "${fallbackUnit.label}" created locally.`);
        setTimeout(() => setToastNotification(null), 4000);
        return fallbackUnit;
      }
      const res = await landlordApi.createUnit(targetPropId, {
        label: newUnit.label,
        monthlyRent: newUnit.monthlyRent,
        bedrooms: newUnit.bedrooms,
        bathrooms: newUnit.bathrooms,
        sqft: newUnit.sqft,
        hasParking: newUnit.hasParking,
        parkingSpot: newUnit.parkingSpot,
        parkingFee: newUnit.parkingFee,
      });
      const created = res.data || newUnit;
      const targetProp = properties.find((p) => (p.id === targetPropId || p._id === targetPropId));
      const finalUnit = {
        ...created,
        id: created._id || created.id,
        propertyId: targetPropId,
        propertyName: targetProp?.name || 'Property',
      };
      setUnits((prev) => [finalUnit, ...prev]);
      setToastNotification(`Unit "${finalUnit.label}" created successfully!`);
      setTimeout(() => setToastNotification(null), 4000);
      return finalUnit;
    } catch (err) {
      console.warn('Server createUnit fallback to local:', err.message);
      setUnits((prev) => {
        const updated = [...prev, newUnit];
        try {
          const customOnly = updated.filter((u) => String(u.id).startsWith('unit-custom-'));
          sessionStorage.setItem('jptl_custom_units', JSON.stringify(customOnly));
        } catch (e) {
          console.error(e);
        }
        return updated;
      });
      setToastNotification(`Unit "${newUnit.label}" created!`);
      setTimeout(() => setToastNotification(null), 4000);
    }
  };

  const handleDeleteProperty = async (propertyId) => {
    const propToDelete = properties.find((p) => p.id === propertyId || p._id === propertyId);
    const propName = propToDelete ? propToDelete.name : 'Property';

    try {
      await landlordApi.deleteProperty(propertyId, true);
    } catch (err) {
      console.warn('Server deleteProperty notice:', err.message);
    }

    // Remove property
    setProperties((prev) => prev.filter((p) => p.id !== propertyId && p._id !== propertyId));

    // Remove vacant units belonging to this property
    setUnits((prev) => prev.filter((u) => u.propertyId !== propertyId && u.property !== propertyId));

    setToastNotification(`Property "${propName}" and its vacant units were deleted.`);
    setTimeout(() => setToastNotification(null), 4500);
  };

  const handleUpdateTicketStatus = async (ticketId, newStatus, updatedTicket) => {
    try {
      await landlordApi.updateTicketStatus(ticketId, newStatus);
    } catch (err) {
      console.warn('Server updateTicketStatus notice:', err.message);
    }
    setTickets((prev) =>
      prev.map((t) => ((t.id === ticketId || t._id === ticketId) ? (updatedTicket || { ...t, status: newStatus }) : t))
    );
    setToastNotification(`Ticket status updated to "${newStatus.replace('_', ' ')}"`);
    setTimeout(() => setToastNotification(null), 3500);
  };

  const handleDeleteTicket = async (ticketId) => {
    try {
      await landlordApi.deleteTicket(ticketId);
    } catch (err) {
      console.warn('Server deleteTicket notice:', err.message);
    }
    setTickets((prev) => prev.filter((t) => t.id !== ticketId && t._id !== ticketId));
    setToastNotification('Maintenance ticket deleted successfully.');
    setTimeout(() => setToastNotification(null), 3500);
  };

  const handleAssignTechnician = async (ticketId, techData) => {
    try {
      await landlordApi.assignTechnician(ticketId, techData);
    } catch (err) {
      console.warn('Server assignTechnician notice:', err.message);
    }
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId || t._id === ticketId
          ? {
            ...t,
            status: t.status === 'submitted' ? 'in_progress' : t.status,
            assignedTechnician: {
              ...(t.assignedTechnician || {}),
              ...techData,
            },
            assignedStaff: techData.assignedStaff || t.assignedStaff || null,
          }
          : t
      )
    );
    setToastNotification(`Technician ${techData.name} assigned to ticket.`);
    setTimeout(() => setToastNotification(null), 3500);
  };

  const handleDeleteAnnouncement = async (announcementId) => {
    try {
      await landlordApi.deleteAnnouncement(announcementId);
    } catch (err) {
      console.warn('Server deleteAnnouncement notice:', err.message);
    }
    setAnnouncements((prev) => prev.filter((a) => a.id !== announcementId && a._id !== announcementId));
    if (announcement && (announcement.id === announcementId || announcement._id === announcementId)) {
      setAnnouncement(null);
    }
    setToastNotification('Announcement removed.');
    setTimeout(() => setToastNotification(null), 3500);
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      onNavigate('/login');
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  // ⌘K shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Load live data from server
  useEffect(() => {
    let isMounted = true;

    async function loadLiveDashboardData() {
      try {
        // ── PRIMARY: singular consolidated endpoint (1 HTTP call) ──
        const res = await landlordApi.getDashInit();
        if (!isMounted) return;

        const batch = res?.data; // { dash, properties, tickets, tenants, documents, rentroll, announcements }

        if (batch?.properties?.ok) {
          const pVal = batch.properties.data;
          const liveProps = Array.isArray(pVal?.data) ? pVal.data : (Array.isArray(pVal) ? pVal : []);
          setProperties(liveProps);
          const liveUnits = liveProps.flatMap((p) =>
            (p.units || []).map((u) => ({
              ...u,
              id: u._id || u.id,
              propertyId: p._id || p.id,
              propertyName: p.name,
              propertyAddress: p.address,
            }))
          );
          setUnits(liveUnits);
        }

        if (batch?.tickets?.ok) {
          const tVal = batch.tickets.data;
          const tList = tVal?.tickets || tVal?.data || (Array.isArray(tVal) ? tVal : []);
          setTickets(Array.isArray(tList) ? tList : []);
        }

        if (batch?.tenants?.ok) {
          const tData = batch.tenants.data;
          const serverTenants = Array.isArray(tData?.data)
            ? tData.data
            : Array.isArray(tData?.tenants)
            ? tData.tenants
            : (Array.isArray(tData) ? tData : []);
          const map = new Map();
          const emailSet = new Set();
          serverTenants.forEach((t) => {
            const id = String(t.id || t._id || t.email);
            map.set(id, { ...t, id: t.id || t._id });
            if (t.email) emailSet.add(t.email.toLowerCase().trim());
          });
          try {
            const savedTenants = sessionStorage.getItem('jptl_onboarding_tenants');
            if (savedTenants) {
              const parsed = JSON.parse(savedTenants);
              if (Array.isArray(parsed)) {
                parsed.forEach((t) => {
                  const id = String(t.id || t._id || t.email);
                  const email = (t.email || '').toLowerCase().trim();
                  if (id && !map.has(id) && (!email || !emailSet.has(email))) {
                    map.set(id, t);
                    if (email) emailSet.add(email);
                  }
                });
              }
            }
          } catch (e) {
            console.error('Failed to load session data', e);
          }
          setTenants(Array.from(map.values()));
        }

        if (batch?.documents?.ok) {
          const dVal = batch.documents.data;
          const dList = dVal?.documents || dVal?.data || (Array.isArray(dVal) ? dVal : []);
          setDocuments(Array.isArray(dList) ? dList : []);
        }

        if (batch?.rentroll?.ok) {
          const rVal = batch.rentroll.data;
          const rList = Array.isArray(rVal?.data)
            ? rVal.data
            : Array.isArray(rVal?.payments)
            ? rVal.payments
            : (Array.isArray(rVal) ? rVal : []);
          setPayments(rList);
        }

        if (batch?.announcements?.ok) {
          const aVal = batch.announcements.data;
          const ancList = Array.isArray(aVal?.data)
            ? aVal.data
            : Array.isArray(aVal?.announcements)
            ? aVal.announcements
            : (Array.isArray(aVal) ? aVal : []);
          setAnnouncements(ancList);
          const pinned = ancList.find((a) => a.isPinned) || ancList[0];
          if (pinned) {
            setAnnouncement({
              subject: pinned.title,
              body: pinned.content || pinned.body,
            });
          } else {
            setAnnouncement(null);
          }
        } else if (batch?.dash?.ok && batch.dash.data?.data?.pinnedAnnouncement) {
          const p = batch.dash.data.data.pinnedAnnouncement;
          setAnnouncement({
            subject: p.title,
            body: p.content || p.body,
          });
        }

        // Cache fresh snapshot to sessionStorage for instant 0ms mount on next visit
        if (userId && batch) {
          try {
            const pVal = batch.properties?.data;
            const liveProps = Array.isArray(pVal?.data) ? pVal.data : (Array.isArray(pVal) ? pVal : []);
            const liveUnits = liveProps.flatMap((p) =>
              (p.units || []).map((u) => ({
                ...u,
                id: u._id || u.id,
                propertyId: p._id || p.id,
                propertyName: p.name,
                propertyAddress: p.address,
              }))
            );
            const tData = batch.tenants?.data;
            const liveTenants = Array.isArray(tData?.data) ? tData.data : (Array.isArray(tData?.tenants) ? tData.tenants : (Array.isArray(tData) ? tData : []));
            const tVal = batch.tickets?.data;
            const liveTickets = tVal?.tickets || tVal?.data || (Array.isArray(tVal) ? tVal : []);
            const dVal = batch.documents?.data;
            const liveDocs = dVal?.documents || dVal?.data || (Array.isArray(dVal) ? dVal : []);
            const rVal = batch.rentroll?.data;
            const livePayments = Array.isArray(rVal?.data) ? rVal.data : (Array.isArray(rVal?.payments) ? rVal.payments : (Array.isArray(rVal) ? rVal : []));
            const aVal = batch.announcements?.data;
            const liveAncs = Array.isArray(aVal?.data) ? aVal.data : (Array.isArray(aVal?.announcements) ? aVal.announcements : (Array.isArray(aVal) ? aVal : []));

            sessionStorage.setItem(`jptl_dash_cache_${userId}`, JSON.stringify({
              properties: liveProps,
              units: liveUnits,
              tenants: liveTenants,
              tickets: liveTickets,
              documents: liveDocs,
              payments: livePayments,
              announcements: liveAncs,
            }));
          } catch (e) {
            // Ignore quota errors
          }
        }
      } catch (err) {
        console.warn('Singular /init failed, falling back to concurrent fetch:', err.message);
        try {
          // ── FALLBACK: worker-based multi-fetch ──
          const batch = await landlordApi.getConcurrentDashboardData();

          if (!isMounted) return;

          if (batch?.properties?.ok) {
            const pVal = batch.properties.data;
            const liveProps = Array.isArray(pVal?.data) ? pVal.data : (Array.isArray(pVal) ? pVal : []);
            setProperties(liveProps);
            const liveUnits = liveProps.flatMap((p) =>
              (p.units || []).map((u) => ({
                ...u,
                id: u._id || u.id,
                propertyId: p._id || p.id,
                propertyName: p.name,
                propertyAddress: p.address,
              }))
            );
            setUnits(liveUnits);
          }

          if (batch?.tickets?.ok) {
            const tVal = batch.tickets.data;
            const tList = tVal?.tickets || tVal?.data || (Array.isArray(tVal) ? tVal : []);
            setTickets(Array.isArray(tList) ? tList : []);
          }

          if (batch?.tenants?.ok) {
            const tData = batch.tenants.data;
            const serverTenants = Array.isArray(tData?.data)
              ? tData.data
              : Array.isArray(tData?.tenants)
              ? tData.tenants
              : (Array.isArray(tData) ? tData : []);
            const map = new Map();
            const emailSet = new Set();
            serverTenants.forEach((t) => {
              const id = String(t.id || t._id || t.email);
              map.set(id, { ...t, id: t.id || t._id });
              if (t.email) emailSet.add(t.email.toLowerCase().trim());
            });
            setTenants(Array.from(map.values()));
          }

          if (batch?.documents?.ok) {
            const dVal = batch.documents.data;
            const dList = dVal?.documents || dVal?.data || (Array.isArray(dVal) ? dVal : []);
            setDocuments(Array.isArray(dList) ? dList : []);
          }

          if (batch?.rentroll?.ok) {
            const rVal = batch.rentroll.data;
            const rList = Array.isArray(rVal?.data)
              ? rVal.data
              : Array.isArray(rVal?.payments)
              ? rVal.payments
              : (Array.isArray(rVal) ? rVal : []);
            setPayments(rList);
          }

          if (batch?.announcements?.ok) {
            const aVal = batch.announcements.data;
            const ancList = Array.isArray(aVal?.data)
              ? aVal.data
              : Array.isArray(aVal?.announcements)
              ? aVal.announcements
              : (Array.isArray(aVal) ? aVal : []);
            setAnnouncements(ancList);
            const pinned = ancList.find((a) => a.isPinned) || ancList[0];
            if (pinned) {
              setAnnouncement({
                subject: pinned.title,
                body: pinned.content || pinned.body,
              });
            } else {
              setAnnouncement(null);
            }
          } else if (batch?.dash?.ok && batch.dash.data?.data?.pinnedAnnouncement) {
            const p = batch.dash.data.data.pinnedAnnouncement;
            setAnnouncement({
              subject: p.title,
              body: p.content || p.body,
            });
          }
        } catch (fallbackErr) {
          console.warn('Dashboard live data fetch fallback:', fallbackErr.message);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadLiveDashboardData();

    // Live SSE updates (with 3-minute safety sync handled centrally by liveStream.js).
    const unsubscribeLive = subscribeLive((event) => {
      if (document.visibilityState !== 'visible') return;
      if (event?.kind === 'notification' || event?.kind === 'sync') {
        loadLiveDashboardData();
      }
    });

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadLiveDashboardData();
      }
    };

    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      isMounted = false;
      unsubscribeLive();
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, []);

  const handleOpenAddTenant = (propertyId = '', unitId = '') => {
    setAddTenantPropertyId(propertyId);
    setAddTenantUnitId(unitId);
    setIsAddTenantOpen(true);
  };

  const handleTenantAdded = (newTenant) => {
    setTenants((prev) => [newTenant, ...prev]);
    if (newTenant.unitId) {
      setUnits((prev) =>
        prev.map((u) =>
          (u.id === newTenant.unitId || u._id === newTenant.unitId)
            ? { ...u, status: 'occupied', tenantId: newTenant.id, tenantName: newTenant.name, tenantEmail: newTenant.email, leaseStart: newTenant.leaseStart, leaseType: newTenant.leaseType, leaseEnd: newTenant.leaseEnd }
            : u
        )
      );
    }
  };

  const handleReviewTenantApproval = async (tenant, decision) => {
    const tenantId = tenant.id || tenant._id;
    if (decision === 'approve' && !await dialog.confirm({ title: `Approve ${tenant.name}?`, message: 'They’ll get an email with their resident portal sign-in.', confirmLabel: 'Approve' })) return;
    if (decision === 'reject' && !await dialog.confirm({ title: `Decline ${tenant.name}’s request?`, message: 'The requested unit stays available.', confirmLabel: 'Decline', danger: true })) return;
    setReviewingTenantId(tenantId);
    try {
      const response = await landlordApi.reviewTenantApproval(tenantId, decision);
      setTenants((current) => current.map((entry) => {
        if ((entry.id || entry._id) !== tenantId) return entry;
        if (decision === 'approve') return { ...entry, approvalStatus: 'approved', userStatus: 'active' };
        return { ...entry, approvalStatus: 'rejected', userStatus: 'suspended', status: 'pre_added', propertyId: null, propertyName: 'Unassigned', property: null, unitId: null, unitLabel: 'Unassigned', monthlyRent: 0, leaseStart: null, leaseEnd: null };
      }));
      setToastNotification(response.message || (decision === 'approve' ? 'Tenant approved.' : 'Tenant request declined.'));
      setTimeout(() => setToastNotification(null), 4000);
    } catch (requestError) {
      setToastNotification(requestError.message || `Could not ${decision} tenant request.`);
      setTimeout(() => setToastNotification(null), 5000);
    } finally {
      setReviewingTenantId(null);
    }
  };

  const handleTenantAssigned = (updatedTenant) => {
    setTenants((prev) =>
      prev.map((t) => ((t.id === updatedTenant.id || t._id === updatedTenant.id || t.email === updatedTenant.email) ? updatedTenant : t))
    );
    if (updatedTenant.unitId) {
      setUnits((prev) =>
        prev.map((u) => {
          if (u.id === updatedTenant.unitId || u._id === updatedTenant.unitId) {
            return {
              ...u,
              status: 'occupied',
              tenantId: updatedTenant.id,
              tenantName: updatedTenant.name,
              tenantEmail: updatedTenant.email,
              leaseStart: updatedTenant.leaseStart,
              leaseType: updatedTenant.leaseType,
              leaseEnd: updatedTenant.leaseEnd,
              monthlyRent: updatedTenant.monthlyRent || u.monthlyRent,
            };
          }
          if (u.tenantId === updatedTenant.id && u.id !== updatedTenant.unitId && u._id !== updatedTenant.unitId) {
            return { ...u, status: 'vacant', tenantId: null, tenantName: null, tenantEmail: null };
          }
          return u;
        })
      );
    }
    setToastNotification(`${updatedTenant.name} successfully assigned to ${updatedTenant.unitLabel || 'unit'} at ${updatedTenant.propertyName || 'property'}!`);
    setTimeout(() => setToastNotification(null), 4000);
  };

  const handleTicketCreated = (newTicket) => {
    setTickets((prev) => [newTicket, ...prev]);
  };

  const handleAnnouncementCreated = async (newAnc) => {
    try {
      const res = await landlordApi.createAnnouncement({
        title: newAnc.title,
        content: newAnc.body,
        category: newAnc.category,
        isPinned: newAnc.isPinned,
      });
      const created = res.data || newAnc;
      setAnnouncements((prev) => [created, ...prev]);
      if (newAnc.isPinned) {
        setAnnouncement({
          subject: newAnc.title,
          body: newAnc.body,
        });
        setBroadcastDismissed(false);
      }
    } catch (err) {
      console.warn('Server createAnnouncement notice:', err.message);
      setAnnouncements((prev) => [newAnc, ...prev]);
      if (newAnc.isPinned) {
        setAnnouncement({
          subject: newAnc.title,
          body: newAnc.body,
        });
        setBroadcastDismissed(false);
      }
    }
  };

  const handleCommandPaletteSelect = (item) => {
    if (item.type === 'property' || item.type === 'unit') {
      handleViewChange('units');
      if (item.type === 'unit') setSelectedUnitForDetail(item.raw);
    } else if (item.type === 'tenant') {
      handleViewChange('tenants');
    } else if (item.type === 'ticket') {
      handleViewChange('tickets');
    }
  };

  const vacantCount = (units || []).filter((u) => u?.status === 'vacant').length;
  const occupiedCount = (units || []).filter((u) => u?.status === 'occupied').length;
  const pendingTickets = (tickets || []).filter((t) => t?.status !== 'resolved').length;

  const filteredUnits = (units || []).filter((u) => {
    const q = (searchQuery || '').toLowerCase();
    const matchesSearch = (u?.label || '').toLowerCase().includes(q) || (u?.propertyName || '').toLowerCase().includes(q);
    if (filterStatus === 'vacant') return matchesSearch && u?.status === 'vacant';
    if (filterStatus === 'occupied') return matchesSearch && u?.status === 'occupied';
    return matchesSearch;
  });

  const filteredTenants = (tenants || []).filter((t) => {
    const q = (searchQuery || '').toLowerCase();
    const matchesSearch = (t?.name || '').toLowerCase().includes(q) || (t?.email || '').toLowerCase().includes(q) || (t?.propertyName || '').toLowerCase().includes(q);
    if (filterStatus === 'pre_added') return matchesSearch && t?.status === 'pre_added';
    if (filterStatus === 'occupied') return matchesSearch && t?.status === 'active';
    return matchesSearch;
  });


  return (
    <div className="min-h-screen bg-app dark:bg-surface-sunken text-slate-900 dark:text-slate-100 font-sans flex selection:bg-indigo-600/30 selection:text-indigo-300 transition-colors duration-300">

      {/* ─── LEFT SIDEBAR NAV ─── */}
      <DashboardSidebar
        activeView={activeView}
        onChangeView={handleViewChange}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((p) => !p)}
        onLogout={handleLogout}
        onNavigate={onNavigate}
        pendingDocCount={documents.filter((d) => d.status === 'Pending Review').length}
        unreadMessages={unreadMessages}
      />

      {/* ─── MAIN CENTER CONTENT AREA ─── */}
      <div className="flex-1 flex flex-col min-h-screen overflow-x-hidden">

        {/* ─── TOP BAR ─── */}
        <header className="sticky top-0 z-30 shrink-0 bg-surface/95 backdrop-blur-sm border-b border-line px-4 sm:px-6 py-2.5 sm:py-3 md:flex md:h-17 md:flex-col md:justify-center md:py-0">
          <div className="flex items-center justify-between gap-3">

            {/* Mobile Brand Identity */}
            <div className="md:hidden"><AppBrand label={'Landlord'} /></div>

            {/* Desktop Search (⌘K) */}
            <div className="hidden md:flex items-center gap-3 w-full max-w-md">
              <button
                onClick={() => setIsCommandPaletteOpen(true)}
                className="flex items-center w-full bg-slate-100 dark:bg-surface border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-2 py-2 text-xs text-slate-400 hover:border-line-strong transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 mr-2 shrink-0" />
                <span className="flex-1 text-left">Search…</span>
                <span className="badge badge-neutral">Ctrl K</span>
              </button>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Mobile Quick Search Button */}
              <button
                onClick={() => setIsCommandPaletteOpen(true)}
                aria-label="Search"
                className="btn btn-ghost btn-icon md:hidden"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Notification Bell */}
              <button
                onClick={() => setIsNotificationOpen(true)}
                aria-label={unreadNotifications ? `Open notifications, ${unreadNotifications} unread` : 'Open notifications'}
                className="btn btn-ghost btn-icon relative"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-xs font-bold flex items-center justify-center">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </button>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="btn btn-ghost btn-icon"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Green Market button, next to the profile control */}
              <SpaceSwitcher onNavigate={onNavigate} />
              {MARKET_HOST_ROLES.includes(user?.role) && <MarketToggleButton to="market" onNavigate={onNavigate} />}

              {/* User Avatar + Name (opens MobileNavDrawer on mobile) */}
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(true)}
                className="flex items-center gap-2.5 pl-1 sm:pl-2 border-l border-slate-200 dark:border-slate-800 cursor-pointer"
                aria-label="Open menu"
              >
                <div className="w-8 h-8 rounded-full bg-surface-hover text-ink-strong border border-line flex items-center justify-center text-xs font-semibold overflow-hidden shrink-0">
                  {user?.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user?.firstName || 'User'} className="w-full h-full object-cover" />
                  ) : (
                    (user?.firstName?.[0] || 'L') + (user?.lastName?.[0] || '')
                  )}
                </div>
                <div className="text-right hidden sm:block">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block leading-tight">
                    {user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Landlord'}
                  </span>
                </div>
              </button>
            </div>

          </div>
        </header>

        {/* ─── SCROLLABLE MAIN CONTENT ─── */}
        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6 space-y-5 sm:space-y-6 overflow-y-auto pb-28 md:pb-8">

          {isLoading && properties.length === 0 && units.length === 0 && tickets.length === 0 ? (
            <DashboardSkeleton />
          ) : (
            // On wide screens the overview fills the window exactly (minus the top bar and page padding) and its lists scroll inside.
            <div key={activeView} className={`view-enter space-y-5 sm:space-y-6 ${activeView === 'overview' ? 'min-[1440px]:flex min-[1440px]:h-[calc(100dvh-7.75rem)] min-[1440px]:min-h-[36rem] min-[1440px]:flex-col' : ''}`}>
              {/* ═══════════════════════════════════════════ */}
              {/* ─── VIEW 1: OVERVIEW (informational only) ─── */}
              {/* ═══════════════════════════════════════════ */}
              {activeView === 'overview' && (
                <>
                  {/* Broadcast Banner (dismissible) */}
                  {announcement && !broadcastDismissed && (
                    <div className="card relative p-4 sm:p-5 flex items-start gap-3">
                      <Megaphone className="w-5 h-5 text-ink-muted shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-0.5">
                        <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">{announcement.subject}</h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{announcement.body}</p>
                      </div>
                      <button onClick={() => setBroadcastDismissed(true)} className="btn btn-ghost btn-icon shrink-0" aria-label="Dismiss announcement">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Rent to collect: a side column on wide screens, below the rest otherwise */}
                  <div className="grid grid-cols-1 gap-4 min-[1440px]:min-h-0 min-[1440px]:flex-1 min-[1440px]:grid-cols-[minmax(0,1fr)_20rem] min-[1440px]:grid-rows-[minmax(0,1fr)]">
                  <div className="flex min-h-0 min-w-0 flex-col gap-4">
                  <DashboardHeading action={(
                    <button type="button" onClick={() => handleViewChange('reports')} className="btn btn-secondary btn-sm min-h-9 shrink-0">
                      <FileCheck className="h-4 w-4" aria-hidden="true" /> View reports
                    </button>
                  )} />
                  {/* KPI Stat Cards (informational — link to sidebar pages) */}
                  <KpiMetricsSection
                    units={units}
                    tickets={tickets}
                    payments={payments}
                    documents={documents}
                    onNavigate={handleViewChange}
                  />


                  {/* Recent Tickets Preview & Quick Actions */}
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2 min-[1440px]:grid-rows-[minmax(0,1fr)]">
                    <div className="card flex min-h-0 flex-col overflow-hidden">
                      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800/80">
                        <h2 className="title-card flex items-center gap-2">
                          <Wrench className="w-4 h-4 text-indigo-500" /> Recent Maintenance Requests
                        </h2>
                        <button onClick={() => handleViewChange('tickets')} className="btn-link shrink-0 whitespace-nowrap text-xs">
                          View All <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="min-h-0 flex-1 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/60">
                        {tickets.slice(0, 8).map((t) => (
                          <div key={t.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs tabular-nums text-ink-muted">{shortRef(t.id)}</span>
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{t.propertyName} &bull; <span className="whitespace-nowrap">{t.unitLabel}</span></p>
                            </div>
                            <span className="flex shrink-0 items-center gap-1.5 text-xs text-ink-muted">
                              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${t.status === 'resolved' ? 'bg-[var(--success-ink)]' : t.status === 'in_progress' ? 'bg-brand' : 'bg-[var(--warning-ink)]'}`} />
                              {humanize(t.status)}
                            </span>
                          </div>
                        ))}
                        {tickets.length === 0 && (
                          <div className="px-5 py-8 text-center text-xs text-slate-400 font-mono">No recent requests found.</div>
                        )}
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="card flex min-h-0 flex-col overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/80">
                        <h2 className="title-card">Quick Actions</h2>
                      </div>
                      <div className="flex min-h-0 flex-1 flex-col divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/60">
                        {QUICK_ACTIONS.map(({ view, icon: Icon, tint, title, text }) => (
                          <button key={view} onClick={() => handleViewChange(view)} className="flex w-full flex-1 items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/40">
                            <div className={`rounded-xl p-2 ${tint}`}><Icon className="h-4 w-4" /></div>
                            <div>
                              <span className="block text-xs font-bold text-slate-900 dark:text-white">{title}</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">{text}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  </div>
                  <RentDuePanel payments={payments} onPaymentsChange={setPayments} onViewAll={() => handleViewChange('payments')} />
                  </div>
                </>
              )}

              {/* ═════════════════════════════════════════ */}
              {/* ─── VIEW 2: ANNOUNCEMENTS PAGE (dedicated) */}
              {/* ═════════════════════════════════════════ */}
              {activeView === 'announcements' && (
                <AnnouncementsTab
                  announcements={announcements}
                  onOpenNewAnnouncement={() => setIsNewAnnouncementOpen(true)}
                  onDeleteAnnouncement={handleDeleteAnnouncement}
                />
              )}

              {/* ═════════════════════════════════════════ */}
              {/* ─── VIEW 3: PROPERTIES & UNITS (full CRUD) */}
              {/* ═════════════════════════════════════════ */}
              {activeView === 'units' && (
                <div className="space-y-5">
                  {/* Page Header with Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="title-page">Properties & Units</h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Manage your real estate portfolio — {units.length} total units across {properties.length} properties.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => { setAddPropPreselectedPropertyId(null); setAddPropUnitTab('property'); setIsAddPropUnitOpen(true); }}
                        className="btn btn-secondary"
                      >
                        <Building2 className="w-4 h-4 text-indigo-500" /> + Add Property / Unit
                      </button>
                      <button
                        onClick={() => handleOpenAddTenant()}
                        className="btn btn-primary"
                      >
                        <UserPlus className="w-4 h-4" /> + Add Tenant
                      </button>
                    </div>
                  </div>

                  {/* Sub-view Segmented Switcher */}
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div className="segmented">
                      <button
                        onClick={() => setPropSubTab('properties')}
                        className={`tab ${propSubTab === 'properties' ? 'is-active' : ''}`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Properties ({properties.length})
                      </button>
                      <button
                        onClick={() => setPropSubTab('units')}
                        className={`tab ${propSubTab === 'units' ? 'is-active' : ''}`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        All Units ({units.length})
                      </button>
                    </div>

                    {propSubTab === 'units' && (
                      <div className="flex items-center gap-3">
                        <div className="relative w-64">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search units…"
                            className="input input-sm w-full pl-9 pr-3"
                          />
                        </div>
                        <select
                          value={filterStatus}
                          onChange={(e) => setFilterStatus(e.target.value)}
                          className="input input-sm"
                        >
                          <option value="all">All status</option>
                          <option value="vacant">Vacant ({vacantCount})</option>
                          <option value="occupied">Occupied ({occupiedCount})</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {/* ─── TAB 1: PROPERTIES GRID ─── */}
                  {propSubTab === 'properties' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                      {properties.map((p) => {
                        const propUnits = units.filter((u) => u.propertyId === p.id || u.property === p.id);
                        const occupiedUnits = propUnits.filter((u) => u.status === 'occupied').length;
                        const occRate = propUnits.length > 0 ? Math.round((occupiedUnits / propUnits.length) * 100) : (p.occupancyRate || 0);
                        return (
                          <div
                            key={p.id}
                            className="card overflow-hidden hover:border-indigo-400 dark:hover:border-slate-700 transition-all flex flex-col justify-between group"
                          >
                            <div>
                              {/* Property Image & Badge Header */}
                              <div className="h-32 bg-slate-900 relative overflow-hidden flex items-center justify-center">
                                <img
                                  src={p.image || '/images/property-1.jpg'}
                                  alt={p.name}
                                  className="w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform duration-500"
                                  onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=600&q=80'; }}
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
                                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                                  <span className="px-2.5 py-1 rounded-full text-xs font-bold font-mono uppercase tracking-wider bg-indigo-600/90 text-white backdrop-blur-md shadow-sm">
                                    {p.category || 'Residential'}
                                  </span>
                                  {p.featured && (
                                    <span className="badge badge-warning font-mono text-white">
                                      Featured
                                    </span>
                                  )}
                                </div>

                                {/* View / Change photo / Delete actions */}
                                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setViewingPropertyId(p.id); }}
                                    title="View property"
                                    aria-label={`View ${p.name}`}
                                    className="btn btn-overlay btn-icon"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); chooseNewPropertyImage(p.id); }}
                                    disabled={imageUploadingId === p.id}
                                    title="Change photo"
                                    aria-label={`Change photo for ${p.name}`}
                                    className="btn btn-overlay btn-icon"
                                  >
                                    <Camera className={`w-3.5 h-3.5 ${imageUploadingId === p.id ? 'animate-pulse' : ''}`} />
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPropertyForDelete(p);
                                    }}
                                    title="Delete Property"
                                    className="btn btn-overlay btn-icon"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="absolute bottom-3 left-3 right-3">
                                  <h3 className="text-base font-bold font-grotesk text-white truncate drop-shadow-sm">
                                    {p.name}
                                  </h3>
                                  <p className="text-xs text-slate-300 flex items-center gap-1 mt-0.5 truncate">
                                    <MapPin className="w-3 h-3 text-indigo-400 shrink-0" /> {p.address}, {p.city}
                                  </p>
                                </div>
                              </div>

                              {/* Stats Metrics Matrix */}
                              <div className="p-4 space-y-3">
                                <div className="grid grid-cols-3 gap-2 text-center">
                                  <div className="card-inset p-2.5">
                                    <span className="text-xs font-mono text-slate-500 block">Units</span>
                                    <span className="text-sm font-extrabold font-grotesk text-slate-900 dark:text-white">{propUnits.length}</span>
                                  </div>
                                  <div className="card-inset p-2.5">
                                    <span className="text-xs font-mono text-slate-500 block">Occupied</span>
                                    <span className="text-sm font-extrabold font-grotesk text-emerald-600 dark:text-emerald-400">{occupiedUnits}</span>
                                  </div>
                                  <div className="card-inset p-2.5">
                                    <span className="text-xs font-mono text-slate-500 block">Occupancy</span>
                                    <span className="text-sm font-extrabold font-grotesk text-indigo-600 dark:text-indigo-400">{occRate}%</span>
                                  </div>
                                </div>

                                {/* Occupancy Progress Bar */}
                                <div className="space-y-1">
                                  <div className="flex justify-between text-xs font-mono text-slate-500">
                                    <span>Occupancy status</span>
                                    <span className="font-bold text-slate-700 dark:text-slate-300">{occupiedUnits} / {propUnits.length} Units</span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
                                      style={{ width: `${occRate}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Footer Actions */}
                            {/* Delete lives in the photo's icon row; the footer keeps the everyday actions. */}
                            <div className="p-4 pt-3 flex items-center justify-end gap-2 border-t border-line mt-2">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => setViewingPropertyId(p.id)}
                                  className="btn btn-secondary btn-sm"
                                >
                                  <Eye className="w-3.5 h-3.5" /> View
                                </button>
                                <button
                                  onClick={() => {
                                    setAddPropPreselectedPropertyId(p.id);
                                    setAddPropUnitTab('unit');
                                    setIsAddPropUnitOpen(true);
                                  }}
                                  className="btn btn-primary btn-sm"
                                >
                                  <Layers className="w-3.5 h-3.5" /> + Add Unit
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* ─── TAB 2: ALL UNITS GRID ─── */}
                  {propSubTab === 'units' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredUnits.map((u) => {
                        const isVacant = u.status === 'vacant';
                        return (
                          <div key={u.id} className="card p-5 hover:border-indigo-400 dark:hover:border-slate-700 transition-all flex flex-col justify-between space-y-4">
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{u.propertyName}</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider font-mono ${isVacant ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'}`}>
                                  {u.status}
                                </span>
                              </div>
                              <h3 className="title-section mb-1">{u.label}</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{u.bedrooms} Bed &bull; {u.bathrooms} Bath &bull; {u.sqft} sqft</p>
                            </div>
                            <div className="card-inset p-3 text-xs font-mono">
                              <div className="flex justify-between mb-1"><span className="text-slate-500">Rent:</span><span className="font-bold text-slate-900 dark:text-white">₱{Number(u.monthlyRent || 0).toLocaleString('en-PH')}/mo</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Occupant:</span><span className={isVacant ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-900 dark:text-slate-200 font-semibold'}>{isVacant ? 'None (Vacant)' : u.tenantName}</span></div>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                              <button onClick={() => setSelectedUnitForDetail(u)} className="btn btn-secondary btn-sm">
                                Details <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                              {isVacant && (
                                <button onClick={() => handleOpenAddTenant(u.propertyId, u.id)} className="btn btn-primary btn-sm">
                                  <UserPlus className="w-3.5 h-3.5" /> Add tenant
                                </button>
                              )}
                            </div>
                            {isVacant && (
                              <button onClick={() => setListingUnit(u)} className="btn btn-secondary btn-sm">
                                <Globe className="w-3.5 h-3.5" /> {u.listing?.published ? 'Listed publicly. Edit' : 'List publicly'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {filteredUnits.length === 0 && (
                        <div className="card-inset col-span-full p-8 text-center text-xs font-mono text-slate-400">
                          No units matching search criteria.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ═══════════════════════════════════════ */}
              {/* ─── VIEW 4: TENANTS DIRECTORY (full CRUD) */}
              {/* ═══════════════════════════════════════ */}
              {activeView === 'tenants' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="title-page">Tenants Directory</h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Manage tenant profiles, active leases, and pre-added occupants.</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={() => handleOpenAddTenant()} className="btn btn-primary">
                        <UserPlus className="w-4 h-4" /> + Add Tenant
                      </button>
                    </div>
                  </div>

                  {/* Search & Filter */}
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search tenants…"
                        className="input w-full pl-9 pr-3"
                      />
                    </div>
                    <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
                      className="input">
                      <option value="all">All tenants</option>
                      <option value="occupied">Active Leases</option>
                      <option value="pre_added">Pre-added / Unassigned</option>
                    </select>
                  </div>

                  {tenants.some((tenant) => tenant.approvalStatus === 'pending') && (
                    <section className="space-y-3 rounded-2xl border border-amber-300/70 bg-amber-50/70 p-4 dark:border-amber-900/70 dark:bg-amber-950/20">
                      <div><h2 className="title-card text-amber-900 dark:text-amber-200">Tenant requests awaiting approval</h2><p className="text-xs text-amber-800/80 dark:text-amber-300/80">Approved residents receive their sign-in credentials by email.</p></div>
                      {tenants.filter((tenant) => tenant.approvalStatus === 'pending').map((tenant) => <div key={tenant.id || tenant._id} className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900 dark:bg-surface"><div><p className="text-sm font-semibold">{tenant.name}</p><p className="text-xs text-slate-500">{tenant.email} · {tenant.propertyName} · {tenant.unitLabel}</p><p className="text-xs text-slate-500">₱{Number(tenant.monthlyRent || 0).toLocaleString('en-PH')}/month</p></div><div className="flex gap-2"><button disabled={reviewingTenantId === (tenant.id || tenant._id)} onClick={() => handleReviewTenantApproval(tenant, 'approve')} className="btn btn-primary btn-sm">Approve & invite</button><button disabled={reviewingTenantId === (tenant.id || tenant._id)} onClick={() => handleReviewTenantApproval(tenant, 'reject')} className="btn btn-danger-soft btn-sm">Decline</button></div></div>)}
                    </section>
                  )}

                  {/* Tenants Table */}
                  <div className="card divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                    {filteredTenants.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 font-mono">No tenants match the search filter.</div>
                    ) : (
                      filteredTenants.map((t, idx) => {
                        const duration = t.leaseType === 'indefinite' ? 'Indefinite' : getLeaseDuration(t.leaseStart, t.leaseEnd);
                        const expiration = getLeaseExpirationInfo(t.leaseEnd);
                        const isAssigned = Boolean(t.unitId && t.unitId !== 'pre_add_unassigned');

                        return (
                          <div key={t.id || t._id || `tenant-${idx}`} className="p-4 sm:p-5 flex flex-col gap-4 xl:grid xl:grid-cols-[18.5rem_minmax(0,1fr)_8.5rem] xl:gap-6 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors">
                            {/* Tenant Identity */}
                            <div className="min-w-0 space-y-1 break-words">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <h3 className="title-card">{t.name}</h3>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase font-mono ${t.approvalStatus === 'pending'
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                    : t.approvalStatus === 'rejected'
                                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                                      : isAssigned
                                    ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                  }`}>
                                  {t.approvalStatus === 'pending' ? 'Awaiting Approval' : t.approvalStatus === 'rejected' ? 'Request Declined' : isAssigned ? 'Active Lease' : 'Unassigned'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">{t.email} {t.phone ? `• ${t.phone}` : ''}</p>
                              {t.emergencyContact?.name && <p className="text-xs text-slate-500 dark:text-slate-400">Emergency: {t.emergencyContact.name}{t.emergencyContact.relationship ? ` (${t.emergencyContact.relationship})` : ''} • <span className="font-mono">{t.emergencyContact.phone}</span></p>}
                            </div>

                            {/* Property, Unit, Rent, Duration, Expiration Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-[1.3fr_1fr_1.1fr_1fr] gap-4 text-xs font-mono items-start">
                              {/* Property & Unit */}
                              <div>
                                <span className="text-slate-400 block text-xs uppercase tracking-wider font-semibold mb-0.5">Property & Unit</span>
                                {isAssigned ? (
                                  <div className="flex flex-col">
                                    <strong className="text-slate-900 dark:text-white flex items-center gap-1 truncate font-sans text-xs">
                                      <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                      {t.propertyName || 'Property'}
                                    </strong>
                                    <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1 text-xs">
                                      <Home className="w-3 h-3 text-slate-400 shrink-0" />
                                      {t.unitLabel || 'Unit'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400 text-xs italic font-sans font-medium">Unassigned</span>
                                )}
                              </div>

                              {/* Rent */}
                              <div>
                                <span className="text-slate-400 block text-xs uppercase tracking-wider font-semibold mb-0.5">Rent</span>
                                {t.monthlyRent > 0 ? (
                                  <strong className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">₱{Number(t.monthlyRent || 0).toLocaleString('en-PH')}/mo</strong>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </div>

                              {/* Lease Duration */}
                              <div>
                                <span className="text-slate-400 block text-xs uppercase tracking-wider font-semibold mb-0.5">Lease Duration</span>
                                {duration ? (
                                  <div className="flex items-center gap-1 text-slate-800 dark:text-slate-200">
                                    <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                    <strong>{duration}</strong>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">No active term</span>
                                )}
                              </div>

                              {/* Expiration Date & Status */}
                              <div>
                                <span className="text-slate-400 block text-xs uppercase tracking-wider font-semibold mb-0.5">Expiration</span>
                                {expiration ? (
                                  <div className="space-y-1">
                                    <strong className="text-slate-900 dark:text-slate-100 block">{expiration.formattedDate}</strong>
                                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold font-mono ${expiration.statusClass}`}>
                                      {expiration.badgeText}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">{t.leaseType === 'indefinite' ? 'No fixed expiration' : '—'}</span>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-2 xl:justify-self-end xl:self-center pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                              {t.approvalStatus !== 'pending' && <button
                                onClick={() => setAssigningTenant(t)}
                                className={`btn btn-sm ${!isAssigned ? 'btn-primary' : 'btn-secondary'}`}
                              >
                                <Key className="w-3.5 h-3.5" />
                                <span>{!isAssigned ? 'Assign Unit' : 'Manage Lease'}</span>
                              </button>}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* ═══════════════════════════════════════════ */}
              {/* ─── VIEW 5: MAINTENANCE QUEUE (full CRUD) ─── */}
              {/* ═══════════════════════════════════════════ */}
              {activeView === 'tickets' && (
                <TicketsTab
                  tickets={tickets}
                  searchQuery={searchQuery}
                  onOpenNewTicket={() => setIsNewTicketOpen(true)}
                  onUpdateStatus={handleUpdateTicketStatus}
                  onDeleteTicket={handleDeleteTicket}
                  onAssignTechnician={handleAssignTechnician}
                />
              )}

              {/* ═════════════════════════════════════ */}
              {/* ─── VIEW 6: RENT ROLL (full CRUD) ───── */}
              {/* ═════════════════════════════════════ */}
              {activeView === 'payments' && (
                <LandlordPaymentsPage payments={payments} searchQuery={searchQuery} />
              )}

              {/* ─── VIEW 7: DOCUMENTS & VERIFICATION ─── */}
              {activeView === 'land' && <LandTab />}
              {activeView === 'listings' && <ListingsTab onNavigate={onNavigate} onHomeSaved={(unitId, listing) => setUnits((list) => list.map((unit) => (unit.id === unitId ? { ...unit, listing } : unit)))} />}

              {activeView === 'reports' && <ReportsTab properties={properties} />}

              {activeView === 'documents' && (
                <LandlordDocumentsTab
                  properties={properties}
                  units={units}
                  tenants={tenants}
                  documents={documents}
                  landlordName={[user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || ''}
                  onUpdateDocumentStatus={handleUpdateDocumentStatus}
                />
              )}

              {/* ─── VIEW 8: LANDLORD SETTINGS ─── */}
              {activeView === 'settings' && (
                <LandlordSettingsTab
                  properties={properties}
                  units={units}
                  tenants={tenants}
                />
              )}

              {/* ─── VIEW 9: LEASE EXTENSIONS ─── */}
              {activeView === 'lease-extensions' && (
                <LeaseExtensionsTab />
              )}
              {activeView === 'eviction-notices' && (
                <EvictionNoticesTab />
              )}
              {activeView === 'staff' && <StaffManagementTab />}
              {activeView === 'inventory' && <InventoryTab />}
              {activeView === 'messages' && <WorkspaceMessagesTab />}
              {activeView === 'guests' && <StayBookings mode="host" onNavigate={onNavigate} />}
            </div>
          )}

        </main>
      </div>

      {/* ─── TOAST NOTIFICATION ─── */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white border border-indigo-500/40 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold font-grotesk">{toastNotification}</span>
        </div>
      )}

      {/* ─── RIGHT SIDEBAR: NOTIFICATIONS ─── */}
      <RightNotificationSidebar isOpen={isNotificationOpen} onClose={() => setIsNotificationOpen(false)} />

      {/* ─── MODALS ─── */}
      <CommandPaletteModal isOpen={isCommandPaletteOpen} onClose={() => setIsCommandPaletteOpen(false)} properties={properties} units={units} tenants={tenants} tickets={tickets} onSelectResult={handleCommandPaletteSelect} />
      <AddTenantModal
        isOpen={isAddTenantOpen}
        onClose={() => setIsAddTenantOpen(false)}
        properties={properties}
        units={units}
        tenants={tenants}
        initialPropertyId={addTenantPropertyId}
        initialUnitId={addTenantUnitId}
        onTenantAdded={handleTenantAdded}
        onTenantAssigned={handleTenantAssigned}
      />
      <UnitDetailModal isOpen={Boolean(selectedUnitForDetail)} unit={selectedUnitForDetail} property={properties.find((p) => p.id === selectedUnitForDetail?.propertyId)} onClose={() => setSelectedUnitForDetail(null)} onAddTenant={handleOpenAddTenant} />
      {listingUnit && (
        <HomeListingForm
          unit={listingUnit} onClose={() => setListingUnit(null)}
          onSaved={(listing) => {
            setUnits((list) => list.map((unit) => (unit.id === listingUnit.id ? { ...unit, listing } : unit)));
            setToastNotification(listing.published ? 'Your home is listed.' : 'Saved. This home is not public.');
            setListingUnit(null);
          }}
        />
      )}
      <NewTicketModal isOpen={isNewTicketOpen} onClose={() => setIsNewTicketOpen(false)} properties={properties} units={units} onTicketCreated={handleTicketCreated} />
      <NewAnnouncementModal isOpen={isNewAnnouncementOpen} onClose={() => setIsNewAnnouncementOpen(false)} onAnnouncementCreated={handleAnnouncementCreated} />

      {/* Add Property / Unit Modal */}
      <AddPropertyOrUnitModal
        isOpen={isAddPropUnitOpen}
        onClose={() => setIsAddPropUnitOpen(false)}
        initialTab={addPropUnitTab}
        properties={properties}
        initialPropertyId={addPropPreselectedPropertyId}
        defaultTimezone={user?.timezone || 'Asia/Manila'}
        onPropertyCreated={handleDashboardPropertyCreated}
        onUnitCreated={handleDashboardUnitCreated}
      />

      {/* Hidden picker for property cover photos */}
      <input ref={propertyImageInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePropertyImageSelected} />

      {viewingPropertyId && (
        <PropertyDetailsModal
          property={properties.find((p) => String(p.id) === String(viewingPropertyId))}
          units={units}
          tenants={tenants}
          onClose={() => setViewingPropertyId(null)}
          onChangeImage={() => chooseNewPropertyImage(viewingPropertyId)}
          onAddUnit={() => { setAddPropPreselectedPropertyId(viewingPropertyId); setAddPropUnitTab('unit'); setIsAddPropUnitOpen(true); setViewingPropertyId(null); }}
        />
      )}

      {/* Delete Property Modal */}
      <DeletePropertyModal
        isOpen={Boolean(selectedPropertyForDelete)}
        onClose={() => setSelectedPropertyForDelete(null)}
        property={selectedPropertyForDelete}
        units={units}
        onConfirmDelete={handleDeleteProperty}
      />

      {/* Assign Tenant Modal */}
      <AssignTenantModal
        isOpen={Boolean(assigningTenant)}
        onClose={() => setAssigningTenant(null)}
        tenant={assigningTenant}
        properties={properties}
        units={units}
        onTenantAssigned={handleTenantAssigned}
      />

      {/* Logout Confirmation Modal */}
      <ConfirmationModal
        isOpen={showLogoutConfirm}
        onClose={() => !isLoggingOut && setShowLogoutConfirm(false)}
        onConfirm={handleConfirmLogout}
        title="Log Out of JPTL?"
        description="Are you sure you want to log out of your landlord account? You will need to sign in again to access the portal."
        confirmText={isLoggingOut ? 'Logging out...' : 'Log Out'}
        cancelText="Cancel"
        variant="danger"
        loading={isLoggingOut}
        icon={LogOut}
      />

      {/* ─── MOBILE BOTTOM NAVIGATION BAR ─── */}
      <MobileNavBar
        items={[
          { key: 'overview', label: 'Dashboard', icon: LayoutDashboard },
          { key: 'units', label: 'Units', icon: Building2 },
          { key: 'tickets', label: 'Repairs', icon: Wrench, badge: pendingTickets || undefined },
          { key: 'payments', label: 'Rent Roll', icon: DollarSign },
        ]}
        activeKey={activeView}
        onSelect={handleViewChange}
        onOpenMore={() => setIsMobileNavOpen(true)}
      />

      {/* ─── MOBILE NAV DRAWER (MORE SHEET) ─── */}
      <MobileNavDrawer
        isOpen={isMobileNavOpen}
        onClose={() => setIsMobileNavOpen(false)}
        user={user}
        roleTitle="Landlord"
        guide="landlord"
        metaInfo="Property Admin"
        items={[
          { key: 'overview', label: 'Executive Dashboard', icon: LayoutDashboard },
          { key: 'land', label: 'Land', icon: LandPlot },
          { key: 'listings', label: 'Listings', icon: Globe },
          { key: 'units', label: 'Properties & Units', icon: Building2 },
          { key: 'tenants', label: 'Tenants Directory', icon: Users },
          { key: 'payments', label: 'Rent Roll & Financials', icon: DollarSign },
          { key: 'reports', label: 'Reports & Exports', icon: FileCheck },
          { key: 'tickets', label: 'Maintenance Pipeline', icon: Wrench, badge: pendingTickets || undefined },
          { key: 'announcements', label: 'Announcements Broadcast', icon: Megaphone },
          { key: 'documents', label: 'Documents & Verification', icon: FileCheck, badge: documents.filter((d) => d.status === 'Pending Review').length || undefined },
          { key: 'lease-extensions', label: 'Lease Extensions', icon: CalendarClock },
          { key: 'eviction-notices', label: 'Eviction Notices', icon: ShieldAlert },
          { key: 'inventory', label: 'Unit Inventory', icon: FileCheck },
          { key: 'guests', label: 'Guests (Quick Stays)', icon: CalendarClock },
          { key: 'staff', label: 'Staff', icon: Users },
          { key: 'settings', label: 'Console Settings', icon: Settings },
        ]}
        activeKey={activeView}
        onSelect={handleViewChange}
        onLogout={handleLogout}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      <LandlordAskWidget onNavigate={onNavigate} />
      {activeView !== 'messages' && <FloatingWorkspaceMessages />}

    </div>
  );
};
