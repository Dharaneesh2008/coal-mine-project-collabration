import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Box, CheckCircle2, Cpu, Layers, Radio, ShieldCheck } from 'lucide-react';
import { EASE, SPRING } from '../utils/motion';

const STAGES = [
  { id: 'webgl', label: 'WebGL2 & ACES Filmic Renderer', icon: Cpu, threshold: 15 },
  { id: 'geology', label: '180m × 180m Geological Cutaway & Drift', icon: Layers, threshold: 45 },
  { id: 'equipment', label: 'Headframe, Conveyor & Machinery Meshes', icon: Box, threshold: 75 },
  { id: 'telemetry', label: 'Live Sensors, RFID & Ventilation Sync', icon: Radio, threshold: 95 },
];

export default function DigitalTwinLoadingOverlay({
  visible = true,
  progress = 0,
  stageLabel = 'Initializing 3D Digital Twin...',
  rendererMode = 'THREE.JS HDR PBR',
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="twin-loading-stage"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            scale: 1.025,
            transition: { duration: 0.42, ease: EASE.mac },
          }}
          role="status"
          aria-live="polite"
          aria-label="Loading 3D Digital Twin model"
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#070D18]/95 mac-glass p-6 select-none overflow-hidden"
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(37, 99, 235, 0.22) 0%, rgba(8, 145, 178, 0.08) 38%, transparent 72%)',
            }}
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING.mac}
            className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#0F172A]/85 p-6 sm:p-7 shadow-2xl space-y-6"
          >
            {/* Animated 3D Emblem with Orbital Rings */}
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="relative h-20 w-20 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-[#38BDF8]/30 border-t-[#38BDF8] sm-orbit-slow" />
                <div className="absolute inset-2 rounded-full border border-[#2563EB]/25 border-b-[#60A5FA] sm-orbit-reverse" />
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0891B2] text-white flex items-center justify-center shadow-lg shadow-[#2563EB]/30 border border-white/20"
                >
                  <Box className="h-6 w-6" />
                </motion.div>
              </div>

              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-[#38BDF8] tracking-wider uppercase">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{rendererMode}</span>
                </div>
                <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
                  Loading 3D Mine Digital Twin
                </h2>
                <p className="text-xs text-[#94A3B8]">{stageLabel}</p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-[#94A3B8]">Scene Initialization</span>
                <span className="text-white font-semibold tabular-nums">{clamped}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#1E293B] border border-white/5 overflow-hidden p-0.5">
                <motion.div
                  initial={{ width: '6%' }}
                  animate={{ width: `${Math.max(6, clamped)}%` }}
                  transition={{ duration: 0.32, ease: EASE.mac }}
                  className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#22D3EE]"
                />
              </div>
            </div>

            {/* Milestone Checklist */}
            <div className="space-y-2 pt-1">
              {STAGES.map((st, idx) => {
                const Icon = st.icon;
                const done = clamped >= st.threshold;
                const active = !done && (idx === 0 || clamped >= STAGES[idx - 1].threshold);
                return (
                  <motion.div
                    key={st.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05, duration: 0.25, ease: EASE.mac }}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-colors ${
                      done
                        ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#E2E8F0]'
                        : active
                        ? 'bg-[#2563EB]/15 border-[#38BDF8]/35 text-white'
                        : 'bg-white/[0.02] border-white/5 text-[#64748B]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          done ? 'text-[#4ADE80]' : active ? 'text-[#38BDF8] sm-pulse-safe' : 'text-[#475569]'
                        }`}
                      />
                      <span className="truncate">{st.label}</span>
                    </div>
                    {done ? (
                      <motion.span
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={SPRING.macSnappy}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#4ADE80] shrink-0" />
                      </motion.span>
                    ) : active ? (
                      <span className="text-[10px] font-mono text-[#38BDF8] shrink-0">LOADING</span>
                    ) : (
                      <span className="text-[10px] font-mono text-[#475569] shrink-0">QUEUED</span>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
