import React, { useState, useEffect, useCallback, Component, lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { DialogProvider } from './context/DialogContext';
import { notificationApi, systemApi } from './services/api';
import { DashboardSkeleton, TenantPortalSkeleton } from './components/ui/SkeletonLoader';
import { MARKET_PATH, dashboardFor, homeFor } from './utils/roles';
import { HostVerificationGate } from './components/common/HostVerificationGate';
import { EmailVerificationBanner } from './components/common/EmailVerificationBanner';

// Dynamic route-level code splitting via React.lazy
const StaysPage = lazy(() => import('./pages/StaysPage').then(m => ({ default: m.StaysPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));
const SignUpPage = lazy(() => import('./pages/SignUpPage').then(m => ({ default: m.SignUpPage })));
const OnboardingPage = lazy(() => import('./pages/OnboardingPage').then(m => ({ default: m.OnboardingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const StaffPortalPage = lazy(() => import('./pages/StaffPortalPage').then(m => ({ default: m.StaffPortalPage })));
const ListingsPage = lazy(() => import('./pages/ListingsPage').then(m => ({ default: m.ListingsPage })));
const ListingPage = lazy(() => import('./pages/ListingPage').then(m => ({ default: m.ListingPage })));
const HomesPage = lazy(() => import('./pages/HomesPage').then(m => ({ default: m.HomesPage })));
const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
const InquiryPage = lazy(() => import('./pages/InquiryPage').then(m => ({ default: m.InquiryPage })));
const DownloadPage = lazy(() => import('./pages/DownloadPage').then(m => ({ default: m.DownloadPage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then(m => ({ default: m.LegalPage })));
const CompanyPortalPage = lazy(() => import('./pages/CompanyPortalPage').then(m => ({ default: m.CompanyPortalPage })));
const TenantPortalPage = lazy(() => import('./pages/TenantPortalPage').then(m => ({ default: m.TenantPortalPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage').then(m => ({ default: m.VerifyEmailPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const MarketPage = lazy(() => import('./pages/MarketPage').then(m => ({ default: m.MarketPage })));

// Local-only account switcher (/preview and the "Switch account" button). Only with `npm run dev:preview`,
// which runs Vite in the "devpreview" mode; plain `npm run dev` and production builds never include it.
const DevPreviewPage = import.meta.env.DEV && import.meta.env.MODE === 'devpreview' ? lazy(() => import('./pages/DevPreviewPage')) : null;
/* ─────────────────────────────────────────────
   Service Worker + Push Notification Registration
───────────────────────────────────────────── */
async function registerPushNotifications() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  try {
    // Register the service worker and check for updates immediately
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    try { await registration.update(); } catch (_) {}

    // Request permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return;

    // Get VAPID public key from server
    const keyRes = await notificationApi.getVapidKey();
    const vapidPublicKey = keyRes?.publicKey;
    if (!vapidPublicKey) return;

    // Convert VAPID key to Uint8Array
    const urlB64ToUint8Array = (base64String) => {
      const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
      const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
      const rawData = window.atob(base64);
      return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
    };

    // Subscribe to push
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlB64ToUint8Array(vapidPublicKey),
    });

    // Send subscription to backend
    await notificationApi.subscribePush(subscription.toJSON());
  } catch (err) {
    // Non-fatal — push is optional enhancement
    console.warn('Push notification registration failed:', err.message);
  }
}

/* ─────────────────────────────────────────────
   Error Boundary
───────────────────────────────────────────── */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-white p-8 flex flex-col items-center justify-center space-y-4">
          <div className="p-6 max-w-xl w-full bg-slate-900 border border-rose-500/30 rounded-2xl space-y-3">
            <h2 className="title-section text-rose-400">⚠️ Runtime UI Error Detected</h2>
            <p className="text-xs text-slate-300 font-mono leading-relaxed">
              {this.state.error?.toString()}
            </p>
            <pre className="p-3 rounded-xl bg-black text-xs text-rose-300 font-mono overflow-x-auto max-h-48">
              {this.state.error?.stack}
            </pre>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.href = '/dashboard';
              }}
              className="btn btn-brand"
            >
              Reload Dashboard View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ─────────────────────────────────────────────
   Auth loading spinner
   Shown while AuthContext validates the saved
   sessionStorage token with GET /auth/me.
───────────────────────────────────────────── */
function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-app flex items-center justify-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 rounded-full border-[3px] border-line border-t-cta-fill animate-spin" />
        <p className="text-sm text-ink-muted">Restoring session…</p>
      </div>
    </div>
  );
}

export const isStaysRoute = (path) => Boolean(path && path.toLowerCase().split('?')[0].replace(/\/$/, '') === '/stays');

export const isTenantRoute = (path) => {
  if (!path) return false;
  const p = path.toLowerCase().split('?')[0].replace(/\/$/, '');
  return p.startsWith('/tenant') || p === '/tenant' || p.startsWith('/tenant-') || p.startsWith('/tenant/');
};

export const isLandlordRoute = (path) => {
  if (!path) return false;
  const p = path.toLowerCase().split('?')[0].replace(/\/$/, '');
  return p.startsWith('/dashboard') || p === '/dashboard' || p.startsWith('/dashboard-') || p.startsWith('/dashboard/') ||
         p.startsWith('/landlord') || p === '/landlord' || p.startsWith('/landlord-') || p.startsWith('/landlord/');
};

export const isStaffRoute = (path) => Boolean(path && path.toLowerCase().split('?')[0].replace(/\/$/, '') === '/staff');

/** Open to everyone, signed in or not. */
const isOpenPage = (path) => /^\/(land|homes|inquiry|privacy|terms|download|verify-email)(\/|$)/.test(path);

export const isCompanyRoute = (path) => Boolean(path && path.toLowerCase().split('?')[0].replace(/\/$/, '') === '/company');

// The Market is public: guests browse it, tenants and landlords land on it after signing in.
export const isMarketRoute = (path) => Boolean(path && path.toLowerCase().split('?')[0].replace(/\/$/, '') === MARKET_PATH);

function RouteLoadingFallback({ currentPath }) {
  if (isTenantRoute(currentPath)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-surface-sunken text-slate-900 dark:text-slate-100 p-4 sm:p-8 max-w-7xl mx-auto">
        <TenantPortalSkeleton />
      </div>
    );
  }
  if (isLandlordRoute(currentPath)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-surface-sunken text-slate-900 dark:text-slate-100 p-4 sm:p-8 max-w-7xl mx-auto">
        <DashboardSkeleton />
      </div>
    );
  }
  return <AuthLoadingScreen />;
}

/* ─────────────────────────────────────────────
   Main router — auth-aware, role-aware
───────────────────────────────────────────── */
function AppRouter() {
  const { user, loading, isAuthenticated } = useAuth();
  const [currentPath, setCurrentPath] = useState(window.location.pathname);
  const [maintenanceState, setMaintenanceState] = useState(null);

  const navigate = useCallback((path) => {
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Check system status on mount & listen to maintenance events
  useEffect(() => {
    systemApi.getStatus()
      .then((data) => {
        if (data?.maintenance) {
          setMaintenanceState(data.message || 'Platform is currently undergoing scheduled maintenance.');
        }
      })
      .catch(() => {});

    const handleMaintenance = (e) => {
      setMaintenanceState(e.detail?.message || 'Platform is currently undergoing scheduled maintenance.');
    };
    window.addEventListener('jptl-maintenance-active', handleMaintenance);
    return () => window.removeEventListener('jptl-maintenance-active', handleMaintenance);
  }, []);

  useEffect(() => {
    const handlePopState = () => setCurrentPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Register push notifications once when user is authenticated
  useEffect(() => {
    if (isAuthenticated && user) {
      registerPushNotifications();
    }
  }, [isAuthenticated, user?.id]);

  // Safe route guards in useEffect
  useEffect(() => {
    if (loading) return;
    if (DevPreviewPage && currentPath === '/preview') return; // local account switcher manages its own session
    if (isOpenPage(currentPath)) return;
    const role = user?.role;
    const isStaff = isStaffRoute(currentPath);

    if (!isAuthenticated) {
      const publicPaths = ['/login', '/tenant-login', '/', '/register', '/signup', '/forgot-password', MARKET_PATH];
      const isPublic =
        publicPaths.includes(currentPath) || currentPath.startsWith('/reset-password');
      const isProtected =
        isTenantRoute(currentPath) ||
        isLandlordRoute(currentPath) ||
        isCompanyRoute(currentPath) ||
        isStaysRoute(currentPath) ||
        currentPath.startsWith('/onboarding');
      if (!isPublic && isProtected) {
        window.history.replaceState({}, '', '/login');
        setCurrentPath('/login');
      }
      return;
    }

    // Authenticated: tenants and landlords start on the Market; staff and superadmin on their dashboards.
    if (currentPath === '/login' || currentPath === '/tenant-login' || currentPath === '/signup' || currentPath === '/') {
      const target = homeFor(role);
      window.history.replaceState({}, '', target);
      setCurrentPath(target);
      return;
    }

    // Every signed-in role can open the Market (what they can do there depends on the role).
    if (isMarketRoute(currentPath)) return;

    // Quick Stays is its own space for renters and hosts (any account that isn't staff or admin).
    if (isStaysRoute(currentPath)) {
      if (role === 'staff' || role === 'superadmin') {
        window.history.replaceState({}, '', homeFor(role));
        setCurrentPath(homeFor(role));
      }
      return;
    }

    // A host who hasn't finished setup (started from "List your property") can't open the
    // landlord pages yet: they go back to setup, where they can finish or cancel.
    if (role === 'landlord' && user?.hostingPending && isLandlordRoute(currentPath)) {
      window.history.replaceState({}, '', '/onboarding');
      setCurrentPath('/onboarding');
      return;
    }

    // Companies only have their portal (and the Market), and nobody else can open the portal.
    if ((role === 'business') !== isCompanyRoute(currentPath)) {
      window.history.replaceState({}, '', homeFor(role));
      setCurrentPath(homeFor(role));
      return;
    }

    if (role === 'tenant' && isLandlordRoute(currentPath)) {
      window.history.replaceState({}, '', '/tenant');
      setCurrentPath('/tenant');
      return;
    }

    if (role === 'staff' && !isStaff) {
      window.history.replaceState({}, '', '/staff');
      setCurrentPath('/staff');
      return;
    }

    if (role !== 'staff' && isStaff) {
      const target = dashboardFor(role);
      window.history.replaceState({}, '', target);
      setCurrentPath(target);
      return;
    }

    if ((role === 'landlord' || role === 'superadmin') && isTenantRoute(currentPath)) {
      window.history.replaceState({}, '', '/dashboard');
      setCurrentPath('/dashboard');
    }
  }, [loading, isAuthenticated, user?.role, user?.hostingPending, currentPath]);

  // If maintenance mode is active, display lockdown screen regardless of cached session
  if (maintenanceState) {
    return (
      <div className="min-h-screen bg-surface-sunken text-slate-100 flex flex-col items-center justify-center p-6 text-center select-none font-sans">
        <div className="p-8 max-w-md w-full bg-surface border border-amber-500/30 rounded-3xl space-y-5 shadow-2xl shadow-amber-500/10 backdrop-blur-xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20">
            <svg className="w-8 h-8 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div className="space-y-2">
            <span className="badge badge-warning">
              System Lockdown
            </span>
            <h1 className="text-xl font-extrabold font-grotesk tracking-tight text-white">
              Platform Maintenance Active
            </h1>
          </div>
          <p className="text-xs text-slate-400 font-mono leading-relaxed">
            {maintenanceState}
          </p>
          <div className="pt-2">
            <button
              onClick={() => window.location.reload()}
              className="btn btn-brand w-full"
            >
              Check Again / Retry Connection
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 1. Validating session
  if (loading) return <AuthLoadingScreen />;

  // 2. Authenticated user transitioning away from /login or /
  if (isAuthenticated && (currentPath === '/login' || currentPath === '/tenant-login' || currentPath === '/')) {
    return <AuthLoadingScreen />;
  }

  // 3. Unauthenticated user on protected route
  if (!isAuthenticated) {
    // /login and /tenant-login are both rendered below, in the same tree position, so
    // switching between them keeps one LoginPage mounted and its panels can animate.
    const protectedPrefixes = ['/dashboard', '/tenant', '/staff', '/company', '/onboarding', '/stays'];
    // '/tenant-login' starts with '/tenant' but is public.
    const isProtected = currentPath !== '/tenant-login' && protectedPrefixes.some(p => currentPath.startsWith(p));
    if (isProtected) {
      return <LoginPage onNavigate={navigate} />;
    }
  }

  // 4. Render matched route wrapped in Suspense for route code splitting
  return (
    <Suspense fallback={<RouteLoadingFallback currentPath={currentPath} />}>
      {isAuthenticated && !currentPath.startsWith('/verify-email') && (
        <EmailVerificationBanner onNavigate={navigate} />
      )}
      {DevPreviewPage && isAuthenticated && currentPath !== '/preview' && (
        <button
          type="button"
          onClick={() => navigate('/preview')}
          className="btn btn-secondary btn-sm fixed bottom-20 left-3 z-[80] md:bottom-4"
        >
          Switch account
        </button>
      )}
      {(() => {
        if (DevPreviewPage && currentPath === '/preview') return <DevPreviewPage onNavigate={navigate} />;
        if (currentPath === '/verify-email' || currentPath.startsWith('/verify-email')) return <VerifyEmailPage onNavigate={navigate} />;
        if (currentPath === '/land' || currentPath === '/land/') return <ListingsPage onNavigate={navigate} />;
        if (currentPath.startsWith('/land/')) return <ListingPage id={currentPath.split('/')[2]} onNavigate={navigate} />;
        if (currentPath === '/homes' || currentPath === '/homes/') return <HomesPage onNavigate={navigate} />;
        if (currentPath.startsWith('/homes/')) return <HomePage id={currentPath.split('/')[2]} onNavigate={navigate} />;
        if (currentPath.startsWith('/inquiry/')) return <InquiryPage inquiryKey={currentPath.split('/')[2]} onNavigate={navigate} />;
        if (currentPath === '/privacy' || currentPath === '/terms') return <LegalPage path={currentPath} onNavigate={navigate} />;
        if (currentPath === '/download' || currentPath === '/download/') return <DownloadPage onNavigate={navigate} />;
        if (currentPath === '/register') return <RegisterPage onNavigate={navigate} />;
        if (currentPath === '/onboarding' || currentPath.startsWith('/onboarding')) return <HostVerificationGate onNavigate={navigate}><OnboardingPage onNavigate={navigate} /></HostVerificationGate>;
        if (currentPath === '/signup') return <SignUpPage onNavigate={navigate} />;
        // One sign-in page for everyone; /tenant-login stays for links in old emails.
        if (currentPath === '/tenant-login') return <LoginPage onNavigate={navigate} />;
        if (currentPath === '/login') return <LoginPage onNavigate={navigate} />;
        if (currentPath === '/forgot-password' || currentPath.startsWith('/reset-password')) return <ForgotPasswordPage onNavigate={navigate} />;
        if (isTenantRoute(currentPath)) return <TenantPortalPage currentPath={currentPath} onNavigate={navigate} />;
        if (isCompanyRoute(currentPath)) return <CompanyPortalPage onNavigate={navigate} />;
        if (isStaffRoute(currentPath)) return <StaffPortalPage onNavigate={navigate} />;
        if (isLandlordRoute(currentPath)) return <HostVerificationGate onNavigate={navigate}><DashboardPage currentPath={currentPath} onNavigate={navigate} /></HostVerificationGate>;
        if (isMarketRoute(currentPath)) return <MarketPage onNavigate={navigate} />;
        if (isAuthenticated && isStaysRoute(currentPath)) return <StaysPage onNavigate={navigate} />;
        if (currentPath === '/') return <LandingPage onNavigate={navigate} />;
        return <NotFoundPage onNavigate={navigate} />;
      })()}
    </Suspense>
  );
}

/* ─────────────────────────────────────────────
   Root
───────────────────────────────────────────── */
function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <DialogProvider>
          <ErrorBoundary>
            <AppRouter />
          </ErrorBoundary>
        </DialogProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
