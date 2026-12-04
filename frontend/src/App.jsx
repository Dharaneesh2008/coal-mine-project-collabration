import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MineProvider } from './contexts/MineContext';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import OverviewPage from './pages/OverviewPage';
import DigitalTwinPage from './pages/DigitalTwinPage';
import UsersPage from './pages/UsersPage';
import SensorsPage from './pages/SensorsPage';
import WorkersPage from './pages/WorkersPage';
import EquipmentPage from './pages/EquipmentPage';
import AlertsPage from './pages/AlertsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import HistoryPage from './pages/HistoryPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import HardwarePage from './pages/HardwarePage';
import SensorSimulatorPage from './pages/SensorSimulatorPage';
import MineAdminModulePage from './pages/MineAdminModulePage';
import SafetyOfficerModulePage from './pages/SafetyOfficerModulePage';
import MineSupervisorModulePage from './pages/MineSupervisorModulePage';
import ShiftRfidLogPage from './pages/ShiftRfidLogPage';
import { ROLES } from './utils/roleConfig';

function RoleHomePage() {
  const { user } = useAuth();
  if (user?.role === ROLES.MINE_ADMIN) return <MineAdminModulePage />;
  if (user?.role === ROLES.SAFETY_OFFICER) return <SafetyOfficerModulePage />;
  if (user?.role === ROLES.MINE_SUPERVISOR) return <MineSupervisorModulePage />;
  return <OverviewPage />;
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center text-[#0F172A] text-sm font-medium">
        Loading SMART MINE Digital Twin Monitor...
      </div>
    );
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function RoleRoute({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user?.role || !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function SimulatorAccessGuard({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== ROLES.SUPER_ADMIN) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <MineProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/sensor-simulator"
              element={
                <SimulatorAccessGuard>
                  <SensorSimulatorPage />
                </SimulatorAccessGuard>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<RoleHomePage />} />

              {/* Super Admin Exclusive Platform & Module Inspector Routes */}
              <Route
                path="digital-twin"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <DigitalTwinPage />
                  </RoleRoute>
                }
              />
              <Route
                path="users"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <UsersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="analytics"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <AnalyticsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SettingsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="admin-module"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <MineAdminModulePage />
                  </RoleRoute>
                }
              />
              <Route
                path="safety-module"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <SafetyOfficerModulePage />
                  </RoleRoute>
                }
              />
              <Route
                path="supervisor-module"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                    <MineSupervisorModulePage />
                  </RoleRoute>
                }
              />

              {/* Mine Administrator (+ Super Admin All Access) */}
              <Route
                path="workers"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.MINE_ADMIN]}>
                    <WorkersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="equipment"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.MINE_ADMIN]}>
                    <EquipmentPage />
                  </RoleRoute>
                }
              />
              <Route
                path="hardware"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.MINE_ADMIN]}>
                    <HardwarePage />
                  </RoleRoute>
                }
              />

              {/* Safety Officer (+ Super Admin All Access) */}
              <Route
                path="sensors"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.SAFETY_OFFICER]}>
                    <SensorsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="alerts"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.SAFETY_OFFICER]}>
                    <AlertsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="history"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.SAFETY_OFFICER]}>
                    <HistoryPage />
                  </RoleRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.SAFETY_OFFICER]}>
                    <ReportsPage />
                  </RoleRoute>
                }
              />

              {/* Mine Supervisor (+ Super Admin All Access) */}
              <Route
                path="shift-log"
                element={
                  <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.MINE_SUPERVISOR]}>
                    <ShiftRfidLogPage />
                  </RoleRoute>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MineProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
