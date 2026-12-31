import React from 'react';
import { motion } from 'framer-motion';
import { DURATION, EASE, staggerContainer, staggerItem } from '../utils/motion';

export function Skeleton({ className = '', dark = false }) {
  return (
    <div
      aria-hidden="true"
      className={`${dark ? 'sm-skeleton-dark' : 'sm-skeleton'} rounded-md ${className}`}
    />
  );
}

export function MetricGridSkeleton({ count = 4, colsClass }) {
  const gridCls =
    colsClass ||
    (count === 6
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
      : count === 5
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
      : count === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4');

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className={`grid ${gridCls} gap-4`}
      role="status"
      aria-label="Loading metrics"
    >
      {Array.from({ length: count }).map((_, i) => (
        <motion.div
          key={i}
          variants={staggerItem}
          className="mono-card px-4 py-4 min-h-[108px] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-6 w-6 rounded-lg" />
          </div>
          <Skeleton className="h-7 w-20 mt-2" />
          <Skeleton className="h-3 w-32 mt-1.5" />
        </motion.div>
      ))}
    </motion.div>
  );
}

export function FilterBarSkeleton({ controls = 3 }) {
  return (
    <div className="mono-card p-3.5 sm:p-4 flex flex-wrap items-center gap-3" aria-hidden="true">
      <Skeleton className="h-4 w-4 rounded hidden sm:block" />
      <Skeleton className="h-9 flex-1 min-w-[200px] rounded-lg" />
      {Array.from({ length: controls }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-32 rounded-lg" />
      ))}
    </div>
  );
}

export function ChartPanelSkeleton({ heightClass = 'h-64', showHeader = true }) {
  const barHeights = ['42%', '68%', '55%', '84%', '62%', '90%', '48%', '76%', '65%', '82%', '54%', '72%'];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.normal, ease: EASE.mac }}
      className="mono-card p-5 flex flex-col"
      role="status"
      aria-label="Loading chart"
    >
      {showHeader && (
        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-64 max-w-[60vw]" />
          </div>
          <Skeleton className="h-7 w-24 rounded-lg" />
        </div>
      )}
      <div
        className={`w-full ${heightClass} rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 flex items-end gap-2.5 overflow-hidden`}
      >
        {barHeights.map((h, i) => (
          <div key={i} className="flex-1 flex flex-col justify-end h-full">
            <div className="w-full rounded-t-md sm-skeleton" style={{ height: h }} />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5, showHeader = true }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DURATION.normal, ease: EASE.mac }}
      className="mono-card overflow-hidden"
      role="status"
      aria-label="Loading table"
    >
      {showHeader && (
        <div className="px-4 py-3 bg-[#FAFAFA] border-b border-[#E4E4E7] flex items-center gap-4">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton
              key={c}
              className={`h-3 ${c === 0 ? 'w-24' : c === cols - 1 ? 'w-16 ml-auto' : 'w-28'}`}
            />
          ))}
        </div>
      )}
      <div className="divide-y divide-[#E4E4E7]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="px-4 py-3.5 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton
                key={c}
                className={`h-4 ${
                  c === 0
                    ? 'w-24'
                    : c === cols - 1
                    ? 'w-20 ml-auto rounded-full'
                    : r % 2 === 0
                    ? 'w-32'
                    : 'w-24'
                }`}
              />
            ))}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export function TableRowsSkeleton({ rows = 6, cols = 8 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c} className="px-4 py-3.5">
              <Skeleton className={`h-4 ${c === 0 ? 'w-28' : c === cols - 1 ? 'w-16 rounded-full' : 'w-24'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function CardGridSkeleton({
  count = 6,
  colsClass = 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
}) {
  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className={`grid ${colsClass} gap-4`}
      role="status"
      aria-label="Loading cards"
    >
      {Array.from({ length: count }).map((_, i) => (
        <motion.div key={i} variants={staggerItem} className="mono-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-20 rounded" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
          <div className="pt-2.5 border-t border-[#E4E4E7] flex items-center justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-5 w-20 rounded" />
          </div>
        </motion.div>
      ))}
    </motion.div>
  );
}

export function DetailDrawerSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading details">
      <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-48" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-3 rounded-lg border border-[#E4E4E7] space-y-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-24" />
          </div>
        ))}
      </div>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-4 w-32" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function DigitalTwinSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading 3D Digital Twin">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E4E4E7]">
        <div className="space-y-2">
          <Skeleton className="h-6 w-60" />
          <Skeleton className="h-3.5 w-80 max-w-[75vw]" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      {/* Dark Toolbar Skeleton */}
      <div className="mono-dark-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} dark className="h-8 w-20 rounded-lg" />
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} dark className="h-8 w-18 rounded-lg" />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 mono-card overflow-hidden bg-[#070D18] border-[#1E293B]">
          <div className="px-3.5 py-2.5 bg-[#0F172A] border-b border-[#1E293B] flex gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} dark className="h-7 w-24 rounded-lg" />
            ))}
          </div>
          <div className="h-[520px] lg:h-[680px] flex items-center justify-center p-8">
            <div className="w-full max-w-sm space-y-4 text-center">
              <Skeleton dark className="h-14 w-14 rounded-2xl mx-auto" />
              <Skeleton dark className="h-4 w-48 mx-auto" />
              <Skeleton dark className="h-2 w-full rounded-full" />
            </div>
          </div>
        </div>
        <div className="xl:col-span-3 mono-card p-5 space-y-4">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7]">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8 rounded-md" />
            ))}
          </div>
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>

      <div className="mono-card px-5 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-5 w-28" />
        ))}
      </div>
    </div>
  );
}

export function OverviewSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading overview">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E4E4E7]">
        <div className="space-y-2">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-3.5 w-80 max-w-[75vw]" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>
      <MetricGridSkeleton count={6} />
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7">
          <ChartPanelSkeleton heightClass="h-72" />
        </div>
        <div className="xl:col-span-5 mono-card p-5 space-y-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <TableSkeleton rows={4} cols={4} />
        </div>
        <div className="mono-card p-5 space-y-3">
          <Skeleton className="h-4 w-36" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function WorkerPortalSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading personal safety portal">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E4E4E7]">
        <div className="space-y-2">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-3.5 w-80 max-w-[75vw]" />
        </div>
        <Skeleton className="h-10 w-36 rounded-xl" />
      </div>
      <MetricGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 mono-card p-5 space-y-3">
          <Skeleton className="h-4 w-44" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
        <div className="mono-card p-5 space-y-3">
          <Skeleton className="h-4 w-36" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function RolesMatrixSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5" role="status" aria-label="Loading roles matrix">
      <div className="lg:col-span-4 mono-card p-4 space-y-2.5">
        <Skeleton className="h-4 w-32 mb-2" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
      <div className="lg:col-span-8 mono-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-64" />
          </div>
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
        <TableSkeleton rows={8} cols={6} />
      </div>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading settings">
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-9 w-32 rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mono-card p-5 space-y-4">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-64" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-10 w-40 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuperAdminSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading administration dashboard">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {[0, 1].map((i) => (
          <div key={i} className="mono-card overflow-hidden">
            <div className="px-4 py-2.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex justify-between">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-3.5 w-32" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[#E4E4E7]">
              {[0, 1, 2, 3].map((j) => (
                <div key={j} className="p-4 space-y-2">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-14" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <CardGridSkeleton count={6} />
      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}
