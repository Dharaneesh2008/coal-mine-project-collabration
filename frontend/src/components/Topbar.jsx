import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, ExternalLink, LogOut, Menu, Search, Settings, ShieldCheck } from 'lucide-react';
import NotificationPanel from './NotificationPanel';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { openExternalSimulator } from '../utils/externalSimulator';
import {
  canAcknowledgeAlerts,
  canControlSimulator,
  canProvisionDevices,
  getRoleMeta,
  ROLES,
} from '../utils/roleConfig';

const ROUTE_TITLES = {
  '/digital-twin': '3D Digital Twin',
  '/users': 'User & Role Access',
  '/analytics': 'Analytics',
  '/settings': 'Settings',
  '/workers': 'Worker Monitoring',
  '/equipment': 'Equipment Monitoring',
  '/hardware': 'ESP32 Hardware Gateway',
  '/sensors': 'Live Sensors',
  '/alerts': 'Alerts & Incidents',
  '/history': 'Historical Data',
  '/reports': 'Reports',
  '/shift-log': 'RFID Gate Log',
  '/admin-module': 'Mine Administrator Module',
  '/safety-module': 'Safety Officer Module',
  '/supervisor-module': 'Supervisor Module',
};

export default function Topbar({ onOpenMobileMenu, user, onLogout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { sensors, workers, alerts, zones, mineStatus, socketConnected, refreshAll } = useMine();

  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const role = user?.role;
  const roleMeta = getRoleMeta(role);
  const pageTitle = location.pathname === '/' ? roleMeta.homeTitle : ROUTE_TITLES[location.pathname] || roleMeta.homeTitle;
  const unreadAlertsCount = alerts.filter((a) => a.status !== 'RESOLVED').length;

  const isSuperAdmin = canControlSimulator(role);
  const isMineAdmin = canProvisionDevices(role);
  const showAlertsBell = role === ROLES.SAFETY_OFFICER || role === ROLES.MINE_SUPERVISOR || role === ROLES.SUPER_ADMIN;

  const searchPlaceholder =
    role === ROLES.MINE_ADMIN
      ? 'Search workers or mine zones...'
      : role === ROLES.SAFETY_OFFICER
      ? 'Search gas sensors or active hazards...'
      : role === ROLES.MINE_SUPERVISOR
      ? 'Search shift crew or checkpoint gates...'
      : 'Search mine sectors or sensors...';

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const results = [];

    if (role === ROLES.SUPER_ADMIN) {
      sensors.forEach((s) => {
        if (s.sensorId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
          const valText = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI' ? 'Awaiting Wokwi' : `${s.latestValue} ${s.unit}`;
          results.push({ type: 'Sensor', label: `${s.sensorId} — ${s.name}`, sub: `${valText} • ${s.zoneId}`, to: '/sensors' });
        }
      });
      workers.forEach((w) => {
        if (w.workerId.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)) {
          results.push({ type: 'Worker', label: `${w.workerId} — ${w.name}`, sub: `${w.designation} • ${w.assignedZoneId}`, to: '/workers' });
        }
      });
      alerts.forEach((a) => {
        if (a.alertId.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)) {
          results.push({ type: 'Alert', label: `${a.alertId} — ${a.title}`, sub: `${a.zoneId} • ${a.severity}`, to: '/alerts' });
        }
      });
      zones.forEach((z) => {
        if (z.zoneId.toLowerCase().includes(q) || z.name.toLowerCase().includes(q)) {
          results.push({ type: 'Zone', label: `${z.zoneId} — ${z.name}`, sub: `Depth ${z.depthMeters}m • ${z.status}`, to: `/digital-twin?zone=${z.zoneId}` });
        }
      });
    } else if (role === ROLES.MINE_ADMIN) {
      workers.forEach((w) => {
        if (w.workerId.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)) {
          results.push({ type: 'Worker', label: `${w.workerId} — ${w.name}`, sub: `${w.designation} • ${w.assignedZoneId}`, to: '/workers' });
        }
      });
      zones.forEach((z) => {
        if (z.zoneId.toLowerCase().includes(q) || z.name.toLowerCase().includes(q)) {
          results.push({ type: 'Sector', label: `${z.zoneId} — ${z.name}`, sub: `Fan ${z.fanSpeedPercent ?? 0}% • ${z.status}`, to: '/equipment' });
        }
      });
    } else if (role === ROLES.SAFETY_OFFICER) {
      sensors.forEach((s) => {
        if (s.sensorId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
          const valText = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI' ? 'Awaiting Wokwi' : `${s.latestValue} ${s.unit}`;
          results.push({ type: 'Sensor', label: `${s.sensorId} — ${s.name}`, sub: `${valText} • ${s.zoneId}`, to: '/sensors' });
        }
      });
      alerts.forEach((a) => {
        if (a.alertId.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)) {
          results.push({ type: 'Alert', label: `${a.alertId} — ${a.title}`, sub: `${a.zoneId} • ${a.severity}`, to: '/alerts' });
        }
      });
    } else if (role === ROLES.MINE_SUPERVISOR) {
      workers.forEach((w) => {
        if (w.workerId.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)) {
          results.push({ type: 'Crew', label: `${w.workerId} — ${w.name}`, sub: `${w.assignedZoneId} • ${w.isInsideMine ? 'Inside' : 'Surface'}`, to: '/' });
        }
      });
      zones.forEach((z) => {
        if (z.zoneId.toLowerCase().includes(q) || z.name.toLowerCase().includes(q)) {
          results.push({ type: 'Gate', label: `${z.zoneId} — ${z.name}`, sub: `Shift checkpoint status: ${z.status}`, to: '/shift-log' });
        }
      });
    }

    return results.slice(0, 8);
  }, [globalQuery, role, sensors, workers, alerts, zones]);

  const handleAck = async (alertId) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      refreshAll();
    } catch {
      // handled inline
    }
  };

  const notifFooter =
    role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER
      ? { to: '/alerts', label: 'Open Alerts & Incidents' }
      : { to: '/', label: 'Manage in Shift Operations' };

  const modeBadgeContent = (
    <>
      <span className={`h-2 w-2 rounded-full ${socketConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'}`} />
      <span>{socketConnected ? 'Live' : 'Syncing'}</span>
      <span className="text-[#CBD5E1]">•</span>
      <span className="text-[#0891B2] font-mono font-semibold text-[11px]">
        {mineStatus?.dataMode === 'HARDWARE' ? 'WOKWI / HW' : 'SIMULATION'}
      </span>
    </>
  );

  return (
    <header className="no-print sticky top-0 z-20 h-16 px-4 lg:px-6 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[#0F172A]"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-[#64748B]">Smart Mine</span>
          <ChevronRight className="hidden sm:inline h-4 w-4 text-[#94A3B8]" />
          <span className="font-semibold text-[#0F172A] truncate">{pageTitle}</span>
        </div>
      </div>

      {/* Role-Scoped Search */}
      <div ref={searchRef} className="hidden md:block relative w-full max-w-md">
        <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={globalQuery}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setGlobalQuery(e.target.value);
            setSearchOpen(true);
          }}
          placeholder={searchPlaceholder}
          className="mono-input w-full pl-10 pr-4 py-2 text-[13px]"
        />
        {searchOpen && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-11 rounded-xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden z-50 divide-y divide-[#E2E8F0]">
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                onClick={() => {
                  navigate(item.to);
                  setSearchOpen(false);
                  setGlobalQuery('');
                }}
                className="w-full px-4 py-2.5 text-left hover:bg-[#EFF6FF] flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#0F172A] truncate">{item.label}</div>
                  <div className="text-xs text-[#64748B] truncate">{item.sub}</div>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] shrink-0">
                  {item.type}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right Controls Strictly Scoped to Role */}
      <div className="flex items-center gap-2.5 shrink-0">
        {isSuperAdmin && (
          <button
            type="button"
            onClick={openExternalSimulator}
            title="Open external Sensor Simulator control page in a new window"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium shadow-sm transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sensor Simulator</span>
          </button>
        )}

        {isMineAdmin ? (
          <button
            type="button"
            onClick={() => navigate('/hardware')}
            title="Open ESP32 & Wokwi Hardware Gateway"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-xs font-medium text-[#0F172A] transition-colors"
          >
            {modeBadgeContent}
          </button>
        ) : (
          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#0F172A]">
            {modeBadgeContent}
          </div>
        )}

        {showAlertsBell && (
          <div ref={notifRef} className="relative">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[#0F172A] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                  {unreadAlertsCount}
                </span>
              )}
            </button>
            <NotificationPanel
              open={notifOpen}
              onClose={() => setNotifOpen(false)}
              alerts={alerts}
              onAcknowledge={canAcknowledgeAlerts(role) ? handleAck : null}
              footerTo={notifFooter.to}
              footerLabel={notifFooter.label}
            />
          </div>
        )}

        <div ref={profileRef} className="relative">
          <button
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] transition-colors"
          >
            <div className="h-6 w-6 rounded-md bg-[#0F172A] text-[#38BDF8] flex items-center justify-center text-xs font-semibold">
              {(user?.name || 'U').slice(0, 1).toUpperCase()}
            </div>
            <span className="hidden sm:inline text-xs font-medium text-[#0F172A] max-w-[120px] truncate">
              {user?.name || 'Operator'}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-12 w-60 rounded-xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <div className="text-sm font-semibold text-[#0F172A] truncate">{user?.name}</div>
                <div className="text-xs text-[#64748B] truncate">{user?.email}</div>
                <div className="text-[11px] font-mono text-[#2563EB] font-semibold mt-1">{user?.role}</div>
              </div>
              <div className="p-2 space-y-1 text-xs">
                <div className="px-2.5 py-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#475569] flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0891B2] shrink-0" />
                  <span className="truncate">Scope: {roleMeta.badge}</span>
                </div>
                {isSuperAdmin && (
                  <>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full px-3 py-2 rounded-md text-left text-[#0F172A] hover:bg-[#EFF6FF] flex items-center gap-2"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#64748B]" /> Platform Settings
                    </button>
                    <div className="pt-1 mt-1 border-t border-[#E2E8F0]">
                      <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Inspect Role Modules
                      </div>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/admin-module');
                        }}
                        className="w-full px-3 py-1.5 rounded-md text-left text-[#0F172A] hover:bg-[#EFF6FF]"
                      >
                        Mine Admin Module
                      </button>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/safety-module');
                        }}
                        className="w-full px-3 py-1.5 rounded-md text-left text-[#0F172A] hover:bg-[#EFF6FF]"
                      >
                        Safety Officer Module
                      </button>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/supervisor-module');
                        }}
                        className="w-full px-3 py-1.5 rounded-md text-left text-[#0F172A] hover:bg-[#EFF6FF]"
                      >
                        Supervisor Module
                      </button>
                    </div>
                  </>
                )}
                <button
                  onClick={onLogout}
                  className="w-full px-3 py-2 rounded-md text-left text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2"
                >
                  <LogOut className="h-3.5 w-3.5" /> Switch Role / Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
