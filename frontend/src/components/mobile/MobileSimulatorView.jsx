import React from 'react';
import { useApp } from '../../context/AppContext';
import DriverMobileView from './DriverMobileView';
import FieldExecutiveMobileView from './FieldExecutiveMobileView';

// Work screen for drivers and coordinators
export default function MobileSimulatorView() {
  const { currentUser } = useApp();
  return currentUser.role === 'Driver' ? <DriverMobileView /> : <FieldExecutiveMobileView />;
}
