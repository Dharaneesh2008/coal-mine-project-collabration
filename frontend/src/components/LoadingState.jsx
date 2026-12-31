import React from 'react';
import { MetricGridSkeleton, ChartPanelSkeleton } from './Skeletons';

export default function LoadingState({ rows = 4, label = 'Loading telemetry...' }) {
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <div className="mono-card px-4 py-2.5 text-xs text-[#52525B] font-medium flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#18181B] sm-pulse-safe" />
        <span>{label}</span>
      </div>
      <MetricGridSkeleton count={4} />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {Array.from({ length: Math.min(4, Math.max(2, rows)) }).map((_, i) => (
          <ChartPanelSkeleton key={i} heightClass="h-64" />
        ))}
      </div>
    </div>
  );
}
