import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Activity, AlertTriangle, Box, Fan, Flame, Radio, ShieldAlert, Users, X } from 'lucide-react';
import { useMine } from '../contexts/MineContext';
import { hasPerm, isWorkerRole } from '../utils/roleConfig';
import { SPRING, tapScale } from '../utils/motion';
import AnimatedNumber from './AnimatedNumber';

/**
 * Apple Dynamic Island–style morphing live telemetry HUD pill.
 * Smoothly expands/contracts using Framer Motion `layout` spring physics.
 */
export default function DynamicIslandHud({ user }) {
  const navigate = useNavigate();
  const { mineStatus, sensors, zones, workers, alerts, socketConnected } = useMine();
  const [expanded, setExpanded] = useState(false);

  if (!user || isWorkerRole(user)) return null;

  const kpis = mineStatus?.kpis || {};
  const unresolved = alerts.filter((a) => a.status !== 'RESOLVED');
  const criticalCount = unresolved.filter((a) => a.severity === 'CRITICAL').length;
  const warningCount = unresolved.filter((a) => a.severity === 'WARNING').length;
  const onlineSensors = kpis.onlineSensors ?? sensors.filter((s) => s.connectionStatus === 'ONLINE').length;
  const totalSensors = kpis.totalSensors ?? sensors.length;
  const workersInside = kpis.workersInside ?? workers.filter((w) => w.isInsideMine).length;
  const activeFans = kpis.activeVentilationZones ?? zones.filter((z) => z.ventilationActive).length;
  const peakMethane = kpis.peakMethane ?? 0;

  const hasCrit = criticalCount > 0;
  const hasWarn = !hasCrit && warningCount > 0;

  return (
    <div className="no-print hidden lg:flex fixed top-[72px] left-1/2 -translate-x-1/2 z-30 pointer-events-none">
      <motion.div
        layout
        transition={SPRING.macBouncy}
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onClick={() => setExpanded((v) => !v)}
        className={`pointer-events-auto cursor-pointer select-none rounded-[22px] border mac-glass shadow-[0_14px_38px_rgba(9,9,11,0.22)] text-white overflow-hidden ${
          hasCrit
            ? 'bg-[#1F0A0A]/92 border-[#DC2626]/60'
            : hasWarn
            ? 'bg-[#1C1408]/92 border-[#D97706]/50'
            : 'bg-[#09090B]/88 border-white/15'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {!expanded ? (
            <motion.div
              key="island-compact"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              className="px-4 py-1.5 flex items-center gap-3 text-[11px] font-mono"
            >
              <span className="relative flex h-2 w-2 items-center justify-center">
                <span
                  className={`absolute inset-0 rounded-full sm-ripple-ring ${
                    hasCrit ? 'bg-[#EF4444]' : hasWarn ? 'bg-[#F59E0B]' : 'bg-[#22C55E]'
                  }`}
                />
                <span
                  className={`relative h-1.5 w-1.5 rounded-full ${
                    hasCrit ? 'bg-[#EF4444]' : hasWarn ? 'bg-[#F59E0B]' : 'bg-[#22C55E]'
                  }`}
                />
              </span>

              <span className="font-semibold tracking-wide">
                {hasCrit
                  ? `${criticalCount} CRITICAL HAZARD`
                  : hasWarn
                  ? `${warningCount} ACTIVE WARNING`
                  : socketConnected
                  ? 'TELEMETRY NOMINAL'
                  : 'SYNCING STREAM'}
              </span>

              <span className="text-white/25">•</span>
              <span className="text-[#CBD5E1]">{onlineSensors}/{totalSensors} Nodes</span>
              <span className="text-white/25">•</span>
              <span className="text-[#CBD5E1]">{workersInside} Crew</span>
              <span className="flex items-end gap-[2px] h-2.5 ml-0.5" aria-hidden="true">
                <span className="w-[2px] h-2 rounded-full bg-[#38BDF8] sm-wave-bar" style={{ animationDelay: '0ms' }} />
                <span className="w-[2px] h-2.5 rounded-full bg-[#38BDF8] sm-wave-bar" style={{ animationDelay: '200ms' }} />
                <span className="w-[2px] h-1.5 rounded-full bg-[#38BDF8] sm-wave-bar" style={{ animationDelay: '400ms' }} />
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="island-expanded"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={SPRING.mac}
              onClick={(e) => e.stopPropagation()}
              className="p-3.5 w-[500px] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {hasCrit ? (
                    <ShieldAlert className="h-4 w-4 text-[#EF4444] sm-pulse-safe" />
                  ) : hasWarn ? (
                    <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
                  ) : (
                    <Activity className="h-4 w-4 text-[#22C55E]" />
                  )}
                  <span>Mine Live Dynamic HUD</span>
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-[#CBD5E1]">
                    {mineStatus?.dataMode || 'SIMULATION'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="p-1 rounded-full hover:bg-white/10 text-white/70 hover:text-white"
                  aria-label="Collapse HUD"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-white/60 flex items-center gap-1">
                    <Flame className="h-3 w-3 text-[#F59E0B]" /> CH₄
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    <AnimatedNumber value={peakMethane} /> <span className="text-[10px] text-white/60">ppm</span>
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-white/60 flex items-center gap-1">
                    <Radio className="h-3 w-3 text-[#22C55E]" /> Nodes
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    {onlineSensors}/{totalSensors}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-white/60 flex items-center gap-1">
                    <Users className="h-3 w-3 text-[#38BDF8]" /> Crew
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    <AnimatedNumber value={workersInside} />
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-white/60 flex items-center gap-1">
                    <Fan className="h-3 w-3 text-[#22D3EE]" /> Fans
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    {activeFans}/{zones.length}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-0.5">
                {hasPerm(user, 'alerts', 'view') && (
                  <motion.button
                    whileTap={tapScale}
                    onClick={() => {
                      setExpanded(false);
                      navigate('/alerts');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-medium"
                  >
                    Alerts ({unresolved.length})
                  </motion.button>
                )}
                {hasPerm(user, 'digitalTwin', 'view') && (
                  <motion.button
                    whileTap={tapScale}
                    onClick={() => {
                      setExpanded(false);
                      navigate('/digital-twin');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[11px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Box className="h-3 w-3" /> Launch 3D Twin
                  </motion.button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
