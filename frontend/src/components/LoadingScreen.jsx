import React from 'react';
import { Shield } from 'lucide-react';

/**
 * Full-screen brand loading screen shown during initial auth/app bootstrap.
 * Uses GPU-composited transform/opacity only and respects prefers-reduced-motion.
 */
export function LoadingScreen({
  title = 'SMART MINE',
  subtitle = 'Initializing safety telemetry & workspace...',
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-full bg-[#F4F4F5] dark:bg-[#09090B] flex flex-col items-center justify-center p-6 select-none"
    >
      <div className="flex flex-col items-center gap-5 max-w-xs w-full text-center">
        <div className="relative flex items-center justify-center">
          <div className="h-14 w-14 rounded-2xl bg-[#111111] text-white flex items-center justify-center shadow-lg">
            <Shield className="h-7 w-7" />
          </div>
          <span className="absolute -inset-2 rounded-2xl border-2 border-[#18181B]/20 sm-pulse-safe" />
        </div>

        <div className="space-y-1">
          <div className="text-base font-bold tracking-wider text-[#09090B]">{title}</div>
          <div className="text-xs text-[#71717A]">{subtitle}</div>
        </div>

        <div className="w-48 h-1.5 rounded-full bg-[#E4E4E7] overflow-hidden relative">
          <div className="sm-loading-bar absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#18181B]" />
        </div>
      </div>
    </div>
  );
}

/**
 * Route-level skeleton placeholder displayed instantly while lazy pages load.
 */
export function PageSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-live="polite" aria-label="Loading page">
      {/* Header skeleton */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
        <div className="space-y-2">
          <div className="h-6 w-52 rounded-md sm-skeleton" />
          <div className="h-3.5 w-80 max-w-[70vw] rounded-md sm-skeleton" />
        </div>
        <div className="h-9 w-28 rounded-lg sm-skeleton hidden sm:block" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mono-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded sm-skeleton" />
              <div className="h-7 w-7 rounded-lg sm-skeleton" />
            </div>
            <div className="h-7 w-20 rounded sm-skeleton" />
            <div className="h-3 w-32 rounded sm-skeleton" />
          </div>
        ))}
      </div>

      {/* Main panel skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 mono-card p-5 space-y-3">
          <div className="h-4 w-44 rounded sm-skeleton" />
          <div className="h-56 w-full rounded-lg sm-skeleton" />
        </div>
        <div className="mono-card p-5 space-y-3">
          <div className="h-4 w-32 rounded sm-skeleton" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-11 w-full rounded-lg sm-skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default LoadingScreen;
