import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, ChevronRight, ExternalLink, Flame, LogOut, MapPin, Menu, Moon, Search, Settings, ShieldCheck, Sun, Users } from 'lucide-react';
import NotificationPanel from './NotificationPanel';
import SpotlightPalette from './SpotlightPalette';
import { dropdownPanel, DURATION, EASE, SPRING, tapScale } from '../utils/motion';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { openExternalSimulator } from '../utils/externalSimulator';
import {
  getAllowedZones,
  getRoleMeta,
  hasPerm,
  isSuperAdminUser,
  isWorkerRole,
  isZoneRestricted,
} from '../utils/roleConfig';

const ROUTE_TITLES = {
  '/overview': 'Mine Overview',
  '/digital-twin': '3D Digital Twin',
  '/zones': 'Mine Zones & Assignments',
  '/sensors': 'Sensors & Telemetry',
  '/workers': 'Workers Registry',
  '/equipment': 'Equipment & Ventilation',
  '/alerts': 'Alerts & Incidents',
  '/shift-log': 'RFID Checkpoint Log',
  '/analytics': 'Analytics',
  '/history': 'Historical Data',
  '/reports': 'Reports & Exports',
  '/hardware': 'ESP32 & Hardware Gateway',
  '/users': 'User Management',
  '/roles': 'Roles & Permissions',
  '/audit-logs': 'Audit Logs',
  '/settings': 'System Settings',
};

export default function Topbar({ onOpenMobileMenu, user, onLogout, spotlightOpen = false, setSpotlightOpen }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { sensors, workers, alerts, zones, mineStatus, socketConnected, refreshAll } = useMine();

  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('minetwin_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('minetwin_theme', next);
    } catch {
      // ignore storage failure
    }
  };

  const searchRef = useRef(null);
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (setSpotlightOpen) {
          setSpotlightOpen((v) => !v);
        } else {
          searchInputRef.current?.focus();
          setSearchOpen(true);
        }
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setSpotlightOpen?.(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const roleMeta = getRoleMeta(user);
  const pageTitle = location.pathname === '/' ? roleMeta.homeTitle : ROUTE_TITLES[location.pathname] || roleMeta.homeTitle;
  const unreadAlertsCount = alerts.filter((a) => a.status !== 'RESOLVED').length;

  const isSuper = isSuperAdminUser(user);
  const showSimButton = hasPerm(user, 'settings', 'manage');
  const canOpenHardware = hasPerm(user, 'integrations', 'view');
  const canOpenSettings = hasPerm(user, 'settings', 'view');
  const showAlertsBell = hasPerm(user, 'alerts', 'view') && !isWorkerRole(user);
  const zoneRestricted = isZoneRestricted(user);
  const allowedZonesText = getAllowedZones(user).join(', ');

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q || isWorkerRole(user)) return [];
    const results = [];

    if (hasPerm(user, 'sensors', 'view')) {
      sensors.forEach((s) => {
        if (s.sensorId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
          const valText = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI' ? 'Awaiting Wokwi' : `${s.latestValue} ${s.unit}`;
          results.push({ type: 'Sensor', label: `${s.sensorId} — ${s.name}`, sub: `${valText} • ${s.zoneId}`, to: '/sensors' });
        }
      });
    }
    if (hasPerm(user, 'workers', 'view')) {
      workers.forEach((w) => {
        if (w.workerId.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)) {
          results.push({ type: 'Worker', label: `${w.workerId} — ${w.name}`, sub: `${w.designation} • ${w.currentZoneId || w.assignedZoneId}`, to: '/workers' });
        }
      });
    }
    if (hasPerm(user, 'alerts', 'view')) {
      alerts.forEach((a) => {
        if (a.alertId.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)) {
          results.push({ type: 'Alert', label: `${a.alertId} — ${a.title}`, sub: `${a.zoneId} • ${a.severity}`, to: '/alerts' });
        }
      });
    }
    if (hasPerm(user, 'mineZones', 'view') || hasPerm(user, 'digitalTwin', 'view')) {
      zones.forEach((z) => {
        if (z.zoneId.toLowerCase().includes(q) || z.name.toLowerCase().includes(q)) {
          results.push({
            type: 'Zone',
            label: `${z.zoneId} — ${z.name}`,
            sub: `Depth ${z.depthMeters}m • ${z.status}`,
            to: hasPerm(user, 'digitalTwin', 'view') ? `/digital-twin?zone=${z.zoneId}` : '/zones',
          });
        }
      });
    }

    return results.slice(0, 8);
  }, [globalQuery, user, sensors, workers, alerts, zones]);

  const handleAck = async (alertId) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      refreshAll();
    } catch {
      // handled cleanly by RBAC
    }
  };

  const modeBadgeContent = (
    <>
      {socketConnected ? (
        <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
          <span className="w-[2px] h-2.5 rounded-full bg-[#16A34A] sm-wave-bar" style={{ animationDelay: '0ms' }} />
          <span className="w-[2px] h-3 rounded-full bg-[#16A34A] sm-wave-bar" style={{ animationDelay: '220ms' }} />
          <span className="w-[2px] h-2 rounded-full bg-[#16A34A] sm-wave-bar" style={{ animationDelay: '440ms' }} />
        </span>
      ) : (
        <span className="h-2 w-2 rounded-full bg-[#D97706] sm-pulse-safe" />
      )}
      <span>{socketConnected ? 'Live' : 'Syncing'}</span>
      <span className="text-[#D4D4D8]">•</span>
      <span className="text-[#09090B] font-mono font-semibold text-[11px]">
        {mineStatus?.dataMode === 'HARDWARE' ? 'WOKWI / HW' : 'SIMULATION'}
      </span>
    </>
  );

  return (
    <header className="no-print sticky top-0 z-20 h-16 px-4 lg:px-6 bg-white/85 mac-glass border-b border-[#E4E4E7] flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-[#71717A] font-medium">Smart Mine</span>
          <ChevronRight className="hidden sm:inline h-4 w-4 text-[#A1A1AA]" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={pageTitle}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING.macSnappy}
              className="font-semibold text-[#09090B] truncate"
            >
              {pageTitle}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      {/* Permission-Filtered Spotlight Trigger */}
      {!isWorkerRole(user) ? (
        <div ref={searchRef} className="hidden md:block relative w-full max-w-md">
          <Search className="h-4 w-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={globalQuery}
            onFocus={() => {
              if (setSpotlightOpen) {
                searchInputRef.current?.blur();
                setSpotlightOpen(true);
              } else {
                setSearchOpen(true);
              }
            }}
            onChange={(e) => {
              setGlobalQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Spotlight Search — sensors, 3D zones, crew, actions..."
            className="mono-input w-full pl-10 pr-16 py-2 text-[13px] cursor-pointer"
          />
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded border border-[#E4E4E7] bg-white text-[10px] font-mono text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
            ⌘ K
          </kbd>

          <AnimatePresence>
            {searchOpen && globalQuery.trim() && (
              <motion.div
                variants={dropdownPanel}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute left-0 right-0 top-11 rounded-xl bg-white border border-[#E4E4E7] shadow-xl overflow-hidden z-50 divide-y divide-[#E4E4E7]"
              >
                {searchResults.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-[#71717A] text-center">
                    No authorized records match &ldquo;{globalQuery}&rdquo;
                  </div>
                ) : (
                  searchResults.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        navigate(item.to);
                        setSearchOpen(false);
                        setGlobalQuery('');
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#F4F4F5] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#09090B] truncate">{item.label}</div>
                        <div className="text-xs text-[#71717A] truncate">{item.sub}</div>
                      </div>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B] shrink-0">
                        {item.type}
                      </span>
                    </button>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="hidden md:flex items-center gap-2 text-xs text-[#52525B] bg-[#FAFAFA] px-3 py-1.5 rounded-lg border border-[#E4E4E7]">
          <MapPin className="h-3.5 w-3.5 text-[#09090B]" />
          <span>Assigned Sector:</span>
          <span className="font-mono font-semibold text-[#09090B]">{allowedZonesText}</span>
        </div>
      )}

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {!isWorkerRole(user) && mineStatus?.kpis && (
          <div className="hidden 2xl:inline-flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[11px] font-mono">
            <span className="inline-flex items-center gap-1 text-[#09090B]">
              <Flame className="h-3 w-3 text-[#D97706]" />
              <span>CH₄: {mineStatus.kpis.peakMethane ?? 0} ppm</span>
            </span>
            <span className="text-[#D4D4D8]">|</span>
            <span className="inline-flex items-center gap-1 text-[#09090B]">
              <Users className="h-3 w-3 text-[#16A34A]" />
              <span>Crew: {mineStatus.kpis.workersInside ?? 0}</span>
            </span>
          </div>
        )}

        {zoneRestricted && !isWorkerRole(user) && (
          <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#18181B] text-white text-[11px] font-mono font-medium">
            <MapPin className="h-3 w-3 text-[#A1A1AA]" />
            <span>{allowedZonesText}</span>
          </div>
        )}

        {showSimButton && (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={tapScale}
            onClick={openExternalSimulator}
            title="Open external Sensor Simulator control page in a new window"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium shadow-sm transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sensor Simulator</span>
          </motion.button>
        )}

        {canOpenHardware ? (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={tapScale}
            onClick={() => navigate('/hardware')}
            title="Open ESP32 & Wokwi Hardware Gateway"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-medium text-[#09090B] transition-colors"
          >
            {modeBadgeContent}
          </motion.button>
        ) : (
          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs font-medium text-[#09090B]">
            {modeBadgeContent}
          </div>
        )}

        {showAlertsBell && (
          <div ref={notifRef} className="relative">
            <motion.button
              whileHover={{ scale: 1.06, rotate: unreadAlertsCount > 0 ? -6 : 0 }}
              whileTap={tapScale}
              transition={SPRING.dock}
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadAlertsCount > 0 && (
                <motion.span
                  initial={{ scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={SPRING.macBouncy}
                  className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-mono font-semibold flex items-center justify-center sm-pulse-safe"
                >
                  {unreadAlertsCount}
                </motion.span>
              )}
            </motion.button>
            <NotificationPanel
              open={notifOpen}
              onClose={() => setNotifOpen(false)}
              alerts={alerts}
              onAcknowledge={hasPerm(user, 'alerts', 'edit') ? handleAck : null}
              footerTo="/alerts"
              footerLabel="Open Alerts & Incidents"
            />
          </div>
        )}

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Control-Room Mode'}
          aria-label="Toggle color theme"
          className="p-2 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B] transition-colors overflow-hidden"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ opacity: 0, rotate: -45, scale: 0.7 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 45, scale: 0.7 }}
              transition={{ duration: DURATION.fast, ease: EASE.standard }}
              className="flex items-center justify-center"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D97706]" /> : <Moon className="h-4 w-4" />}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <div ref={profileRef} className="relative">
          <button
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] transition-colors"
          >
            <div className="h-6 w-6 rounded-md bg-[#09090B] text-white flex items-center justify-center text-xs font-mono font-semibold">
              {(user?.name || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-xs font-semibold text-[#09090B] max-w-[120px] truncate">{user?.name || 'Operator'}</span>
              <span className="text-[10px] font-mono text-[#71717A] max-w-[120px] truncate">{user?.role}</span>
            </div>
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                variants={dropdownPanel}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute right-0 top-12 w-64 rounded-xl bg-white border border-[#E4E4E7] shadow-xl overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-[#E4E4E7] bg-[#FAFAFA]">
                  <div className="text-sm font-semibold text-[#09090B] truncate">{user?.name}</div>
                  <div className="text-xs text-[#71717A] truncate">{user?.email}</div>
                  <div className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded bg-[#18181B] text-white text-[10px] font-mono font-semibold">
                    {user?.role}
                  </div>
                </div>
                <div className="p-2 space-y-1 text-xs">
                  <div className="px-2.5 py-1.5 rounded-md bg-[#FAFAFA] border border-[#E4E4E7] text-[11px] text-[#52525B] flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#09090B] shrink-0" />
                    <span className="truncate">Zones: {allowedZonesText || 'ALL'}</span>
                  </div>
                  {canOpenSettings && (
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full px-3 py-2 rounded-md text-left text-[#09090B] hover:bg-[#F4F4F5] flex items-center gap-2 transition-colors"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#71717A]" /> System Settings
                    </button>
                  )}
                  {isSuper && (
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/roles');
                      }}
                      className="w-full px-3 py-2 rounded-md text-left text-[#09090B] hover:bg-[#F4F4F5] flex items-center gap-2 transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#71717A]" /> Roles &amp; Permissions
                    </button>
                  )}
                  <button
                    onClick={onLogout}
                    className="w-full px-3 py-2 rounded-md text-left text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {setSpotlightOpen && (
        <SpotlightPalette
          open={spotlightOpen}
          onClose={() => setSpotlightOpen(false)}
          user={user}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}
    </header>
  );
}
