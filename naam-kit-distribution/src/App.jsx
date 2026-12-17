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
import ReportsView from './components/reports/ReportsView';
import SettingsView from './components/settings/SettingsView';
import VerificationAuditDrawer from './components/distribution/VerificationAuditDrawer';
import VerificationCertificateModal from './components/reports/VerificationCertificateModal';
import ToastContainer from './components/common/ToastContainer';

function AppShellRouter() {
  const { isAuthenticated, currentUser, activeView } = useApp();

  const resolvedView = useMemo(() => {
    const role = currentUser?.role || 'Admin';

    // Enforce RBAC view boundaries on direct navigation or role switches
    const adminOnlyViews = new Set([
      'dashboard',
      'distribution',
      'inventory',
      'fleet',
      'users',
      'reports',
    ]);

    if (role !== 'Admin' && adminOnlyViews.has(activeView)) {
      if (role === 'Beneficiary') return 'beneficiary-portal';
      return 'mobile-simulator';
    }

    if (
      role === 'Beneficiary' &&
      (activeView === 'live-map' || activeView === 'mobile-simulator')
    ) {
      return 'beneficiary-portal';
    }

    return activeView;
  }, [currentUser?.role, activeView]);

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
      case 'beneficiary-portal':
        return <BeneficiaryPortalView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return currentUser.role === 'Admin' ? (
          <DashboardView />
        ) : currentUser.role === 'Beneficiary' ? (
          <BeneficiaryPortalView />
        ) : (
          <MobileSimulatorView />
        );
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