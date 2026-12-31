import React, { Suspense, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { AlertTriangle, ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { hasPerm, isWorkerRole } from '../utils/roleConfig';
import { alertSlideIn, pageVariants } from '../utils/motion';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import MacDock from '../components/MacDock';
import LiveToastStack from '../components/LiveToastStack';
import DynamicIslandHud from '../components/DynamicIslandHud';
import AmbientMotionBackdrop from '../components/AmbientMotionBackdrop';
import { PageSkeleton } from '../components/LoadingScreen';
import { DigitalTwinSkeleton } from '../components/Skeletons';
import ErrorState from '../components/ErrorState';

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { alerts, zones, loadError, refreshAll } = useMine();
  const navigate = useNavigate();
  const location = useLocation();
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, { stiffness: 280, damping: 32, restDelta: 0.001 });

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  const unresolvedAlerts = alerts.filter((a) => a.status !== 'RESOLVED');
  const criticalAlerts = unresolvedAlerts.filter((a) => a.severity === 'CRITICAL');
  const activeAlertsCount = unresolvedAlerts.length;
  const affectedZones = [...new Set(unresolvedAlerts.map((a) => a.zoneId).filter(Boolean))];
  const canInspectAlerts = hasPerm(user, 'alerts', 'view') && !isWorkerRole(user);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] flex relative">
      <div className="sm-workspace-aurora" aria-hidden="true" />
      <AmbientMotionBackdrop density={22} opacity={0.28} />
      <motion.div
        aria-hidden="true"
        style={{ scaleX: scrollScaleX, transformOrigin: 'left' }}
        className="no-print fixed top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#2563EB] via-[#0891B2] to-[#16A34A] z-50 pointer-events-none"
      />
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        activeAlertsCount={activeAlertsCount}
        criticalAlertsCount={criticalAlerts.length}
        user={user}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          user={user}
          onLogout={handleLogout}
          spotlightOpen={spotlightOpen}
          setSpotlightOpen={setSpotlightOpen}
        />

        <LiveToastStack user={user} />
        <DynamicIslandHud user={user} />

        <AnimatePresence initial={false}>
          {canInspectAlerts && activeAlertsCount > 0 && location.pathname !== '/alerts' && (
            <motion.div
              key="hazard-banner"
              variants={alertSlideIn}
              initial="initial"
              animate="animate"
              exit="exit"
              className="no-print px-4 lg:px-6 pt-3"
            >
              <div
                className={`max-w-[1640px] mx-auto px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
                  criticalAlerts.length > 0
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {criticalAlerts.length > 0 ? (
                    <ShieldAlert className="h-4 w-4 text-[#DC2626] shrink-0 sm-pulse-safe" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />
                  )}
                  <span className="font-semibold">
                    {criticalAlerts.length > 0
                      ? `${criticalAlerts.length} Critical Hazard${criticalAlerts.length > 1 ? 's' : ''} Active`
                      : `${activeAlertsCount} Unresolved Safety Warning${activeAlertsCount > 1 ? 's' : ''}`}
                  </span>
                  {affectedZones.length > 0 && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/80 border border-current/15">
                      Sectors: {affectedZones.join(', ')}
                    </span>
                  )}
                  <span className="hidden sm:inline opacity-85 truncate">
                    {unresolvedAlerts[0]?.title}
                  </span>
                </div>

                <Link
                  to="/alerts"
                  className="inline-flex items-center gap-1 font-semibold px-2.5 py-1 rounded-md bg-white border border-current/20 hover:bg-[#FAFAFA] sm-press shrink-0"
                >
                  <span>Inspect Queue</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {loadError && (
          <div className="no-print px-4 lg:px-6 pt-3">
            <div className="max-w-[1640px] mx-auto">
              <ErrorState title="Live Data Unavailable" message={loadError} onRetry={refreshAll} />
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 pb-24 overflow-x-hidden">
          <Suspense
            fallback={
              location.pathname === '/digital-twin' ? <DigitalTwinSkeleton /> : <PageSkeleton />
            }
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                variants={pageVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="max-w-[1640px] mx-auto"
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <MacDock
        user={user}
        activeAlertsCount={activeAlertsCount}
        onOpenSpotlight={() => setSpotlightOpen(true)}
      />
    </div>
  );
}
