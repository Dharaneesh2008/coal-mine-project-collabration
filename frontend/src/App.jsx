import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { MineProvider } from './contexts/MineContext';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import AccessDeniedPage from './pages/AccessDeniedPage';
import ErrorBoundary from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { hasAnyPerm, hasPerm, isSuperAdminUser, isWorkerRole, ROLES } from './utils/roleConfig';

// Route-level code splitting so heavy modules (3D Twin, Analytics, Admin) never slow down initial load
const SuperAdminDashboardPage = lazy(() => import('./pages/SuperAdminDashboardPage'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const DigitalTwinPage = lazy(() => import('./pages/DigitalTwinPage'));
const ZonesPage = lazy(() => import('./pages/ZonesPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const RolesPage = lazy(() => import('./pages/RolesPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const SensorsPage = lazy(() => import('./pages/SensorsPage'));
const WorkersPage = lazy(() => import('./pages/WorkersPage'));
const EquipmentPage = lazy(() => import('./pages/EquipmentPage'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HardwarePage = lazy(() => import('./pages/HardwarePage'));
const SensorSimulatorPage = lazy(() => import('./pages/SensorSimulatorPage'));
const MineAdminModulePage = lazy(() => import('./pages/MineAdminModulePage'));
const SafetyOfficerModulePage = lazy(() => import('./pages/SafetyOfficerModulePage'));
const MineSupervisorModulePage = lazy(() => import('./pages/MineSupervisorModulePage'));
const WorkerPortalPage = lazy(() => import('./pages/WorkerPortalPage'));
const IotEngineerDashboardPage = lazy(() => import('./pages/IotEngineerDashboardPage'));
const ShiftRfidLogPage = lazy(() => import('./pages/ShiftRfidLogPage'));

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
    return <LoadingScreen title="SMART MINE" subtitle="Authenticating session & loading workspace..." />;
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
  if (loading) return <LoadingScreen title="SENSOR SIMULATOR" subtitle="Checking access permissions..." />;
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
    <ErrorBoundary>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
      <AuthProvider>
        <MineProvider>
          <Suspense fallback={<LoadingScreen title="SMART MINE" subtitle="Loading module..." />}>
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
          </Suspense>
        </MineProvider>
      </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
    </ErrorBoundary>
  );
}
