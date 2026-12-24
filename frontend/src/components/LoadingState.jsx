import React from 'react';

export default function LoadingState({ rows = 4, label = 'Loading telemetry...' }) {
  return (
    <div className="mono-card p-5 space-y-3" role="status" aria-live="polite">
      <div className="text-xs text-[#52525B] font-medium flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#18181B] sm-pulse-safe" />
        <span>{label}</span>
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 rounded-lg sm-skeleton border border-[#E4E4E7]"
            style={{ width: `${Math.max(72, 100 - (i % 3) * 8)}%` }}
          />
        ))}
      </div>
    </div>
  );
}
