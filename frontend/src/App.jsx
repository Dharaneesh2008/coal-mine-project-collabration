import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MineProvider } from './contexts/MineContext';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import SuperAdminDashboardPage from './pages/SuperAdminDashboardPage';
import OverviewPage from './pages/OverviewPage';
import DigitalTwinPage from './pages/DigitalTwinPage';
import ZonesPage from './pages/ZonesPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import AuditLogsPage from './pages/AuditLogsPage';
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
import WorkerPortalPage from './pages/WorkerPortalPage';
import IotEngineerDashboardPage from './pages/IotEngineerDashboardPage';
import ShiftRfidLogPage from './pages/ShiftRfidLogPage';
import AccessDeniedPage from './pages/AccessDeniedPage';
import { hasAnyPerm, hasPerm, isSuperAdminUser, isWorkerRole, ROLES } from './utils/roleConfig';

function RoleHomePage() {
  const { user } = useAuth();
  if (isSuperAdminUser(user)) return <SuperAdminDashboardPage />;
  if (isWorkerRole(user)) return <WorkerPortalPage />;
  if (user?.role === ROLES.MINE_MANAGER) return <OverviewPage />;
  if (user?.role === ROLES.SAFETY_OFFICER) return <SafetyOfficerModulePage />;
  if (user?.role === ROLES.MINE_SUPERVISOR) return <MineSupervisorModulePage />;
  if (user?.role === ROLES.IOT_ENGINEER) return <IotEngineerDashboardPage />;
  if (user?.role === ROLES.AUDITOR) return <OverviewPage />;
  if (hasPerm(user, 'dashboard', 'view')) return <OverviewPage />;
  return <AccessDeniedPage requiredPermission="dashboard:view" title="No Dashboard Access" />;
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F4F5] flex items-center justify-center text-[#09090B] text-sm font-medium">
        Loading SMART MINE Digital Twin Monitor...
      </div>
    );
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function PermissionRoute({ moduleKey, action = 'view', anyOf = null, allowWorker = false, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (isSuperAdminUser(user)) return children;

  if (isWorkerRole(user) && !allowWorker) {
    const explicitlyGranted = moduleKey
      ? user.customPermissions?.[moduleKey]?.[action] === true
      : false;
    if (!explicitlyGranted) {
      return <AccessDeniedPage requiredPermission={moduleKey ? `${moduleKey}:${action}` : 'authorized:module'} />;
    }
  }

  const allowed = anyOf
    ? hasAnyPerm(user, anyOf)
    : hasPerm(user, moduleKey, action);

  if (!allowed) {
    const label = anyOf
      ? anyOf.map(([m, a]) => `${m}:${a}`).join(' OR ')
      : `${moduleKey}:${action}`;
    return <AccessDeniedPage requiredPermission={label} />;
  }

  return children;
}

function SimulatorAccessGuard({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!hasPerm(user, 'settings', 'manage')) {
    return (
      <div className="min-h-screen bg-[#F4F4F5]">
        <AccessDeniedPage requiredPermission="settings:manage" title="Simulator Access Restricted" />
      </div>
    );
  }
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

              <Route
                path="overview"
                element={
                  <PermissionRoute anyOf={[['dashboard', 'view'], ['mineZones', 'view']]}>
                    <OverviewPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="digital-twin"
                element={
                  <PermissionRoute moduleKey="digitalTwin" action="view">
                    <DigitalTwinPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="zones"
                element={
                  <PermissionRoute moduleKey="mineZones" action="view">
                    <ZonesPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="sensors"
                element={
                  <PermissionRoute moduleKey="sensors" action="view">
                    <SensorsPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="workers"
                element={
                  <PermissionRoute moduleKey="workers" action="view">
                    <WorkersPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="equipment"
                element={
                  <PermissionRoute moduleKey="equipment" action="view">
                    <EquipmentPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="alerts"
                element={
                  <PermissionRoute moduleKey="alerts" action="view" allowWorker>
                    <AlertsPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="shift-log"
                element={
                  <PermissionRoute moduleKey="workers" action="edit">
                    <ShiftRfidLogPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="analytics"
                element={
                  <PermissionRoute moduleKey="analytics" action="view">
                    <AnalyticsPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="history"
                element={
                  <PermissionRoute moduleKey="analytics" action="view">
                    <HistoryPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <PermissionRoute moduleKey="reports" action="view">
                    <ReportsPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="hardware"
                element={
                  <PermissionRoute moduleKey="integrations" action="view">
                    <HardwarePage />
                  </PermissionRoute>
                }
              />
              <Route
                path="users"
                element={
                  <PermissionRoute moduleKey="users" action="view">
                    <UsersPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="roles"
                element={
                  <PermissionRoute moduleKey="roles" action="view">
                    <RolesPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="audit-logs"
                element={
                  <PermissionRoute moduleKey="auditLogs" action="view">
                    <AuditLogsPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <PermissionRoute moduleKey="settings" action="view">
                    <SettingsPage />
                  </PermissionRoute>
                }
              />

              {/* Role Module Shortcuts (Super Admin or Authorized Role) */}
              <Route
                path="admin-module"
                element={
                  <PermissionRoute anyOf={[['users', 'view'], ['mineZones', 'manage']]}>
                    <MineAdminModulePage />
                  </PermissionRoute>
                }
              />
              <Route
                path="safety-module"
                element={
                  <PermissionRoute moduleKey="alerts" action="view">
                    <SafetyOfficerModulePage />
                  </PermissionRoute>
                }
              />
              <Route
                path="supervisor-module"
                element={
                  <PermissionRoute moduleKey="mineZones" action="view">
                    <MineSupervisorModulePage />
                  </PermissionRoute>
                }
              />
              <Route
                path="iot-module"
                element={
                  <PermissionRoute moduleKey="sensors" action="manage">
                    <IotEngineerDashboardPage />
                  </PermissionRoute>
                }
              />
              <Route
                path="worker-portal"
                element={
                  <PermissionRoute anyOf={[['dashboard', 'view'], ['users', 'manage']]} allowWorker>
                    <WorkerPortalPage />
                  </PermissionRoute>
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
