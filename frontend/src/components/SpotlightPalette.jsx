import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Command,
  ExternalLink,
  MapPin,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useMine } from '../contexts/MineContext';
import { getSidebarNavForUser, hasPerm, isWorkerRole } from '../utils/roleConfig';
import { openExternalSimulator } from '../utils/externalSimulator';
import { EASE, SPRING } from '../utils/motion';
import StatusBadge from './StatusBadge';

export default function SpotlightPalette({ open, onClose, user, theme, onToggleTheme }) {
  const navigate = useNavigate();
  const { sensors, workers, alerts, zones, refreshAll } = useMine();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const id = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [open]);

  const navItems = useMemo(() => getSidebarNavForUser(user), [user]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    // 1. Authorized Pages / Modules
    navItems.forEach((nav) => {
      if (!q || nav.label.toLowerCase().includes(q) || nav.to.toLowerCase().includes(q)) {
        list.push({
          id: `nav-${nav.to}`,
          group: 'Navigate',
          title: nav.label,
          subtitle: `Open ${nav.to} module`,
          icon: nav.icon,
          badge: nav.to === '/digital-twin' ? '3D' : 'Page',
          action: () => navigate(nav.to),
        });
      }
    });

    // 2. Quick Actions
    const quickActions = [
      {
        id: 'act-theme',
        group: 'Quick Actions',
        title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Control-Room Mode',
        subtitle: 'Toggle enterprise Light / Dark workspace appearance',
        icon: theme === 'dark' ? Sun : Moon,
        badge: 'Theme',
        action: () => onToggleTheme?.(),
      },
      {
        id: 'act-refresh',
        group: 'Quick Actions',
        title: 'Sync Live Telemetry Now',
        subtitle: 'Refresh sensors, zones, crew, and incident feeds',
        icon: RefreshCw,
        badge: 'Sync',
        action: () => refreshAll(),
      },
    ];

    if (hasPerm(user, 'settings', 'manage')) {
      quickActions.push({
        id: 'act-sim',
        group: 'Quick Actions',
        title: 'Open External Sensor Simulator',
        subtitle: 'Launch synthetic hazard & gas injection workbench',
        icon: ExternalLink,
        badge: 'Tool',
        action: () => openExternalSimulator(),
      });
    }

    quickActions.forEach((qa) => {
      if (!q || qa.title.toLowerCase().includes(q) || qa.subtitle.toLowerCase().includes(q)) {
        list.push(qa);
      }
    });

    // 3. Live Records (if non-worker and searching or browsing)
    if (!isWorkerRole(user)) {
      if (hasPerm(user, 'mineZones', 'view') || hasPerm(user, 'digitalTwin', 'view')) {
        zones.forEach((z) => {
          if (!q || z.zoneId.toLowerCase().includes(q) || z.name.toLowerCase().includes(q)) {
            list.push({
              id: `zone-${z.zoneId}`,
              group: 'Mine Sectors',
              title: `${z.zoneId} — ${z.name}`,
              subtitle: `Depth -${z.depthMeters}m • Fan ${z.fanSpeedPercent ?? 0}%`,
              icon: hasPerm(user, 'digitalTwin', 'view') ? Box : MapPin,
              status: z.status,
              action: () =>
                navigate(hasPerm(user, 'digitalTwin', 'view') ? `/digital-twin?zone=${z.zoneId}` : '/zones'),
            });
          }
        });
      }

      if (q && hasPerm(user, 'sensors', 'view')) {
        sensors.forEach((s) => {
          if (s.sensorId.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
            const valText =
              s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI'
                ? 'Awaiting signal'
                : `${s.latestValue} ${s.unit}`;
            list.push({
              id: `sensor-${s.sensorId}`,
              group: 'Sensors',
              title: `${s.sensorId} — ${s.name}`,
              subtitle: `${valText} • ${s.zoneId} (${s.hardwareModel})`,
              icon: Radio,
              status: s.status,
              action: () => navigate('/sensors'),
            });
          }
        });
      }

      if (q && hasPerm(user, 'workers', 'view')) {
        workers.forEach((w) => {
          if (w.workerId.toLowerCase().includes(q) || w.name.toLowerCase().includes(q)) {
            list.push({
              id: `worker-${w.workerId}`,
              group: 'Workforce',
              title: `${w.workerId} — ${w.name}`,
              subtitle: `${w.designation} • ${w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'Surface'}`,
              icon: Users,
              status: w.status,
              action: () => navigate('/workers'),
            });
          }
        });
      }

      if (q && hasPerm(user, 'alerts', 'view')) {
        alerts.forEach((a) => {
          if (a.alertId.toLowerCase().includes(q) || a.title.toLowerCase().includes(q)) {
            list.push({
              id: `alert-${a.alertId}`,
              group: 'Alerts',
              title: `${a.alertId} — ${a.title}`,
              subtitle: `${a.zoneId} • ${a.status}`,
              icon: AlertTriangle,
              status: a.severity,
              action: () => navigate('/alerts'),
            });
          }
        });
      }
    }

    return list.slice(0, 12);
  }, [query, navItems, user, theme, zones, sensors, workers, alerts, navigate, onToggleTheme, refreshAll]);

  useEffect(() => {
    setActiveIndex((idx) => Math.min(idx, Math.max(0, items.length - 1)));
  }, [items.length]);

  const executeItem = (item) => {
    if (!item) return;
    item.action?.();
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      executeItem(items[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE.mac }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={SPRING.mac}
            onKeyDown={handleKeyDown}
            role="dialog"
            aria-modal="true"
            aria-label="Spotlight Command Palette"
            className="relative z-10 w-full max-w-xl rounded-2xl border border-[#E4E4E7]/80 bg-white/90 dark:bg-[#141417]/92 mac-glass shadow-2xl overflow-hidden"
          >
            {/* Search Input Header */}
            <div className="px-4 py-3.5 border-b border-[#E4E4E7] flex items-center gap-3">
              <Search className="h-4 w-4 text-[#71717A] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Spotlight Search — jump to pages, 3D sectors, sensors, workers, or actions..."
                className="w-full bg-transparent text-sm text-[#09090B] placeholder:text-[#71717A] focus:outline-none"
              />
              <kbd className="px-2 py-0.5 rounded-md border border-[#E4E4E7] bg-[#FAFAFA] text-[10px] font-mono text-[#71717A] shrink-0">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[54vh] overflow-y-auto p-2 space-y-1">
              {items.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <Sparkles className="h-5 w-5 text-[#71717A] mx-auto" />
                  <div className="text-xs font-medium text-[#09090B]">No matching commands or records</div>
                  <div className="text-[11px] text-[#71717A]">
                    Try &ldquo;3D Twin&rdquo;, &ldquo;Methane&rdquo;, &ldquo;ZONE-B&rdquo;, or &ldquo;Dark&rdquo;
                  </div>
                </div>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executeItem(item)}
                      className={`relative w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-3 transition-colors ${
                        active ? 'text-[#09090B]' : 'text-[#52525B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="spotlightActiveHighlight"
                          transition={SPRING.macSnappy}
                          className="absolute inset-0 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-3 min-w-0">
                        <div
                          className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                            active
                              ? 'bg-[#18181B] text-white border-[#18181B]'
                              : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#09090B] truncate">{item.title}</div>
                          <div className="text-[11px] text-[#71717A] truncate">{item.subtitle}</div>
                        </div>
                      </div>
                      <div className="relative z-10 flex items-center gap-2 shrink-0">
                        {item.status ? (
                          <StatusBadge status={item.status} size="xs" />
                        ) : (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] text-[#71717A]">
                            {item.badge || item.group}
                          </span>
                        )}
                        {active && <ArrowRight className="h-3.5 w-3.5 text-[#09090B]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="px-4 py-2 bg-[#FAFAFA] border-t border-[#E4E4E7] flex items-center justify-between text-[11px] text-[#71717A]">
              <span className="inline-flex items-center gap-1.5">
                <Command className="h-3 w-3" />
                <span>Smart Mine Spotlight</span>
              </span>
              <div className="flex items-center gap-3 font-mono text-[10px]">
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
                <span>ESC Close</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
