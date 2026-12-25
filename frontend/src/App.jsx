import React, { useMemo } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import SidebarLayout from './components/layout/SidebarLayout';
import LoginPage from './components/auth/LoginPage';
import DashboardView from './components/dashboard/DashboardView';
import LiveTrackingMapView from './components/map/LiveTrackingMapView';
import DistributionView from './components/distribution/DistributionView';
import MobileSimulatorView from './components/mobile/MobileSimulatorView';
import KitInventoryView from './components/inventory/KitInventoryView';
import FleetAndDriversView from './components/fleet/FleetAndDriversView';
import UserManagementView from './components/users/UserManagementView';
import BeneficiaryPortalView from './components/beneficiary/BeneficiaryPortalView';
import BeneficiaryListView from './components/beneficiary/BeneficiaryListView';
import ReceivedHistoryView from './components/history/ReceivedHistoryView';
import PlacesView from './components/places/PlacesView';
import ReportsView from './components/reports/ReportsView';
import SettingsView from './components/settings/SettingsView';
import VerificationAuditDrawer from './components/distribution/VerificationAuditDrawer';
import VerificationCertificateModal from './components/reports/VerificationCertificateModal';
import ToastContainer from './components/common/ToastContainer';

function AppShellRouter() {
  const { loading, serverDown, isAuthenticated, currentUser, activeView } = useApp();

  const resolvedView = useMemo(() => {
    const role = currentUser?.role || 'Admin';

    // Enforce RBAC view boundaries on direct navigation or role switches
    const adminOnlyViews = new Set([
      'dashboard',
      'distribution',
      'inventory',
      'fleet',
      'users',
      'places',
      'reports',
    ]);

    if (role !== 'Admin' && adminOnlyViews.has(activeView)) return 'mobile-simulator';
    if (role === 'Admin' && activeView === 'mobile-simulator') return 'dashboard';

    if (role !== 'NM Coordinator' && activeView === 'received-history') return role === 'Admin' ? 'dashboard' : 'mobile-simulator';

    return activeView;
  }, [currentUser?.role, activeView]);

  if (loading) {
    return (
      <div role="status" className="flex min-h-screen flex-col items-center justify-center gap-1 p-6 text-center text-sm text-slate-500">
        {serverDown ? (
          <>
            <p className="text-base font-bold text-slate-900">The server is not answering</p>
            <p>You are still logged in. This page tries again every 5 seconds and opens by itself.</p>
          </>
        ) : <p>Loading...</p>}
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return (
      <>
        <ToastContainer />
        <LoginPage />
      </>
    );
  }

  const renderActiveModule = () => {
    switch (resolvedView) {
      case 'dashboard':
        return <DashboardView />;
      case 'live-map':
        return <LiveTrackingMapView />;
      case 'distribution':
        return <DistributionView />;
      case 'mobile-simulator':
        return <MobileSimulatorView />;
      case 'inventory':
        return <KitInventoryView />;
      case 'fleet':
        return <FleetAndDriversView />;
      case 'users':
        return <UserManagementView />;
      case 'places':
        return <PlacesView />;
      case 'beneficiaries':
        return <BeneficiaryListView />;
      case 'received-history':
        return <ReceivedHistoryView />;
      case 'beneficiary-portal':
        return <BeneficiaryPortalView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return currentUser.role === 'Admin' ? <DashboardView /> : <MobileSimulatorView />;
    }
  };

  return (
    <>
      <ToastContainer />
      <SidebarLayout>{renderActiveModule()}</SidebarLayout>
      <VerificationAuditDrawer />
      <VerificationCertificateModal />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShellRouter />
    </AppProvider>
  );
}