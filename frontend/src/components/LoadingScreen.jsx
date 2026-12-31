import React from 'react';
import { motion } from 'framer-motion';
import { EASE, SPRING } from '../utils/motion';
import {
  ChartPanelSkeleton,
  MetricGridSkeleton,
  Skeleton,
} from './Skeletons';

/**
 * Full-screen MacBook-inspired boot splash shown during initial auth/app bootstrap.
 * Features animated SVG shield stroke draw + concentric orbital rings.
 */
export function LoadingScreen({
  title = 'SMART MINE',
  subtitle = 'Initializing safety telemetry & workspace...',
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-full mac-aurora-bg bg-[var(--bg-main)] flex flex-col items-center justify-center p-6 select-none"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={SPRING.macBouncy}
        className="relative z-10 flex flex-col items-center gap-5 max-w-xs w-full text-center"
      >
        <div className="relative flex items-center justify-center h-20 w-20">
          <div className="absolute inset-0 rounded-full border border-[#18181B]/15 border-t-[#18181B]/60 sm-orbit-slow" />
          <div className="absolute inset-1.5 rounded-full border border-[#2563EB]/20 border-b-[#2563EB]/60 sm-orbit-reverse" />
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            className="h-14 w-14 rounded-2xl bg-[#111111] text-white flex items-center justify-center shadow-xl border border-white/15"
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <motion.path
                d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: EASE.mac }}
              />
            </svg>
          </motion.div>
        </div>

        <div className="space-y-1">
          <div className="text-base font-bold tracking-wider text-[var(--text-primary)]">{title}</div>
          <div className="text-xs text-[var(--text-muted)]">{subtitle}</div>
        </div>

        <div className="w-52 h-1.5 rounded-full bg-[#E4E4E7] overflow-hidden relative">
          <div className="sm-loading-bar absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#18181B]" />
        </div>
      </motion.div>
    </div>
  );
}

/**
 * Route-level skeleton placeholder displayed instantly while lazy pages load.
 */
export function PageSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: EASE.mac }}
      className="space-y-5"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      {/* Header skeleton */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
        <div className="space-y-2">
          <Skeleton className="h-6 w-52" />
          <Skeleton className="h-3.5 w-80 max-w-[70vw]" />
        </div>
        <Skeleton className="h-9 w-28 rounded-lg hidden sm:block" />
      </div>

      <MetricGridSkeleton count={4} />

      {/* Main panel skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <ChartPanelSkeleton heightClass="h-56" />
        </div>
        <div className="mono-card p-5 space-y-3">
          <Skeleton className="h-4 w-32" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

export default LoadingScreen;
